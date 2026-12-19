# Shared helpers for bento build and deploy scripts.
# shellcheck shell=bash

bento_repo_root() {
  local here
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  printf '%s\n' "$here"
}

bento_opt_root() {
  printf '%s\n' "${BENTO_OPT_ROOT:-/opt/bento}"
}

bento_require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "error: run this script with sudo" >&2
    exit 1
  fi
}

# Print an absolute node binary that reports major version 22 or newer.
bento_node_bin() {
  local candidate="${BENTO_NODE:-}"
  if [[ -z "${candidate}" ]]; then
    candidate="$(command -v node || true)"
  fi
  if [[ -z "${candidate}" || ! -x "${candidate}" ]]; then
    echo "error: node not found. Install Node 22, or set BENTO_NODE to that binary." >&2
    return 1
  fi
  local major
  major="$("${candidate}" -p 'process.versions.node.split(".")[0]')"
  if [[ "${major}" -lt 22 ]]; then
    echo "error: ${candidate} is Node ${major}. bento needs Node 22 or newer." >&2
    return 1
  fi
  printf '%s\n' "${candidate}"
}

# Install prefix for a Node binary, when that prefix is a private Node tree.
# A distro Node under /usr is not a private tree: its prefix is /usr.
bento_node_prefix() {
  local node_bin="$1"
  local resolved prefix
  resolved="$(readlink -f "${node_bin}")"
  prefix="$(cd "$(dirname "${resolved}")/.." && pwd)"
  if [[ -x "${prefix}/bin/node" && ( -d "${prefix}/include/node" || -d "${prefix}/lib/node_modules" ) ]]; then
    printf '%s\n' "${prefix}"
    return 0
  fi
  return 1
}
