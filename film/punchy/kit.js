// What the film is drawn with. Everything is a function of the time, so any frame can be made on its own.
const W=1920,H=1080, STRIP=182
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const ease=u=>{u=clamp(u);return u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2}
const out=u=>1-Math.pow(1-clamp(u),3)
const mix=(a,b,u)=>a+(b-a)*u
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;')
// from one value to the next: along(t,[[time,value],...]); values are numbers or lists
function along(t,k){ if(t<=k[0][0])return k[0][1]; for(let i=1;i<k.length;i++) if(t<k[i][0]){const u=ease((t-k[i-1][0])/(k[i][0]-k[i-1][0])),a=k[i-1][1],b=k[i][1]; return Array.isArray(a)?a.map((x,j)=>mix(x,b[j],u)):mix(a,b,u)} return k[k.length-1][1]}
const fade=(t,a,b,d=.3)=>Math.min(clamp((t-a)/d),clamp((b-t)/d))
// the camera: what is at (x,y) goes to the middle of the picture, s times as large
const cam=(x,y,s,inner)=>`<div class=cam style="transform:translate(${W/2}px,${(H-STRIP)/2}px) scale(${s}) translate(${-x}px,${-y}px)">${inner}</div>`
const win=(x,y,w,h,title,inner,cls='',o=1)=>`<div class="win ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;opacity:${o}"><div class=bar><i></i><i></i><i></i><b>${title}</b></div><div class=in>${inner}</div></div>`
const shot=(name,x=0,y=0,w='100%',o=1)=>`<img src="shots/${name}.png" style="left:${x}px;top:${y}px;width:${typeof w=='number'?w+'px':w};opacity:${o}">`
const cursor=(x,y,down=0,hue='')=>`<svg class=cursor style="left:${x}px;top:${y}px;transform:scale(${1-.16*down})" width=34 height=44 viewBox="0 0 17 22"><path d="M1 1v16.5l4.2-4 2.7 6.6 3-1.3-2.7-6.4h5.9z" fill="${hue||'#111'}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`+(down>0?`<div class=ring style="left:${x+3}px;top:${y+3}px;opacity:${down*.6};transform:scale(${1.6-down*.6})"></div>`:'')
// a click at time c: 1 at the moment itself, gone a moment later
const press=(t,c)=>t<c-.08?0:t<c?(t-c+.08)/.08:clamp(1-(t-c)/.28)
// Given, in colour: headings, links to other files, quotes
function given(line){ let s=esc(line); if(/^#/.test(s)) return `<span class=h>${s}</span>`; return s.replace(/("[^"]*")/g,'<span class=q>$1</span>').replace(/(\.\/[\w'-]+\.given|\.\/[\w/-]+)/g,'<span class=l>$1</span>') }
const code=(s,how)=>how=='given'?given(s):esc(s)
// a file in an editor. hi: {number of line: strength}; cls per line
function file(text,o={}){ return `<div class="file ${o.cls||''}" style="font-size:${o.size||30}px">`+text.split('\n').map((l,i)=>{const n=i+(o.from||1),h=(o.hi||{})[n]||0,c=(o.mark||{})[n]||'';return `<div class="ln ${c}" style="${h?`background:rgba(116,208,198,${.2*h});box-shadow:inset 6px 0 rgba(116,208,198,${h});`:''}${o.dim&&!h?`opacity:${1-o.dim*.62}`:''}"><u>${o.nonum?'':n}</u><p>${(o.html&&o.html[n])||code(l,o.how??'given')||'&nbsp;'}</p></div>`}).join('')+'</div>'}
const term=(lines,o={})=>`<div class=term style="font-size:${o.size||27}px">`+lines.map(l=>typeof l=='string'?`<p>${esc(l)||'&nbsp;'}</p>`:`<p class="${l.c||''}" style="${l.s||''}">${l.h||esc(l.t)||'&nbsp;'}</p>`).join('')+'</div>'
const caption=(t,list)=>list.map(([a,b,s])=>{const o=fade(t,a,b,.22); return o>0?`<div class=cap style="opacity:${o};transform:translateY(${(1-out((t-a)/.35))*14}px)">${s}</div>`:''}).join('')
const caret=t=>(t*1.8%1<.55)?'<em class=caret></em>':'<em class="caret off"></em>'
const typed=(s,t,a,pace=.045)=>s.slice(0,clamp(Math.floor((t-a)/pace),0,s.length))
const clock=s=>{s=Math.max(0,Math.round(s));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
