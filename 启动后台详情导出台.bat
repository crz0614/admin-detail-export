@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title 后台详情导出台

echo ========================================
echo   后台详情导出台  Admin Detail Export
echo ========================================
echo.
echo 使用说明：
echo   1. 本工具只读取你自己账号有权查看的数据，不会绕过登录或验证码。
echo   2. 请先安装 Node.js 18 或更高版本：https://nodejs.org/
echo   3. 首次运行如缺少依赖，会执行 npm install，只下载程序库，不上传你的数据。
echo   4. 将启动带调试端口的 Chrome 或 Edge，并使用独立配置目录。
echo   5. 请在该窗口用你自己的账号登录后台，打开列表页。
echo   6. 回到本窗口按提示，在浏览器里点一次「详情」作为示范。
echo   7. 导出结果只保存在本机。请勿点击删除、授权、保存等会改数据的按钮。
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js。请先安装后再双击本文件。
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo 正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo 依赖安装失败。
    pause
    exit /b 1
  )
)

node "bin\ade.js" wizard
echo.
pause
