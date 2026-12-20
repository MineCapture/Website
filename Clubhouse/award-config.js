export const defaultAwardLabels=['Man of the Match','Dick of the Day'];
export const awardIcon=label=>/dick of the day/i.test(label)?'🍆':'🏆';
export function validateAwards(items){
 if(!Array.isArray(items)||items.length<1||items.length>20)throw Error('Choose between 1 and 20 award categories.');
 const names=new Set(),ids=new Set();
 return items.map(item=>{
  const raw=typeof item==='string'?item:item?.label;
  const id=typeof item==='string'?null:item?.id??null;
  const label=typeof raw==='string'?raw.trim().replace(/\s+/g,' '):'';
  if(!label||label.length>80)throw Error('Each award needs a name of 1–80 characters.');
  if(names.has(label.toLowerCase()))throw Error('Award names must be different.');
  if(id!==null&&(typeof id!=='string'||!id||ids.has(id)))throw Error('Invalid or duplicate award ID.');
  names.add(label.toLowerCase());if(id!==null)ids.add(id);
  return {id,label};
 });
}
export function demoAwardConfig(items,current=[]){
 return validateAwards(items).map(({id,label},i)=>{
  if(id&&!current.some(a=>a.id===id))throw Error('Award not found. Refresh and try again.');
  return {id:id||crypto.randomUUID(),label,icon:awardIcon(label),position:i+1};
 });
}
