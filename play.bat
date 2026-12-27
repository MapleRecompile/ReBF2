@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
if not defined BF2_WEB_ROOT set "BF2_WEB_ROOT=build\web"
for %%F in (bf2fx codec vertex) do if not exist "%BF2_WEB_ROOT%\%%F.wasm" (
    echo Missing %%F.wasm. Extract the complete ReBF2-wasm.zip.
    goto failed
)
if not defined BF2_GAME set "BF2_GAME=%CD%\bf2"
if not exist "%BF2_GAME%\mods\bf2\Shaders_client.zip" (
    echo Missing mods\bf2\Shaders_client.zip. Copy the Battlefield 2 1.50 assets into bf2.
    goto failed
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"
if errorlevel 1 (
    echo Install Node.js 22 or newer and reopen this launcher.
    goto failed
)
for %%D in ("%ProgramFiles%" "%ProgramFiles(x86)%" "%LocalAppData%") do (
    if not defined CHROME if exist "%%~D\Google\Chrome\Application\chrome.exe" set "CHROME=%%~D\Google\Chrome\Application\chrome.exe"
)
if not defined CHROME for %%F in (chrome.exe) do set "CHROME=%%~$PATH:F"
if not exist "%CHROME%" (
    echo Install Chrome with WebGPU support or set CHROME to the full path of chrome.exe.
    goto failed
)
set "BF2_D3DX=1"
if not defined BF2_EFFECT_CACHE set "BF2_EFFECT_CACHE=1"
if not defined BF2_WASM_MODE set "BF2_WASM_MODE=eager"
set "BF2_ONLINE_ARG="
if "%~1"=="--online" set "BF2_ONLINE_ARG=--online"
if "%~1"=="--spawn-test" (
    node tools\browser.mjs --spawn-test --offline-audio
) else (
    node tools\browser.mjs --interactive --account --audio %BF2_ONLINE_ARG%
)
if errorlevel 1 goto failed
popd
exit /b 0

:failed
popd
if not defined CI pause
exit /b 1
