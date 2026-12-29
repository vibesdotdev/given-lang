// node make.cjs stills OUT.png t1 t2 ...   |   node make.cjs film DIR FROM TO   (frames, 30 a second)
const {chromium}=require('playwright');const fs=require('fs');const [,,what,dst,...r]=process.argv
;(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>{console.log('ERR',e.message);process.exit(1)});p.on('requestfailed',q=>console.log('missing',q.url().split('/').pop()))
await p.goto('file://'+__dirname+'/film.html');await p.evaluate(()=>document.fonts.ready);
const at=async t=>p.evaluate(async t=>{show(t);await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))},t)
if(what=='stills'){const f=[];for(const t of r){await at(+t);f.push((await p.screenshot({type:'jpeg',quality:88})).toString('base64'))}
 await p.setViewportSize({width:1940,height:Math.ceil(f.length/2)*548});await p.setContent('<body style="margin:0;background:#fff;display:grid;grid-template-columns:1fr 1fr;gap:4px">'+f.map((x,i)=>`<div style="position:relative"><img src="data:image/jpeg;base64,${x}" style="width:968px;display:block"><b style="position:absolute;left:4px;top:2px;font:16px sans-serif;background:#fff">${r[i]}</b></div>`).join(''));await p.screenshot({path:dst})}
else{fs.mkdirSync(dst,{recursive:true});for(let n=+r[0];n<+r[1];n++){const f=`${dst}/${String(n).padStart(5,'0')}.jpg`;await at(n/30);await p.screenshot({path:f,type:'jpeg',quality:95})}}
await b.close()})()
