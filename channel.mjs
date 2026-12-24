// Sequenced, acknowledged control messages only. No game inputs or world snapshots.
class Link21 {
  constructor(deliver){this.deliver=deliver;this.out=0;this.got=0;this.bytes=0;this.q=new Map();this.socket=null;this.last=Date.now()}
  write(v){
    if(this.dead)return;
    const data=JSON.stringify([++this.out,v]);
    if(this.q.size>=256 || this.bytes+data.length>8*1024*1024)return this.fail();
    this.q.set(this.out,data);this.bytes+=data.length;this.send(data)
  }
  send(raw){
    const s=this.socket;
    try{if(s?.readyState===1)s.send(raw)}catch{try{s.close(1011,"transport")}catch{}}
  }
  ack(n){
    if(!Number.isSafeInteger(n)||n>this.out||n<0)throw Error('control sequence');
    for(const [key,raw] of this.q){if(key>n)break;this.bytes-=raw.length;this.q.delete(key)}
  }
  resume(socket,n){
    this.ack(n);this.socket=socket;this.last=Date.now();
    for(const x of this.q.values())this.send(x)
  }
  receive(packet){
    this.last=Date.now();
    if(!Array.isArray(packet)||packet.length!==2)throw Error('control frame');
    const [n,v]=packet;
    if(n===0)return this.ack(v);
    if(n===-1){this.send(JSON.stringify([0,this.got]));return}
    if(!Number.isSafeInteger(n)||n<1||n>this.got+1)throw Error('control gap');
    if(n===this.got+1){this.deliver(v);this.got++}
    this.send(JSON.stringify([0,this.got]))
  }
}

export {Link21};
