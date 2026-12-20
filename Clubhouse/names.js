// Shared by browser demo and deployed API. Names are not voter identities.
export const cleanName = (v) => typeof v === 'string' ? v.normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80) : '';
export const nameKey = v => typeof v==='string'?v.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-GB'):'';
export function editDistance(a,b){
 const rows=Array.from({length:a.length+1},(_,i)=>[i]);
 for(let j=0;j<=b.length;j++)rows[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)
  rows[i][j]=Math.min(rows[i-1][j]+1,rows[i][j-1]+1,rows[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
 return rows[a.length][b.length];
}
export function likelyMatch(a,b){
 a=nameKey(a);b=nameKey(b);if(!a||!b||a===b)return false;
 const x=a.split(' '),y=b.split(' ');
 // First name, or matching first name + surname initial, is a possible match, not proof.
 const prefix=(short,long)=>short.length<long.length&&short.every((v,i)=>v===long[i]||(i>0&&v.length===1&&long[i].startsWith(v)));
 if(prefix(x,y)||prefix(y,x))return true;
 if(x.length===y.length&&x.length>1&&x[0]===y[0]&&(x.at(-1).length===1||y.at(-1).length===1)&&x.at(-1)[0]===y.at(-1)[0])return true;
 const len=Math.max(a.length,b.length),dist=editDistance(a,b);
 return Math.min(a.length,b.length)>=4&&dist<= (len>=12?2:1);
}
// v0.3 stable identity helpers
export function normalisePlayer(entry,id=entry?.id||crypto.randomUUID()){
 // Old demo records stored a single display name. Split conservatively, retaining its order.
 const legacy=cleanName(typeof entry==='string'?entry:entry?.name);
 const [legacyFirst,...legacyLast]=legacy.split(' ');
 const firstName=cleanName(entry?.firstName??legacyFirst),lastName=cleanName(entry?.lastName??legacyLast.join(' ')),nickname=cleanName(entry?.nickname);
 if(!firstName)throw Error('Enter a first name or the name the person is known by.');
 const name=[firstName,lastName].filter(Boolean).join(' '),k=nameKey(name);
 const aliases=[...new Map((Array.isArray(entry?.aliases)?entry.aliases:[]).slice(0,20).map(cleanName).filter(a=>a&&nameKey(a)!==k&&nameKey(a)!==nameKey(nickname)).map(a=>[nameKey(a),a])).values()];
 return {id,firstName,lastName,nickname,name,aliases};
}
export function searchNames(p){return [p.name,[p.lastName,p.firstName].filter(Boolean).join(' '),p.nickname,...p.aliases].filter(Boolean);}
export function playerList(raw){
 return (Array.isArray(raw)?raw:[]).map(p=>normalisePlayer(p)).sort((a,b)=>a.name.localeCompare(b.name,'en-GB'));
}
export function possibleExisting(name,roster){
 const k=nameKey(name);
 return roster.filter(p=>nameKey(p.name)===k||likelyMatch(name,p.name)||[p.nickname,...p.aliases].filter(Boolean).some(a=>nameKey(a)===k||(nameKey(a).split(' ').length===k.split(' ').length&&likelyMatch(name,a))));
}
export function mergedAliases(source,target){
 return normalisePlayer({...target,aliases:[source.name,source.nickname,...source.aliases,...target.aliases]}).aliases;
}
