import {mountAwardEditor} from './award-editor.js';
import {CODE_PATTERN,makeCode,duplicateClubWarning} from './club-config.js';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ownerKey='clubhouse-owner-token',clubKey='clubhouse-last-club';
const btn=(id,label,cls='secondary wide')=>'<button type="button" id="'+id+'" class="'+cls+'">'+label+'</button>';
const input=(id,label,attrs='')=>'<label for="'+id+'">'+label+'</label><input id="'+id+'" name="'+id+'" '+attrs+'>';
const code=(id,label,value='')=>input(id,label,'required pattern="'+CODE_PATTERN+'" maxlength="60" value="'+escape(value)+'" autocapitalize="none" autocomplete="off" spellcheck="false"');
const pass=()=>'<label for="passcode">Team passphrase</label><div class="password-row"><input id="passcode" name="passcode" type="password" minlength="10" maxlength="128" required autocomplete="new-password">'+btn('showPass','Show','secondary')+'</div><p class="muted">At least 10 characters. Share only with trusted team organisers.</p>';
const team=()=>input('teamName','Team name','required maxlength="100" placeholder="e.g. 1st XI"')+code('teamCode','Team code')+pass()+'<h3>Award categories</h3><div id="createAwardEditor"></div>';
const teamData=(b,editor)=>({...b,awards:editor.read().map(a=>a.label)});
export function ownershipUI({html,request,error,success,back,onCreated,demo,onOwner,onTeam,navigate}){
 function wire(id,fn){const el=document.getElementById(id);if(el)el.onclick=async()=>{try{el.disabled=true;await fn();}catch(e){error(e);}finally{el.disabled=false;}};}
 function form(id,fn){const f=document.getElementById(id);f.onsubmit=async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(f));const submit=f.querySelector('[type=submit]');submit.disabled=true;try{await fn(b);}catch(e){error(e);}finally{submit.disabled=false;}};}
 function wrap(title,inner,backLabel='Back to home',backAction=back){html('<h1>'+title+'</h1>'+(demo?'<p class="muted">Demo only: use test details, not your real passphrase or email.</p>':'')+inner+btn('ownershipBack',backLabel,'text-button wide'));wire('ownershipBack',backAction);}
 function showPass(){wire('showPass',()=>{const i=document.getElementById('passcode'),b=document.getElementById('showPass');i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'Show':'Hide';});}
 function checkEmail(r,msg){wrap('Check your email','<section class="card"><p>'+msg+'</p><p class="muted">The link expires after 30 minutes. Check your junk folder if it does not arrive.</p>'+(r.demoLink?'<p class="muted">Demo email preview — no actual email was sent.</p><a class="button wide" href="'+escape(r.demoLink)+'">Open simulated email link</a>':'')+'</section>');}
 function suggestCode(club){
  const teamCode=document.getElementById('teamCode'),teamName=document.getElementById('teamName'),clubName=document.getElementById('clubName'),clubCode=document.getElementById('clubCode');
  let teamTouched=false,clubTouched=false;
  if(!teamCode||!teamName)return;
  teamCode.oninput=()=>teamTouched=true;
  const updateTeam=()=>{if(!teamTouched)teamCode.value=makeCode([clubCode?.value||club||'',teamName.value].join('-'));};
  if(clubCode)clubCode.oninput=()=>{clubTouched=true;updateTeam();};
  if(clubName)clubName.oninput=()=>{if(!clubTouched)clubCode.value=makeCode(clubName.value);updateTeam();const warning=document.getElementById('duplicateWarning');if(warning){warning.hidden=true;document.getElementById('differentClub').checked=false;}};
  teamName.oninput=updateTeam;
 }
 function create(){
  wrap('Create a club','<form id="createClub"><section class="card"><h2>Club details</h2>'+input('clubName','Club name','required maxlength="100" placeholder="e.g. Stokesley Hockey Club"')+code('clubCode','Club code')+'<p class="muted">Use this code to access Club Management.</p>'+input('email','Club recovery email','type="email" required maxlength="254"')+'<p class="muted">Use a mailbox the club can retain access to.</p><div id="duplicateWarning" class="notice" hidden><strong>A similar club already exists.</strong><p>If it is your club, use Club Management instead.</p><label class="check-row"><input id="differentClub" type="checkbox">This is a genuinely different club</label></div></section><section class="card"><h2>First team</h2>'+team()+'<button class="wide" type="submit">Create club</button></section></form>');
  const editor=mountAwardEditor('createAwardEditor');showPass();suggestCode();
  form('createClub',async b=>{try{checkEmail(await request('/ownership/create',{...teamData(b,editor),confirmDuplicate:document.getElementById('differentClub').checked}),'Open the verification link to finish creating your club and first team.');}catch(e){if(e.message===duplicateClubWarning){const w=document.getElementById('duplicateWarning');w.hidden=false;w.scrollIntoView({block:'center'});return;}throw e;}});
 }
 function recover(byTeam=false){
  wrap(byTeam?'Recover team access':'Club Management','<section class="card"><h2>'+ (byTeam?'Reset a team passphrase':'Sign into your club')+'</h2><form id="recoverClub">'+code(byTeam?'teamCode':'clubCode',byTeam?'Team code':'Club code',byTeam?'':localStorage.getItem(clubKey)||'')+'<p>We’ll send a one-time sign-in link to the club’s verified recovery email.</p><button class="wide" type="submit">Email sign-in link</button></form>'+btn('recoverySwitch',byTeam?'Use club code instead':'Forgot club code? Use a team code','text-button wide')+'</section>');
  wire('recoverySwitch',()=>recover(!byTeam));
  form('recoverClub',async b=>{checkEmail(await request('/ownership/request',b),'If the club has a verified recovery address, a sign-in link will be sent to it.');});
 }
 async function dashboard(view='list',teamCode=''){
  let d;try{d=await request('/ownership/state');}catch(e){sessionStorage.removeItem(ownerKey);onOwner(null);recover();error(e);return;}
  const club=d.club;onOwner(club);if(club.code)localStorage.setItem(clubKey,club.code);
  const heading='<p>'+escape(club.name)+' · Club code <strong>'+escape(club.code||'')+'</strong></p>';
  const selected=d.teams.find(t=>t.slug===teamCode);
  const list=()=>navigate('club');
  if(view==='team'&&selected){
   wrap(escape(selected.name),heading+'<section class="card"><h2>Team access</h2><p>Team code: <strong>'+escape(selected.slug)+'</strong></p>'+btn('openTeam','Open Team Dashboard','wide')+'<details class="inline-details"><summary>Reset team passphrase</summary><form id="resetPass">'+pass()+'<button class="wide" type="submit">Reset passphrase</button></form></details></section><section class="card"><h2>Award categories</h2><p class="muted">Changes apply to future sessions only.</p><form id="ownerAwards"><div id="ownerAwardEditor"></div><button class="wide" type="submit">Save categories</button></form></section>','Back to club management',list);
   showPass();wire('openTeam',()=>onTeam(selected.slug));const editor=mountAwardEditor('ownerAwardEditor',selected.awards);
   form('resetPass',async b=>{if(!confirm('Reset this team’s passphrase? The previous passphrase will stop working.'))return;await request('/ownership/reset',{teamCode:selected.slug,passcode:b.passcode});await dashboard('team',selected.slug);success('Team passphrase reset.');});
   form('ownerAwards',async()=>{await request('/ownership/awards',{teamCode:selected.slug,awards:editor.read()});await dashboard('team',selected.slug);success('Award categories saved.');});
  }else if(view==='add'){
   wrap('Add a team',heading+'<section class="card"><form id="addTeam">'+team()+'<button class="wide" type="submit">Create team</button></form></section>','Back to club management',list);
   const editor=mountAwardEditor('createAwardEditor');suggestCode(club.code||club.name);showPass();
   form('addTeam',async b=>{await request('/ownership/add-team',teamData(b,editor));await navigate('club');success('Team created.');});
  }else if(view==='settings'){
   wrap('Club settings',heading+'<section class="card"><h2>Recovery email</h2><p>'+escape(club.email)+'</p><details class="inline-details"><summary>Transfer club ownership</summary><form id="transferOwner">'+input('email','New recovery email','type="email" required maxlength="254"')+'<p class="muted">The new address must confirm before ownership changes. Previous ownership links will stop working.</p><button class="wide" type="submit">Send transfer confirmation</button></form></details></section>','Back to club management',list);
   form('transferOwner',async b=>checkEmail(await request('/ownership/transfer',b),'The new recovery email must confirm the transfer to take ownership.'));
  }else{
   wrap('Club Management',heading+'<section class="card"><div class="section-heading"><h2>Teams</h2>'+btn('addSquad','+ Add team','')+'</div>'+d.teams.map((t,i)=>'<div class="team-item"><div><strong>'+escape(t.name)+'</strong><small>'+escape(t.slug)+'</small></div>'+btn('manage-'+i,'Manage','secondary')+'</div>').join('')+'</section><section class="card settings-link">'+btn('clubSettings','Club settings','secondary wide')+'</section>'+btn('ownerLogout','Sign out of club','text-button wide'));
   wire('addSquad',()=>navigate('club-add'));wire('clubSettings',()=>navigate('club-settings'));d.teams.forEach((t,i)=>wire('manage-'+i,()=>navigate('club-team',t.slug)));
   wire('ownerLogout',async()=>{try{await request('/ownership/logout',{});}finally{sessionStorage.removeItem(ownerKey);onOwner(null);back();}});
  }
 }
 function verify(token){wrap('Confirm email action','<section class="card"><p>Confirm to complete the one-time action requested by email.</p>'+btn('verifyNow','Confirm','wide')+'</section>');wire('verifyNow',async()=>{
  const r=await request('/ownership/verify',{token});
  const u=new URL(location.href);u.hash='';history.replaceState({},'',u);
  if(r.kind==='created'){sessionStorage.removeItem(ownerKey);onOwner(null);if(r.clubCode)localStorage.setItem(clubKey,r.clubCode);wrap('Club created','<section class="card"><h2>'+escape(r.clubName||'Your club')+'</h2><p>Club code: <strong>'+escape(r.clubCode||'')+'</strong><br>Team code: <strong>'+escape(r.teamCode)+'</strong></p><p>Use your team passphrase to start voting.</p>'+btn('startNew','Open Team Dashboard','wide')+btn('manageNew','Club Management')+'</section>');wire('startNew',()=>onCreated(r.teamCode));wire('manageNew',()=>navigate('club'));}
  else if(r.kind==='owner'){sessionStorage.setItem(ownerKey,r.token);navigate('club');}
  else{sessionStorage.removeItem(ownerKey);onOwner(null);wrap('Ownership transferred','<section class="card"><p>The new recovery email now owns the club. Request a new sign-in link when needed.</p></section>');}
 });}
 return {create,recover,dashboard,verify};
}
