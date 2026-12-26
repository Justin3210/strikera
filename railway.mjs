// V29. No shared gateway configured: relay the public game socket to the official Worker.
import http from 'node:http';
import {randomBytes,createHash,createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {dirname,extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {Hub,equipment26} from './game.mjs';
import {encode} from './codec.mjs';
import {Link21} from './channel.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const KEY=(process.env.MATCH_BRIDGE_KEY||'').trim();
const configured=/^[a-f0-9]{64}$/.test(KEY);
const region=process.env.RAILWAY_REPLICA_REGION||process.env.RAILWAY_REGION||'local';
const target="wss://strike-era.justinfydxyz.workers.dev/gateway21";
const port=Number(process.env.PORT||8080);
const files=new Map(),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.bin':'application/octet-stream','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.jpeg':'image/jpeg','.txt':'text/plain; charset=utf-8','.css':'text/css','.woff2':'font/woff2','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wasm':'application/wasm'};
for(const name of ["index.html","check.html","link.html","manifest.webmanifest","sw.js"]){
  const ext=extname(name),mime=types[ext];if(!mime)continue;
  const data=readFileSync(join(root,name)),z=['.html','.js','.webmanifest','.json','.css','.txt'].includes(ext)?gzipSync(data,{level:6}):null;
  const etag='W/"'+createHash('sha256').update(data).digest('hex').slice(0,24)+'"';
  files.set('/'+name,{mime,data,z,etag})
}
let accounts=configured?'standby':'forwarded',lastFail=0,quietAt=0,connecting,channel,instance,ever=false,attempt=0,again=0;
const online=new Map();let counter=0;
const small=(res,status,v)=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(v))};
const relays=new Set();let recent29,checked29=0;
function forward29(client,origin){
  const remote=new WebSocket('wss://strike-era.justinfydxyz.workers.dev/ws?v=21',{
    origin,handshakeTimeout:7000,followRedirects:false,perMessageDeflate:false,maxPayload:8*1024*1024
  })
  let ready=false,stopped=false,last=Date.now(),start=last,count=0,bulk=0
  const limit=setTimeout(()=>close(1013),8000)
  const beat=setInterval(()=>{if(Date.now()-last>45000)close(1001)},5000)
  relays.add(close)
  function close(code=1000){
    if(stopped)return
    stopped=true
    clearInterval(beat);clearTimeout(limit);relays.delete(close)
    for(const s of [client,remote]){
      if(s.readyState===WebSocket.OPEN)s.close(code)
      else if(s.readyState===WebSocket.CONNECTING)s.terminate()
      if(s.readyState!==WebSocket.CLOSED)setTimeout(()=>s.terminate(),1300).unref()
    }
  }
  function send(ws,raw){
    if(ws.readyState!==WebSocket.OPEN||ws.bufferedAmount>4*1024*1024)return close(1013)
    ws.send(raw,{binary:false},err=>{if(err)close(1011)})
  }
  for(const s of [client,remote]){
    s.on('error',()=>close(1011))
    s.on('close',()=>close())
  }
  remote.on('message',(raw,bin)=>{
    if(stopped)return
    try{
      const m=JSON.parse(raw.toString())
      if(bin||typeof m?.op!=='string'||m.op.startsWith('bridge:'))return close(1002)
      if(!ready){
        if(m.op!=='hello'||m.version!==21||!(m.release>=29)||m.bridge)return close(1002)
        clearTimeout(limit);ready=true
        if(m.route!=='cloudflare')raw=JSON.stringify({...m,route:'cloudflare'})
      }else if(m.op==='hello')return close(1002)
      send(client,raw)
    }catch{close(1002)}
  })
  client.on('message',(raw,bin)=>{
    if(stopped)return
    if(!ready||bin)return close(1008)
    try{
      const now=Date.now()
      if(now-start>=1000){start=now;count=0;bulk=0}
      if(++count>85||(bulk+=raw.length)>3000000)return close(1008)
      const m=JSON.parse(raw.toString())
      if(typeof m?.op!=='string'||m.op.startsWith('bridge:')||m.op==='hello')return close(1008)
      if(raw.length>65536&&!(m.op==='portal'&&m.action==='feedback'))return close(1009)
      if(m.op==='ping'&&(!Number.isFinite(m.at)||m.at<0))return
      last=now
      send(remote,raw)
    }catch{close(1007)}
  })
}
function status29(){
  return {service:'strike-era',build:'V29',version:21,protocol:21,release:29,region,
    bridge:configured,route:configured?'railway':'cloudflare',accounts}
}
async function check29(){
  // The gateway is deliberately idle until its first client. /health and
  // /healthz describe this process. /ready checks the actual upstream.
  if(configured)return accounts==='connected'?'ready':accounts
  if(!recent29||Date.now()-checked29>5000){
    checked29=Date.now()
    const get=async url=>{
      const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(4500)})
      if(!r.ok)throw Error()
      return (await r.text()).trim()
    }
    recent29=Promise.all([get('https://strike-era.justinfydxyz.workers.dev/version?v=21'),
      get('https://strike-era.justinfydxyz.workers.dev/version')]).then(([protocol,release])=>{
      const v=/^STRIK(?:E|EE)RA V(\d+)$/i.exec(release)
      return /^STRIKE\s*ERA V21\b/i.test(protocol)&&v&&Number(v[1])>=29?'ready':'wrong-service'
    }).catch(()=>'unavailable')
  }
  return recent29
}
function serve29(req,res,path){
  const f=files.get(path==='/'?'/index.html':path==='/link'?'/link.html':path==='/check'?'/check.html':path)
  if(!f)return small(res,404,{error:'not found'})
  res.setHeader('Content-Type',f.mime)
  res.setHeader('Cache-Control',/\/(link|check)(\.html)?$/.test(path)?'no-store':'no-cache, no-transform')
  res.setHeader('Accept-Ranges','bytes')
  res.setHeader('ETag',f.etag)
  res.setHeader('Vary','Accept-Encoding')
  if(req.headers['if-none-match']===f.etag){res.writeHead(304);return res.end()}
  const range=req.method==='GET'&&!req.headers['if-range']&&req.headers.range
  const zip=!range&&f.z&&/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')
  let body=zip?f.z:f.data
  if(zip)res.setHeader('Content-Encoding','gzip')
  if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range),len=body.length
    const a=m?.[1]?Number(m[1]):Math.max(0,len-Number(m?.[2]))
    const b=m?.[1]&&m[2]?Math.min(len-1,Number(m[2])):len-1
    if(!m||(!m[1]&&!m[2])||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a>b||a>=len)
      return res.writeHead(416,{'Content-Range':'bytes */'+len}).end()
    res.statusCode=206;res.setHeader('Content-Range','bytes '+a+'-'+b+'/'+len)
    body=body.subarray(a,b+1)
  }
  res.setHeader('Content-Length',body.length)
  res.end(req.method==='HEAD'?undefined:body)
}
function upgrade29(req,socket,head){
  socket.on('error',()=>socket.destroy())
  const {host,origin}=req.headers
  function reject(status){
    if(socket.writable)socket.end('HTTP/1.1 '+status+' Rejected\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
    else socket.destroy()
  }
  if(req.url!=='/ws?v=21'&&req.url!=='/ws')return reject(404)
  const local=process.env.NODE_ENV!=='production'&&/^(localhost|127\.0\.0\.1):\d+$/.test(host)
  if(!host||!/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host)||
      (origin!=='https://'+host&&!(local&&origin==='http://'+host)))return reject(403)
  if(req.method!=='GET'||req.headers['sec-websocket-version']!=='13'||
     req.headers['sec-websocket-protocol']||req.headers['transfer-encoding']||req.headers['content-length'])return reject(400)
  if(online.size+relays.size>=36)return reject(503)
  if(!configured){
    socket.setNoDelay(true)
    return wss.handleUpgrade(req,socket,head,ws=>forward29(ws,origin))
  }
  return direct29(req,socket,head)
}
const server=http.createServer(async(req,res)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","same-origin");
  if(!['GET','HEAD'].includes(req.method))return small(res,405,{error:'method'});
  const path=req.url.split('?')[0];
  if(path==='/healthz'||path==='/health')return small(res,200,{ok:true,...status29()});
  if(path==='/version')return small(res,200,status29());
  if(path==='/ready'||path==='/ws'){
    const result=await check29();
    return small(res,result==='ready'||path==='/ws'?200:503,{game:'strike-era',...status29(),result});
  }
  return serve29(req,res,path)

});
const wss=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:2644096,clientTracking:false});
function emit(p,msg){
  if(p.ws.readyState!==1)return;
  if(p.ws.bufferedAmount>2*1024*1024){p.ws.terminate();return}
  p.ws.send(encode(p,msg))
}
function stats(r){
  if(!r?.game)return;
  return {match:r.match,time:r.game.time,stats:r.game.list.filter(a=>!a.bot).map(a=>({slot:a.id,k:a.k,d:a.d,active39:a.active39||0}))}
}
const hub=new Hub((r,g)=>{
  channel.write({kind:'result',code:r.code,...stats(r),winner:g.winner,reason:g.reason})
},p=>p.ws.terminate());
function depart(p,kind){
  const r=hub.rooms.get(p.room);
  p.want=false;p.equip26=null;
  if(channel&&!channel.dead)channel.write({kind,id:p.id,score:stats(r)});
  if(kind!=='close'||!hub.park38(p))hub.leave(p)
}
function control(m){
  const p=online.get(m.id);
  if(m.kind==='seat38'){
      const held=hub.seatControl38(m,p)
      if(held)channel.write({kind:"parkStats38",code:held.code,score:stats(held)})
      return
    }
    if(m.kind==='halt34'){
      const r=hub.rooms.get(m.code)
      if(!r||r.open||r.ranked||!m.match||r.match!==m.match)return
      for(const peer of r.members){
        if(peer.room===r.code){peer.room="";peer.seq=0;peer.stamp=0;peer.timeline21=null}
      }
      hub.rooms.delete(r.code)
      return
    }
    if(m.kind==='out'){
    if(!p)return;
    if(m.msg.op==='room'&&!p.want)return;
    emit(p,m.msg)
  }else if(m.kind==='drop')p?.ws.close(m.replaced38?4001:1013,m.replaced38?'replaced':'capacity');
  else if(m.kind==='skin'){
    const room=hub.rooms.get(p?.room);
    if(room?.match===m.match){
      const a=room.game.list.find(a=>a.id===p.slot);
      if(a)a.bladeSkin=m.skin
    }
  }else if(m.kind==='start'){
    const r={...m,members:[],tick:0,motion:false};
    const gone=[];
    for(const desc of m.roster){
      let peer=online.get(desc.id);
      if(!peer?.want){
        peer={ws:{bufferedAmount:0},emit21(){}};gone.push(peer)
      }
      Object.assign(peer,desc,{room:r.code,rtt:0,stamp:0});
      if(peer.equip26){
        const {packs,...gear}=peer.equip26;
        Object.assign(peer,gear,{paint:desc.paint});
        if(packs&&peer.packs?.length===3)peer.packs.forEach((q,i)=>Object.assign(q,packs[i],{paint:q.paint}));
        peer.equip26=null;
      }
      r.members.push(peer)
    }
    hub.rooms.set(r.code,r);hub.start(r);
    for(const peer of gone)if(!hub.park38(peer))hub.leave(peer)
  }
}
function reset(reason){
  const ch=channel;
  if(!ch||ch.dead)return;
  ch.dead=true;
  const old=connecting;connecting=null;
  channel=null;ever=false;accounts='unavailable';lastFail=Date.now();
  old?.terminate();
  hub.rooms.clear();
  for(const p of online.values()){
    p.room='';p.detached=true;
    emit(p,{op:'error',msg:reason});p.ws.close(1012,'accounts unavailable')
  }
  console.warn('Account link unavailable. Check Worker version and shared key.')
}
function connect(){
  if(!configured||connecting||(!online.size&&!hub.rooms.size)||Date.now()<again)return;
  if(!channel){
    channel=new Link21(control);instance=randomBytes(24).toString('hex');ever=false;attempt=0;
    channel.fail=()=>reset('账号服务积压，请稍后重新登录')
  }
  const ch=channel;
  accounts='connecting';
  const s=connecting=new WebSocket(target,{handshakeTimeout:7500,followRedirects:false,perMessageDeflate:false,maxPayload:10*1024*1024,
    headers:{Authorization:'Bearer '+KEY,'X-Match-Instance':instance,'X-Match-Ack':String(ch.got),'X-Match-Resume':ever?'1':'0'}});
  s.on('error',()=>{});
  s.on('unexpected-response',(_,response)=>{
    response.resume();
    if(s!==connecting)return;
    if([401,403,404,409,503].includes(response.statusCode))return reset('请检查账号服务版本和两端配置');
    s.terminate()
  });
  s.on('message',raw=>{
    if(s!==connecting)return;
    try{
      const data=JSON.parse(raw.toString());
      if(ch.socket!==s){
        if(data.ready!==21||!(data.release>=29)||data.arsenal34!==33)throw Error('version');
        ch.resume(s,data.ack);ever=true;attempt=0;accounts='connected'
      }else ch.receive(data)
    }catch{reset('账号通道同步失败，请重新登录')}
  });
  s.on('close',()=>{
    if(connecting!==s)return;
    ch.socket=null;connecting=null;accounts='connecting';
    again=Date.now()+Math.min(4000,250*2**Math.min(4,attempt++));
  })
}
function service(){
  const t=Date.now();
  if(channel&&!online.size&&!hub.rooms.size&&!channel.q.size&&t-quietAt>18000){
    const old=connecting;connecting=null;channel.dead=true;channel=null;ever=false;
    old?.close(1000,'idle');accounts='standby';again=0
  }
  if(channel&&t-channel.last>30000)return reset('账号服务断开，请稍后重新登录');
  if(channel?.socket&&t-channel.last>13000)channel.socket.terminate();
  if(!connecting&&(online.size||hub.rooms.size)&&configured&&t-lastFail>=1800)connect();
}
setInterval(service,500).unref();
setInterval(()=>{channel?.send('[-1,0]')},4500).unref();
setInterval(()=>{if(hub.rooms.size)hub.advance();else hub.lastTime=Date.now()},1000/30).unref();
setInterval(()=>{for(const p of online.values())if(Date.now()-p.last>45000)p.ws.terminate()},5000).unref();
const allowed=new Set(['auth','ack45','forget','watch','logout','portal','avatar','reply','hub','paint','join','roomEdit','seat','invite','roster','start','stop34','return38']);
function packet(p,raw,bin){
  if(bin||p.detached||!online.has(p.id))return;
  const t=Date.now();
  if(t-p.floodAt>=1000){p.floodAt=t;p.count=0;p.bulk=0}
  if(++p.count>90||(p.bulk+=raw.length)>3000000)return;
  let m;try{m=JSON.parse(raw.toString())}catch{return}
  if(!m||typeof m.op!=='string')return;
  p.last=t;
  if(m.op==='ping'){
    if(Number.isFinite(m.at))emit(p,{op:'pong',at:m.at});
    return
  }
  if(m.op==='i'||m.op==='pack'||m.op==='echo'){
    if(p.room&&raw.length<4096)hub.hear(p,raw.toString()).catch(()=>{});
    return
  }
  if(!configured||!channel||channel.dead){
    emit(p,{op:'error',msg:'账号服务未就绪，请检查服务器配置'});return
  }
  if(m.op==='leave'){depart(p,'leave');return}
  if(!allowed.has(m.op))return;
  if(raw.length>15500&&(m.op!=='portal'||m.action!=='feedback'||p.room))return;
  if(m.op==='join'&&m.arsenal34!==33)return emit(p,{op:'error',msg:'游戏版本过旧，请刷新页面更新至 V29.4 再加入对局'})
  if(m.op==='join'&&!p.room){p.want=true;p.equip26=equipment26(m)}
  channel.write({kind:'lobby',id:p.id,raw:raw.toString()})
}
server.headersTimeout=15000;
server.on('upgrade',upgrade29);
function direct29(req,socket,head){
  wss.handleUpgrade(req,socket,head,ws=>{
    ws.on('error',()=>{});socket.setNoDelay(true);
    const id=++counter;
    const p={ws,id,room:'',last:Date.now(),epoch:Date.now(),actions:0,count:0,bulk:0,floodAt:Date.now(),seq:0,emit21:m=>emit(p,m)};
    online.set(id,p);hub.clients.add(p);
    emit(p,{op:'hello',version:21,release:29,arsenal34:33,ammo35:2,looks36:1,rocks37:1,revision38:1,revision39:1,revision40:1,revision42:1,revision44:1,revision45:1,revision46:1,route:'railway',region});
    if(configured){
      if(!channel){again=0;connect()}
      const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']?.split(',').at(-1)||socket.remoteAddress).trim();
      const tag=createHmac('sha256',KEY).update(ip).digest('hex').slice(0,36);
      channel?.write({kind:'open',id,tag})
    }
    ws.on('message',(raw,bin)=>packet(p,raw,bin));
    ws.on('close',()=>{
      if(!p.detached)depart(p,'close');
      online.delete(id);hub.clients.delete(p);if(!online.size)quietAt=Date.now()
    })
  })
}
server.listen(port,'0.0.0.0',()=>console.log('StrikEra V29 • game server listening on',port,'•',region,'• accounts:',accounts));
function drain(){
  server.close();
  for(const close of relays)close(1012);
  for(const p of online.values())p.ws.close(1012,'redeploy');
  setTimeout(()=>{connecting?.close(1000,'redeploy');process.exit(0)},1800).unref()
}
process.once('SIGTERM',drain);process.once('SIGINT',drain);
