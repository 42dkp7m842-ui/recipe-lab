"""Prepare an isolated, disposable static acceptance site outside the release."""
from pathlib import Path
import shutil, sys, uuid
root=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=False)
for name in ['fixture','restore']:
    target=dest/name;shutil.copytree(root/'docs',target,ignore=shutil.ignore_patterns('qa-*'))
    p=target/'db.mjs';p.write_text(p.read_text().replace('RecipeLab.Local','RecipeLab.Test.'+uuid.uuid4().hex))
    sw=target/'sw.js';sw.write_text(sw.read_text().replace('||fetch(e.request)',"||Promise.reject(Error('Offline test: cache miss'))"))
    (target/'next-sw.js').write_text(sw.read_text().replace('cache=prefix+', 'cache=prefix+"next-"+'))
for name in ['acceptance.html','suite.mjs']:shutil.copy(root/'tests'/name,dest/name)
