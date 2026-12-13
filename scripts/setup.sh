#!/usr/bin/env bash
set -euo pipefail

# First-time TypeCode setup:
# Installs Python dependencies and registers TypeCode to run automatically on startup
# unless explicitly disabled earlier via `./scripts/service.sh disable`.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
DISABLED_MARKER="${REPO_DIR}/storage/.autostart_disabled"

cd "${REPO_DIR}"

if ! command -v uv >/dev/null 2>&1; then
  echo "Installing uv..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="${HOME}/.local/bin:${PATH}"
fi

uv sync

if [[ -f "${DISABLED_MARKER}" ]]; then
  echo "Autostart was previously disabled. Re-enable anytime with: ./scripts/service.sh enable"
else
  "${SCRIPT_DIR}/service.sh" enable
fi
