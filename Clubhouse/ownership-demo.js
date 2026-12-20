import {makeCode,codeOK,cleanClubName,duplicateClubWarning} from './club-config.js';
import {demoAwardConfig,defaultAwardLabels,validateAwards} from './award-config.js';
// Local-only simulation. No verification message is actually sent.
const registryKey='clubhouse-demo-team-clubs';
const challengesKey='clubhouse-demo-ownership-links';
const ownerKey='clubhouse-owner-token';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f;}catch{return f;}};
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
export function demoClubFor(slug){return read(registryKey,{})[slug]||(slug==='stokesley'||slug.startsWith('stokesley-')?'stokesley':slug);}
const storeKey=club=>'clubhouse-demo-v6:'+club;
function clubData(club){return read(storeKey(club),{players:[],teams:{}});}
function saveClub(club,data){write(storeKey(club),data);}
function register(team,club){const r=read(registryKey,{});r[team]=club;write(registryKey,r);}
function addTeam(d,club,b){if(read(registryKey,{})[b.teamCode]||clubData(demoClubFor(b.teamCode)).teams[b.teamCode])throw Error('That team code is taken.');const awards=demoAwardConfig(b.awards??defaultAwardLabels);register(b.teamCode,club);d.teams[b.teamCode]={team:{slug:b.teamCode,name:b.teamName,clubName:d.clubName},passcode:b.passcode,awards,session:null,ballots:[]};}
function link(kind,payload){const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''),ch=read(challengesKey,{});ch[token]={kind,payload,expires:Date.now()+1800000};write(challengesKey,ch);const u=new URL(location.href);u.search='';u.hash='verify='+token;return {ok:true,demoLink:u.href};}
function activeOwner(){const token=sessionStorage.getItem(ownerKey),o=read('clubhouse-demo-owner:'+token,null);if(!o||Date.now()>o.expires)throw Error('Request a new demo ownership link.');const d=clubData(o.club);if((d.epoch||1)!==o.epoch)throw Error('Ownership has changed.');return {o,d};}
export async function demoOwnership(path,b){
 if(path==='/ownership/create'){if(!b.clubName||!b.email||!b.teamName||!b.teamCode||b.passcode.length<10)throw Error('Complete all fields, including a passphrase of 10+ characters.');validateAwards(b.awards??defaultAwardLabels);const clubCode=b.clubCode??makeCode(b.clubName);if(!codeOK(clubCode))throw Error('Enter a valid club code.');if(clubData(clubCode).clubName)throw Error('That club code is already taken. Use Club Management.');if(!b.confirmDuplicate&&Object.values(read(registryKey,{})).some(c=>makeCode(clubData(c).clubName)===makeCode(b.clubName)))throw Error(duplicateClubWarning);return link('create',{...b,clubCode,clubName:cleanClubName(b.clubName)});}
 if(path==='/ownership/request'){
  const club=b.clubCode??demoClubFor(b.teamCode),d=clubData(club);
  if(b.clubCode?!Object.keys(d.teams).length:!d.teams[b.teamCode])return {ok:true};
  return link('owner',{club,epoch:d.epoch||1});
 }
 if(path==='/ownership/verify'){
  const links=read(challengesKey,{}),r=links[b.token];if(!r||Date.now()>r.expires)throw Error('This demo link expired or was already used.');
  delete links[b.token];write(challengesKey,links);const p=r.payload;
  if(r.kind==='create'){
   const club=p.clubCode||'demo-'+crypto.randomUUID();if(clubData(club).clubName)throw Error('That club code is already taken.');const d={players:[],teams:{},clubName:p.clubName,email:p.email,epoch:1};addTeam(d,club,p);saveClub(club,d);return {kind:'created',teamCode:p.teamCode,clubCode:club,clubName:p.clubName};
  }
  const d=clubData(p.club);if((d.epoch||1)!==p.epoch)throw Error('Ownership has changed.');
  if(r.kind==='transfer'){d.email=p.email;d.epoch=p.epoch+1;saveClub(p.club,d);return {kind:'transferred'};}
  const token=crypto.randomUUID();write('clubhouse-demo-owner:'+token,{club:p.club,epoch:p.epoch,expires:Date.now()+1800000});return {kind:'owner',token};
 }
 const {o,d}=activeOwner();
 if(path==='/ownership/logout'){localStorage.removeItem('clubhouse-demo-owner:'+sessionStorage.getItem(ownerKey));return {ok:true};}
 if(path==='/ownership/state')return {club:{code:o.club,name:d.clubName||Object.values(d.teams)[0]?.team.clubName||o.club,email:d.email||'club@example.test (demo)'},teams:Object.values(d.teams).map(t=>({slug:t.team.slug,name:t.team.name,awards:t.awards}))};
 if(path==='/ownership/add-team'){d.clubName=d.clubName||Object.values(d.teams)[0]?.team.clubName||o.club;addTeam(d,o.club,b);saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/awards'){const t=d.teams[b.teamCode];if(!t)throw Error('Team not found.');if(t.session&&!t.session.awards)t.session.awards=structuredClone(t.awards);t.awards=demoAwardConfig(b.awards,t.awards);saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/reset'){if(!d.teams[b.teamCode]||b.passcode.length<10)throw Error('Choose a team and passphrase of 10+ characters.');d.teams[b.teamCode].passcode=b.passcode;saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/transfer')return link('transfer',{club:o.club,epoch:o.epoch,email:b.email});
 throw Error('Unknown ownership action.');
}
