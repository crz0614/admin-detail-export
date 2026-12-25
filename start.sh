#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "后台详情导出台 / Admin Detail Export"
echo "只导出你自己账号有权查看的数据。工具不会绕过登录或验证码。"
echo "Only export data your own account is allowed to view."
echo

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18+ is required: https://nodejs.org/"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Installing local dependencies..."
  npm install
fi

node bin/ade.js wizard
