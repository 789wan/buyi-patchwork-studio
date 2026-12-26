@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "BUYI_NODE="
for /f "delims=" %%N in ('where node 2^>nul') do if not defined BUYI_NODE set "BUYI_NODE=%%N"
if defined BUYI_NODE goto runtime_found
if exist "%ProgramFiles%\nodejs\node.exe" set "BUYI_NODE=%ProgramFiles%\nodejs\node.exe"
if defined BUYI_NODE goto runtime_found
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "BUYI_NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if defined BUYI_NODE goto runtime_found
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "BUYI_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
:runtime_found
if not defined BUYI_NODE (
  echo 未找到可用的 Node.js，请让 IT 安装项目要求的 Node.js 后再打开。
  pause
  exit /b 1
)
if not exist "node_modules\vite\package.json" (
  echo 项目依赖不完整，请使用包含 node_modules 的完整项目文件夹，或让 IT 安装项目依赖。
  pause
  exit /b 1
)
if /i "%~1"=="--check" goto check_runtime
"%BUYI_NODE%" "scripts\resource-manager\server.mjs" --open
if errorlevel 1 (
  echo 工具未正常完成。请保留以上提示，原应用可从自动备份恢复。
  pause
)
exit /b
:check_runtime
"%BUYI_NODE%" --version
if errorlevel 1 exit /b 1
"%BUYI_NODE%" --check "scripts\resource-manager\server.mjs"
exit /b
