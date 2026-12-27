"""Assemble the player download from an allowlist. Never walk user assets."""
from hashlib import sha256
from pathlib import Path
import argparse
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
tools = ('public_server online_bridge saved_accounts local_rooms udp_bridge assets browser directory_favorites draw_capture effect_cache map_previews '
         'menu_input oman_control sweep_control core_scene play_failure trace worker_sampler').split()
files = [Path('play.sh'), Path('play.bat'), Path('play-bf2hub.bat'), Path('README.md'), Path('LICENSE'), Path('docs/lan.md')]
files.extend(Path('tools', name+'.mjs') for name in tools)
files.extend(path.relative_to(root) for path in sorted((root/"tools/vendor/ws").rglob("*")) if path.is_file())
# Keep the shared RTC transport used by worker.mjs. Directory clients and
# the development pairing UI have no place in the offline player.
website = {'online_menu.mjs', 'online_rooms.mjs', 'rtc_menu.mjs', 'rtc_room.mjs'}
files.extend(sorted(path.relative_to(root) for path in root.glob('web/*.mjs') if path.name not in website))
for pattern in ('web/gpu/*.js', 'licenses/*.txt'):
    files.extend(sorted(path.relative_to(root) for path in root.glob(pattern)))
files.extend(Path('build/web', name) for name in
             ('bf2fx.wasm', 'codec.wasm', 'vertex.wasm'))

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output', type=Path, default=root/'build/ReBF2-wasm.zip')
out = parser.parse_args().output
sums = []
with ZipFile(out, 'w') as archive:
    assets = ZipInfo('bf2/')
    assets.create_system = 3
    assets.external_attr = (0o40755 << 16) | 0x10
    archive.writestr(assets, b'')
    for name in files:
        path = root/name
        if not path.is_file() or path.is_symlink() or not path.stat().st_size:
            raise ValueError(name)
        info = ZipInfo(name.as_posix())
        info.create_system = 3
        info.external_attr = (0o100755 if name.name == 'play.sh' else 0o100644) << 16
        info.compress_type = ZIP_DEFLATED
        digest = sha256()
        with path.open('rb') as src, archive.open(info, 'w') as dest:
            while chunk := src.read(1024*1024):
                if name.suffix == '.bat':
                    chunk = chunk.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
                dest.write(chunk)
                if name.suffix == '.wasm':
                    digest.update(chunk)
        if name.suffix == '.wasm':
            sums.append(f'{digest.hexdigest()}  {name.name}\n')
    archive.writestr('build/web/SHA256SUMS', ''.join(sums))
print(out.name, out.stat().st_size)
