(function sw32(revision,expected){
  const scope=new URL(self.registration.scope)
  const home=new URL('index.html',scope)
  const cacheName='strike:home32:'+scope.pathname
  let save
  // Do not cache partial documents, errors, redirects or unverified shells.
  // A newer release is always allowed to come through the network first.
  async function remember(copy){
    if(copy.status!==200||copy.redirected||!copy.headers.get('content-type')?.includes('text/html'))return
    const body=await copy.arrayBuffer()
    if(body.byteLength>1300000)return
    const sum=await self.crypto.subtle.digest('SHA-256',body)
    if(Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('')!==expected)return
    const store=await caches.open(cacheName)
    const head=new Headers(copy.headers)
    for(const k of ['content-encoding','content-length','content-range','set-cookie','vary'])head.delete(k)
    head.set('X-Game-Version',revision)
    await store.put(home.href,new Response(body,{headers:head}))
  }
  async function install(){
    if(!save)save=(async()=>{
      if((await (await caches.open(cacheName)).match(home.href))?.headers.get('X-Game-Version')===revision)return
      await remember(await fetch(scope.href,{cache:'reload',credentials:'omit',redirect:'error'}))
    })().catch(()=>{}).finally(()=>{save=null})
    return save
  }
  self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
  self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),install()])))
  self.addEventListener('message',e=>{if(e.data?.op==='store-home32')e.waitUntil(install())})
  self.addEventListener('fetch',e=>{
    const r=e.request
    if(r.method!=='GET'||r.mode!=='navigate'||r.headers.has('Range'))return
    const url=new URL(r.url)
    if(url.origin!==scope.origin||![scope.pathname,home.pathname].includes(url.pathname))return
    let write
    const fallback=async err=>{
      try{
        const hit=await (await caches.open(cacheName)).match(home.href)
        if(hit)return hit
      }catch{}
      return err||Response.error()
    }
    const doc=fetch(r,{cache:'no-cache'}).then(resp=>{
      if(resp.ok)write=remember(resp.clone()).catch(()=>{})
      if(resp.status>=500)return fallback(resp)
      return resp
    }).catch(()=>fallback())
    e.respondWith(doc)
    e.waitUntil(doc.then(()=>write).catch(()=>{}))
  })
})("B7A42F","52c7650433ca89222b516f7cbfa13cc66c7b6344c0971eff0fa77313d84fbc56");
