// StrikeEra V21-R1. Only account/lobby traffic and score reports need the Worker
// when all players are on this replica. No credentials are stored on disk here.
import { createServer } from 'node:http'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomBytes } from 'node:crypto'
import { createEncoder } from './codec.mjs'
import { WebSocket, WebSocketServer } from 'ws'
import { createMatches } from './match.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const host = 'strike-era.justinfydxyz.workers.dev'
const official = 'wss://' + host + '/ws'
const maxPayload = 3 * 1024 * 1024
// Static serving for the user's existing offline V22 file. Fixed offsets in
// SE_INDEX must survive the change of WebSocket hostname, including in ranges.
export function assets(dir) {
  const out=new Map()
  for (const name of ['index.html','link.html']) {
    const path=join(dir,name)
    if (!lstatSync(path).isFile()) throw Error('Not a regular file')
    const raw=readFileSync(path)
    if(name==='index.html') {
      const meta=JSON.parse(raw.subarray(0,130000).toString().match(/window\.SE_INDEX=(\{.*?\});/)?.[1]||'null')
      if(!meta || !raw.subarray(meta.start,meta.start+50).toString().startsWith('<script type="application/x-se" id="se0">') ||
          !raw.includes("window.RIFT_SERVER='wss://'+location.host+'/ws?v=21';"))
        throw Error('Incorrect client build or offsets')
      let pos=meta.start,id=0
      for(const [name,size,sha,parts] of meta.files){
        const hash=createHash('sha256')
        let total=0
        for(const unused of parts) {
          const prefix='<script type="application/x-se" id="se'+id+'">'
          const suffix='</script><script>SE.take('+id+')</script>\n'
          const length=4*Math.ceil(Math.min(meta.block,size-total)/3)
          if(raw.subarray(pos,pos+prefix.length).toString()!==prefix) throw Error('Block start '+id)
          pos+=prefix.length
          const bytes=Buffer.from(raw.subarray(pos,pos+length).toString(),'base64')
          hash.update(bytes);total+=bytes.length;pos+=length
          if(raw.subarray(pos,pos+suffix.length).toString()!==suffix) throw Error('Block end '+id)
          pos+=suffix.length;id++
        }
        if (hash.digest('hex')!==sha || total!==size) throw Error('Integrity: '+name)
      }
      if(!raw.toString('utf8',pos).trimEnd().endsWith('</html>')) throw Error('Incomplete document')
    }
    const etag='W/"'+createHash('sha256').update(raw).digest('hex')+'"'
    out.set('/'+name,{raw,etag,type:'text/html; charset=utf-8',cache:name==='link.html'?'no-store':'no-cache'})
  }
  return out
}

function respondFile(req,res,asset){
  if(!asset) return res.writeHead(404).end()
  const {raw,etag,type,cache}=asset
  res.setHeader('Cache-Control',cache)
  res.setHeader('Accept-Ranges','bytes')
  res.setHeader('Content-Type',type)
  res.setHeader('ETag',etag)
  if(cache!=='no-store' && req.headers['if-none-match']===etag)return res.writeHead(304).end()
  let data=raw, code=200
  if(req.headers.range && !req.headers['if-range'] && req.method==='GET'){
    const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
    const a=m?.[1]?Number(m[1]):Math.max(0,raw.length-Number(m?.[2]))
    const b=m?.[1]&&m?.[2]?Math.min(Number(m[2]),raw.length-1):raw.length-1
    if(!m||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a>b||a>=raw.length)
      return res.writeHead(416,{'Content-Range':'bytes */'+raw.length}).end()
    res.setHeader('Content-Range','bytes '+a+'-'+b+'/'+raw.length)
    code=206
    data=raw.subarray(a,b+1)
  }
  res.setHeader('Content-Length',data.length)
  res.writeHead(code).end(req.method==='HEAD'?undefined:data)
}


