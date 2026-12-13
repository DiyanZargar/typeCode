#!/usr/bin/env bash
set -euo pipefail

# Cross-platform service manager for TypeCode:
# - Linux: systemd unit (/etc/systemd/system/typecode.service) via `systemctl enable/disable typecode`
# - macOS: LaunchAgent (~/Library/LaunchAgents/com.typecode.server.plist) via `launchctl`

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
PYTHON_BIN="${REPO_DIR}/.venv/bin/python"
STORAGE_DIR="${REPO_DIR}/storage"
LOG_FILE="${STORAGE_DIR}/typecode-service.log"
DISABLED_MARKER="${STORAGE_DIR}/.autostart_disabled"

SERVICE_NAME="typecode"
SYSTEMD_TEMPLATE="${REPO_DIR}/deploy/typecode.service.template"
SYSTEMD_TARGET="/etc/systemd/system/${SERVICE_NAME}.service"

MAC_LABEL="com.typecode.server"
MAC_PLIST="${HOME}/Library/LaunchAgents/${MAC_LABEL}.plist"

ACTION="${1:-status}"

usage() {
  cat <<EOF
Usage: $(basename "$0") <command>

Commands:
  enable    Install and start TypeCode on system startup (auto-runs on boot)
  disable   Stop TypeCode and disable startup launch
  start     Start the background service
  stop      Stop the background service
  restart   Restart the background service
  status    Show service status
EOF
}

ensure_venv() {
  mkdir -p "${STORAGE_DIR}"
  if [[ ! -x "${PYTHON_BIN}" ]]; then
    if command -v uv >/dev/null 2>&1; then
      echo "Installing Python dependencies with uv..."
      (cd "${REPO_DIR}" && uv sync)
    else
      echo "Error: ${PYTHON_BIN} not found and 'uv' is not installed." >&2
      exit 1
    fi
  fi
}

run_systemctl() {
  if [[ "${EUID}" -eq 0 ]]; then
    systemctl "$@"
  else
    sudo systemctl "$@"
  fi
}

linux_install_unit() {
  local tmp_unit
  tmp_unit="$(mktemp)"
  sed \
    -e "s|__USER__|${USER}|g" \
    -e "s|__WORKDIR__|${REPO_DIR}|g" \
    -e "s|__PYTHON_BIN__|${PYTHON_BIN}|g" \
    "${SYSTEMD_TEMPLATE}" > "${tmp_unit}"

  if [[ "${EUID}" -eq 0 ]]; then
    install -m 644 "${tmp_unit}" "${SYSTEMD_TARGET}"
  else
    sudo install -m 644 "${tmp_unit}" "${SYSTEMD_TARGET}"
  fi
  rm -f "${tmp_unit}"
  run_systemctl daemon-reload
}

mac_write_plist() {
  mkdir -p "${HOME}/Library/LaunchAgents"
  cat > "${MAC_PLIST}" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${MAC_LABEL}</string>
  <key>WorkingDirectory</key>
  <string>${REPO_DIR}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${PYTHON_BIN}</string>
    <string>${REPO_DIR}/run.py</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${LOG_FILE}</string>
  <key>StandardErrorPath</key>
  <string>${LOG_FILE}</string>
</dict>
</plist>
EOF
}

OS_NAME="$(uname -s)"

case "${OS_NAME}" in
  Linux)
    if ! command -v systemctl >/dev/null 2>&1; then
      echo "Error: systemctl not found on this Linux host." >&2
      exit 1
    fi
    case "${ACTION}" in
      enable)
        ensure_venv
        rm -f "${DISABLED_MARKER}"
        linux_install_unit
        run_systemctl enable --now "${SERVICE_NAME}"
        echo "TypeCode enabled on startup and running at http://127.0.0.1:8080"
        ;;
      disable)
        touch "${DISABLED_MARKER}"
        run_systemctl disable --now "${SERVICE_NAME}" || true
        echo "TypeCode stopped and disabled from startup."
        ;;
      start)
        run_systemctl start "${SERVICE_NAME}"
        ;;
      stop)
        run_systemctl stop "${SERVICE_NAME}"
        ;;
      restart)
        run_systemctl restart "${SERVICE_NAME}"
        ;;
      status)
        run_systemctl status "${SERVICE_NAME}" --no-pager || true
        ;;
      *)
        usage
        exit 1
        ;;
    esac
    ;;
  Darwin)
    DOMAIN="gui/$(id -u)"
    case "${ACTION}" in
      enable)
        ensure_venv
        rm -f "${DISABLED_MARKER}"
        mac_write_plist
        launchctl bootout "${DOMAIN}/${MAC_LABEL}" >/dev/null 2>&1 || true
        launchctl bootstrap "${DOMAIN}" "${MAC_PLIST}"
        launchctl kickstart -k "${DOMAIN}/${MAC_LABEL}" >/dev/null 2>&1 || true
        echo "TypeCode enabled on login/startup and running at http://127.0.0.1:8080"
        ;;
      disable)
        touch "${DISABLED_MARKER}"
        launchctl bootout "${DOMAIN}/${MAC_LABEL}" >/dev/null 2>&1 || true
        rm -f "${MAC_PLIST}"
        echo "TypeCode stopped and disabled from startup."
        ;;
      start)
        if [[ ! -f "${MAC_PLIST}" ]]; then
          ensure_venv
          mac_write_plist
          launchctl bootstrap "${DOMAIN}" "${MAC_PLIST}"
        fi
        launchctl kickstart -k "${DOMAIN}/${MAC_LABEL}"
        ;;
      stop)
        launchctl bootout "${DOMAIN}/${MAC_LABEL}" >/dev/null 2>&1 || true
        ;;
      restart)
        launchctl kickstart -k "${DOMAIN}/${MAC_LABEL}"
        ;;
      status)
        if launchctl print "${DOMAIN}/${MAC_LABEL}" >/dev/null 2>&1; then
          echo "TypeCode service is loaded (${MAC_LABEL}) -> http://127.0.0.1:8080"
        else
          echo "TypeCode service is not loaded."
        fi
        ;;
      *)
        usage
        exit 1
        ;;
    esac
    ;;
  *)
    echo "Unsupported OS: ${OS_NAME}" >&2
    exit 1
    ;;
esac
