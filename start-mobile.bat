@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "PORT=8765"
if not "%~1"=="" set "PORT=%~1"

set "PY_EXE="
set "PY_ARGS="

if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" (
  set "PY_EXE=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
)
if not defined PY_EXE (
  where py >nul 2>nul
  if not errorlevel 1 (
    set "PY_EXE=py"
    set "PY_ARGS=-3"
  )
)
if not defined PY_EXE (
  where python >nul 2>nul
  if not errorlevel 1 set "PY_EXE=python"
)

if not defined PY_EXE (
  echo 没有找到 Python。请参考 README 中的「部署到网上」方式使用。
  pause
  exit /b 1
)

set "IP="
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /c:"IPv4"') do (
  if not defined IP set "IP=%%A"
)
if defined IP set "IP=%IP: =%"

if not defined IP (
  echo 没有找到局域网 IP。请确认电脑已连接 Wi-Fi 或网线。
  pause
  exit /b 1
)

echo.
echo 小满账本 · 手机访问
echo ------------------------------------------------------------
echo 请让手机和电脑连接同一个 Wi-Fi，然后在手机浏览器打开：
echo.
echo    http://%IP%:%PORT%/
echo.
echo 保持这个窗口开着；按 Ctrl+C 可停止服务。
echo 如果手机打不开，请允许 Python 通过 Windows 防火墙的专用网络。
echo ------------------------------------------------------------
echo.

"%PY_EXE%" %PY_ARGS% -m http.server %PORT% --bind 0.0.0.0
pause
