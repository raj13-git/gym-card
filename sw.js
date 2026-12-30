// Opens from the phone first, so it works with no signal. A new version is fetched behind the scenes and shows on the next open.
const C='gym-card-v2',FILES=['./','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('gym-card-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const key=e.request.mode==='navigate'?'./':e.request;
 e.respondWith((async()=>{const c=await caches.open(C),old=await c.match(key,{ignoreSearch:true});
  const net=fetch(e.request.mode==='navigate'?'./':e.request,{cache:'no-cache'}).then(r=>{if(r.ok)e.waitUntil(c.put(key,r.clone()));return r});
  if(old){e.waitUntil(net.catch(()=>{}));return old}return net})())});
