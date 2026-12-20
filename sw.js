// Med OS: cache the public application document only. Private data never goes here.
'use strict';
const root=new URL(self.registration.scope);
const shell=new URL('index.html',root).href;
const bucket='medicine-public-shell-v1';
const marker='<meta name="medos-offline" content="1">';
async function save(response){
 if(!response.ok||response.redirected||!response.headers.get('Content-Type')?.includes('text/html'))return false;
 const html=await response.text();
 if(!html.includes(marker)||!html.includes('id="suite-original-app"')||!html.includes('window.SuiteDeviceConfig=')||!html.trimEnd().endsWith('</html>'))return false;
 const cache=await caches.open(bucket);
 await cache.put(shell,new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
 return true
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const res=await fetch(shell,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!await save(res))throw Error('Med OS shell unavailable');
  await self.skipWaiting()
 })())
});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==root.origin||
    (url.pathname!==root.pathname&&url.pathname!==root.pathname+'index.html'))return;
 // Always try the current release. A stalled hospital network must not block launch.
 const stored=caches.open(bucket).then(c=>c.match(shell)).catch(()=>null);
 const net=fetch(req,{cache:'no-store'}).catch(()=>null);
 const update=net.then(async res=>{
  if(!res?.ok||res.redirected)return;
  if([...url.searchParams.keys()].some(k=>!['v','release'].includes(k)))return;
  await save(res.clone())
 }).catch(()=>{});
 event.waitUntil(update);
 event.respondWith((async()=>{
  const cached=await stored;
  const live=cached?await Promise.race([net,new Promise(resolve=>setTimeout(()=>resolve(null),2300))]):await net;
  if(live?.ok&&!live.redirected&&live.headers.get('Content-Type')?.includes('text/html'))return live;
  return cached||live||Response.error()
 })())
});
