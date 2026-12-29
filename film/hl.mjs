// The app's real code, in colour: tokens by shiki, as on given.vibes.dev. Writes film/code.js
import {createRequire} from 'module';import fs from 'fs'
const {createHighlighter,createCssVariablesTheme}=await import(process.env.SHIKI)
const theme=createCssVariablesTheme({name:'v',variablePrefix:'--c-',fontStyle:true})
const h=await createHighlighter({themes:[theme],langs:['ts','svelte','css','go','json','sql','js']})
const short={};let nx=0;const cls={'--c-token-keyword':'k','--c-token-string':'s','--c-token-string-expression':'s','--c-token-comment':'c','--c-token-constant':'n','--c-token-function':'f','--c-token-parameter':'n','--c-token-punctuation':'p','--c-token-link':'f'}
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;')
const lines=(f,lang,txt)=>h.codeToTokens(txt??fs.readFileSync(f,'utf8').replace(/\t/g,'  ').trimEnd(),{lang,theme:'v'}).tokens.map(l=>l.map(t=>{const c=cls[(t.color||'').replace(/var\(|\)/g,'')];return c?`<b class=${c}>${esc(t.content)}</b>`:esc(t.content)}).join(''))
const O='shop-1/out/src/',G='shop-go/out/'
const C={}
for(const [n,f,l] of [['BookingPage.svelte',O+'client/BookingPage.svelte','svelte'],['KimsDay.svelte',O+'client/KimsDay.svelte','svelte'],['bookings.ts',O+'server/bookings.ts','ts'],['kim.ts',O+'server/kim.ts','ts'],['look.css',O+'client/look.css','css'],['server.ts',O+'server.ts','ts'],['days.ts',O+'server/days.ts','ts'],['db.ts',O+'server/db.ts','ts'],['bookings.go',G+'internal/bookings/bookings.go','go'],['db.go',G+'internal/bookings/db.go','go'],['main.go',G+'main.go','go'],['kim.go',G+'internal/kim/kim.go','go']]) C[n]=lines(f,l)
// in db.ts the SQL is inside a string: colour that too
const at=C['db.ts'].findIndex(l=>/CREATE TABLE/.test(l));const raw=fs.readFileSync(O+'server/db.ts','utf8').trimEnd().split('\n');const sql=lines(null,'sql',raw.slice(at,at+6).join('\n'));sql.forEach((l,i)=>C['db.ts'][at+i]=l)
C['db.ts']=C['db.ts'].map((l,i)=>l)
const src=d=>fs.readdirSync(d,{withFileTypes:true,recursive:true}).filter(e=>e.isFile()&&!/node_modules|dist|\/data/.test(e.parentPath+'/')&&/\.(ts|svelte|css|html|go)$/.test(e.name)).reduce((n,e)=>n+fs.readFileSync(e.parentPath+'/'+e.name,'utf8').split('\n').length-1,0)
const checks=[];const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=d+'/'+e.name;if(e.isDirectory())walk(p);else if(e.name.endsWith('.json')){const j=JSON.parse(fs.readFileSync(p));const L=Array.isArray(j)?j:Object.values(j).find(Array.isArray)||[];for(const c of L)if(c.says)checks.push(c.says)}}};walk('shop-1/checks/pieces')
fs.writeFileSync('film/code.js','const C='+JSON.stringify({files:C,lines:src('shop-1/out/src'),checks,rawdb:raw}))
console.log(Object.entries(C).map(([k,v])=>k+' '+v.length).join(', '),'| code lines',src('shop-1/out/src'),'| checks',checks.length);console.log(C['db.ts'].slice(11,21).join('\n'));console.log(C['BookingPage.svelte'].slice(0,6).join('\n'));console.log(checks.slice(0,3))
