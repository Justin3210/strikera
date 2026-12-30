// STRIKERA_53 2860A8 519bdbf980b4de42445da008526ff00d55c7674624bb9fe8cf1089cfa9158788
async function stage53(scope,tag,sha,copy){
  const home=new URL('index.html',scope).href
  const store=await caches.open('strike:home32:'+scope.pathname)
  const previous=await store.match(home)
  if(previous?.headers.get('X-Game-Version')===tag)return
  const fresh=async(url)=>{
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000)
    try{
      const r=await fetch(url,{cache:'no-store',redirect:'error',credentials:'omit',signal:ctl.signal})
      if(r.status!==200)throw Error('unavailable')
      return {headers:r.headers,bytes:await r.arrayBuffer()}
    }finally{clearTimeout(timer)}
  }
  const check=async(bytes,hash)=>{
    const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    if(Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('release mismatch')
  }
  const {bytes,headers}=copy?{bytes:await copy.arrayBuffer(),headers:copy.headers}:await fresh(new URL('?se53='+tag,scope))
  if(!headers.get('content-type')?.includes('text/html')||bytes.byteLength>2000000)throw Error('not a shell')
  await check(bytes,sha)
  // Keep an installed offline game playable across a runtime upgrade. Only
  // migrate parts that were already on disk, never preload unvisited maps.
  if(previous){
    const paths=s=>JSON.parse(s.match(/\}\)\(window,window\.SE_INDEX,(\{[^\n]+\})\);/)?.[1]||'{}')
    const parts=await caches.open('strike:parts32:'+scope.pathname)
    const urls=new Set((await parts.keys()).map(x=>x.url))
    const old=paths(await previous.text()),html=new TextDecoder().decode(bytes),next=paths(html)
    const info=JSON.parse(html.match(/window\.SE_INDEX=(.*);/)?.[1]||'{}')
    for(const [k,path] of Object.entries(next)){
      if(!old[k]||old[k]===path||!urls.has(new URL(old[k],scope).href))continue
      const url=new URL(path,scope)
      if(!/^se8\/[a-f0-9]{24}-0\.bin$/.test(path)||urls.has(url.href))continue
      const asset=await fresh(url)
      await check(asset.bytes,info.files[k][1])
      await parts.put(url.href,new Response(asset.bytes,{headers:{'Content-Type':'application/octet-stream'}}))
    }
  }
  const head=new Headers(headers)
  for(const k of ['content-encoding','content-length','content-range','set-cookie','vary'])head.delete(k)
  head.set('X-Game-Version',tag)
  await store.put(home,new Response(bytes,{headers:head}))
}
(function worker53(tag,sha){
  const scope=new URL(self.registration.scope),home=new URL('index.html',scope)
  let saving
  const stage=()=>saving??=(stage53(scope,tag,sha).catch(()=>{}).finally(()=>{saving=null}))
  self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
  self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),stage()])))
  self.addEventListener('message',e=>{if(e.data?.op==='store-home32')e.waitUntil(stage())})
  self.addEventListener('fetch',e=>{
    const r=e.request
    if(r.method!=='GET'||r.mode!=='navigate'||r.headers.has('range'))return
    const url=new URL(r.url)
    if(url.origin!==scope.origin||![scope.pathname,home.pathname].includes(url.pathname))return
    const cached=async()=>{
      try{return await(await caches.open('strike:home32:'+scope.pathname)).match(home.href)}catch{}
    }
    let write
    const run=async()=>{
      // An explicit, already checked app upgrade may reuse the verified bytes.
      const target=url.searchParams.get('se53')
      if(target){
        const hit=await cached()
        if(hit&&hit.headers.get('X-Game-Version')===target)return hit
      }
      // Old iOS shortcuts can contain a superseded version in their query.
      // Never send that query back to an edge that may still cache it.
      const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000)
      try{
        const response=await fetch(scope.href,{cache:'no-store',credentials:'omit',redirect:'error',signal:ctl.signal})
        if(response.status!==200||!response.headers.get('content-type')?.includes('text/html'))return await cached()||response
        write=stage53(scope,tag,sha,response.clone()).catch(()=>{})
        return response
      }catch{return await cached()||Response.error()}finally{clearTimeout(timer)}
    }
    const doc=run()
    e.respondWith(doc)
    e.waitUntil(doc.then(()=>write).catch(()=>{}))
  })
})("2860A8","519bdbf980b4de42445da008526ff00d55c7674624bb9fe8cf1089cfa9158788");
