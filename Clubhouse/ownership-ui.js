import {mountAwardEditor} from './award-editor.js';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ownerKey='clubhouse-owner-token';
const btn=(id,label,cls='secondary wide')=>'<button type="button" id="'+id+'" class="'+cls+'">'+label+'</button>';
const input=(id,label,attrs='')=>'<label for="'+id+'">'+label+'</label><input id="'+id+'" name="'+id+'" '+attrs+'>';
const pass=()=>input('passcode','Team passphrase (at least 10 characters)','type="password" minlength="10" maxlength="128" required autocomplete="new-password"');
const team=()=>input('teamName','Team name','required maxlength="100" placeholder="e.g. 1st XI"')+input('teamCode','Unique team code','required pattern="[a-z0-9][a-z0-9-]{1,59}" maxlength="60" placeholder="e.g. stokesley-1"')+pass()+'<h3>Award categories</h3><div id="createAwardEditor"></div>';
const teamData=(b,editor)=>({...b,awards:editor.read().map(a=>a.label)});
export function ownershipUI({html,request,error,back,onCreated,demo}){
 function wire(id,fn){const el=document.getElementById(id);if(el)el.onclick=async()=>{try{el.disabled=true;await fn();}catch(e){error(e);}finally{el.disabled=false;}};}
 function form(id,fn){const f=document.getElementById(id);f.onsubmit=async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(f));const submit=f.querySelector('[type=submit]');submit.disabled=true;try{await fn(b);}catch(e){error(e);submit.disabled=false;}};}
 function wrap(title,inner){html('<h1>'+title+'</h1>'+(demo?'<p class="muted">Demo only: use test details, not your real passphrase or email.</p>':'')+inner+btn('ownershipBack','Back to home'));wire('ownershipBack',back);}
 function checkEmail(r,msg){wrap('Check your email','<section class="card"><p>'+msg+'</p>'+(r.demoLink?'<p class="muted">Demo email preview — no actual email was sent.</p><a class="button wide" href="'+escape(r.demoLink)+'">Open simulated email link</a>':'')+'</section>');}
 function suggestCode(club){const code=document.getElementById('teamCode'),teamName=document.getElementById('teamName'),clubName=document.getElementById('clubName');if(!code||!teamName)return;let touched=false;code.oninput=()=>{touched=true;};const update=()=>{if(!touched)code.value=[clubName?.value||club||'',teamName.value].join('-').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/g,'');};teamName.oninput=update;if(clubName)clubName.oninput=update;}
 function create(){wrap('Create your club','<section class="card"><form id="createClub">'+input('clubName','Club name','required maxlength="100"')+input('email','Club recovery email','type="email" required maxlength="254"')+'<p class="muted">Used only to verify and recover club ownership. Players do not need accounts.</p>'+team()+'<button class="wide" type="submit">Create club</button></form></section>');const editor=mountAwardEditor('createAwardEditor');form('createClub',async b=>checkEmail(await request('/ownership/create',teamData(b,editor)),'Open the verification link to finish creating your club and first team.'));suggestCode();}
 function recover(){wrap('Manage club ownership','<section class="card"><form id="recoverClub">'+input('teamCode','Existing team code','required pattern="[a-z0-9][a-z0-9-]{1,59}"')+'<p class="muted">We’ll send a one-time link to the verified club recovery email, if configured.</p><button class="wide" type="submit">Send ownership link</button></form></section>');form('recoverClub',async b=>checkEmail(await request('/ownership/request',b),'If this team has a verified recovery address, a link will be sent to it.'));}
 async function dashboard(){
  let d;try{d=await request('/ownership/state');}catch(e){sessionStorage.removeItem(ownerKey);recover();error(e);return;}
  const opts=d.teams.map(t=>'<option value="'+escape(t.slug)+'">'+escape(t.name)+'</option>').join('');
  wrap('Club ownership','<section class="card"><h2>'+escape(d.club.name)+'</h2><p>Recovery email: '+escape(d.club.email)+'</p><form id="resetPass"><label for="resetTeam">Team</label><select id="resetTeam" name="teamCode" required>'+opts+'</select>'+pass()+'<button class="wide" type="submit">Reset team passphrase</button></form></section><details class="card"><summary>Manage award categories</summary><form id="ownerAwards"><label for="awardTeam">Team</label><select id="awardTeam" name="teamCode">'+opts+'</select><p class="muted">Changes apply to future voting sessions only.</p><div id="ownerAwardEditor"></div><button class="wide" type="submit">Save categories</button></form></details><details class="card"><summary>Add another squad</summary><form id="addTeam">'+team().replaceAll('id="passcode"','id="addPasscode"').replace('for="passcode"','for="addPasscode"')+'<button class="wide" type="submit">Create team</button></form></details><details class="card"><summary>Transfer club ownership</summary><form id="transferOwner">'+input('email','New recovery email','type="email" required maxlength="254"')+'<p class="muted">The new address must confirm. After confirmation previous ownership links stop working. Reset team passphrases if people have left.</p><button class="wide" type="submit">Send transfer confirmation</button></form></details>'+btn('ownerLogout','Sign out'));
  form('resetPass',async b=>{if(!confirm('Reset this team’s shared passphrase? The old passphrase will stop working.'))return;await request('/ownership/reset',b);await dashboard();document.getElementById('error').textContent='Team passphrase reset.';});
  const createEditor=mountAwardEditor('createAwardEditor');
  let ownerEditor;const teamSelect=document.getElementById('awardTeam');
  const loadAwards=()=>{ownerEditor=mountAwardEditor('ownerAwardEditor',d.teams.find(t=>t.slug===teamSelect.value)?.awards||[]);};
  loadAwards();teamSelect.onchange=loadAwards;
  form('ownerAwards',async b=>{await request('/ownership/awards',{teamCode:b.teamCode,awards:ownerEditor.read()});await dashboard();document.getElementById('error').textContent='Award categories saved.';});
  form('addTeam',async b=>{await request('/ownership/add-team',teamData(b,createEditor));await dashboard();});
  form('transferOwner',async b=>checkEmail(await request('/ownership/transfer',b),'The new recovery email must confirm the transfer to take ownership.'));
  suggestCode(d.club.name);wire('ownerLogout',async()=>{try{await request('/ownership/logout',{});}finally{sessionStorage.removeItem(ownerKey);back();}});
 }
 function verify(token){wrap('Confirm email action','<section class="card"><p>Confirm to complete the one-time ownership action requested through email.</p>'+btn('verifyNow','Confirm','wide')+'</section>');wire('verifyNow',async()=>{
  const r=await request('/ownership/verify',{token});
  const u=new URL(location.href);u.hash='';history.replaceState({},'',u);
  if(r.kind==='created'){wrap('Club created','<section class="card"><p>Your team is ready. Use team code <strong>'+escape(r.teamCode)+'</strong> and the passphrase you chose to start voting.</p>'+btn('startNew','Team controls','wide')+'</section>');wire('startNew',()=>onCreated(r.teamCode));}
  else if(r.kind==='owner'){sessionStorage.setItem(ownerKey,r.token);await dashboard();}
  else{sessionStorage.removeItem(ownerKey);wrap('Ownership transferred','<section class="card"><p>The new recovery email now owns the club. Request a new ownership link when needed.</p></section>');}
 });}
 return {create,recover,dashboard,verify};
}
