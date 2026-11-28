"""Regenerate the versioned static-asset list after changing docs/."""
import hashlib, json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'docs'
files=sorted(p for p in root.rglob('*') if p.is_file() and not any(part.startswith("qa-") for part in p.relative_to(root).parts) and p.name not in {'sw.js','.nojekyll'})
digest=hashlib.sha256(b''.join(p.read_bytes() for p in files)).hexdigest()[:12]
template="""const prefix='RecipeLab-'+self.registration.scope+'-',cache=prefix+VERSION,assets=ASSETS;
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(assets.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cache)await caches.delete(k);await clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='activate')self.skipWaiting()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith((async()=>{const c=await caches.open(cache);return await c.match(e.request.mode==='navigate'&&new URL(e.request.url).pathname===new URL(self.registration.scope).pathname?'./index.html':e.request)||fetch(e.request)})())});
"""
(root/'sw.js').write_text(template.replace('VERSION',json.dumps(digest)).replace('ASSETS',json.dumps(['./'+str(p.relative_to(root)) for p in files])))
