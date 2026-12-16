// No account data or maintenance pages are cached. A restored game can take over immediately.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.mode!=='navigate' || !e.request.url.startsWith(self.registration.scope))return;
 e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>new Response(
  '<!doctype html><html lang="zh-CN"><meta name="viewport" content="width=device-width,initial-scale=1"><title>STRIKE ERA</title><body style="margin:16vh auto;padding:5vw;max-width:28em;background:#181d19;color:#f6efe6;font:18px system-ui"><b>STRIKE ERA</b><h1>连接已断开</h1><p>无法查询维护状态。请恢复网络后从电脑重新打开维护工具。</p><a style="color:#ffb95f" href="./">重新连接</a></body></html>',
  {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
