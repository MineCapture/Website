export function groupVotes(nominations,awardId){
 const groups=new Map();
 for(const n of nominations.filter(n=>n.awardId===awardId)){
  if(!groups.has(n.playerId))groups.set(n.playerId,{id:n.playerId,name:n.name,reasons:[]});
  groups.get(n.playerId).reasons.push(n.reason);
 }
 return [...groups.values()].map(g=>({...g,count:g.reasons.length})).sort((a,b)=>a.count-b.count||a.name.localeCompare(b.name));
}
export function revealStages(nominations,award){
 const groups=groupVotes(nominations,award.id),stages=[];
 for(const g of groups){
  let s=stages.at(-1);
  if(!s||s.count!==g.count){s={award,count:g.count,place:1+groups.filter(x=>x.count>g.count).length,players:[]};stages.push(s);}
  s.players.push(g);
 }
 return stages;
}
export function ordinal(n){const r=n%100;return n+((r>=11&&r<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));}
