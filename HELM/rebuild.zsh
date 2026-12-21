#!/bin/zsh -f
set -eu
umask 077
cd -P -- "${0:A:h:h}"
source HELM/env.zsh
if pgrep -f "^$PWD/(Prism|HELM)[.]app/Contents/MacOS/Electron " >/dev/null; then
  echo '请先用 ⌘Q 完全退出本目录中的 HELM 或 Prism，再重新构建。' >&2
  exit 1
fi
export RAYON_NUM_THREADS=2 GOMAXPROCS=2
export TMPDIR="${TMPDIR:-$PWD/.simin-local/cache/tmp}"
mkdir -p "$TMPDIR"
pnpm run build
pnpm run build:desktop
if [[ ! -f "$DSH_DESKTOP_PRIMARY_RUNTIME_DIR/runtime.json" ||
      scripts/primary-runtime/lock.json -nt "$DSH_DESKTOP_PRIMARY_RUNTIME_DIR/runtime.json" ||
      apps/desktop/package.json -nt "$DSH_DESKTOP_PRIMARY_RUNTIME_DIR/runtime.json" ]]; then
  pnpm --filter @deepseek-ai/dsh-desktop run prepare:primary-runtime
fi
pnpm exec tsx HELM/prepare-desktop.mjs
