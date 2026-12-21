import {normalisePreferences,awardIncluded,textColor} from './club-preferences.js?v=0.12';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(id,label,cls='secondary wide')=>'<button type="button" id="'+id+'" class="'+cls+'">'+label+'</button>';
export function mountMatchDetails(host,details={},players=[],save){
 const el=document.getElementById(host);
 el.innerHTML='<form id="matchDetailsForm"><label for="venue">Venue (optional)</label><select id="venue"><option value="">Not specified</option>'+['home','away','neutral'].map(x=>'<option value="'+x+'" '+(details.venue===x?'selected':'')+'>'+x[0].toUpperCase()+x.slice(1)+'</option>').join('')+'</select><div class="row"><div><label for="goalsFor">Goals for</label><input id="goalsFor" type="number" min="0" max="999" step="1" value="'+esc(details.goalsFor)+'"></div><div><label for="goalsAgainst">Goals against</label><input id="goalsAgainst" type="number" min="0" max="999" step="1" value="'+esc(details.goalsAgainst)+'"></div></div><h3>Goal scorers</h3><div id="scorerRows"></div>'+btn('addScorer','+ Add scorer')+'<label for="matchComments">Match comments (optional)</label><textarea id="matchComments" maxlength="500">'+esc(details.comments)+'</textarea><button class="wide" type="submit">Save match details</button><p id="matchStatus" class="muted" role="status"></p></form>';
 const list=el.querySelector('#scorerRows'),get=id=>el.querySelector('#'+id);
 const options='<option value="">Select player</option>'+players.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
 function add(s={}){const row=document.createElement('div');row.className='scorer-row';row.innerHTML='<select aria-label="Goal scorer" required>'+options+'</select><input aria-label="Goals scored" type="number" min="1" max="999" step="1" required value="'+esc(s.goals||1)+'"><button type="button" class="secondary">Remove</button>';row.querySelector('select').value=s.playerId||'';row.querySelector('button').onclick=()=>row.remove();list.append(row);}
 (details.scorers||[]).forEach(add);get('addScorer').onclick=()=>add();
 get('matchDetailsForm').onsubmit=async e=>{e.preventDefault();const status=get('matchStatus'),submit=e.target.querySelector('[type=submit]');submit.disabled=true;try{const number=id=>get(id).value===''?null:Number(get(id).value);await save({venue:get('venue').value,goalsFor:number('goalsFor'),goalsAgainst:number('goalsAgainst'),comments:get('matchComments').value,scorers:[...list.children].map(r=>({playerId:r.querySelector('select').value,goals:Number(r.querySelector('input').value)}))});status.textContent='Match details saved.';}catch(err){status.textContent=err.message;}finally{submit.disabled=false;}};
}
export function socialContent(match,team,selected){
 const d=match.details||{},parts=[team.clubName,team.name,match.matchDate,match.opposition?'vs '+match.opposition:match.label].filter(Boolean);
 if(selected.score&&d.goalsFor!=null&&d.goalsAgainst!=null)parts.push('Full time: '+d.goalsFor+' – '+d.goalsAgainst+(d.venue?' ('+d.venue+')':''));
 if(selected.scorers&&d.scorers?.length)parts.push('Goal scorers: '+d.scorers.map(x=>x.name+(x.goals>1?' ('+x.goals+')':'')).join(', '));
 for(const a of match.winners||[])if(selected.awardIds.includes(a.id))parts.push(a.label+': '+a.names.join(' & '));
 if(selected.comments&&d.comments)parts.push(d.comments);
 return parts;
}
export function mountSocial(host,match,team,prefs){
 const root=document.getElementById(host),p=normalisePreferences(prefs),d=match.details||{},winners=match.winners||[];
 root.innerHTML='<section class="card"><h2>Choose what to share</h2>'+[['score','Match score',d.goalsFor!=null],['scorers','Goal scorers',d.scorers?.length],['comments','Match comments',d.comments]].filter(x=>x[2]).map(([k,label])=>'<label class="check-row"><input type="checkbox" data-field="'+k+'" '+(p.social[k]?'checked':'')+'>'+label+'</label>').join('')+winners.map((a,i)=>'<label class="check-row"><input type="checkbox" data-winner="'+i+'" '+(awardIncluded(p.social,a)?'checked':'')+'>'+esc(a.label)+'</label>').join('')+'</section><section class="card"><h2>Social post preview</h2><canvas id="socialCanvas" aria-label="Match summary graphic" role="img"></canvas><p id="socialStatus" class="muted" role="status"></p>'+btn('shareImage','Share match image','wide')+btn('downloadImage','Download image')+btn('copySummary','Copy match summary')+'</section>';
 const get=id=>root.querySelector('#'+id),canvas=get('socialCanvas');let blob=null,shareText='',generation=0,logo=null,logoPending=!!p.branding.logo;
 const selected=()=>({...Object.fromEntries([...root.querySelectorAll('[data-field]')].map(x=>[x.dataset.field,x.checked])),awardIds:[...root.querySelectorAll('[data-winner]:checked')].map(x=>winners[+x.dataset.winner].id)});
 const status=message=>get('socialStatus').textContent=message;
 function render(){
  const stamp=++generation,s=selected(),parts=socialContent(match,team,s),b=p.branding;shareText=parts.join('\n')+'\nPowered by Clubhouse';
  const ctx=canvas.getContext('2d'),width=1080,pad=72,bodyWidth=width-pad*2;
  if(!ctx){status('Image generation unavailable. Copy the match summary instead.');return;}
  function lines(text,font,max){ctx.font=font;const out=[];let line='';for(const word of String(text).split(/\s+/)){if(ctx.measureText(word).width>max){if(line){out.push(line);line='';}let piece='';for(const c of word){if(piece&&ctx.measureText(piece+c).width>max){out.push(piece);piece='';}piece+=c;}line=piece;}else if(line&&ctx.measureText(line+' '+word).width>max){out.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)out.push(line);return out;}
  const foreground=textColor(b.primary),sections=[];
  const add=(text,font,step,gap=18,kind='normal')=>sections.push({font,lines:lines(text,font,bodyWidth),step,gap,kind});
  add(team.clubName||'Clubhouse','bold 58px system-ui',72,10);
  add(team.name,'500 40px system-ui',52,18);
  add([match.matchDate,match.opposition?'vs '+match.opposition:match.label].filter(Boolean).join(' · '),'500 36px system-ui',48,28);
  if(s.score&&d.goalsFor!=null&&d.goalsAgainst!=null){
   add('FULL TIME'+(d.venue?' · '+d.venue.toUpperCase():''),'bold 32px system-ui',42,4,'scoreHeading');
   add(d.goalsFor+' – '+d.goalsAgainst,'bold 132px system-ui',150,28,'score');
  }
  if(s.scorers&&d.scorers?.length){add('GOAL SCORERS','bold 30px system-ui',40,6,'label');add(d.scorers.map(x=>x.name+(x.goals>1?' ('+x.goals+')':'')).join(' · '),'500 42px system-ui',54,28);}
  for(const award of winners)if(s.awardIds.includes(award.id)){add(award.label.toUpperCase(),'bold 30px system-ui',40,6,'label');add(award.names.join(' & '),'bold 45px system-ui',58,28);}
  if(s.comments&&d.comments)add(d.comments,'500 38px system-ui',50,30);
  const logoH=logo?140:0,total=pad*2+logoH+sections.reduce((n,r)=>n+r.lines.length*r.step+r.gap,0)+68;
  canvas.width=width;canvas.height=Math.max(1080,total);ctx.fillStyle=b.primary;ctx.fillRect(0,0,width,canvas.height);ctx.fillStyle=b.secondary;ctx.fillRect(0,0,width,20);
  let y=pad;if(logo){const scale=Math.min(112/logo.width,112/logo.height);ctx.drawImage(logo,pad,y,logo.width*scale,logo.height*scale);y+=logoH;}
  ctx.textBaseline='top';for(const sec of sections){ctx.fillStyle=foreground;ctx.globalAlpha=sec.kind==='label'?.82:1;ctx.font=sec.font;for(const line of sec.lines){ctx.fillText(line,pad,y);y+=sec.step;}y+=sec.gap;}ctx.globalAlpha=1;
  ctx.fillStyle=b.secondary;ctx.fillRect(0,canvas.height-68,width,68);ctx.font='500 29px system-ui';ctx.fillStyle=textColor(b.secondary);ctx.fillText('Powered by Clubhouse',pad,canvas.height-53);
  blob=null;get('shareImage').disabled=get('downloadImage').disabled=true;canvas.toBlob(result=>{if(stamp!==generation)return;blob=result;get('downloadImage').disabled=!blob||logoPending;get('shareImage').disabled=!blob||logoPending;},'image/png');
 }
 root.querySelectorAll('input').forEach(x=>x.onchange=render);
 get('downloadImage').onclick=()=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='clubhouse-match-'+match.matchDate+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 get('shareImage').onclick=async()=>{if(!blob)return;try{const file=new File([blob],'clubhouse-match.png',{type:'image/png'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Clubhouse match summary'});}else{get('downloadImage').click();status('Image downloaded. Attach it to your social post.');}}catch(e){if(e.name!=='AbortError')status('Sharing unavailable. Download the image instead.');}};
 get('copySummary').onclick=async()=>{try{await navigator.clipboard.writeText(shareText);status('Summary copied.');}catch{prompt('Copy match summary:',shareText);}};
 render();if(bLogo(p)){const image=new Image();image.onload=()=>{logo=image;logoPending=false;render();};image.onerror=()=>{logoPending=false;render();status('Logo could not be displayed.');};image.src=p.branding.logo;}
}
const bLogo=p=>!!p.branding.logo;
export async function mountHistory({host,load,team,prefs,onDelete}){
 const root=document.getElementById(host);let offset=0;
 async function page(){
  const data=await load(offset);root.innerHTML='<section class="card"><h2>Past matches</h2>'+(data.matches.length?data.matches.map((m,i)=>'<div class="team-item"><div><strong>'+esc(m.label)+'</strong><small>'+esc(m.matchDate)+(m.details?.goalsFor!=null?' · '+m.details.goalsFor+' – '+m.details.goalsAgainst:'')+'</small></div>'+btn('history-'+i,'View','secondary')+'</div>').join(''):'<p>No saved matches yet.</p>')+'<div class="row">'+(offset?btn('historyPrev','Previous','secondary'):'')+(data.next!=null?btn('historyNext','Next','secondary'):'')+'</div><p id="historyError" role="status"></p></section>';
  const get=id=>root.querySelector('#'+id);
  data.matches.forEach((m,i)=>get('history-'+i).onclick=()=>{root.innerHTML='<h2>'+esc(m.label)+' · '+esc(m.matchDate)+'</h2><div id="archiveSocial"></div>'+btn('historyBack','Back to past matches')+(onDelete?btn('historyDelete','Delete saved match','danger wide'):'');mountSocial('archiveSocial',m,team,prefs);get('historyBack').onclick=page;if(onDelete)get('historyDelete').onclick=async()=>{if(confirm('Permanently delete this saved match summary?')){try{await onDelete(m.id);await page();}catch(e){alert(e.message);}}};});
  if(get('historyPrev'))get('historyPrev').onclick=()=>{offset=Math.max(0,offset-20);page().catch(e=>alert(e.message));};if(get('historyNext'))get('historyNext').onclick=()=>{offset=data.next;page().catch(e=>alert(e.message));};
 }
 await page();
}
