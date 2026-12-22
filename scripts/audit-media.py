"""Decode the deployed binary payloads, without making network requests."""
import base64, json, io, subprocess, tempfile, collections
from pathlib import Path
from PIL import Image
from imageio_ffmpeg import get_ffmpeg_exe

counts = collections.Counter()
failed = []
ffmpeg = get_ffmpeg_exe()
def check(site, name, files, size=None):
    try:
        encoded = b''.join((Path(site)/'assets'/file).read_bytes() for file in files)
        raw = base64.b64decode(b''.join(encoded.split()), validate=True)
        if size is not None and len(raw) != size:
            raise ValueError(f'{len(raw)} vs manifest {size}')
        if name.endswith('.mp4'):
            with tempfile.NamedTemporaryFile(suffix='.mp4') as f:
                f.write(raw)
                f.flush()
                subprocess.run([ffmpeg,'-nostdin','-loglevel','error','-xerror','-threads','2','-i',f.name,
                                '-map','0:v:0','-map','0:a?', '-f','null','-'],check=True,timeout=60)
            kind = 'videos'
        else:
            with Image.open(io.BytesIO(raw)) as img:
                img.load()
            kind = 'images'
        counts[site+' '+kind] += 1
    except Exception as err:
        failed.append(name)
        print('Failed',site,name,str(err)[:160],flush=True)

manifest = json.loads(Path('yingxiang/assets-manifest.json').read_text())
for name,item in manifest.items():
    if name.lower().endswith(('.jpg','.jpeg','.webp','.png','.mp4')):
        check('yingxiang',name,item['files'],item['size'])
data = json.loads(Path('kangfu/index.html').read_text().split('var DATA=',1)[1].splitlines()[0].rstrip(';'))
for path in sorted({m[k] for m in data['MEDIA'].values() for k in ('src','poster') if m.get(k)}):
    check('kangfu',path,[path+'.b64.txt'])
print('Decoded',dict(counts),'failed',len(failed))
if failed:
    raise SystemExit(1)
