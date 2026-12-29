// long lines go on in the next row, as in a terminal
const wrap=(r,cols=103)=>r&&r.flatMap(([a,s])=>{const o=[];let l=s;while(l.length>cols){let k=l.lastIndexOf(' ',cols);if(k<cols*.6)k=cols;o.push([a,l.slice(0,k)]);l='    '+l.slice(k).trimStart()}o.push([a,l]);return o})
for(const k in D.rec) D.rec[k]=wrap(D.rec[k],k=='check1'?88:103)
const S=D.shop, B=D.rec.build
const at=(r,s)=>r.findIndex(l=>l[1].includes(s))
const paint=l=>{const s=l[1]; return {t:s,c:/^Done\./.test(s)?'ok w':/are not\.|not\. I couldn/.test(s)?'no w':/^\s*(still at it|\d+\/\d+)/.test(s)?'dim':''}}
// a terminal: what was typed, then the real output up to second `sec` of the recording, with line `look` in the middle
const PX=27,LH=PX*1.5
function screen(t,o){ const w=1760,h=810; const lines=[{h:`<span class=ps>~/barbershop $</span> ${esc(typed(o.cmd,t,o.t0+.25,.05))}${o.sec<0?caret(t):''}`}].concat(o.sec<0?[]:o.rec.filter(l=>l[0]<=o.sec).map(paint));
 if(o.hot!=null) lines.forEach((l,i)=>{if(i-1<o.hot||i-1>(o.hot2??o.hot)) l.s=`opacity:${1-.72*o.dim}`; else l.s='color:#fff'})
 const off=Math.max(0,(o.look+1)*LH-330);
 return cam(80+w/2+(o.x||0),40+h/2+(o.y||0),o.s||1,win(80,40,w,h,'barbershop',`<div style="position:absolute;left:0;top:${-off}px;width:${w}px">${term(lines,{size:PX})}</div>`)+(o.clock!=null?`<div class=clock style="right:auto;left:${80+w-190}px;top:52px">${clock(o.clock)}</div>`:'')) }
const NAMES=['main.given','bookings.given','booking-page.given','kims-day.given','built-with.given']
const tree=(now,extra='')=>`<div class=tree>${NAMES.map(n=>`<p class="${n==now?'on':''}">${n}</p>`).join('')}${extra}</div>`
const TWO=S['bookings.given'].split('\n').findIndex(l=>l.startsWith('Two people'))+1
const SC=[], CLEO=[832,666], KIMY=-500
// 1. two people, one time
SC.push([0,6.2,t=>{ const c=1.75, z=ease((t-2.15)/.9), done=t>c+.16; const one=(n,x,hue,rx,ry)=>{ const s=mix(1.25,2,z), y0=done?ry*z:0; return win(x,38,850,822,n+"'s browser",shot(n+(done?'-after':'-before'),0,-y0*s,680*s),'web')+(t<2.5?cursor(mix(x+610,x+300,ease((t-.1)/1.2)),mix(840,714,ease((t-.1)/1.2)),press(t,c),hue):'') }
 return one('Ana',85,'#111',0,24)+one('Ben',985,'#111',0,206) }])
