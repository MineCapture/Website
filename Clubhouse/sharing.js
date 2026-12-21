import {QRCode,QRErrorCorrectLevel} from './vendor/qrcode.js?v=0.12';

// Share only the public ballot URL, never the dashboard query or fragment.
export function votingURL(pageURL,team,sessionId){
 const url=new URL(pageURL);
 url.search='';url.hash='';
 url.searchParams.set('team',team);
 url.searchParams.set('vote',sessionId);
 return url.href;
}
export function shareText(team,session){
 return ['🏆 Post-match voting is open!', [team.clubName,team.name].filter(Boolean).join(' · '), session.label, '', 'Cast your anonymous votes here:'].filter((line,i)=>line||i===3).join('\n');
}
export function whatsappURL(text,url){
 return 'https://wa.me/?text='+encodeURIComponent(text+'\n'+url);
}
export function qrMatrix(url){
 // URL.href is ASCII (Unicode path/query data is percent-encoded).
 const qr=new QRCode(-1,QRErrorCorrectLevel.M);
 qr.addData(url);
 qr.make();
 return qr.modules;
}
export function drawVotingQR(canvas,url){
 const cells=qrMatrix(url),size=cells.length,quiet=4,scale=8;
 canvas.width=canvas.height=(size+quiet*2)*scale;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('QR code could not be displayed. Use Copy link instead.');
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#000000';
 cells.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)ctx.fillRect((x+quiet)*scale,(y+quiet)*scale,scale,scale);}));
}
