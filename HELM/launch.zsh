#!/bin/zsh -f
set -eu
umask 077
cd -P -- "${0:a:h}/../../.."
source HELM/env.zsh
unset ELECTRON_RUN_AS_NODE DSH_DESKTOP_HOST_INSPECT_PORT
mkdir -p "$SIMIN_PROJECT_ROOT" "$DSH_HOME" "$DSH_DESKTOP_USER_DATA_DIR" "$SIMIN_MEMORY_DIR"
electron="${0:a:h}/Electron"
cd apps/desktop
exec "$electron" "--user-data-dir=$DSH_DESKTOP_USER_DATA_DIR" "$PWD" "$@"