// the sentence
SC.push([6.2,13.2,t=>{ const l=S['bookings.given'].split('\n'),z=ease((t-6.2)/7); return cam(960,449,mix(1,1.05,z),win(110,150,1700,560,'bookings.given',file(l.slice(TWO-3,TWO+2).join('\n'),{size:50,from:TWO-2,hi:{[TWO]:clamp((t-6.5)/.4)},dim:clamp((t-6.5)/.4)}))) }])
// 2. everything that was written
SC.push([13.2,17.2,t=>win(110,60,1700,770,'barbershop',tree('main.given')+`<div class=ed>${file(S['main.given'],{size:33})}</div>`)+cursor(mix(1500,1290,ease((t-15.2)/1.3)),mix(800,512,ease((t-15.2)/1.3)),press(t,16.95))])
SC.push([17.2,21.8,t=>win(110,60,1700,770,'barbershop',tree('bookings.given')+`<div class=ed>${file(S['bookings.given'],{size:27,hi:{[TWO]:clamp((t-18.4)/.4)},dim:.55*clamp((t-18.4)/.4)})}</div>`)])
SC.push([21.8,24.4,t=>cam(960,449,mix(1,1.04,ease((t-21.8)/2.6)),win(420,50,1080,790,"Kim's day",shot('kim',-190,mix(-40,-500,ease((t-22)/1.2)),1500),'web'))])
// 3. given build
const iNo=at(B,'Nobody can cancel'), iW=at(B,'Writing 3 pieces'), iC=at(B,'Writing what to check'), iD=at(B,'Done. The app')
SC.push([24.4,41.2,t=>{ const sec=t<25.4?-1:along(t,[[25.4,0],[26.6,B[iNo+14][0]+1],[30.6,B[iNo+14][0]+2],[31.5,B[iC+2][0]+1],[37.6,B[iC+2][0]+3],[38.8,B[iD][0]+.5],[39,999]]);
 const look=along(t,[[25.4,0],[26.6,iNo+3],[27.2,iNo],[30.6,iNo],[31.6,iC],[37.6,iC],[38.8,iD]]);
 const s=along(t,[[26.6,1],[27.4,1.5],[30.4,1.5],[31,1.2],[31.7,1.32],[37.4,1.32],[38,1],[38.8,1],[39.4,1.6]]);
 const hot=t<30.7?iNo:t<37.6?iC:iD, dim=Math.max(fade(t,27,30.6),fade(t,31.4,37.6),fade(t,38.9,99));
 return screen(t,{cmd:'given build',t0:24.4,rec:B,sec,look,s,x:along(t,[[26.6,0],[27.4,-300],[30.4,-300],[31.7,-190],[37.4,-190],[38,0],[38.8,0],[39.4,-330]]),y:along(t,[[26.6,0],[27.4,-10],[99,-10]]),hot:dim>0?hot:null,dim,clock:null})+(t>25.4?`<div class=clock>${clock(clamp(sec,0,973))}</div>`:'') }])
// 4. break it
SC.push([41.2,46,t=>{ const l=D.db.split('\n'),i=l.findIndex(x=>x.includes('PRIMARY KEY'))+1; const cut=t>44.6, a=l.slice(); if(cut){a[i-2]=a[i-2].replace(',','');a.splice(i-1,1)}
 const from=i-6; return win(110,70,1700,740,'out/src/server/db.ts',file(a.slice(from-1).join('\n'),{size:40,how:'ts',from,hi:cut?{}:{[i]:clamp((t-42.6)/.3)},mark:!cut&&t>43.8?{[i]:'del'}:{}}))+(t<44.5?cursor(mix(1500,905,ease((t-41.8)/1)),mix(780,602,ease((t-41.8)/1))):'') }])
const C=D.rec.check1, iR=at(C,'91 checks are right'), i20=at(C,'When 20 people'), i20e=C.findIndex((l,i)=>i>i20&&l[1].includes('bookings.given:7'))
SC.push([46,56.2,t=>{ const sec=t<47?-1:t<47.9?C[0][0]+.1:999, look=t<48?0:along(t,[[48,iR],[49.2,iR],[50.2,i20+1]]); const d=t<47.9?0:1;
 return screen(t,{cmd:'given check',t0:46,rec:C,sec,look,hot:t<47.9?null:t<49.6?iR:i20,hot2:t<49.6?iR:t<52.6?C.findIndex((l,i)=>i>i20&&l[1].includes('expected the'))-1:i20e,dim:clamp(d)*(t<49.6?1.3:1),s:along(t,[[48.2,1.3],[49.3,1.3],[50.2,1.18]]),x:along(t,[[48.2,-200],[49.3,-200],[50.2,-120]])}) }])
