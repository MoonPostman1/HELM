#!/bin/zsh -f
# Double-click to run the installed Feishu CLI's own user sign-in flow.
set -u
cd -P -- "${0:A:h}/../.." || exit 1
export LARKSUITE_CLI_CONFIG_DIR="$PWD/.simin-local/data/feishu"
if [[ ! -s "$LARKSUITE_CLI_CONFIG_DIR/config.json" ]]; then
  print '此目录缺少 HELM 专用的飞书配置。请先恢复配置或在该目录初始化飞书应用。'
  exit 1
fi
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
if ! command -v lark-cli >/dev/null; then
  print '未找到飞书 CLI。请先安装并配置飞书 CLI，再重新打开此文件。'
  exit 1
fi
print '本次为 HELM 专用应用申请日历、日程、妙记列表、摘要及待办的读取权限。飞书可能按业务提供更广的权限，请仔细核对授权页。'
print '请在飞书授权页面确认账号与权限。可按 Ctrl+C 取消。'
if lark-cli auth login --scope 'calendar:calendar:read calendar:calendar.event:read minutes:minutes.search:read minutes:minutes.basic:read minutes:minutes.artifacts:read'; then
  print '授权流程完成。请回到 HELM 的「整理会议」页，点击「检查授权」，再读取日历或妙记。'
else
  print '未完成授权。如提示权限受限，请联系飞书应用管理员开通上述只读权限。也可以粘贴会议记录。'
  exit 1
fi
