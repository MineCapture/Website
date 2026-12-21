import {validateAwards,defaultAwardLabels} from './award-config.js?v=0.12';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountAwardEditor(id,initial=defaultAwardLabels){
 const root=document.getElementById(id);
 let items=initial.map(a=>typeof a==='string'?{label:a}:{id:a.id,label:a.label});
 function render(){
  root.innerHTML='<div class="award-list">'+items.map((a,i)=>'<div class="award-edit-row"><label for="'+id+'-'+i+'">Award '+(i+1)+'</label><input id="'+id+'-'+i+'" value="'+escape(a.label)+'" placeholder="e.g. Player of the Match" maxlength="80" required><div class="award-actions"><button type="button" class="secondary" data-move="-1" data-index="'+i+'" aria-label="Move award '+(i+1)+' up" '+(i===0?'disabled':'')+'>↑</button><button type="button" class="secondary" data-move="1" data-index="'+i+'" aria-label="Move award '+(i+1)+' down" '+(i===items.length-1?'disabled':'')+'>↓</button><button type="button" class="secondary" data-remove="'+i+'" '+(items.length===1?'disabled':'')+'>Remove</button></div></div>').join('')+'</div><button type="button" class="secondary wide" data-add '+(items.length>=20?'disabled':'')+'>+ Add award category</button>';
  items.forEach((a,i)=>{document.getElementById(id+'-'+i).oninput=e=>a.label=e.target.value;});
  root.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const i=+b.dataset.index,j=i+(+b.dataset.move);[items[i],items[j]]=[items[j],items[i]];render();});
  root.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{items.splice(+b.dataset.remove,1);render();});
  root.querySelector('[data-add]').onclick=()=>{items.push({label:''});render();document.getElementById(id+'-'+(items.length-1)).focus();};
 }
 render();
 return {read:()=>validateAwards(items)};
}
