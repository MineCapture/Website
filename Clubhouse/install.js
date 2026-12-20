const install=document.getElementById('install');
let promptEvent=null;
function standalone(){return window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
if(!standalone())install.hidden=false;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;install.hidden=false;});
window.addEventListener('appinstalled',()=>{promptEvent=null;install.hidden=true;});
install.addEventListener('click',async()=>{
 if(promptEvent){const p=promptEvent;promptEvent=null;await p.prompt();return;}
 const help=document.getElementById('installHelp');help.hidden=!help.hidden;
});
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{});
