// Ordered WebSocket stream. Maintain one baseline per real socket, and a fresh
// key frame once a second. Omitted snapshots never advance that baseline.
export function encode(peer,msg) {
  if(msg.op==='start'){peer.prev21=null;peer.frame21=0}
  if(msg.op!=='s')return JSON.stringify(msg);
  const prev=peer.prev21, list=msg.s.list;
  const rows=list.map(row=>row.map(v=>v&&typeof v==='object'?JSON.stringify(v):v));
  peer.prev21=rows;
  const seq=++peer.frame21;
  if(!prev||seq%15===1||msg.s.winner>=0||rows.length!==prev.length||
    rows.some((row,i)=>row[0]!==prev[i][0]||row.length!==58||prev[i].length!==58||row[24]!==prev[i][24]))
    return JSON.stringify({...msg,frame21:seq});
  const data=rows.map((row,i)=>{
    let lo=0,hi=0;
    const values=[];
    for(let j=0;j<row.length;j++){
      if(prev[i][j]===row[j])continue;
      if(j<29)lo|=1<<j;else hi|=1<<(j-29);
      values.push(list[i][j])
    }
    return [lo,hi,...values]
  });
  return JSON.stringify({...msg,frame21:seq,delta21:true,s:{...msg.s,list:data}})
}
