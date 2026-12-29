// node film.cjs FROM TO OUT.mp4 : those frames, 60 a second, straight into ffmpeg
const {chromium}=require('playwright'),{spawn}=require('child_process');const [,,a,z,out]=process.argv,ff=process.env.FF
;(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>{console.log('ERR',e.message);process.exit(1)});await p.goto('file://'+__dirname+'/film.html');await p.evaluate(()=>document.fonts.ready)
const f=spawn(ff+'/bin/ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','60','-i','-','-c:v','libx264','-preset','veryfast','-crf','12','-pix_fmt','yuv420p','-vf','scale=out_color_matrix=bt709:out_range=tv','-threads','1',out],{env:{...process.env,LD_LIBRARY_PATH:ff+'/lib'},stdio:['pipe','inherit','inherit']})
for(let n=+a;n<+z;n++){await p.evaluate(async t=>{show(t);await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))},n/60);const s=await p.screenshot({type:'jpeg',quality:94});if(!f.stdin.write(s))await new Promise(r=>f.stdin.once('drain',r))}
f.stdin.end();await new Promise(r=>f.on('close',r));await b.close()})()
