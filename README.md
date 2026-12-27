# ReBF2

A static recompilation of Battlefield 2 to WASM.

## License

ReBF2's own code is licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). [Source code](https://github.com/MapleRecompile/ReBF2) is available on GitHub.

Third-party components retain their respective licenses. See the [third-party notices](licenses/) and the [ws license](tools/vendor/ws/LICENSE). The project license does not cover the original Battlefield 2 code, assets or trademarks.

## How to Run

1. Install Node.js 22 or newer and Chrome with WebGPU support.
2. Download ReBF2-wasm.zip from [Releases](https://github.com/MapleRecompile/ReBF2/releases).
3. Copy the following items from your Battlefield 2 1.50 installation into the `bf2/` folder next to `play.sh` and `play.bat`. Keep the original directories and leave resource ZIPs compressed.

```text
play.sh
play.bat
bf2/
├── mods/
│   └── bf2/          (entire folder, including Levels and Settings)
├── python/           (from the installation root)
├── pylib-2.3.4.zip
└── hud_config.txt
```

Keep both `*_client.zip` and `*_server.zip` for singleplayer. No EXE, DLL, separate memory snapshots, or source checkout are required.

On Windows, double-click `play.bat`. On macOS or Linux, run the following command.

```sh
./play.sh
```

For [local multiplayer](docs/lan.md), choose Create Local on one computer and Join Local on another on the same private network. No Internet connection or manual pairing is required.

For Join Internet, choose a server from bflist.io. The launcher connects directly over UDP and the selected server sees your public IP. Press F8 to return to the list. Currently ONLY support room without anti-cheat.

To log in to a BF2Hub account and use the original server browser, start with `play-bf2hub.bat` on Windows or `./play.sh --online`. See [BF2Hub login](docs/lan.md#bf2hub-login-in-the-download-edition).

If the game stops, copy the `BF2 stopped` and `BF2 diagnostics` lines from the launcher terminal before restarting. Include the release tag, map and last action in your issue. Diagnostics show the last guest block, step count, thread ID, recent host calls and, for WebAssembly traps, available Wasm stack frames. The last guest block may differ from the location of the trap. Review the message for personal information before sharing it.

## How to Build

The [C/C++ source snapshot](generated/client/src/) is included. Building requires Python 3.9+ and the Emscripten SDK (tested with 7.0.5). No game installation, EXE, DLL, or runtime memory images are required to compile.

```sh
git clone https://github.com/MapleRecompile/ReBF2.git
cd ReBF2
source /path/to/emsdk/emsdk_env.sh
./build.sh wasm
```

To build the player ZIP, run `python3 tools/package_web.py` after compilation.

The build writes `bf2fx.wasm`, `codec.wasm`, and `vertex.wasm` to `build/web/`. To limit parallel compilation, run `JOBS=2 ./build.sh wasm`.

## Using RecompCore

From this repository, point the offline installer at a sibling checkout of
[RecompCore](https://github.com/MapleRecompile/RecompCore) containing the commit in
[tools/recompcore.rev](tools/recompcore.rev). Use Python 3.11+ with the Core tools.

```sh
python3 ../RecompCore/tools/install.py .
python3 tools/check_core.py
./build.sh wasm
```

The installer checks out the pinned commit under the ignored
`third_party/RecompCore` directory. The loader checks its revision and clean
working tree. An exported source snapshot can still build without this directory.
The build checks CPU headers, and maintainer scripts use the shared Python modules.
The browser loads the bundled JS files directly and needs no Core checkout.

For local development, use `RECOMP_CORE_ROOT="$(cd ../RecompCore && pwd)" ./build.sh wasm`.
This overrides the Python checkout for that command. It does not change the bundled
browser code. To refresh the marked JS blocks after editing Core, run
`RECOMP_CORE_ROOT="$(cd ../RecompCore && pwd)" python3 tools/check_core.py --write`
and review the diff. For an upgrade, commit Core first, update the pin with
`git -C ../RecompCore rev-parse HEAD > tools/recompcore.rev`, reinstall, sync JS,
test and commit the pin with the reviewed consumer changes. Publish the referenced
Core commit before publishing a new consumer pin.

## Project Structure

| Path | Purpose |
| --- | --- |
| [generated/client/src/](generated/client/src/) | Recompiled C/C++ sources, initialization tables, dependencies, and checksums |
| [runtime/](runtime/) | Execution engine and native helpers compiled to WASM |
| [web/](web/) | Browser runtime for rendering, input, audio, and networking |
| [profiles/](profiles/) | Version-specific address mappings for Battlefield 2 1.50 |
| [tools/](tools/) | Source generation, build scripts, and local server |
| [tests/](tests/) | Regression and reproducibility checks |
| [docs/](docs/) | Development notes and project plans |
| [reports/](reports/) | Test results and performance measurements |
| [.github/workflows/](.github/workflows/) | Automated WASM builds and artifact verification |

See the [development notes](docs/development.md) for the recompilation process, tests, and profiling commands.
