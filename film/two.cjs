const {chromium}=require('playwright');const cp=require('child_process');(async()=>{
const S='/tmp/claude-0/s/720462579639/scratchpad';const st=cp.spawn('node',[S+'/rel/st/package/dist/given-studio.js','--browser',S+'/v/two/barbershop'],{env:{...process.env,PATH:S+'/rel/n:'+process.env.PATH,GIVEN_PROGRAM:S+'/rel/n/given',BROWSER:'true'}});
let o='';st.stdout.on('data',d=>o+=d);st.stderr.on('data',d=>o+=d);
const end=c=>{st.kill('SIGINT');setTimeout(()=>process.exit(c),1500)};setTimeout(()=>{console.log('late',o);end(1)},105000);
while(!/http:\S+/.test(o))await new Promise(r=>setTimeout(r,200));const url=o.match(/http:\S+/)[0];
const b=await chromium.launch();const p=await(await b.newContext({viewport:{width:1500,height:800},deviceScaleFactor:2})).newPage();const w=ms=>p.waitForTimeout(ms);
await p.goto(url);await w(2500);await p.getByRole('button',{name:'Yes'}).click({timeout:4000}).catch(()=>{});
const app=()=>p.frames().find(f=>f!==p.mainFrame()&&f.url().startsWith('http'));for(let i=0;i<50&&!app();i++)await w(1000);await w(2500);const a=app();
await a.addStyleTag({content:'::-webkit-scrollbar{display:none}'});await a.getByRole('button',{name:'Friday, January 1'}).click();await a.getByRole('button',{name:'10:00',exact:true}).click();
await p.getByRole('button',{name:'Point at something in the app'}).click();await w(300);await a.getByLabel('Your name').click({force:true});await w(500);
await p.locator('aside textarea').first().fill('Ask for a phone number too');await p.getByRole('button',{name:'See how that would change'}).click();
const y=p.getByRole('button',{name:/^Yes, build/});for(let i=0;i<70&&!(await y.count());i++)await w(1000);await w(400);
await p.screenshot({path:S+'/v/film/shots/st5x.png'});
const el=p.getByText('Phone numbers are as private as names').first();console.log('found',await el.count());
await el.evaluate(e=>{let q=e;while(q&&q.scrollHeight<=q.clientHeight+4||q&&getComputedStyle(q).overflowY=='visible')q=q.parentElement;(q||document.scrollingElement).scrollTop+=e.getBoundingClientRect().top-300});await w(300);
await p.screenshot({path:S+'/v/film/shots/st5b.png'});console.log(JSON.stringify(await el.boundingBox()));await b.close();end(0)})().catch(e=>{console.log(e.message);process.exit(1)})