function reject(socket, status) {
  if (socket.writable) socket.end('HTTP/1.1 '+status+' Rejected\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
  else socket.destroy()
}

export function buildServer({dir=root, key=process.env.MATCH_BRIDGE_KEY || '',
  region=process.env.RAILWAY_REPLICA_REGION || '', upstream=official}={}) {
  if (upstream!==official && !(process.env.NODE_ENV!=='production' &&
      /^ws:\/\/127\.0\.0\.1:\d{1,5}\/ws$/.test(upstream))) throw Error('Invalid Worker URL')
  if (key && !/^[\x21-\x7e]{32,256}$/.test(key)) throw Error('Invalid MATCH_BRIDGE_KEY')
  if (!/^[a-z0-9-]{1,70}$/.test(region)) region=''
  const files=assets(dir)
  const alias=new Map([['/','/index.html'],['/link','/link.html'],['/check','/check.html']])
  const instance=randomBytes(16).toString('hex')
  const matches=createMatches()
  let recent, time=0
  function checkWorker() {
    if (recent && Date.now()-time < 5000) return recent
    time=Date.now()
    recent=fetch(new URL('/version?v=21',upstream.replace(/^ws/,'http')),{
      redirect:'error',signal:AbortSignal.timeout(5000)
    }).then(async response=>{
      if (!response.ok) return { result:'unavailable' }
      const ver=/^STRIKE\s*ERA V(\d+)\b/i.exec((await response.text()).trim())?.[1]
      return {result:ver==='21'?'ready':'wrong-service',version:ver?Number(ver):null}
    }).catch(()=>({result:'unavailable'}))
    return recent
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    if (!['HEAD','GET'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end()
    const path=req.url.split('?',1)[0]
    function json(code, body) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(body))
    }
    if (path==='/health') return json(200,{service:'strike-era',build:'V21-R1',region,protocol:21,bridge:!!key})
    if (path==='/version') return res.writeHead(200,{'Content-Type':'text/plain'}).end('STRIKEERA V21 R1')
    if (path==='/ws' || path==='/ready') {
      const status=await checkWorker()
      return json(status.result==='ready'?200:503,{game:'strike-era',...status})
    }
    const asset=files.get(alias.get(path)||path)
    return respondFile(req,res,asset)
  })
  const ws=new WebSocketServer({noServer:true,maxPayload,perMessageDeflate:{
    serverNoContextTakeover:true,clientNoContextTakeover:true,threshold:768,
    zlibDeflateOptions:{level:2},concurrencyLimit:4
  }})
  server.on('upgrade',(req,socket,head)=>{
    socket.on('error',()=>socket.destroy())
    const {host,origin}=req.headers
    if (req.url!=='/ws?v=21' && req.url!=='/ws') return reject(socket,404)
    const local=process.env.NODE_ENV!=='production' && /^(localhost|127\.0\.0\.1):\d+$/.test(host)
    if (!host || !/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host) ||
        (origin!=='https://'+host && !(local && origin==='http://'+host))) return reject(socket,403)
    if (req.method!=='GET'||req.headers['sec-websocket-version']!=='13'||
        req.headers['sec-websocket-protocol']||req.headers['transfer-encoding']||req.headers['content-length'])
      return reject(socket,400)
    if (ws.clients.size>=36) return reject(socket,503)
    ws.handleUpgrade(req,socket,head,client=>connect(client,origin))
  })
  function connect(client,origin) {
    let stopped=false, ready=false, compatible=false, authenticated=false
    let heartbeat, lastSeen=Date.now(), since=lastSeen, count=0
    const encode=createEncoder()
    const headers=key?{'X-Strike-Bridge':key,'X-Strike-Instance':instance}:{}
    const remote=new WebSocket(upstream+"?v=21",{origin,headers,handshakeTimeout:7000,followRedirects:false,
      perMessageDeflate:false,maxPayload:8*1024*1024})
    const limit=setTimeout(()=>close(1013),8000)
    const link=matches.attach({toClient:packet=>send(client,packet),toWorker:packet=>send(remote,packet),
      bufferedAmount:()=>client.bufferedAmount,close:()=>close(1011)})
    function close(code=1000) {
      if (stopped) return
      stopped=true
      clearInterval(heartbeat)
      clearTimeout(limit)
      link.detach()
      for (const s of [client,remote]) {
        if (s.readyState===WebSocket.OPEN) s.close(code)
        else if (s.readyState===WebSocket.CONNECTING) s.terminate()
        if (s.readyState!==WebSocket.CLOSED) setTimeout(()=>s.terminate(),1300).unref()
      }
    }
    function send(socket,packet) {
      if (stopped || socket.readyState!==WebSocket.OPEN) return
      if (socket.bufferedAmount>4*1024*1024) return close(1013)
      socket.send(JSON.stringify(socket===client?encode(packet):packet),err=>{ if(err) close(1011) })
    }
    for (const s of [client,remote]) {
      s.on('error',()=>close(1011))
      s.on('close',()=>close())
    }
    remote.on('message',(raw,binary)=>{
      if (stopped) return
      try {
        const p=JSON.parse(raw.toString())
        if (binary || typeof p?.op!=='string') return close(1002)
        if (!ready) {
          if (p.op!=='hello') return close(1002)
          clearTimeout(limit)
          ready=true
          compatible=p.version===21&&p.release>=21
          authenticated=compatible&&!!key&&p.bridge===1
          if (compatible && key && !authenticated) return close(1011)
          send(client,{...p,route:authenticated?'railway':'cloudflare'})
          heartbeat=setInterval(()=>{
            if (Date.now()-lastSeen>45000) return close(1001)
            if (authenticated) send(remote,{op:'ping',at:-1})
          },10000)
          return
        }
        if (p.op==='pong' && p.at===-1) return
        if (p.op.startsWith('bridge:') && !authenticated) return close(1002)
        if (authenticated && link.fromWorker(p)) return
        if (!p.op.startsWith('bridge:')) send(client,p)
      } catch { close(1011) }
    })
    client.on('message',(raw,binary)=>{
      if (stopped) return
      if (!ready || binary) return close(1008)
      try {
        const now=Date.now()
        if (now-since>=1000) { since=now; count=0 }
        if (++count>85) return close(1008)
        const p=JSON.parse(raw.toString())
        if (typeof p?.op!=='string'|| p.op.startsWith('bridge:') || p.op==='hello') return close(1008)
        if (raw.length>65536 && !(p.op==='portal'&&p.action==='feedback')) return close(1009)
        lastSeen=now
        if (p.op==='ping') {
          if (!Number.isFinite(p.at) || p.at<0) return
          if (authenticated) return send(client,{op:'pong',at:p.at})
        } else if (!compatible && p.op!=='echo') return close(1008)
        if (authenticated && link.fromClient(p)) return
        send(remote,p)
      } catch { close(1007) }
    })
  }
  server.headersTimeout=15000
  server.stop=()=>{
    for (const c of ws.clients) c.terminate()
    ws.close()
    server.close()
    server.closeAllConnections()
  }
  return server
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    console.log('V21-R1 OK:',assets(root).size,'documents, all embedded blocks and file hashes verified')
  } else {
    const server=buildServer()
    const port=Number(process.env.PORT||8080)
    server.listen(port,'0.0.0.0',()=>console.log('StrikeEra V21-R1 listening',server.address().port))
    process.once('SIGTERM',()=>server.stop())
    process.once('SIGINT',()=>server.stop())
  }
}
