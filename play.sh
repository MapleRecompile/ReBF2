#!/bin/sh
set -eu
cd "$(dirname "$0")"
web=${BF2_WEB_ROOT:-build/web}
for file in "$web/bf2fx.wasm" "$web/codec.wasm" "$web/vertex.wasm"; do
    if [ ! -s "$file" ]; then
        echo "Missing $file. Extract the complete ReBF2-wasm.zip or run ./build.sh wasm." >&2
        exit 1
    fi
done
# Keep the original development default for existing source checkouts.
if [ -z "${BF2_GAME:-}" ]; then
    BF2_GAME="$PWD/bf2"
    if [ ! -d bf2 ] && [ -f build.sh ]; then
        BF2_GAME="$HOME/Downloads/Battlefield 2/Battlefield 2"
    fi
fi
export BF2_GAME
if [ ! -f "$BF2_GAME/mods/bf2/Shaders_client.zip" ]; then
    echo "Copy your Battlefield 2 1.50 assets into $BF2_GAME so mods/bf2/Shaders_client.zip is present." >&2
    exit 1
fi
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 22 ? 1 : 0)'; then
    echo 'Install Node.js 22 or newer.' >&2
    exit 1
fi
if [ -z "${CHROME:-}" ]; then
    for app in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" google-chrome google-chrome-stable chromium chromium-browser; do
        if command -v "$app" >/dev/null; then CHROME=$app; break; fi
    done
fi
if [ -z "${CHROME:-}" ] || ! command -v "$CHROME" >/dev/null; then
    echo 'Install Chrome with WebGPU support or set CHROME to its executable.' >&2
    exit 1
fi
export CHROME
export BF2_D3DX=1
export BF2_EFFECT_CACHE="${BF2_EFFECT_CACHE:-1}"
export BF2_WASM_MODE="${BF2_WASM_MODE:-eager}"
if [ "${1:-}" = --spawn-test ]; then
    exec node tools/browser.mjs --spawn-test --offline-audio
fi
if [ "${1:-}" = --online ]; then
    exec node tools/browser.mjs --interactive --account --audio --online
fi
exec node tools/browser.mjs --interactive --account --audio
