import {applyBranding} from './branding-ui.js?v=0.12';
import {createBrandingCache,resolveBranding,BRANDING_KEY} from './branding-cache.js?v=0.12';
const brandingCache=createBrandingCache(localStorage);
import {mountMatchDetails,mountSocial,mountHistory} from './social-ui.js?v=0.12';
import {normalisePreferences,normaliseMatch,winnerSnapshot} from './club-preferences.js?v=0.12';
import {votingURL,shareText,whatsappURL,drawVotingQR} from './sharing.js?v=0.12';
import {getOwnerSession,clearOwnerSession,getSelectedClub,selectClub} from './owner-session.js?v=0.12';
import {CODE_PATTERN} from './club-config.js?v=0.12';
import {mountAwardEditor} from './award-editor.js?v=0.12';
import {demoAwardConfig} from './award-config.js?v=0.12';
import {ownershipUI} from './ownership-ui.js?v=0.12';
import {demoOwnership,demoClubFor} from './ownership-demo.js?v=0.12';
import {cleanName,nameKey,normalisePlayer,playerList,possibleExisting,mergedAliases,searchNames} from './names.js?v=0.12';
import {groupVotes,revealStages,ordinal} from './results.js?v=0.12';
const root=document.querySelector('#app'),nav=document.querySelector('#nav');
const apiBase=(window.HOCKEY_API||'').replace(/\/$/,'');
const demo=!apiBase;
const tokenKey='clubhouse-device-v1';
const params=new URLSearchParams(location.search),lastTeamKey='clubhouse-last-team';
let teamSlug=params.get('team')||localStorage.getItem(lastTeamKey)||window.HOCKEY_TEAM||(demo?'stokesley':'');
const adminKey=()=> 'clubhouse-admin:'+teamSlug;
const demoClub=()=>demoClubFor(teamSlug);
const demoKey=()=> 'clubhouse-demo-v6:'+demoClub();
const defaultAwards=()=>[{id:'motm',label:'Man of the Match',icon:'🏆',position:1},{id:'dotd',label:'Dick of the Day',icon:'🍆',position:2}];
let refreshTimer=null,voteBranding=null;
let role='home',view='home',id=params.get('vote'),secret=sessionStorage.getItem(adminKey())||'',state=null,votes=[],stage=0,steps=[],teamAuth=null,ownerAuth=null;
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notice=()=>demo?'<div class="notice"><strong>Demo mode</strong> · Data stays in this browser. Live voting requires the Cloudflare backend.</div>':'';
const error=e=>{let el=document.querySelector('#error');if(!el){el=document.createElement('div');el.id='error';root.prepend(el);}el.className='err';el.textContent=e.message||String(e);};
const success=message=>{const el=document.getElementById('error');if(el){el.className='success-message';el.textContent=message;}};
const button=(id,label,cls='')=>'<button type="button" id="'+id+'" class="'+cls+'">'+label+'</button>';
const click=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=async()=>{try{el.disabled=true;await fn();}catch(e){error(e);}finally{el.disabled=false;}};};
function localDate(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function device(){let t=localStorage.getItem(tokenKey);if(!t){t=crypto.randomUUID();localStorage.setItem(tokenKey,t);}return t;}
function demoData(){
 const club=demoClub();let base;
 try{base=JSON.parse(localStorage.getItem(demoKey())||'null');}catch{}
 if(!base){
  let legacy=null;try{legacy=JSON.parse(localStorage.getItem('clubhouse-demo-v5:'+club)||(club==='stokesley'?(localStorage.getItem('clubhouse-demo-v3')||localStorage.getItem('clubhouse-demo-v1')):null)||'null');}catch{}
  base={players:playerList(legacy?.players||[]),teams:{}};
  if(legacy){
   const row={team:{slug:club,name:legacy.team?.name||club,clubName:club==='stokesley'?'Stokesley Hockey Club':club,clubCode:club},awards:legacy.awards||defaultAwards(),session:legacy.session||null,ballots:legacy.ballots||[]};
   if(!legacy.ballots&&legacy.session&&legacy.votes?.every(v=>v.motm_player_id&&v.dotd_player_id))row.ballots=legacy.votes.map(v=>({deviceToken:v.device_token,nominations:['motm','dotd'].map(c=>({awardId:c,playerId:v[c+'_player_id'],reason:v[c+'_reason']}))}));
   else if(!legacy.ballots)row.session=null;
   base.teams[club]=row;
  }
 }
 const row=base.teams[teamSlug]||{team:{slug:teamSlug,name:teamSlug==='stokesley'?'Stokesley Hockey 1st XI':teamSlug==='stokesley-2'?'Stokesley Hockey 2nd XI':teamSlug,clubName:club==='stokesley'?'Stokesley Hockey Club':club,clubCode:club},awards:defaultAwards(),session:null,ballots:[]};
 if(row.session&&!row.session.awards)row.session.awards=structuredClone(row.awards);
 const d={...row,players:playerList(base.players),allTeams:base.teams,clubName:base.clubName,email:base.email,epoch:base.epoch,preferences:base.preferences,history:row.history||[],details:row.details||{}};save(d);return d;
}
function save(d){d.allTeams[teamSlug]={team:d.team,awards:d.awards,session:d.session,ballots:d.ballots,passcode:d.passcode,history:d.history,details:d.details};localStorage.setItem(demoKey(),JSON.stringify({players:d.players,teams:d.allTeams,clubName:d.clubName,email:d.email,epoch:d.epoch,preferences:d.preferences}));}
async function mock(path,b){
 const d=demoData(),s=d.session;
 const getPlayer=id=>{const p=d.players.find(p=>p.id===id);if(!p)throw Error('Choose a person from the current list.');return p;};
 const add=(publicAdd=false)=>{const p=normalisePlayer({...b,id:crypto.randomUUID(),aliases:publicAdd?[]:b.aliases});
  if(d.players.some(x=>nameKey(x.name)===nameKey(p.name)))throw Error('That name is already listed. Select the existing person.');
  if(publicAdd&&!b.confirmSimilar&&(possibleExisting(p.name,d.players).length||(p.nickname&&possibleExisting(p.nickname,d.players).length)))throw Error('Check similar names before adding.');
  d.players.push(p);save(d);return {player:p};};
 if(path.startsWith('/admin/')&&secret!==(d.passcode||'demo'))throw Error('Incorrect team passphrase. Existing demo teams use demo.');
 if(path==='/admin/state')return {team:{...d.team,clubCode:demoClub(),branding:normalisePreferences(d.preferences).branding},preferences:normalisePreferences(d.preferences),details:d.details,session:s,count:d.ballots.length,players:playerList(d.players),awards:s?.awards||d.awards,configuredAwards:d.awards};
 if(path.startsWith('/admin/history')){const offset=Number(new URLSearchParams(path.split('?')[1]).get('offset')||0);return {matches:d.history.slice(offset,offset+20),next:d.history.length>offset+20?offset+20:null};}
 if(path==='/admin/awards'){d.awards=demoAwardConfig(b.awards,d.awards);save(d);return {ok:true};}
 if(path==='/admin/player/add')return add();
 if(path==='/admin/player/edit'){const p=getPlayer(b.playerId),next=normalisePlayer({...b,id:p.id});
  if(d.players.some(x=>x.id!==p.id&&nameKey(x.name)===nameKey(next.name)))throw Error('That name already exists. Merge the records instead.');Object.assign(p,next);save(d);return {player:p};}
 if(path==='/admin/player/remove'){const p=getPlayer(b.playerId);if(Object.values(d.allTeams).some(t=>t.ballots.some(v=>v.nominations.some(n=>n.playerId===p.id))))throw Error('This person has votes. Merge records or end the session first.');d.players=d.players.filter(x=>x.id!==p.id);save(d);return {ok:true};}
 if(path==='/admin/player/merge'){if(Object.values(d.allTeams).some(t=>t.session?.status==='open'))throw Error('Close voting in every team in the club before merging.');const source=getPlayer(b.fromId),target=getPlayer(b.toId);if(source.id===target.id)throw Error('Choose two different people.');
  for(const t of Object.values(d.allTeams))for(const v of t.ballots)for(const n of v.nominations)if(n.playerId===source.id)n.playerId=target.id;
  target.aliases=mergedAliases(source,target);d.players=d.players.filter(p=>p.id!==source.id);save(d);return {ok:true};}
 if(path==='/admin/create'){if(s)throw Error('End current session first.');d.session={id:crypto.randomUUID(),label:b.label||(b.opposition?'vs '+b.opposition:'Post-match voting'),matchDate:b.matchDate||localDate(),opposition:b.opposition||'',status:'open',awards:structuredClone(d.awards)};d.ballots=[];d.details={};save(d);return d.session;}
 const sid=b?.id||new URLSearchParams(path.split('?')[1]).get('id');
 if(!s||s.id!==sid)throw Error('Voting session not found or ended.');
 if(path.startsWith('/public/session'))return {...s,team:{...d.team,branding:normalisePreferences(d.preferences).branding},players:playerList(d.players),awards:s.awards};
 if(path==='/public/player'){if(s.status!=='open')throw Error('Voting is closed.');return add(true);}
 if(path==='/public/vote'){
  if(s.status!=='open')throw Error('Voting is closed.');
  if(d.ballots.some(v=>v.deviceToken===b.deviceToken))throw Error('This device has already voted.');
  if(!Array.isArray(b.nominations)||b.nominations.length!==s.awards.length)throw Error('Choose a nominee for every award.');
  const nominations=s.awards.map(a=>{const n=b.nominations.find(n=>n.awardId===a.id);if(!n?.reason?.trim())throw Error('Enter every reason.');return {awardId:a.id,playerId:getPlayer(n.playerId).id,reason:n.reason};});
  d.ballots.push({deviceToken:b.deviceToken,nominations});save(d);return {ok:true};
 }
 if(path==='/admin/close'){s.status='closed';save(d);return {ok:true};}
 if(path==='/admin/reopen'){if(s.status==='closed')s.status='open';save(d);return {ok:true};}
 if(path==='/admin/match-details'){d.details=normaliseMatch(b.details,d.players);save(d);return {details:d.details};}
 const summary=()=>({id:s.id,label:s.label,matchDate:s.matchDate,opposition:s.opposition,details:d.details,winners:winnerSnapshot(s.awards,d.ballots.flatMap(v=>v.nominations.map(n=>({...n,name:getPlayer(n.playerId).name}))))});
 if(path==='/admin/end'){if(!b.discard){if(s.status!=='closed')throw Error('Close voting before finishing the match.');d.history.unshift(summary());}d.session=null;d.ballots=[];d.details={};save(d);return {ok:true};}
 if(path==='/admin/summary'&&s.status==='closed')return summary();
 if(s.status!=='closed')throw Error('Close voting first.');
 if(path==='/admin/results')return {awards:s.awards,nominations:d.ballots.flatMap(v=>v.nominations.map(n=>({...n,name:getPlayer(n.playerId).name})))};
 throw Error('Unknown action.');
}
async function request(path,b){
 if(path==='/public/config'&&demo)return {publicRegistration:true,inviteRegistration:false};
 if(demo)return path.startsWith('/ownership/')?demoOwnership(path,b):mock(path,b);
 const headers={};if(path.startsWith('/admin/')){headers.Authorization='Bearer '+secret;headers['X-Team']=teamSlug;}
 if(path.startsWith('/ownership/')){const owner=getOwnerSession();if(owner){headers.Authorization='Bearer '+owner.token;const club=getSelectedClub();if(club)headers['X-Club']=club;}}
 if(b!==undefined)headers['Content-Type']='application/json';
 const res=await fetch(apiBase+path,{method:b===undefined?'GET':'POST',headers,body:b===undefined?undefined:JSON.stringify(b),cache:'no-store'});
 const data=await res.json();if(!res.ok){const e=Error(data.error||'Request failed.');e.status=res.status;throw e;}return data;
}
const menu=document.getElementById('navMenu'),context=document.getElementById('identity');
function updateHeader(){
 const ownerView=role==='ownership';
 applyBranding(resolveBranding(brandingCache,{role,view,team:teamAuth,owner:ownerAuth,vote:voteBranding}));
 const current=ownerView?ownerAuth:teamAuth||ownerAuth;
 context.textContent=role==='vote'?'Anonymous voting':ownerView&&!ownerAuth&&teamAuth?teamAuth.clubName+' · '+teamAuth.name+' | Club sign-in required':current?(current===ownerAuth?(current.choose?'Club Management · Select club':current.name+' · Club Management'):current.clubName+' · '+current.name):'Not signed in';
 menu.hidden=role==='vote';menu.open=false;
 const items=[['home','Home'],['dashboard','Team Dashboard'],...(teamAuth?[['switch','Switch team']]:[]),['club','Club Management']];
 if(role==='home'&&brandingCache.hasCustom())items.push(['reset-branding','Use default appearance']);
 if(teamAuth)items.push(['signout-team','Sign out of team']);
 if(ownerAuth?.clubCount>1)items.push(['club-select','Switch club']);
 if(getOwnerSession())items.push(['signout-club','Sign out of Club Management']);
 document.getElementById('navItems').innerHTML=items.map(([v,label])=>'<button type="button" data-nav="'+v+'">'+label+'</button>').join('');
 document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=async()=>{
  menu.open=false;const v=b.dataset.nav;
  if(v==='reset-branding'){brandingCache.clear();updateHeader();}
  else if(v==='switch'){signOutTeam();go('login');}
  else if(v==='signout-team'){signOutTeam();go('home');}
  else if(v==='signout-club'){try{await request('/ownership/logout',{});}catch(e){if(e.status!==401){error(e);return;}}clearOwnerSession();ownerAuth=null;go('home');}
  else go(v);
 });
}
function signOutTeam(){sessionStorage.removeItem(adminKey());secret='';teamAuth=null;state=null;}
function readRoute(){
 const p=new URLSearchParams(location.search);const next=p.get('team')||localStorage.getItem(lastTeamKey)||window.HOCKEY_TEAM||(demo?'stokesley':'');
 if(next!==teamSlug){teamSlug=next;teamAuth=null;state=null;secret=sessionStorage.getItem(adminKey())||'';}
 const nextVote=p.get('vote');if(nextVote!==id)voteBranding=null;id=nextVote;view=id?'vote':p.get('view')||(p.has('captain')?'dashboard':'home');
 role=view==='vote'?'vote':view.startsWith('club')||view==='create'||view==='recover-team'?'ownership':view==='home'?'home':'admin';
}
function go(v,detail=''){
 const u=new URL(location.href);u.search='';u.hash='';
 if(teamSlug)u.searchParams.set('team',teamSlug);
 if(v!=='home')u.searchParams.set('view',v);
 if(detail)u.searchParams.set('manage',detail);
 if(v==='vote'&&id)u.searchParams.set('vote',id);
 history.pushState({},'',u);readRoute();window.scrollTo(0,0);return render();
}
window.onpopstate=()=>{readRoute();render();};
window.addEventListener('storage',e=>{if(e.key===BRANDING_KEY){brandingCache.sync(e.newValue);if(role==='home')updateHeader();}});
window.addEventListener('storage',e=>{if(e.key==='clubhouse-owner-session-v10'&&(role==='ownership'||role==='home')){ownerAuth=null;render();}});
window.addEventListener('hashchange',()=>{readRoute();render();});
function shareURL(s){return votingURL(location.href,teamSlug,s.id);}
function html(markup){clearInterval(refreshTimer);refreshTimer=null;root.innerHTML=notice()+'<div id="error"></div>'+markup;updateHeader();}
const ownership=ownershipUI({html,request,error,success,demo,back:()=>go('home'),onOwner:club=>{ownerAuth=club;updateHeader();},onCreated:code=>{signOutTeam();teamSlug=code;localStorage.setItem(lastTeamKey,code);go('login');},onTeam:code=>{if(code!==teamSlug){signOutTeam();teamSlug=code;secret=sessionStorage.getItem(adminKey())||'';}go('dashboard');},navigate:go});
function openOwnership(v){go(v==='create'?'create':v==='recover'?'recover-team':'club');}
async function render(){try{
 clearInterval(refreshTimer);refreshTimer=null;
 const verification=new URLSearchParams(location.hash.slice(1)).get('verify');
 if(verification){role='ownership';ownership.verify(verification);return;}
 if(role==='vote'){await ballot();return;}
 if(role==='ownership'){
  if(view==='create'){const cfg=await request('/public/config');ownership.create(cfg);return;}
  if(view==='recover-team'){ownership.recover(true);return;}
  if(!getOwnerSession()){ownerAuth=null;ownership.recover();return;}
  await ownership.dashboard(view==='club-add'?'add':view==='club-settings'?'settings':view==='club-branding'?'branding':view==='club-history'?'history':view==='club-team'?'team':view==='club-select'?'select':'list',new URLSearchParams(location.search).get('manage'));return;
 }
 if(role==='admin'){
  if(view==='login'){login();return;}
  if(!secret){login();return;}
  if(view==='history'||view==='summary'||view==='match-details'){state=await request('/admin/state');teamAuth=state.team;if(view==='history')await teamHistory();else if(view==='match-details'&&state.session)await matchEditor();else if(view==='summary'&&state.session?.status==='closed')await matchSummary();else await admin();return;}
  if(view==='players'||view==='awards'||view==='review'){const next=await request('/admin/state');state=next;teamAuth=next.team;if(view==='players')await managePlayers();else if(view==='awards')await manageAwards();else if(state.session?.status==='closed')await review();else await admin();return;}
  await admin();return;
 }
  if(secret){try{state=await request('/admin/state');teamAuth=state.team;}catch(e){signOutTeam();}}
 if(getOwnerSession()){try{const {clubs}=await request('/ownership/clubs');const active=clubs.find(c=>c.code===getSelectedClub())||(clubs.length===1?clubs[0]:null);if(active){selectClub(active.code);ownerAuth={...(await request('/ownership/state')).club,clubCount:clubs.length};}else{selectClub('');ownerAuth={choose:true,clubCount:clubs.length};}}catch(e){if(e.status===401)clearOwnerSession();ownerAuth=null;}}else ownerAuth=null;
 const registration=await request('/public/config').catch(()=>({publicRegistration:false,inviteRegistration:false}));
 const signup=registration.publicRegistration?'<div class="new-club"><span>New to Clubhouse?</span> '+button('createClub','Create a club','text-button')+'</div>':registration.inviteRegistration?'<div class="new-club">'+button('createClub','Have a private pilot invitation?','text-button')+'</div>':'';
 html('<h1>Post-match voting</h1><section class="card home-card"><div class="home-title"><h2>Team Dashboard</h2></div><p>'+(teamAuth?'Signed in to '+escape(teamAuth.name)+' · '+escape(teamAuth.clubName):'Start voting, share voting links and reveal results.')+'</p>'+button('captain',teamAuth?'Open Team Dashboard':'Sign into your team','wide')+'</section><section class="card home-card"><div class="home-title"><h2>Club Management</h2></div><p>Manage teams, award categories and team access.</p>'+button('clubOwner','Manage your club','secondary wide')+'</section>'+(!registration.publicRegistration?'<p class="muted pilot-note">Private club pilot · To vote, open the link shared by your team.</p>':'')+signup);
 click('captain',()=>go('dashboard'));click('createClub',()=>go('create'));click('clubOwner',()=>go('club'));
 }catch(e){if(role==='admin'&&e.status===401){signOutTeam();login();error(e);return;}html('<section class="card"><h2>Unable to load</h2><p>'+escape(e.message)+'</p>'+button('retry','Try again','wide')+button('home','Home','secondary wide')+'</section>');click('retry',render);click('home',()=>go('home'));}
}
function nomination(c,title,icon){
 return '<section class="card"><div class="award '+c+'"><span>'+icon+'</span><div><h2>'+title+'</h2><small>Choose a nominee</small></div></div><div id="'+c+'Picker"><label for="'+c+'Search">Search for a person</label><input id="'+c+'Search" maxlength="80" placeholder="Name or nickname" autocomplete="off"><div class="candidate-list" id="'+c+'Suggestions"></div>'+button(c+'Add',"The person I want isn't listed",'secondary wide')+'<div id="'+c+'New" class="new-nominee" hidden><label for="'+c+'NewFirst">First name / known name</label><input id="'+c+'NewFirst" maxlength="80" autocomplete="off"><label for="'+c+'NewLast">Last name (optional)</label><input id="'+c+'NewLast" maxlength="80" autocomplete="off"><label for="'+c+'NewNickname">Nickname (optional)</label><input id="'+c+'NewNickname" maxlength="80" autocomplete="off"><p class="muted">This person will be saved to the shared club player list.</p><div id="'+c+'Similar"></div><div class="row">'+button(c+'Cancel','Cancel','secondary')+button(c+'Save','Add and select')+'</div></div></div><div id="'+c+'Selected" class="selected-person" hidden><div><small>Selected nominee</small><strong id="'+c+'SelectedName"></strong></div>'+button(c+'Change','Change','secondary')+'</div><label for="'+c+'Reason">Reason</label><textarea id="'+c+'Reason" name="'+c+'Reason" maxlength="500" placeholder="Why have you nominated them?" required></textarea></section>';
}
async function ballot(){
 voteBranding=null;const s=await request('/public/session?id='+encodeURIComponent(id));voteBranding=s.team.branding;
 if(localStorage.getItem('clubhouse-voted-'+id)){thanks();return;}
 if(s.status!=='open'){showClosed();return;}
 const awards=s.awards, cats=awards.map(a=>a.id);if(!cats.length)throw Error('No awards configured.');
 html('<h1>'+escape(s.label)+'</h1><p class="muted">'+escape(s.team.clubName)+' · '+escape(s.team.name)+(s.matchDate?' · '+escape(s.matchDate):'')+'</p><p>Select a nominee and give a reason for each award. No voter name is required.</p><p class="muted">Keep reasons respectful and match-related. Avoid sensitive personal information.</p><form id="voteForm">'+awards.map(a=>nomination(a.id,escape(a.label),escape(a.icon))).join('')+'<button class="wide" type="submit" disabled>Submit anonymous votes</button></form>');
 const form=document.querySelector('#voteForm'),submit=form.querySelector('[type=submit]');
 let players=playerList(s.players), selected=Object.fromEntries(cats.map(c=>[c,null])), busy=false;
 const byId=id=>players.find(p=>p.id===id);
 const el=(c,suffix)=>document.getElementById(c+suffix);
 const updateSubmit=()=>{submit.disabled=busy||cats.some(c=>!selected[c]);};
 function choose(c,p){
  selected[c]=p.id;el(c,'Picker').hidden=true;el(c,'Selected').hidden=false;
  el(c,'SelectedName').textContent=p.name+(p.nickname?' ('+p.nickname+')':'');el(c,'New').hidden=true;updateSubmit();
 }
 function clear(c){
  selected[c]=null;el(c,'Picker').hidden=false;el(c,'Selected').hidden=true;
  el(c,'Search').value='';el(c,'New').hidden=true;showResults(c);updateSubmit();
 }
 function candidateButton(p,c){
  const b=document.createElement('button');b.type='button';b.className='candidate';b.textContent=p.name+(p.nickname?' ('+p.nickname+')':'');b.onclick=()=>choose(c,p);return b;
 }
 function showResults(c){
  const q=nameKey(el(c,'Search').value),list=el(c,'Suggestions');list.replaceChildren();
  const found=players.filter(p=>!q||searchNames(p).some(n=>nameKey(n).includes(q)));
  for(const p of found)list.append(candidateButton(p,c));
  if(!found.length){const t=document.createElement('p');t.className='muted';t.textContent='No matching names. Add a new person if needed.';list.append(t);}
 }
 function newFields(c){return {firstName:cleanName(el(c,'NewFirst').value),lastName:cleanName(el(c,'NewLast').value),nickname:cleanName(el(c,'NewNickname').value)};}
 function showSimilar(c){
  const f=newFields(c),name=[f.firstName,f.lastName].filter(Boolean).join(' '),box=el(c,'Similar');box.replaceChildren();if(!name)return;
  const matches=[...new Map([...possibleExisting(name,players),...(f.nickname?possibleExisting(f.nickname,players):[])].map(p=>[p.id,p])).values()];if(!matches.length)return;
  const p=document.createElement('p');p.className='muted';p.textContent='Check whether this person is already listed:';box.append(p);
  for(const match of matches)box.append(candidateButton(match,c));
 }
 async function refresh(){
  const next=await request('/public/session?id='+encodeURIComponent(id));
  if(!form.isConnected)return;
  if(next.team?.branding&&JSON.stringify(next.team.branding)!==JSON.stringify(voteBranding)){voteBranding=next.team.branding;updateHeader();}
  if(next.status!=='open'){showClosed();return;}
  players=playerList(next.players);
  for(const c of cats){
   if(selected[c]){const p=byId(selected[c]);if(p)el(c,'SelectedName').textContent=p.name+(p.nickname?' ('+p.nickname+')':'');else clear(c);}
   else{showResults(c);if(!el(c,'New').hidden)showSimilar(c);}
  }
 }
 for(const c of cats){
  showResults(c);
  el(c,'Search').oninput=()=>showResults(c);
  el(c,'Search').onfocus=()=>refresh().catch(()=>{});
  click(c+'Change',()=>{clear(c);el(c,'Search').focus();});
  click(c+'Add',async()=>{el(c,'New').hidden=false;const [first,...last]=cleanName(el(c,'Search').value).split(' ');el(c,'NewFirst').value=first;el(c,'NewLast').value=last.join(' ');el(c,'NewNickname').value='';showSimilar(c);el(c,'NewFirst').focus();await refresh();});
  click(c+'Cancel',()=>{el(c,'New').hidden=true;});
  for(const field of ['NewFirst','NewLast','NewNickname']){el(c,field).oninput=()=>showSimilar(c);el(c,field).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el(c,'Save').click();}};}
  click(c+'Save',async()=>{
   const fields=newFields(c);if(!fields.firstName)throw Error('Enter the first name or known name.');const name=[fields.firstName,fields.lastName].filter(Boolean).join(' ');
   await refresh();if(!form.isConnected)return;
   const exact=players.find(p=>nameKey(p.name)===nameKey(name));
   if(exact){showSimilar(c);throw Error('That name is already listed. Select the existing record below.');}
   const similar=[...possibleExisting(name,players),...(fields.nickname?possibleExisting(fields.nickname,players):[])];
   if(similar.length&&!confirm('Similar names exist. Is '+name+' definitely a different person?'))return;
   try{
    const {player}=await request('/public/player',{id,...fields,confirmSimilar:similar.length>0});
    players=playerList([...players.filter(p=>p.id!==player.id),player]);choose(c,player);
    for(const other of cats)if(!selected[other])showResults(other);
   }catch(e){await refresh();throw e;}
  });
 }
 refreshTimer=setInterval(()=>{if(!document.hidden)refresh().catch(()=>{});},8000);
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;updateSubmit();
  try{
   if(cats.some(c=>!selected[c]))throw Error('Select a person for every award.');
   const b=Object.fromEntries(new FormData(form));
   const nominations=cats.map(c=>({awardId:c,playerId:selected[c],reason:b[c+'Reason'].trim()}));
   if(nominations.some(n=>!n.reason))throw Error('Enter every reason.');
   await request('/public/vote',{id,deviceToken:device(),nominations});
   localStorage.setItem('clubhouse-voted-'+id,'1');thanks();
  }catch(e){error(e);await refresh().catch(()=>{});}finally{busy=false;updateSubmit();}
 };
}
function showClosed(){
 html('<section class="card"><h1>Voting closed</h1><p>If the team organiser re-opens this session, you can vote using the same link.</p>'+button('checkVoting','Check whether voting has re-opened','secondary wide')+'</section>');
 click('checkVoting',ballot);
}
function thanks(){html('<section class="card success"><div class="tick">✓</div><h1>Votes submitted</h1><p>Thanks! The team organiser will reveal the results. No voter name was requested.</p>'+(demo?button('anotherDemo','Simulate another voter','secondary wide'):'')+'</section>');click('anotherDemo',()=>{localStorage.removeItem(tokenKey);localStorage.removeItem('clubhouse-voted-'+id);ballot();});}
function login(){
 teamAuth=null;
 html('<h1>Team sign-in</h1><section class="card"><form id="login"><label for="teamSlug">Team code</label><input id="teamSlug" required maxlength="60" pattern="'+CODE_PATTERN+'" value="'+escape(teamSlug)+'" autocapitalize="none" autocomplete="off" spellcheck="false"><label for="password">Team passphrase</label><div class="password-row"><input id="password" type="password" required autocomplete="current-password" placeholder="'+(demo?'demo':'Enter team passphrase')+'">'+button('showPassword','Show','secondary')+'</div><button class="wide" type="submit">Sign in</button></form>'+button('forgotPass','Forgot team passphrase?','text-button wide')+'</section>'+button('loginHome','Back to home','text-button wide'));
 click('showPassword',()=>{const i=document.getElementById('password'),b=document.getElementById('showPassword');i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'Show':'Hide';});
 click('forgotPass',()=>go('recover-team'));click('loginHome',()=>go('home'));
 document.querySelector('#login').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('[type=submit]')||e.target.querySelector('button.wide');submit.disabled=true;
  const next=document.querySelector('#teamSlug').value.trim().toLowerCase();if(next!==teamSlug)signOutTeam();teamSlug=next;secret=document.querySelector('#password').value;
  try{state=await request('/admin/state');teamAuth=state.team;sessionStorage.setItem(adminKey(),secret);localStorage.setItem(lastTeamKey,teamSlug);go('dashboard');}catch(e){signOutTeam();error(e);submit.disabled=false;}
 };
}
async function admin(){
 if(!secret){login();return;}
 try{state=await request('/admin/state');teamAuth=state.team;localStorage.setItem(lastTeamKey,teamSlug);}catch(e){signOutTeam();login();error(e);return;}
 const s=state.session;
 const awardSettings='<div class="settings-row"><div class="row roster-header"><div><h2>Award categories</h2><span class="muted">'+state.configuredAwards.length+' categories</span></div>'+button('manageAwards','Manage awards','secondary')+'</div></div>';
 const roster='<div class="settings-row"><div class="row roster-header"><div><h2>Club player list</h2><span class="muted">'+state.players.length+' regular players</span></div>'+button('managePlayers','Manage players','secondary')+'</div></div>';

 if(!s){
  html('<h1>Team Dashboard</h1><p>'+escape(state.team.clubName)+' · '+escape(state.team.name)+'</p><section class="card"><h2>Start voting</h2><label for="matchDate">Match date</label><input id="matchDate" type="date" value="'+localDate()+'"><label for="opposition">Opposition (optional)</label><input id="opposition" maxlength="100" placeholder="e.g. York">'+button('create','Open voting','wide')+'</section>'+'<details class="card" '+(!state.players.length?'open':'')+'><summary>Team settings &amp; players</summary>'+roster+awardSettings+'</details>'+button('logout','Sign out of team','text-button wide'));
  document.querySelector('#logout').insertAdjacentHTML('beforebegin',button('history','Past matches','secondary wide'));
  click('create',async()=>{await request('/admin/create',{matchDate:document.querySelector('#matchDate').value,opposition:document.querySelector('#opposition').value.trim()});await admin();});
 }else{
  html('<h1>'+escape(s.label)+'</h1><p>'+escape(state.team.clubName)+' · '+escape(state.team.name)+(s.matchDate?' · '+escape(s.matchDate):'')+'</p><section class="card"><span class="status '+s.status+'">'+(s.status==='open'?'Voting open':'Voting closed')+'</span><div class="count" id="ballotCount">'+state.count+'</div><p>Ballots received</p>'+button('refresh','Refresh count','secondary wide')+(s.status==='open'?'<div class="share-section"><h2>Share voting link</h2><p class="muted">Share privately with your squad. Voting closes after 24 hours unless closed sooner.</p><a class="button wide whatsapp" id="whatsapp" target="_blank" rel="noopener noreferrer" href="'+escape(whatsappURL(shareText(state.team,s),shareURL(s)))+'">Share to WhatsApp</a><div class="share-actions">'+button('copy','Copy link','secondary')+'<button type="button" class="secondary" id="qrToggle" aria-expanded="false" aria-controls="qrPanel">Show QR code</button>'+button('share','More sharing options','secondary')+'</div><div id="qrPanel" class="qr-panel" hidden><p>Scan with your phone camera to vote.</p><canvas id="voteQR" role="img" aria-label="QR code for the current voting link"></canvas><p id="qrError" class="muted" hidden>Could not generate the QR code. Use Copy link instead.</p></div><div class="linkbox">'+escape(shareURL(s))+'</div><a class="vote-form-link" target="_blank" rel="noopener noreferrer" href="'+escape(shareURL(s))+'">Open voting form</a></div>'+button('close','Close voting','wide'):button('review','Review nominees & reveal','wide')+button('summary','Match summary & sharing','secondary wide')+button('reopen','Re-open voting','secondary wide'))+'</section>'+'<details class="card" '+(!state.players.length?'open':'')+'><summary>Team settings &amp; players</summary>'+roster+awardSettings+'</details>'+'<details class="card danger-section"><summary>Discard session</summary><p>Discard this session without saving a match summary.</p>'+button('end','Discard session & votes','danger wide')+'</details>'+button('logout','Sign out of team','text-button wide'));
  document.querySelector('#logout').insertAdjacentHTML('beforebegin',button('matchDetails','Match details (optional)','secondary wide')+button('history','Past matches','secondary wide'));
  if(s.status==='closed')document.querySelector('#reopen').insertAdjacentHTML('afterend',button('finish','Finish & save match','wide'));
  click('matchDetails',()=>go('match-details'));click('summary',()=>go('summary'));click('finish',()=>go('summary'));
  const countElement=document.getElementById('ballotCount');
  let polling=false;
  const refreshCount=async()=>{if(polling||!countElement?.isConnected)return;polling=true;try{const next=await request('/admin/state');if(!countElement.isConnected)return;if(next.session?.id!==s.id||next.session?.status!==s.status){await admin();return;}countElement.textContent=next.count;}catch(e){if(e.status===401&&countElement.isConnected){signOutTeam();login();error(e);}else throw e;}finally{polling=false;}};
  click('refresh',refreshCount);
  if(s.status==='open')refreshTimer=setInterval(()=>{if(!document.hidden)refreshCount().catch(()=>{});},10000);
  if(!navigator.share)document.getElementById('share')?.setAttribute('hidden','');
  click('share',async()=>{try{await navigator.share({title:'Clubhouse · '+s.label,text:shareText(state.team,s),url:shareURL(s)});}catch(e){if(e.name!=='AbortError')throw e;}});

  let qrReady=false;
  click('qrToggle',()=>{
   const toggle=document.getElementById('qrToggle'),panel=document.getElementById('qrPanel'),canvas=document.getElementById('voteQR');
   panel.hidden=!panel.hidden;
   toggle.setAttribute('aria-expanded',String(!panel.hidden));
   toggle.textContent=panel.hidden?'Show QR code':'Hide QR code';
   if(!panel.hidden&&!qrReady){
    try{drawVotingQR(canvas,shareURL(s));qrReady=true;canvas.hidden=false;document.getElementById('qrError').hidden=true;}
    catch{canvas.hidden=true;document.getElementById('qrError').hidden=false;}
   }
  });
  click('copy',async()=>{try{await navigator.clipboard.writeText(shareURL(s));document.querySelector('#copy').textContent='Copied';}catch{prompt('Copy this link:',shareURL(s));}});
  click('close',async()=>{if(confirm('Close voting? No more votes can be submitted.')){await request('/admin/close',{id:s.id});await admin();}});
  click('review',()=>go('review'));
  click('reopen',async()=>{if(confirm('Re-open voting? Existing ballots and the original voting link will be retained. Results may change when further ballots arrive.')){await request('/admin/reopen',{id:s.id});votes=[];steps=[];stage=0;await admin();}});
  click('end',async()=>{if(confirm('Discard this session and all votes without saving a match summary?')){await request('/admin/end',{id:s.id,discard:true});await admin();}});
 }
 click('history',()=>go('history'));
 click('managePlayers',()=>go('players'));
 click('manageAwards',()=>go('awards'));
 click('logout',()=>{signOutTeam();go('home');});
}
async function manageAwards(){
 state=await request('/admin/state');
 html('<h1>Award categories</h1><p>'+escape(state.team.name)+' · Set the awards and their voting and reveal order.</p>'+(state.session?'<div class="notice">Changes apply to the next voting session. The current session keeps its existing awards.</div>':'')+'<section class="card"><form id="awardSettings"><div id="teamAwardEditor"></div><button type="submit" class="wide">Save categories</button></form></section>'+button('back','Back to dashboard','secondary wide'));
 const editor=mountAwardEditor('teamAwardEditor',state.configuredAwards);
 document.getElementById('awardSettings').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{await request('/admin/awards',{awards:editor.read()});await manageAwards();success('Award categories saved.');}catch(e){error(e);btn.disabled=false;}};
 click('back',()=>go('dashboard'));
}
async function managePlayers(editId=null,adding=false){
 state=await request('/admin/state');const list=playerList(state.players);
 const editing=editId!==null,player=editing?list.find(p=>p.id===editId):{firstName:'',lastName:'',nickname:'',name:'',aliases:[]};
 if(!player){await managePlayers();return;}
 html('<h1>Club player list</h1><p>Shared by every team in '+escape(state.team.clubName)+'. Edits affect the entire club.</p><section class="card" id="playerEditor" '+(editing||adding?'':'hidden')+'><h2>'+(editing?'Edit player':'Add player')+'</h2><form id="playerForm"><label for="playerFirst">First name / known name</label><input id="playerFirst" required maxlength="80" value="'+escape(player.firstName)+'"><label for="playerLast">Last name (optional)</label><input id="playerLast" maxlength="80" value="'+escape(player.lastName)+'"><label for="playerNickname">Nickname (optional)</label><input id="playerNickname" maxlength="80" value="'+escape(player.nickname)+'"><label for="playerAliases">Other aliases (optional)</label><input id="playerAliases" maxlength="500" value="'+escape(player.aliases.join(', '))+'" placeholder="e.g. Dave J, Jonesy"><p class="muted">Separate multiple aliases with commas.</p><button class="wide" type="submit">'+(editing?'Save changes':'Add player')+'</button></form>' +button('cancelEdit','Cancel','secondary wide')+'</section><section class="card"><div class="section-heading"><h2>People ('+list.length+')</h2>'+button('addPlayer','+ Add player','')+'</div><label for="playerSearch">Search players</label><input id="playerSearch" type="search" placeholder="Name or nickname"><div id="playerList">'+(list.length?list.map((p,i)=>'<div class="player-row" data-player-index="'+i+'"><div><strong>'+escape(p.name)+'</strong>'+((p.nickname||p.aliases.length)?'<div class="muted">'+escape([p.nickname,...p.aliases].filter(Boolean).join(', '))+'</div>':'')+'</div><div class="player-actions">'+button('edit-'+i,'Edit','secondary')+button('remove-'+i,'Remove','danger')+'</div></div>').join(''):'<p>No people yet.</p>')+'<p id="noMatches" class="muted" hidden>No matching players.</p></div></section>'+mergePanel(list)+button('back','Back to dashboard','secondary wide'));
 const form=document.querySelector('#playerForm');
 form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;try{
  const firstName=cleanName(document.querySelector('#playerFirst').value),lastName=cleanName(document.querySelector('#playerLast').value),nickname=cleanName(document.querySelector('#playerNickname').value),aliases=document.querySelector('#playerAliases').value.split(',');
  if(!firstName)throw Error('Enter a first name.');
  await request(editing?'/admin/player/edit':'/admin/player/add',{playerId:editId,firstName,lastName,nickname,aliases});await managePlayers();success(editing?'Player updated.':'Player added.');
 }catch(e){error(e);submit.disabled=false;}};
 for(let i=0;i<list.length;i++){
  click('edit-'+i,async()=>{await managePlayers(list[i].id);window.scrollTo(0,0);document.getElementById('playerFirst').focus();});
  click('remove-'+i,async()=>{if(confirm('Remove '+list[i].name+' from the shared club list?')){await request('/admin/player/remove',{playerId:list[i].id});await managePlayers();success('Player removed.');}});
 }
 click('addPlayer',async()=>{await managePlayers(null,true);document.getElementById('playerFirst').focus();window.scrollTo(0,0);});
 const search=document.getElementById('playerSearch');search.oninput=()=>{let shown=0;document.querySelectorAll('[data-player-index]').forEach(el=>{const p=list[+el.dataset.playerIndex],match=searchNames(p).some(n=>nameKey(n).includes(nameKey(search.value)));el.hidden=!match;if(match)shown++;});document.getElementById('noMatches').hidden=shown>0||!list.length;};
 click('cancelEdit',()=>managePlayers());
 wireMerge(list,managePlayers);
 click('back',()=>go('dashboard'));
}
const countLabel=(n,word)=>n+' '+word+(n===1?'':'s');
function mergePanel(list){
 if(list.length<2)return '';
 const options=list.map(p=>'<option value="'+escape(p.id)+'">'+escape(p.name)+'</option>').join('');
 return '<details class="card"><summary>Merge duplicate player records</summary><p>Only use this for the same person entered twice. All awards across the club and the shared player list will be updated. Close voting in every squad first.</p><label for="mergeFrom">Duplicate record to remove</label><select id="mergeFrom">'+options+'</select><label for="mergeTo">Correct record to keep</label><select id="mergeTo">'+options+'</select>'+button('mergePlayers','Merge records','secondary wide')+'</details>';
}
async function mergePlayers(fromId,toId,list,after){
 const from=list.find(p=>p.id===fromId),to=list.find(p=>p.id===toId);
 if(!from||!to||fromId===toId)throw Error('Choose two different player records.');
 if(!confirm('Merge '+from.name+' into '+to.name+'? All votes in every award across the club will transfer. The duplicate record will be removed and its name retained as an alias. This cannot be undone.'))return;
 await request('/admin/player/merge',{fromId,toId});await after();
}
function wireMerge(list,after){click('mergePlayers',()=>mergePlayers(document.querySelector('#mergeFrom').value,document.querySelector('#mergeTo').value,list,after));}
async function review(){
 state=await request('/admin/state');
 const result=await request('/admin/results',{id:state.session.id});votes=result.nominations;const awards=result.awards;
 const roster=playerList(state.players);
 const panel=a=>{const groups=groupVotes(votes,a.id);
  return '<section class="card"><h2>'+escape(a.label)+'</h2><p>'+countLabel(groups.length,'contender')+' · '+countLabel(votes.filter(v=>v.awardId===a.id).length,'vote')+'</p>'+groups.map(g=>'<div class="nominee-row"><strong>'+escape(g.name)+'</strong><span>'+countLabel(g.count,'vote')+'</span></div>').join('')+'</section>';
 };
 const nominated=new Set(votes.map(v=>v.playerId));
 const pairs=[],seen=new Set();
 for(const p of roster.filter(x=>nominated.has(x.id))){
  for(const q of possibleExisting(p.name,roster).filter(x=>x.id!==p.id)){
   const key=[p.id,q.id].sort().join(':');if(seen.has(key))continue;seen.add(key);pairs.push({from:p,to:q});
  }
 }
 html('<h1>Review nominees</h1><p>Votes are grouped by selected player. Only merge records if they are genuinely the same person.</p>'+awards.map(panel).join('')+
 (pairs.length?'<details class="card"><summary>Check possible duplicate records ('+pairs.length+')</summary><p>Different people with similar names should stay separate.</p>'+pairs.map((p,i)=>'<div class="match-suggestion"><strong>'+escape(p.from.name)+' / '+escape(p.to.name)+'</strong><div class="row">'+button('pair-a-'+i,'Keep '+escape(p.from.name),'secondary')+button('pair-b-'+i,'Keep '+escape(p.to.name),'secondary')+'</div></div>').join('')+'</details>':'')+
 mergePanel(roster)+button('reveal','Start results reveal','wide')+button('back','Back to dashboard','secondary wide'));
 document.querySelector('#reveal').disabled=!votes.length;if(!votes.length)document.querySelector('#reveal').insertAdjacentHTML('beforebegin','<p class="muted">No ballots to reveal. Return to the dashboard to reopen or end voting.</p>');
 pairs.forEach((p,i)=>{click('pair-a-'+i,()=>mergePlayers(p.to.id,p.from.id,roster,review));click('pair-b-'+i,()=>mergePlayers(p.from.id,p.to.id,roster,review));});
 wireMerge(roster,review);click('back',()=>go('dashboard'));click('reveal',()=>{steps=awards.flatMap(a=>revealStages(votes,a));stage=0;reveal();});
}
function reveal(){
 const s=steps[stage], winner=s.place===1, cat=escape(s.award.label), total=groupVotes(votes,s.award.id).length;
 const place=winner?(s.players.length>1?'Joint winners':'Winner'):(s.players.length>1?'Joint ':'')+ordinal(s.place)+' place';
 html('<section class="reveal"><h1>'+escape(s.award.icon)+' '+cat+'</h1><p>'+countLabel(total,'contender')+' · '+countLabel(votes.filter(v=>v.awardId===s.award.id).length,'vote')+'</p><div class="progress"><div style="width:'+((stage+1)/steps.length*100)+'%"></div></div><section class="card '+(winner?'winner':'')+'"><div class="place">'+place+'</div>'+s.players.map(g=>'<div class="nominee">'+escape(g.name)+'</div><p>'+g.count+' '+(g.count===1?'vote':'votes')+'</p>'+g.reasons.map(r=>'<div class="reason">“'+escape(r)+'”</div>').join('')).join('<hr style="border:0;border-top:1px solid #dbe4de;margin:22px 0">')+'</section><div class="row">'+button('previous','Previous','secondary')+button('next',stage===steps.length-1?'Finish':steps[stage+1].award.id!==s.award.id?'Next: '+escape(steps[stage+1].award.label):'Next contender')+'</div><p class="muted">'+(stage+1)+' of '+steps.length+'</p>'+button('exit','Return to dashboard','secondary wide')+'</section>');
 document.querySelector('#previous').disabled=stage===0;click('previous',()=>{stage--;reveal();});
 click('next',()=>{if(stage===steps.length-1)go('summary');else{stage++;reveal();}});click('exit',()=>go('dashboard'));
 window.scrollTo(0,0);
}
async function matchEditor(){
 const s=state.session;
 html('<h1>Match details</h1><p>'+escape(s.label)+' · '+escape(s.matchDate)+'</p><section class="card" id="detailsEditor"></section>'+button('back','Back to dashboard','secondary wide'));
 mountMatchDetails('detailsEditor',state.details,state.players,async details=>{await request('/admin/match-details',{id:s.id,details});});click('back',()=>go('dashboard'));
}
async function matchSummary(){
 const s=state.session,summary=await request('/admin/summary',{id:s.id});
 html('<h1>Match summary</h1><p>'+escape(s.label)+' · '+escape(s.matchDate)+'</p><details class="card"><summary>Edit match details</summary><div id="detailsEditor"></div></details><div id="social"></div>'+button('finishMatch','Finish & save match','wide')+'<p class="muted">Saves this match and its award winners, then clears individual votes and reasons. You cannot reopen after finishing.</p>'+button('back','Back to dashboard','secondary wide'));
 mountSocial('social',summary,state.team,state.preferences);
 mountMatchDetails('detailsEditor',summary.details,state.players,async details=>{const result=await request('/admin/match-details',{id:s.id,details});summary.details=result.details;mountSocial('social',summary,state.team,state.preferences);});
 click('finishMatch',async()=>{if(confirm('Finish this match and save its summary? Individual ballots and reasons will be cleared.')){await request('/admin/end',{id:s.id});go('history');}});click('back',()=>go('dashboard'));
}
async function teamHistory(){
 html('<h1>Past matches</h1><p>'+escape(state.team.name)+'</p><div id="teamHistory"></div>'+button('back','Back to dashboard','secondary wide'));click('back',()=>go('dashboard'));
 await mountHistory({host:'teamHistory',load:offset=>request('/admin/history?offset='+offset),team:state.team,prefs:state.preferences});
}
readRoute();updateHeader();render();
