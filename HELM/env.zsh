# Source this file from zsh to use the repository's local tooling and data.
prism_checkout="${${(%):-%x}:A:h:h}"
export PATH="$prism_checkout/.simin-local/tools/node_modules/.bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
export SIMIN_PROJECT_ROOT="$prism_checkout/projects"
export SIMIN_DATA_DIR="$prism_checkout/.simin-local/data"
export SIMIN_FEISHU_CONFIG_DIR="$SIMIN_DATA_DIR/feishu"
export SIMIN_MEMORY_DIR="$SIMIN_DATA_DIR/memory"
export DSH_HOME="$SIMIN_DATA_DIR/home"
export DSH_DESKTOP_USER_DATA_DIR="$SIMIN_DATA_DIR/electron-user-data"
export DSH_DESKTOP_PRIMARY_RUNTIME_DIR="$prism_checkout/apps/desktop/.desktop-build/targets/mac-arm64/runtime/primary-runtime"
export DSH_DESKTOP_OPEN_DEVTOOLS=0
export PNPM_HOME="$prism_checkout/.simin-local/pnpm"
export npm_config_cache="$prism_checkout/.simin-local/cache/npm"
export electron_config_cache="$prism_checkout/.simin-local/cache/electron"
export pnpm_config_cache_dir="$prism_checkout/.simin-local/cache/pnpm"
export pnpm_config_store_dir="$prism_checkout/.pnpm-store"
export pnpm_config_package_import_method=hardlink
export pnpm_config_fetch_timeout=900000 pnpm_config_network_concurrency=6
unset prism_checkout
