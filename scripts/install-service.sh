#!/usr/bin/env bash
# One-time Ubuntu install: service user, /opt/bento layout, env file, system unit.
# Does not build the app. Run scripts/build.sh, then sudo scripts/deploy.sh.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/bento-common.sh
source "${SCRIPT_DIR}/lib/bento-common.sh"

bento_require_root

OPT_ROOT="$(bento_opt_root)"
APP_ROOT="${OPT_ROOT}/app"
ENV_FILE="${OPT_ROOT}/bento.env"
UNIT_PATH="/etc/systemd/system/bento.service"
TEMPLATE="${SCRIPT_DIR}/bento.service.in"
START_BIN="${OPT_ROOT}/bin/bento"
NODE_BIN="$(bento_node_bin)"

if [[ ! -f "${TEMPLATE}" ]]; then
  echo "error: missing template ${TEMPLATE}" >&2
  exit 1
fi

if ! id -u bento >/dev/null 2>&1; then
  useradd --system --home-dir "${OPT_ROOT}" --shell /usr/sbin/nologin bento
  echo "Created system user bento"
fi

mkdir -p "${OPT_ROOT}/bin" "${APP_ROOT}" "${OPT_ROOT}/data" "${OPT_ROOT}/logs"

if [[ ! -f "${ENV_FILE}" ]]; then
  password="$("${NODE_BIN}" -e 'console.log(require("crypto").randomBytes(18).toString("base64url"))')"
  umask 077
  {
    echo "# bento runtime. Mode 600. Do not commit."
    echo "BENTO_PORT=8788"
    echo "BENTO_HOST=0.0.0.0"
    echo "BENTO_DATA_DIR=${OPT_ROOT}/data"
    echo "BENTO_LOG_DIR=${OPT_ROOT}/logs"
    echo "# Removed after the first successful start so a restart does not reset the password."
    printf 'BENTO_ADMIN_PASSWORD=%s\n' "${password}"
    echo "# ANTHROPIC_API_KEY="
    echo "# AWS_ACCESS_KEY_ID="
    echo "# AWS_SECRET_ACCESS_KEY="
    echo "# AWS_SESSION_TOKEN="
    echo "# AWS_REGION=us-east-1"
  } >"${ENV_FILE}"
  chmod 600 "${ENV_FILE}"
  echo "Wrote ${ENV_FILE}"
  echo "Admin user marco. Read the password from that file, then sign in."
else
  echo "Kept existing ${ENV_FILE}"
fi

sed \
  -e "s|@APP_ROOT@|${APP_ROOT}|g" \
  -e "s|@ENV_FILE@|${ENV_FILE}|g" \
  -e "s|@START_BIN@|${START_BIN}|g" \
  "${TEMPLATE}" >"${UNIT_PATH}"

chown -R bento:bento "${OPT_ROOT}"
chmod 755 "${OPT_ROOT}" "${OPT_ROOT}/bin" "${APP_ROOT}"
chmod 750 "${OPT_ROOT}/data" "${OPT_ROOT}/logs"
chmod 600 "${ENV_FILE}"

systemctl daemon-reload
systemctl enable bento.service

echo "Installed ${UNIT_PATH}"
echo "Node for the next deploy: ${NODE_BIN}"
echo "Next: sudo BENTO_NODE=${NODE_BIN} ${SCRIPT_DIR}/deploy.sh"
echo "Then open http://<host>:8788/"
