// Twenty real browsers, one click each at the same moment.   node twenty.cjs PORT ok|broken
const {chromium}=require('playwright');const D=__dirname+'/film/shots/20/',U='http://127.0.0.1:'+process.argv[2],k=process.argv[3]
const N=['Ana','Ben','Cleo','Dev','Eli','Fay','Gus','Hana','Ivo','June','Kai','Lena','Marco','Nora','Omar','Pia','Rosa','Sofia','Tom','Yara']
;(async()=>{require('fs').mkdirSync(D,{recursive:true});const b=await chromium.launch();const ps=[]
for(const n of N){const p=await(await b.newContext({viewport:{width:560,height:640},deviceScaleFactor:1.5})).newPage();await p.goto(U);await p.getByRole('button',{name:'Friday, January 1'}).click();await p.getByRole('button',{name:'10:00',exact:true}).click();await p.getByLabel('Your name').fill(n);await p.addStyleTag({content:'*{caret-color:transparent!important}'});ps.push(p)}
await ps[0].waitForTimeout(400);if(k=='ok')for(let i=0;i<20;i++)await ps[i].screenshot({path:D+'b'+i+'.jpg',type:'jpeg',quality:90});console.log(JSON.stringify(await ps[0].getByRole('button',{name:'Book it'}).boundingBox()))
await Promise.all(ps.map(p=>p.getByRole('button',{name:'Book it'}).click()));await ps[0].waitForTimeout(1500)
let got=0;for(let i=0;i<20;i++){const t=(await ps[i].locator('body').innerText()).replace(/\s+/g,' ');const y=t.includes('See you Friday');got+=y;await ps[i].screenshot({path:D+k+i+'.jpg',type:'jpeg',quality:90});if(y)console.log(i,N[i],t.slice(-60))}
console.log(k,'got it:',got);const s=await fetch(U+'/api/kim/days');console.log(s.status);await b.close()})().catch(e=>{console.log(e.message);process.exit(1)})
