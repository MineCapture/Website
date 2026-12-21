// Do not cache vote forms, API responses, ballots or admin credentials.
// Navigation is always network-first; the offline screen never accepts a vote.
const CACHE='clubhouse-offline-v12';
const OFFLINE=new URL('offline.html',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.add(OFFLINE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('clubhouse-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate'&&new URL(event.request.url).origin===self.location.origin&&event.request.url.startsWith(self.registration.scope)){
  event.respondWith(fetch(event.request,{cache:"no-store"}).catch(()=>caches.match(OFFLINE)));
 }
});
