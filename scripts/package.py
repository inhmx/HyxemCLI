"""Bundle the locked dependency trees, never a user's agent profile."""
import sys
import zipfile
from pathlib import Path

node = Path(sys.argv[1]).resolve()
if not node.with_name('LICENSE').is_file():
    raise SystemExit('Use the official Node.js distribution containing LICENSE.')
with zipfile.ZipFile('build/release.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=2) as z:
    def add(src, dst):
        if src.is_symlink() or src.name in ('.env', '.npmrc', 'auth.json', 'settings.json', 'models.json'):
            raise ValueError(f'Unexpected file {src}')
        z.write(src, dst)
    def tree(folder, prefix, exclude=None):
        root = Path(folder)
        if not root.is_dir():
            raise ValueError(folder)
        for f in sorted(root.rglob('*')):
            if exclude and f.is_relative_to(Path(exclude)):
                continue
            if '.cache' in f.parts or '.bin' in f.parts or not f.is_file():
                continue
            add(f, prefix + '/' + f.relative_to(root).as_posix())
    tree('node_modules', 'node_modules', 'node_modules/@earendil-works/pi-coding-agent')
    tree('addons/node_modules', 'addons/node_modules')
    tree('build/cli', 'node_modules/@earendil-works/hyxemcli-coding-agent')
    tree('build/defaults', 'defaults')
    for file in ('package.json', 'package-lock.json'):
        add(Path('addons', file), 'addons/'+file)
    add(node, 'node.exe')
    add(node.with_name('LICENSE'), 'NODE-LICENSE')
    add(Path('windows/setup.cjs'), 'setup.cjs')
    add(Path('build/HyxemF11.exe'), 'HyxemF11.exe')
    if len(z.namelist()) != len(set(x.lower() for x in z.namelist())):
        raise ValueError('Duplicate archive entry')
    print(len(z.namelist()), 'entries')
