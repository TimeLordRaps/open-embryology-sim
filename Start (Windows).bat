@echo off
rem Double-click this file to open open-embryology-sim's offline teaching pack in your
rem web browser. Nothing is installed, Python is not needed, and nothing uses the internet.
cd /d "%~dp0"
rem Opened from inside the ZIP in Explorer, only this file is unpacked (to a temporary folder).
if not exist "%~dp0offline\index.html" goto inzip
if defined SIM_START_DRY_RUN (
  echo Would open: %~dp0offline\index.html
  goto done
)
start "" "%~dp0offline\index.html"
echo The offline teaching pack is opening in your web browser.
echo If it does not, open the "offline" folder and double-click index.html.
echo This window closes by itself in a few seconds.
ping -n 6 127.0.0.1 >nul
goto done
:inzip
echo This file is still inside the ZIP. Close this window, right-click the ZIP, choose Extract All, and start it from the extracted folder.
pause
:done
