export const defaultBranding={primary:'#10251f',secondary:'#176b4b',logo:''};
export const defaultSocial={score:true,scorers:true,comments:false,awardIds:null};
const hex=/^#[0-9a-f]{6}$/i;
export function normalisePreferences(value={}){
 const b=value?.branding??{},s=value?.social??{};
 const color=(v,f)=>{if(v==null)return f;if(typeof v!=='string'||!hex.test(v))throw Error('Choose a valid hex colour.');return v.toLowerCase();};
 const logo=b.logo??'';
 if(typeof logo!=='string'||logo.length>65536|| (logo&&!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)))throw Error('Use a small PNG or JPEG logo.');
 if(logo){
  const bytes=atob(logo.split(',')[1]);
  if(logo.startsWith('data:image/png;')?!bytes.startsWith('\x89PNG\r\n\x1a\n'):!bytes.startsWith('\xff\xd8\xff'))throw Error('Invalid logo image.');
 }
 const awardIds=s.awardIds==null?null:s.awardIds;
 if(awardIds!==null&&(!Array.isArray(awardIds)||awardIds.length>1000||awardIds.some(x=>typeof x!=='string'||x.length>80)))throw Error('Invalid award selection.');
 return {branding:{primary:color(b.primary,defaultBranding.primary),secondary:color(b.secondary,defaultBranding.secondary),logo},social:{score:s.score!==false,scorers:s.scorers!==false,comments:s.comments===true,awardIds:awardIds===null?null:[...new Set(awardIds)]}};
}
export function textColor(color){
 const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
 return (.2126*r+.7152*g+.0722*b)>.179?'#000000':'#ffffff';
}
export function awardIncluded(s,a){
 return s.awardIds===null?/^(?:man|woman|player|person) of the match$|^mvp$/i.test(a.label.trim()):s.awardIds.includes(a.id);
}
export function normaliseMatch(value={},players=[]){
 const text=(x,max)=>typeof x==='string'?x.trim().slice(0,max):'';
 const score=x=>{if(x==null||x==='')return null;if(typeof x!=='number'||!Number.isInteger(x)||x<0||x>999)throw Error('Enter a whole-number score from 0 to 999.');return x;};
 const goalsFor=score(value.goalsFor),goalsAgainst=score(value.goalsAgainst);
 if((goalsFor===null)!==(goalsAgainst===null))throw Error('Enter both scores or leave both blank.');
 const venue=['home','away','neutral'].includes(value.venue)?value.venue:'';
 const list=value.scorers??[];
 if(!Array.isArray(list)||list.length>50)throw Error('Too many scorers.');
 const seen=new Set(),scorers=list.map(x=>{const p=players.find(p=>p.id===x.playerId);if(!p||seen.has(p.id)||!Number.isInteger(x.goals)||x.goals<1||x.goals>999)throw Error('Choose a listed scorer once and enter their goals.');seen.add(p.id);return {playerId:p.id,name:p.name,goals:x.goals};});
 if(goalsFor!==null&&scorers.reduce((n,p)=>n+p.goals,0)>goalsFor)throw Error('Scorer goals cannot exceed the team score.');
 return {goalsFor,goalsAgainst,venue,scorers,comments:text(value.comments,500)};
}
export function winnerSnapshot(awards,nominations){
 return awards.flatMap(a=>{const counts=new Map();for(const n of nominations.filter(n=>n.awardId===a.id)){const item=counts.get(n.playerId)||{name:n.name,count:0};item.count++;counts.set(n.playerId,item);}
  const max=Math.max(0,...[...counts.values()].map(x=>x.count));return max?[{id:a.id,label:a.label,icon:a.icon,names:[...counts.values()].filter(x=>x.count===max).map(x=>x.name).sort()}]:[];});
}
