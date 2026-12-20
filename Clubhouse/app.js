import {mountAwardEditor} from './award-editor.js';
import {demoAwardConfig} from './award-config.js';
import {ownershipUI} from './ownership-ui.js';
import {demoOwnership,demoClubFor} from './ownership-demo.js';
import {cleanName,nameKey,normalisePlayer,playerList,possibleExisting,mergedAliases,searchNames} from './names.js';
import {groupVotes,revealStages,ordinal} from './results.js';
const root=document.querySelector('#app'),nav=document.querySelector('#nav');
const apiBase=(window.HOCKEY_API||'').replace(/\/$/,'');
const demo=!apiBase;
const tokenKey='clubhouse-device-v1';
const params=new URLSearchParams(location.search);
let teamSlug=params.get('team')||window.HOCKEY_TEAM||'stokesley';
const adminKey=()=> 'clubhouse-admin:'+teamSlug;
const demoClub=()=>demoClubFor(teamSlug);
const demoKey=()=> 'clubhouse-demo-v6:'+demoClub();
const defaultAwards=()=>[{id:'motm',label:'Man of the Match',icon:'🏆',position:1},{id:'dotd',label:'Dick of the Day',icon:'🍆',position:2}];
let refreshTimer=null;
let role=params.has('captain')?'admin':params.has('vote')?'vote':'home', id=params.get('vote'), secret=sessionStorage.getItem(adminKey())||'', state=null, votes=[], stage=0, steps=[];
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notice=()=>demo?'<div class="notice"><strong>Demo mode</strong> · Data stays in this browser. Live voting requires the Cloudflare backend.</div>':'';
const error=e=>{let el=document.querySelector('#error');if(!el){el=document.createElement('div');el.id='error';root.prepend(el);}el.className='err';el.textContent=e.message||String(e);};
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
   const row={team:{slug:club,name:legacy.team?.name||club,clubName:club==='stokesley'?'Stokesley Hockey Club':club},awards:legacy.awards||defaultAwards(),session:legacy.session||null,ballots:legacy.ballots||[]};
   if(!legacy.ballots&&legacy.session&&legacy.votes?.every(v=>v.motm_player_id&&v.dotd_player_id))row.ballots=legacy.votes.map(v=>({deviceToken:v.device_token,nominations:['motm','dotd'].map(c=>({awardId:c,playerId:v[c+'_player_id'],reason:v[c+'_reason']}))}));
   else if(!legacy.ballots)row.session=null;
   base.teams[club]=row;
  }
 }
 const row=base.teams[teamSlug]||{team:{slug:teamSlug,name:teamSlug==='stokesley'?'Stokesley Hockey 1st XI':teamSlug==='stokesley-2'?'Stokesley Hockey 2nd XI':teamSlug,clubName:club==='stokesley'?'Stokesley Hockey Club':club},awards:defaultAwards(),session:null,ballots:[]};
 if(row.session&&!row.session.awards)row.session.awards=structuredClone(row.awards);
 const d={...row,players:playerList(base.players),allTeams:base.teams,clubName:base.clubName,email:base.email,epoch:base.epoch};save(d);return d;
}
function save(d){d.allTeams[teamSlug]={team:d.team,awards:d.awards,session:d.session,ballots:d.ballots,passcode:d.passcode};localStorage.setItem(demoKey(),JSON.stringify({players:d.players,teams:d.allTeams,clubName:d.clubName,email:d.email,epoch:d.epoch}));}
async function mock(path,b){
 const d=demoData(),s=d.session;
 const getPlayer=id=>{const p=d.players.find(p=>p.id===id);if(!p)throw Error('Choose a person from the current list.');return p;};
 const add=(publicAdd=false)=>{const p=normalisePlayer({...b,id:crypto.randomUUID(),aliases:publicAdd?[]:b.aliases});
  if(d.players.some(x=>nameKey(x.name)===nameKey(p.name)))throw Error('That name is already listed. Select the existing person.');
  if(publicAdd&&!b.confirmSimilar&&(possibleExisting(p.name,d.players).length||(p.nickname&&possibleExisting(p.nickname,d.players).length)))throw Error('Check similar names before adding.');
  d.players.push(p);save(d);return {player:p};};
 if(path.startsWith('/admin/')&&secret!==(d.passcode||'demo'))throw Error('Incorrect team passphrase. Existing demo teams use demo.');
 if(path==='/admin/state')return {team:d.team,session:s,count:d.ballots.length,players:playerList(d.players),awards:s?.awards||d.awards,configuredAwards:d.awards};
 if(path==='/admin/awards'){d.awards=demoAwardConfig(b.awards,d.awards);save(d);return {ok:true};}
 if(path==='/admin/player/add')return add();
 if(path==='/admin/player/edit'){const p=getPlayer(b.playerId),next=normalisePlayer({...b,id:p.id});
  if(d.players.some(x=>x.id!==p.id&&nameKey(x.name)===nameKey(next.name)))throw Error('That name already exists. Merge the records instead.');Object.assign(p,next);save(d);return {player:p};}
 if(path==='/admin/player/remove'){const p=getPlayer(b.playerId);if(Object.values(d.allTeams).some(t=>t.ballots.some(v=>v.nominations.some(n=>n.playerId===p.id))))throw Error('This person has votes. Merge records or end the session first.');d.players=d.players.filter(x=>x.id!==p.id);save(d);return {ok:true};}
 if(path==='/admin/player/merge'){if(Object.values(d.allTeams).some(t=>t.session?.status==='open'))throw Error('Close voting in every team in the club before merging.');const source=getPlayer(b.fromId),target=getPlayer(b.toId);if(source.id===target.id)throw Error('Choose two different people.');
  for(const t of Object.values(d.allTeams))for(const v of t.ballots)for(const n of v.nominations)if(n.playerId===source.id)n.playerId=target.id;
  target.aliases=mergedAliases(source,target);d.players=d.players.filter(p=>p.id!==source.id);save(d);return {ok:true};}
 if(path==='/admin/create'){if(s)throw Error('End current session first.');d.session={id:crypto.randomUUID(),label:b.label||(b.opposition?'vs '+b.opposition:'Post-match voting'),matchDate:b.matchDate||localDate(),opposition:b.opposition||'',status:'open',awards:structuredClone(d.awards)};d.ballots=[];save(d);return d.session;}
 const sid=b?.id||new URLSearchParams(path.split('?')[1]).get('id');
 if(!s||s.id!==sid)throw Error('Voting session not found or ended.');
 if(path.startsWith('/public/session'))return {...s,team:d.team,players:playerList(d.players),awards:s.awards};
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
 if(path==='/admin/end'){d.session=null;d.ballots=[];save(d);return {ok:true};}
 if(s.status!=='closed')throw Error('Close voting first.');
 if(path==='/admin/results')return {awards:s.awards,nominations:d.ballots.flatMap(v=>v.nominations.map(n=>({...n,name:getPlayer(n.playerId).name})))};
 throw Error('Unknown action.');
}
async function request(path,b){
 if(demo)return path.startsWith('/ownership/')?demoOwnership(path,b):mock(path,b);
 const headers={};if(path.startsWith('/admin/')){headers.Authorization='Bearer '+secret;headers['X-Team']=teamSlug;}
 if(path.startsWith('/ownership/')&&sessionStorage.getItem('clubhouse-owner-token'))headers.Authorization='Bearer '+sessionStorage.getItem('clubhouse-owner-token');
 if(b!==undefined)headers['Content-Type']='application/json';
 const res=await fetch(apiBase+path,{method:b===undefined?'GET':'POST',headers,body:b===undefined?undefined:JSON.stringify(b),cache:'no-store'});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Request failed.');return data;
}
function go(r){role=r;const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('team',teamSlug);if(r==='admin')u.searchParams.set('captain','1');if(r==='vote'&&id)u.searchParams.set('vote',id);history.pushState({},'',u);render();}
nav.onclick=()=>go(role==='admin'||role==='ownership'?'home':'admin');
window.onpopstate=()=>location.reload();
window.addEventListener('hashchange',()=>location.reload());
function shareURL(s){const u=new URL(location.href);u.search='';u.searchParams.set('team',teamSlug);u.searchParams.set('vote',s.id);return u.href;}
function html(markup){clearInterval(refreshTimer);refreshTimer=null;root.innerHTML=notice()+'<div id="error"></div>'+markup;nav.textContent=role==='admin'||role==='ownership'?'Home':'Team controls';}
const ownership=ownershipUI({html,request,error,demo,back:()=>go('home'),onCreated:code=>{teamSlug=code;secret='';go('admin');}});
function openOwnership(view){role='ownership';ownership[view]();}
async function render(){try{
 const verification=new URLSearchParams(location.hash.slice(1)).get('verify');
 if(verification){role='ownership';ownership.verify(verification);return;}
 if(role==='admin'){await admin();return;}
 if(role==='vote'){await ballot();return;}
 html('<h1>Post-match voting</h1><p>Vote in your post-match awards.</p><section class="card"><h2>Ready to vote?</h2><p>Open the voting link shared by your team.</p>'+button('captain','Team controls','secondary wide')+button('createClub','Create a club and team','wide')+button('clubOwner','Manage club ownership','secondary wide')+'</section>');
 click('captain',()=>go('admin'));click('createClub',()=>openOwnership('create'));click('clubOwner',()=>openOwnership(sessionStorage.getItem('clubhouse-owner-token')?'dashboard':'recover'));
 }catch(e){html('<section class="card"><h2>Unable to load</h2><p>'+escape(e.message)+'</p>'+button('retry','Try again','wide')+'</section>');click('retry',render);}
}
function nomination(c,title,icon){
 return '<section class="card"><div class="award '+c+'"><span>'+icon+'</span><div><h2>'+title+'</h2><small>Choose a nominee</small></div></div><div id="'+c+'Picker"><label for="'+c+'Search">Search for a person</label><input id="'+c+'Search" maxlength="80" placeholder="Name or nickname" autocomplete="off"><div class="candidate-list" id="'+c+'Suggestions"></div>'+button(c+'Add',"The person I want isn't listed",'secondary wide')+'<div id="'+c+'New" class="new-nominee" hidden><label for="'+c+'NewFirst">First name / known name</label><input id="'+c+'NewFirst" maxlength="80" autocomplete="off"><label for="'+c+'NewLast">Last name (optional)</label><input id="'+c+'NewLast" maxlength="80" autocomplete="off"><label for="'+c+'NewNickname">Nickname (optional)</label><input id="'+c+'NewNickname" maxlength="80" autocomplete="off"><p class="muted">This person will be saved to the shared club player list.</p><div id="'+c+'Similar"></div><div class="row">'+button(c+'Cancel','Cancel','secondary')+button(c+'Save','Add and select')+'</div></div></div><div id="'+c+'Selected" class="selected-person" hidden><div><small>Selected nominee</small><strong id="'+c+'SelectedName"></strong></div>'+button(c+'Change','Change','secondary')+'</div><label for="'+c+'Reason">Reason</label><textarea id="'+c+'Reason" name="'+c+'Reason" maxlength="500" placeholder="Why have you nominated them?" required></textarea></section>';
}
async function ballot(){
 const s=await request('/public/session?id='+encodeURIComponent(id));
 const awards=s.awards, cats=awards.map(a=>a.id);if(!cats.length)throw Error('No awards configured.');
 if(localStorage.getItem('clubhouse-voted-'+id)){thanks();return;}
 if(s.status!=='open'){showClosed();return;}
 html('<h1>'+escape(s.label)+'</h1><p class="muted">'+escape(s.team.clubName)+' · '+escape(s.team.name)+(s.matchDate?' · '+escape(s.matchDate):'')+'</p><p>Voting is anonymous. Select a nominee and give a reason for each award.</p><form id="voteForm">'+awards.map(a=>nomination(a.id,escape(a.label),escape(a.icon))).join('')+'<button class="wide" type="submit" disabled>Submit anonymous votes</button></form>');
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
function thanks(){html('<section class="card success"><div class="tick">✓</div><h1>Votes submitted</h1><p>Thanks! Your votes are anonymous. The team organiser will reveal the results.</p>'+(demo?button('anotherDemo','Simulate another voter','secondary wide'):'')+'</section>');click('anotherDemo',()=>{localStorage.removeItem(tokenKey);localStorage.removeItem('clubhouse-voted-'+id);ballot();});}
function login(){
 html('<h1>Team access</h1><section class="card"><form id="login"><label for="teamSlug">Team code</label><input id="teamSlug" required maxlength="60" pattern="[a-z0-9][a-z0-9-]{1,59}" value="'+escape(teamSlug)+'" autocomplete="off"><label for="password">Team passphrase</label><input id="password" type="password" required autocomplete="current-password" placeholder="'+(demo?'demo':'Enter team passphrase')+'"><button class="wide">Continue</button></form>'+button('forgotPass','Forgot team passphrase?','secondary wide')+'</section>');
 click('forgotPass',()=>openOwnership('recover'));
 document.querySelector('#login').onsubmit=async e=>{e.preventDefault();teamSlug=document.querySelector('#teamSlug').value.trim().toLowerCase();secret=document.querySelector('#password').value;
  const u=new URL(location.href);u.searchParams.set('captain','1');u.searchParams.set('team',teamSlug);history.replaceState({},'',u);
  try{await request('/admin/state');sessionStorage.setItem(adminKey(),secret);await admin();}catch(e){secret='';error(e);}
 };
}
async function admin(){
 if(!secret){login();return;}
 try{state=await request('/admin/state');}catch(e){sessionStorage.removeItem(adminKey());secret='';login();error(e);return;}
 const s=state.session;
 const awardSettings='<section class="card"><div class="row roster-header"><div><h2>Award categories</h2><span class="muted">'+state.configuredAwards.length+' categories</span></div>'+button('manageAwards','Manage awards','secondary')+'</div></section>';
 const roster='<section class="card"><div class="row roster-header"><div><h2>Club player list</h2><span class="muted">'+state.players.length+' regular players</span></div>'+button('managePlayers','Manage players','secondary')+'</div></section>';

 if(!s){
  html('<h1>Team dashboard</h1><p>'+escape(state.team.clubName)+' · '+escape(state.team.name)+'</p><section class="card"><h2>Start voting</h2><label for="matchDate">Match date</label><input id="matchDate" type="date" value="'+localDate()+'"><label for="opposition">Opposition (optional)</label><input id="opposition" maxlength="100" placeholder="e.g. York">'+button('create','Open voting','wide')+'</section>'+roster+awardSettings+button('logout','Sign out','secondary wide'));
  click('create',async()=>{await request('/admin/create',{matchDate:document.querySelector('#matchDate').value,opposition:document.querySelector('#opposition').value.trim()});await admin();});
 }else{
  html('<h1>'+escape(s.label)+'</h1><p>'+escape(state.team.clubName)+' · '+escape(state.team.name)+(s.matchDate?' · '+escape(s.matchDate):'')+'</p><section class="card"><span class="status '+s.status+'">'+(s.status==='open'?'Voting open':'Voting closed')+'</span><div class="count">'+state.count+'</div><p>Ballots received</p>'+button('refresh','Refresh count','secondary wide')+(s.status==='open'?'<label>Share voting link</label><div class="linkbox">'+escape(shareURL(s))+'</div><div class="row" style="margin-top:12px">'+button('copy','Copy link','secondary')+'<a class="button secondary" target="_blank" rel="noopener" href="'+escape(shareURL(s))+'">Open voting form</a></div>'+button('close','Close voting','wide'):button('review','Review nominees & reveal','wide')+button('reopen','Re-open voting','secondary wide'))+'</section>'+roster+awardSettings+button('end','End session & clear votes','danger wide')+button('logout','Sign out','secondary wide'));
  click('refresh',admin);
  click('copy',async()=>{if(navigator.clipboard){await navigator.clipboard.writeText(shareURL(s));document.querySelector('#copy').textContent='Copied';}else prompt('Copy this link:',shareURL(s));});
  click('close',async()=>{if(confirm('Close voting? No more votes can be submitted.')){await request('/admin/close',{id:s.id});await admin();}});
  click('review',review);
  click('reopen',async()=>{if(confirm('Re-open voting? Existing ballots and the original voting link will be retained. Results may change when further ballots arrive.')){await request('/admin/reopen',{id:s.id});votes=[];steps=[];stage=0;await admin();}});
  click('end',async()=>{if(confirm('Permanently clear the current session and all votes?')){await request('/admin/end',{id:s.id});await admin();}});
 }
 click('managePlayers',()=>managePlayers());
 click('manageAwards',manageAwards);
 click('logout',()=>{secret='';sessionStorage.removeItem(adminKey());login();});
}
async function manageAwards(){
 state=await request('/admin/state');
 html('<h1>Award categories</h1><p>'+escape(state.team.name)+' · Set the awards and their voting and reveal order.</p>'+(state.session?'<div class="notice">Changes apply to the next voting session. The current session keeps its existing awards.</div>':'')+'<section class="card"><form id="awardSettings"><div id="teamAwardEditor"></div><button type="submit" class="wide">Save categories</button></form></section>'+button('back','Back to dashboard','secondary wide'));
 const editor=mountAwardEditor('teamAwardEditor',state.configuredAwards);
 document.getElementById('awardSettings').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{await request('/admin/awards',{awards:editor.read()});await admin();}catch(e){error(e);btn.disabled=false;}};
 click('back',admin);
}
async function managePlayers(editId=null){
 state=await request('/admin/state');const list=playerList(state.players);
 const editing=editId!==null,player=editing?list.find(p=>p.id===editId):{firstName:'',lastName:'',nickname:'',name:'',aliases:[]};
 if(!player){await managePlayers();return;}
 html('<h1>Club player list</h1><p>Shared by every team in '+escape(state.team.clubName)+'. Edits affect the entire club.</p><section class="card"><h2>'+(editing?'Edit player':'Add player')+'</h2><form id="playerForm"><label for="playerFirst">First name / known name</label><input id="playerFirst" required maxlength="80" value="'+escape(player.firstName)+'"><label for="playerLast">Last name (optional)</label><input id="playerLast" maxlength="80" value="'+escape(player.lastName)+'"><label for="playerNickname">Nickname (optional)</label><input id="playerNickname" maxlength="80" value="'+escape(player.nickname)+'"><label for="playerAliases">Other aliases (optional)</label><input id="playerAliases" maxlength="500" value="'+escape(player.aliases.join(', '))+'" placeholder="e.g. Dave J, Jonesy"><p class="muted">Separate multiple aliases with commas.</p><button class="wide" type="submit">'+(editing?'Save changes':'Add player')+'</button></form>'+(editing?button('cancelEdit','Cancel edit','secondary wide'):'')+'</section><section class="card"><h2>People ('+list.length+')</h2>'+(list.length?list.map((p,i)=>'<div class="player-row"><div><strong>'+escape(p.name)+'</strong>'+((p.nickname||p.aliases.length)?'<div class="muted">'+escape([p.nickname,...p.aliases].filter(Boolean).join(', '))+'</div>':'')+'</div><div class="player-actions">'+button('edit-'+i,'Edit','secondary')+button('remove-'+i,'Remove','danger')+'</div></div>').join(''):'<p>No people yet.</p>')+'</section>'+mergePanel(list)+button('back','Back to dashboard','secondary wide'));
 const form=document.querySelector('#playerForm');
 form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;try{
  const firstName=cleanName(document.querySelector('#playerFirst').value),lastName=cleanName(document.querySelector('#playerLast').value),nickname=cleanName(document.querySelector('#playerNickname').value),aliases=document.querySelector('#playerAliases').value.split(',');
  if(!firstName)throw Error('Enter a first name.');
  await request(editing?'/admin/player/edit':'/admin/player/add',{playerId:editId,firstName,lastName,nickname,aliases});await managePlayers();
 }catch(e){error(e);submit.disabled=false;}};
 for(let i=0;i<list.length;i++){
  click('edit-'+i,()=>{managePlayers(list[i].id);window.scrollTo(0,0);});
  click('remove-'+i,async()=>{if(confirm('Remove '+list[i].name+' from the shared club list?')){await request('/admin/player/remove',{playerId:list[i].id});await managePlayers();}});
 }
 click('cancelEdit',()=>managePlayers());
 wireMerge(list,managePlayers);
 click('back',admin);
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
 document.querySelector('#reveal').disabled=!votes.length;
 pairs.forEach((p,i)=>{click('pair-a-'+i,()=>mergePlayers(p.to.id,p.from.id,roster,review));click('pair-b-'+i,()=>mergePlayers(p.from.id,p.to.id,roster,review));});
 wireMerge(roster,review);click('back',admin);click('reveal',()=>{steps=awards.flatMap(a=>revealStages(votes,a));stage=0;reveal();});
}
function reveal(){
 const s=steps[stage], winner=s.place===1, cat=escape(s.award.label), total=groupVotes(votes,s.award.id).length;
 const place=winner?(s.players.length>1?'Joint winners':'Winner'):(s.players.length>1?'Joint ':'')+ordinal(s.place)+' place';
 html('<section class="reveal"><h1>'+escape(s.award.icon)+' '+cat+'</h1><p>'+countLabel(total,'contender')+' · '+countLabel(votes.filter(v=>v.awardId===s.award.id).length,'vote')+'</p><div class="progress"><div style="width:'+((stage+1)/steps.length*100)+'%"></div></div><section class="card '+(winner?'winner':'')+'"><div class="place">'+place+'</div>'+s.players.map(g=>'<div class="nominee">'+escape(g.name)+'</div><p>'+g.count+' '+(g.count===1?'vote':'votes')+'</p>'+g.reasons.map(r=>'<div class="reason">“'+escape(r)+'”</div>').join('')).join('<hr style="border:0;border-top:1px solid #dbe4de;margin:22px 0">')+'</section><div class="row">'+button('previous','Previous','secondary')+button('next',stage===steps.length-1?'Finish':steps[stage+1].award.id!==s.award.id?'Next: '+escape(steps[stage+1].award.label):'Next contender')+'</div><p class="muted">'+(stage+1)+' of '+steps.length+'</p>'+button('exit','Return to dashboard','secondary wide')+'</section>');
 document.querySelector('#previous').disabled=stage===0;click('previous',()=>{stage--;reveal();});
 click('next',()=>{if(stage===steps.length-1)admin();else{stage++;reveal();}});click('exit',admin);
 window.scrollTo(0,0);
}
render();