SC.push([56.2,59.4,t=>{ const l=S['bookings.given'].split('\n'); return win(110,60,1700,770,'barbershop',tree('bookings.given')+`<div class=ed>${file(S['bookings.given'],{size:27,hi:{[TWO]:1},dim:.8})}</div>`) }])
// 4b. its own fix
const F=D.rec.fix1, iM=at(F,'You changed this file by hand'), iT=at(F,'To take mine')
SC.push([59.4,64.2,t=>{ const sec=t<60.4?-1:t<60.9?F[0][0]+.1:9999; return screen(t,{cmd:'given build',t0:59.4,rec:F,sec,look:along(t,[[60.6,0],[61,iM-6],[61.5,iM]]),hot:t<61.2?null:iM,hot2:iT,dim:1.2*clamp((t-61.2)/.4)}) }])
SC.push([200,204,t=>{ const cmd='diff out/src/server/db.ts .given/wanted/src/server/db.ts'; return cam(960,449,1,win(110,150,1700,520,'barbershop',term([{h:`<span class=ps>~/barbershop $</span> ${esc(typed(cmd,t,200.1,.014))}${t<201?caret(t):''}`},''].concat(t<201?[]:D.diff1.map(l=>({t:l,c:l[0]=='>'?'ok':l[0]=='<'?'no':'dim'}))),{size:36}))) }])
const K=[[0,'given take out/src/server/db.ts']].concat(D.rec.take1.slice(0,1),[[1,''],[1,'$ given check'],[2,'Trying 101 checks.'],[3,'']],[[3,D.rec.check2.find(l=>l[1].startsWith('Done.'))[1]]])
SC.push([64.2,68.4,t=>{ const n=t<65.7?0:t<66.4?1:t<67?3:t<67.2?4:6; const rows=[{h:`<span class=ps>~/barbershop $</span> ${esc(typed(K[0][1],t,64.35,.034))}${t<65.7?caret(t):''}`}]; for(let i=1;i<=n;i++) rows.push(K[i][1].startsWith('$')?{h:`<span class=ps>~/barbershop $</span> ${esc(typed('given check',t,66.05,.03))}`}:i==6?{t:K[i][1],c:'ok w'}:paint(K[i])); return win(110,150,1700,520,'barbershop',term(rows,{size:36})) }])
// 5. change it, in the studio. The pictures are 1500 wide.
const SX=210,SY=26, studio=(n,cx,cy,s,extra='')=>cam(SX+cx,SY+46+cy,s,win(SX,SY,1500,846,'Given Studio',shot(n,0,0,1500),'web')+extra), dot=(x,y,d)=>cursor(SX+x,SY+46+y,d)
const WISH='Ask for a phone number too'
SC.push([68.4,83,t=>{ const n=t<69.7?'st1':t<70.95?'st2':t<71.4?'st3':t<73.3?'ty'+String(clamp(1+Math.floor((t-71.4)/.05),1,WISH.length)).padStart(2,'0'):t<74.1?'st4':t<77.8?'st5x':t<81?'st5b':'st6';
 const p=along(t,[[68.7,[900,600]],[69.6,[1284,75]],[69.9,[1284,75]],[70.8,[406,482]],[71.2,[406,482]],[72.1,[1200,360]],[72.8,[1200,360]],[73.2,[1290,308]],[74.4,[1000,520]],[81.2,[1000,520]],[82,[1160,496]]]);
 const d=Math.max(press(t,69.65),press(t,70.9),press(t,73.25),press(t,82.2));
 const c=along(t,[[68.4,[750,377,1]],[71.1,[750,377,1]],[71.8,[1000,250,1.9]],[74.1,[1000,250,1.9]],[74.7,[1000,235,1.9]],[77.4,[1000,235,1.9]],[78.2,[1000,330,1.9]],[81,[1000,330,1.9]],[81.05,[1000,330,1.9]],[83,[1000,330,1.9]]]);
 return studio(n,c[0],c[1],c[2],dot(p[0],p[1],d)) }])
