# Source this file from zsh to use the repository's local tooling and data.
helm_checkout="${${(%):-%x}:A:h:h}"
export PATH="$helm_checkout/.helm-local/tools/node_modules/.bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
export HELM_PROJECT_ROOT="$helm_checkout/projects"
export HELM_DATA_DIR="$helm_checkout/.helm-local/data"
export HELM_FEISHU_CONFIG_DIR="$HELM_DATA_DIR/feishu"
export HELM_MEMORY_DIR="$HELM_DATA_DIR/memory"
export DSH_HOME="$HELM_DATA_DIR/home"
export DSH_DESKTOP_USER_DATA_DIR="$HELM_DATA_DIR/electron-user-data"
export DSH_DESKTOP_PRIMARY_RUNTIME_DIR="$helm_checkout/apps/desktop/.desktop-build/targets/mac-arm64/runtime/primary-runtime"
export DSH_DESKTOP_OPEN_DEVTOOLS=0
export PNPM_HOME="$helm_checkout/.helm-local/pnpm"
export npm_config_cache="$helm_checkout/.helm-local/cache/npm"
export electron_config_cache="$helm_checkout/.helm-local/cache/electron"
export pnpm_config_cache_dir="$helm_checkout/.helm-local/cache/pnpm"
export pnpm_config_store_dir="$helm_checkout/.pnpm-store"
export pnpm_config_package_import_method=hardlink
export pnpm_config_fetch_timeout=900000 pnpm_config_network_concurrency=6
unset helm_checkout
