@echo off
setlocal

set "SCRIPT_DIR=%~dp0"
set "PROXY_SCRIPT=%SCRIPT_DIR%netcatty-ssh-proxy.cjs"
set "APP_EXE="

if defined NETCATTY_CLI_ELECTRON_EXEC_PATH if exist "%NETCATTY_CLI_ELECTRON_EXEC_PATH%" if not exist "%NETCATTY_CLI_ELECTRON_EXEC_PATH%\" set "APP_EXE=%NETCATTY_CLI_ELECTRON_EXEC_PATH%"
if not defined APP_EXE if exist "%SCRIPT_DIR%..\..\..\..\PiTTY.exe" if not exist "%SCRIPT_DIR%..\..\..\..\PiTTY.exe\" set "APP_EXE=%SCRIPT_DIR%..\..\..\..\PiTTY.exe"
if not defined APP_EXE if exist "%SCRIPT_DIR%..\..\..\..\pitty.exe" if not exist "%SCRIPT_DIR%..\..\..\..\pitty.exe\" set "APP_EXE=%SCRIPT_DIR%..\..\..\..\pitty.exe"

if defined APP_EXE (
  set "ELECTRON_RUN_AS_NODE=1"
  "%APP_EXE%" "%PROXY_SCRIPT%" %*
  goto :runtime_exit
)

where node >nul 2>nul
if not errorlevel 1 (
  node "%PROXY_SCRIPT%" %*
  goto :runtime_exit
)

echo Failed to locate the bundled PiTTY runtime for netcatty-ssh-proxy. 1>&2
exit /b 1

:runtime_exit
exit /b %ERRORLEVEL%