// the build, in the studio: the same panel at three moments of it
const NOW=D.studio||[]
SC.push([83,87.4,t=>{ const n=t<83.9?'st7':t<84.5?'st7b':t<85.1?'st7c':'st8', c=along(t,[[85.2,[1000,235,1.9]],[86,[750,377,1]]]); return studio(n,c[0],c[1],c[2],t<83.5?dot(1160,496,0):'')+`<div class=clock>${clock(t<83.9?(t-82.9)*8:t<84.5?300+(t-83.9)*50:t<85.1?360+(t-84.5)*50:842)}</div>` }])
// what is different now, out of all files
SC.push([87.4,90.6,t=>{ const ch={}; D.diff.forEach(([a,b,f])=>ch[f.replace(/^out\//,'')]=[a,b]); const all=D.files, half=Math.ceil(all.length/2), size=34;
 const col=(l,x)=>`<div class=term style="position:absolute;left:${x}px;top:0;font-size:${size}px">`+l.map(f=>{const c=ch[f]; return `<p style="opacity:${c?1:1-.68*clamp((t-87.8)/.5)};color:${c?'#fff':''}">${esc(f)}${c?`  <span class=ok>+${c[0]}</span> <span class=no>-${c[1]}</span>`:''}</p>`}).join('')+'</div>';
 return win(90,60,1740,700,'barbershop/out',col(all.slice(0,half),10)+col(all.slice(half),860)) }])
SC.push([90.6,97,t=>{ const c=93.1; return t<94?cam(960,449,1,win(420,40,1080,820,"Cleo's browser",shot(t<c+.12?'Cleo-before':'Cleo-after',0,0,1080),'web')+cursor(mix(1500,CLEO[0],ease((t-91.4)/1.2)),mix(800,CLEO[1],ease((t-91.4)/1.2)),press(t,c))):win(420,50,1080,790,"Kim's day",shot('kim2',-190,KIMY,1500),'web') }])
// 6. another language
SC.push([97,101.6,t=>{ const l=S['built-with.given'].split('\n'), i=l.findIndex(x=>x.includes('TypeScript')), A=l[i], Z=D.gospec.split('\n')[i]; let k=0; while(A[k]==Z[k])k++; const cut=clamp(Math.floor((t-98.6)/.03),0,A.length-k); const now=cut<A.length-k?A.slice(0,A.length-cut):Z.slice(0,k+clamp(Math.floor((t-98.6-(A.length-k)*.03-.15)/.07),0,Z.length-k));
 const a=l.slice(0,i+6); a[i]=now; return win(110,150,1700,560,'built-with.given',file(a.join('\n'),{size:42,hi:{[i+1]:clamp((t-97.5)/.4)},html:{[i+1]:esc(now)+(t>98.2?caret(t):'')}})) }])
const G=D.rec.go||B, gD=at(G,'Done. The app'), gT=G[G.length-1][0]
SC.push([101.6,106.2,t=>{ const sec=t<102.4?-1:along(t,[[102.4,0],[104.6,G[gD][0]+.5],[104.8,9999]]); const at0=k=>{let r=0;G.forEach((l,i)=>{if(l[0]<=k)r=i});return r}; const look=t<104.6?at0(sec):gD;
 return screen(t,{cmd:'given build',t0:101.6,rec:G,sec,look,s:along(t,[[104.6,1],[105.1,1.6]]),x:along(t,[[104.6,0],[105.1,-330]]),y:along(t,[[104.6,0],[105.1,-10]]),hot:t>104.7?gD:null,dim:clamp((t-104.7)/.4)})+(t>102.4?`<div class=clock>${clock(clamp(sec,0,gT))}</div>`:'') }])
SC.push([106.2,110.4,t=>{ return win(90,60,760,770,'barbershop',term([{h:`<span class=ps>$</span> ${esc("find out -name '*.go' | sort")}`},''].concat(D.gofind.map(x=>({t:x,c:'ok'}))),{size:32}))+win(900,60,930,770,"Kim's Barbershop",shot('go-page',0,0,930),'web') }])
// 7. the end
SC.push([110.4,117,t=>{ const o=a=>`opacity:${clamp((t-a)/.5)};transform:translateY(${(1-out((t-a)/.6))*16}px)`; return `<div class=end><div class=mark style="${o(110.5)}"><svg viewBox="0 0 64 64" width=130><g fill="#74d0c6"><circle cx="32" cy="18.5" r="7.5"/><circle cx="17.5" cy="43.5" r="7.5"/><circle cx="46.5" cy="43.5" r="7.5"/></g></svg><b>Given</b></div><p style="${o(111)}">You write what the app does.<br>It writes the code and tests it.</p><code style="${o(112.2)}">curl -fsSL https://given.vibes.dev/install.sh | sh</code><i style="${o(112.8)}">given.vibes.dev</i></div>` }])
// the result with Go stays for a moment longer, so what comes after it is later
const Q=1.2; for(const s of SC){ if(s[0]==101.6) s[1]+=Q; else if(s[0]>101.6&&s[0]<150){ const f=s[2]; s[0]+=Q; s[1]+=Q; s[2]=t=>f(t-Q) } }
const CAP=[[2.5,6.1,'They both clicked at the same time. Only Ana got it.'],[6.5,9.6,'Because I wrote this sentence.'],[9.7,13.1,"That's Given. You write what the app does,<br>AI writes the code."],[13.5,21.6,'This is all I wrote. 47 lines.'],[21.9,24.3,"Kim's page. Ana's on it."],
[27.2,30.7,'It tells you what you forgot to say.'],[34.7,37.7,'Another AI writes the tests. It never sees the code.'],[38.9,41.1,'104 checks. 16 minutes.'],[41.5,45.9,'Now I break it on purpose.'],[48.2,49.8,'It noticed.'],[50.1,52.6,'One of its tests: 20 people book at the same moment.'],[52.7,56.1,'All 20 got the same time.'],[56.4,59.3,'And this is the sentence I broke.'],[60.9,63.4,"It won't touch code I changed."],[201,203.9,'But it shows me its fix.'],[64.4,68.2,'I take it. All 104 are right again.'],[68.7,73.4,'I want phone numbers too.'],[74.6,77.7,'It changes my sentences first.'],[78.1,80.9,"I never said phone numbers are private. It thought of that."],[81.2,82.9,'Yes, build it.'],[85.3,87.2,'14 minutes later. All 117 checks are right.'],[87.6,90.4,`It only touched ${D.diff.length} of ${D.files.length} files.`],[90.8,93.8,'Cleo books, with a phone number.'],[94.2,96.8,"It's on Kim's list. The old bookings are still there."],[97.3,101.4,"Now I don't want TypeScript. I want Go."],[102.5,104.5,"It's rewriting the server in Go."],[104.7,107.2,'10 minutes. All 119 checks are right.'],[107.6,111.4,'Same app. Now the server is in Go.']]
let END=59.4
const PARTS=[[0,6.1],[6.2,19.4],[21.8,31.8],[34.6,47],[47.3,49],[48.45,49],[48.45,63.5],[200,204],[64.2,90.3],[91.1,96.9],[97.2,102],[102.2,106.9],[107.4,116.8]]
const LEN=PARTS.reduce((n,[a,b])=>n+b-a,0)
const src=t=>{ for(const [a,b] of PARTS){ if(t<b-a) return a+Math.max(0,t); t-=b-a } return PARTS.at(-1)[1]-.001 }
const film=t=>{ let n=0; for(const [a,b] of PARTS){ if(t>=a&&t<b) return n+t-a; n+=b-a } return null }
function show(t){ t=src(t); const s=SC.find(s=>t>=s[0]&&t<s[1])||SC[SC.length-1]; const first=s[0]==0; document.getElementById('film').innerHTML=`<div class=view style="opacity:${first?1:clamp((t-s[0])/.13,.35,1)}">${s[2](t)}</div><div class=strip>${caption(t,CAP)}</div>` }
