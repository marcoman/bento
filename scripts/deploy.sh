#!/usr/bin/env bash
# Copy the built app and a private Node runtime to /opt/bento, then restart.
# Leaves /opt/bento/data, /opt/bento/logs, and bento.env alone.
# The service user cannot execute a Node binary that lives under another user's home.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/bento-common.sh
source "${SCRIPT_DIR}/lib/bento-common.sh"

bento_require_root

REPO="$(bento_repo_root)"
OPT_ROOT="$(bento_opt_root)"
APP_ROOT="${OPT_ROOT}/app"
ENV_FILE="${OPT_ROOT}/bento.env"
START_BIN="${OPT_ROOT}/bin/bento"
NODE_BIN="$(bento_node_bin)"

if [[ ! -f "${REPO}/dist/index.html" ]]; then
  echo "error: ${REPO}/dist/index.html is missing. Run scripts/build.sh first." >&2
  exit 1
fi
if [[ ! -d "${APP_ROOT}" || ! -f "${ENV_FILE}" ]]; then
  echo "error: ${OPT_ROOT} is not installed. Run sudo scripts/install-service.sh first." >&2
  exit 1
fi

echo "=== bento deploy (${REPO} → ${APP_ROOT}) ==="

if systemctl cat bento.service >/dev/null 2>&1; then
  systemctl stop bento.service || true
fi

rm -rf "${APP_ROOT}"
mkdir -p "${APP_ROOT}/src/ui" "${APP_ROOT}/src/chat" "${OPT_ROOT}/bin"

NODE_ROOT="${OPT_ROOT}/node"
NODE_REAL="$(readlink -f "${NODE_BIN}")"
rm -rf "${NODE_ROOT}"
if NODE_PREFIX="$(bento_node_prefix "${NODE_BIN}")"; then
  echo "--- copy Node runtime from ${NODE_PREFIX} ---"
  mkdir -p "${NODE_ROOT}"
  cp -a "${NODE_PREFIX}/." "${NODE_ROOT}/"
else
  echo "--- copy Node binary ${NODE_REAL} ---"
  mkdir -p "${NODE_ROOT}/bin"
  cp -a "${NODE_REAL}" "${NODE_ROOT}/bin/node"
fi
SERVICE_NODE="${NODE_ROOT}/bin/node"
if [[ ! -x "${SERVICE_NODE}" ]]; then
  echo "error: copied Node is not executable at ${SERVICE_NODE}" >&2
  exit 1
fi

cp -a "${REPO}/dist" "${APP_ROOT}/dist"
cp -a "${REPO}/server" "${APP_ROOT}/server"
cp -a "${REPO}/src/ui/panels.ts" "${APP_ROOT}/src/ui/panels.ts"
cp -a "${REPO}/src/chat/bedrockCatalog.ts" "${APP_ROOT}/src/chat/bedrockCatalog.ts"
cp -a "${REPO}/src/chat/anthropicCatalog.ts" "${APP_ROOT}/src/chat/anthropicCatalog.ts"
cp -a "${REPO}/package.json" "${APP_ROOT}/package.json"
cp -a "${REPO}/package-lock.json" "${APP_ROOT}/package-lock.json"

(
  cd "${APP_ROOT}"
  PATH="$(dirname "${NODE_BIN}"):${PATH}" npm ci --omit=dev
)

TSX_CLI="${APP_ROOT}/node_modules/tsx/dist/cli.mjs"
if [[ ! -f "${TSX_CLI}" ]]; then
  echo "error: tsx is missing after npm ci" >&2
  exit 1
fi

cat >"${START_BIN}" <<EOF
#!/usr/bin/env bash
set -euo pipefail
cd "${APP_ROOT}"
exec "${SERVICE_NODE}" "${TSX_CLI}" server/main.ts
EOF
chmod 755 "${START_BIN}"

chown -R bento:bento "${OPT_ROOT}"
chmod 755 "${START_BIN}"
chmod 600 "${ENV_FILE}"
chmod 750 "${OPT_ROOT}/data" "${OPT_ROOT}/logs"

systemctl restart bento.service

# First boot uses BENTO_ADMIN_PASSWORD. Drop it so a later restart does not reset marco.
if grep -q '^BENTO_ADMIN_PASSWORD=' "${ENV_FILE}"; then
  healthy=0
  for _ in $(seq 1 40); do
    if curl -fsS -m 2 "http://127.0.0.1:$(awk -F= '/^BENTO_PORT=/{print $2}' "${ENV_FILE}")/api/health" | grep -q '"ok":true'; then
      healthy=1
      break
    fi
    sleep 0.25
  done
  if [[ "${healthy}" -eq 1 ]]; then
    sed -i '/^BENTO_ADMIN_PASSWORD=/d' "${ENV_FILE}"
    echo "Removed BENTO_ADMIN_PASSWORD from ${ENV_FILE} after the first healthy start."
  else
    echo "warning: service did not become healthy. Left BENTO_ADMIN_PASSWORD in place." >&2
    systemctl --no-pager --full status bento.service || true
    exit 1
  fi
fi

echo "=== deploy complete ==="
systemctl --no-pager --full status bento.service || true
