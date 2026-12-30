"""Package the extension's reviewed source only, for Safari packager/Chromium beta."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root=Path(__file__).resolve().parents[1]
out=root/'public'/'game-club-score-capture.zip'
with ZipFile(out,'w',ZIP_DEFLATED) as z:
    for p in sorted((root/'extension').rglob('*')):
        if p.is_file() and not p.name.startswith('.'):
            z.write(p,p.relative_to(root/'extension'))
print(out)
