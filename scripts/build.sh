#!/usr/bin/env bash
# Install dependencies and build the UI. Does not touch /opt/bento.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/bento-common.sh
source "${SCRIPT_DIR}/lib/bento-common.sh"

REPO="$(bento_repo_root)"
cd "${REPO}"

NODE_BIN="$(bento_node_bin)"
echo "Using node: ${NODE_BIN} ($("${NODE_BIN}" -v))"

npm ci
npm run build

echo "Build complete: ${REPO}/dist"
