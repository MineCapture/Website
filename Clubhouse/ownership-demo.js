import {normalisePreferences} from './club-preferences.js?v=0.12';
import {getOwnerSession,getSelectedClub} from './owner-session.js?v=0.12';
import {makeCode,codeOK,cleanClubName,duplicateClubWarning} from './club-config.js?v=0.12';
import {demoAwardConfig,defaultAwardLabels,validateAwards} from './award-config.js?v=0.12';
// Local-only simulation. No verification message is actually sent.
const registryKey='clubhouse-demo-team-clubs';
const challengesKey='clubhouse-demo-ownership-links';
const devicesKey='clubhouse-demo-devices-v10';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f;}catch{return f;}};
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
export function demoClubFor(slug){return read(registryKey,{})[slug]||(slug==='stokesley'||slug.startsWith('stokesley-')?'stokesley':slug);}
const storeKey=club=>'clubhouse-demo-v6:'+club;
function clubData(club){return read(storeKey(club),{players:[],teams:{}});}
function saveClub(club,data){write(storeKey(club),data);}
function register(team,club){const r=read(registryKey,{});r[team]=club;write(registryKey,r);}
function addTeam(d,club,b){if(read(registryKey,{})[b.teamCode]||clubData(demoClubFor(b.teamCode)).teams[b.teamCode])throw Error('That team code is taken.');const awards=demoAwardConfig(b.awards??defaultAwardLabels);register(b.teamCode,club);d.teams[b.teamCode]={team:{slug:b.teamCode,name:b.teamName,clubName:d.clubName},passcode:b.passcode,awards,session:null,ballots:[]};}
function link(kind,payload){const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''),ch=read(challengesKey,{});ch[token]={kind,payload,expires:Date.now()+1800000};write(challengesKey,ch);const u=new URL(location.href);u.search='';u.hash='verify='+token;return {ok:true,demoLink:u.href};}
const denied=(message,status=401)=>Object.assign(Error(message),{status});
const time=()=>Math.floor(Date.now()/1000);
const deviceRecords=()=>read(devicesKey,{});
function clubCodes(){return [...new Set([...Object.values(read(registryKey,{})),'stokesley'])];}
function choices(o){return o.grants.flatMap(g=>{const d=clubData(g.club);return (d.epoch||1)===g.epoch&&Object.keys(d.teams).length?[{code:g.club,name:d.clubName||Object.values(d.teams)[0].team.clubName||g.club,teamCount:Object.keys(d.teams).length}]:[];});}
function getDevice(){const token=getOwnerSession()?.token,devices=deviceRecords(),o=devices[token];if(!o||o.expiresAt<=time())throw denied('Request a new demo ownership link.');return {token,devices,o};}
function activeOwner(device){const clubs=choices(device.o),selected=getSelectedClub()||(clubs.length===1?clubs[0].code:'');if(!clubs.length)throw denied('Club access has changed.');if(!clubs.some(c=>c.code===selected))throw denied('Choose a club.',403);const d=clubData(selected);return {o:{club:selected,epoch:d.epoch||1},d};}
export async function demoOwnership(path,b){
 if(path==='/ownership/create'){if(!b.clubName||!b.email||!b.teamName||!b.teamCode||b.passcode.length<10)throw Error('Complete all fields, including a passphrase of 10+ characters.');validateAwards(b.awards??defaultAwardLabels);const clubCode=b.clubCode??makeCode(b.clubName);if(!codeOK(clubCode))throw Error('Enter a valid club code.');if(clubData(clubCode).clubName)throw Error('That club code is already taken. Use Club Management.');if(!b.confirmDuplicate&&Object.values(read(registryKey,{})).some(c=>makeCode(clubData(c).clubName)===makeCode(b.clubName)))throw Error(duplicateClubWarning);return link('create',{...b,clubCode,clubName:cleanClubName(b.clubName)});}
 if(path==='/ownership/request'){
  const identifier=(b.identifier??b.clubCode??b.teamCode??'').trim().toLowerCase(),byEmail=!b.teamCode&&identifier.includes('@'),club=byEmail?null:b.teamCode?demoClubFor(identifier):identifier,d=club?clubData(club):null;
  if(club&&(!Object.keys(d.teams).length||(b.teamCode&&!d.teams[identifier])))return {ok:true};
  const email=byEmail?identifier:d.email||'club@example.test',grants=[...new Set([...clubCodes(),...(club?[club]:[])])].filter(c=>{const x=clubData(c);return Object.keys(x.teams).length&&(x.email||'club@example.test').toLowerCase()===email.toLowerCase();}).map(c=>({club:c,epoch:clubData(c).epoch||1}));
  if(!grants.length)return {ok:true};
  return link('owner',{grants,selectedClub:club,remember:b.remember===true});
 }
 if(path==='/ownership/verify'){
  const links=read(challengesKey,{}),r=links[b.token];if(!r||Date.now()>r.expires)throw Error('This demo link expired or was already used.');
  delete links[b.token];write(challengesKey,links);const p=r.payload;
  if(r.kind==='create'){
   const club=p.clubCode||'demo-'+crypto.randomUUID();if(clubData(club).clubName)throw Error('That club code is already taken.');const d={players:[],teams:{},clubName:p.clubName,email:p.email,epoch:1,preferences:normalisePreferences(p.preferences)};addTeam(d,club,p);saveClub(club,d);return {kind:'created',teamCode:p.teamCode,clubCode:club,clubName:p.clubName};
  }
  if(r.kind==='transfer'){
   const d=clubData(p.club);
   if((d.epoch||1)!==p.epoch||!p.freshAuthorized)throw denied('Ownership has changed.',409);
   d.email=p.email;d.epoch=p.epoch+1;saveClub(p.club,d);return {kind:'transferred'};
  }
  const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''),issuedAt=time(),remember=p.remember===true&&b.allowRemember!==false,expiresAt=issuedAt+(remember?30*86400:12*3600),o={grants:p.grants||[],issuedAt,expiresAt,remember},clubs=choices(o);
  if(!clubs.length||(p.selectedClub&&!clubs.some(c=>c.code===p.selectedClub)))throw denied('Ownership has changed.',409);
  const devices=deviceRecords();devices[token]=o;write(devicesKey,devices);
  return {kind:'owner',token,remember,expiresAt,clubs,selectedClub:p.selectedClub||(clubs.length===1?clubs[0].code:null)};
 }
 const device=getDevice();
 if(path==='/ownership/logout'){delete device.devices[device.token];write(devicesKey,device.devices);return {ok:true};}
 if(path==='/ownership/clubs'){const clubs=choices(device.o);if(!clubs.length)throw denied('Club access has changed.');return {clubs,expiresAt:device.o.expiresAt,remember:device.o.remember};}
 const {o,d}=activeOwner(device),fresh=time()-device.o.issuedAt<=900;
 if(path==='/ownership/state')return {club:{code:o.club,name:d.clubName||Object.values(d.teams)[0]?.team.clubName||o.club,email:d.email||'club@example.test (demo)',branding:normalisePreferences(d.preferences).branding},preferences:normalisePreferences(d.preferences),teams:Object.values(d.teams).map(t=>({slug:t.team.slug,name:t.team.name,awards:t.awards})),fresh,expiresAt:device.o.expiresAt};
 if(path==='/ownership/preferences'){d.preferences=normalisePreferences(b.preferences);saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/history'||path==='/ownership/delete-match'){const t=d.teams[b.teamCode];if(!t)throw Error('Team not found.');const list=t.history||[];if(path==='/ownership/delete-match'){t.history=list.filter(m=>m.id!==b.id);saveClub(o.club,d);return {ok:true};}const offset=b.offset||0;return {matches:list.slice(offset,offset+20),next:list.length>offset+20?offset+20:null};}
 if(path==='/ownership/revoke-devices'){if(!fresh)throw denied('Fresh email verification required.',403);d.epoch=o.epoch+1;device.o.grants.find(g=>g.club===o.club).epoch=d.epoch;saveClub(o.club,d);write(devicesKey,device.devices);return {ok:true};}
 if(path==='/ownership/add-team'){d.clubName=d.clubName||Object.values(d.teams)[0]?.team.clubName||o.club;addTeam(d,o.club,b);saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/awards'){const t=d.teams[b.teamCode];if(!t)throw Error('Team not found.');if(t.session&&!t.session.awards)t.session.awards=structuredClone(t.awards);t.awards=demoAwardConfig(b.awards,t.awards);saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/reset'){if(!d.teams[b.teamCode]||b.passcode.length<10)throw Error('Choose a team and passphrase of 10+ characters.');d.teams[b.teamCode].passcode=b.passcode;saveClub(o.club,d);return {ok:true};}
 if(path==='/ownership/transfer'){if(!fresh)throw denied('Fresh email verification required.',403);return link('transfer',{club:o.club,epoch:o.epoch,email:b.email,freshAuthorized:true});}
 throw Error('Unknown ownership action.');
}
