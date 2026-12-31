'use strict';
const $=id=>document.getElementById(id), v=$('v'), w=$('w'), cv=$('screen'), ctx=cv.getContext('2d'), modal=$('modal');
let db,P,ci=0,ri=0,history=[],future=[],timer,playing=false,recording=false,rec,ac,gains,dest,frame,busy=false,restore=null;
const clip=()=>P.edits[ci],range=()=>clip().ranges[ri],round=t=>Math.round(t*1000)/1000;
function el(tag,text,cn){let e=document.createElement(tag);if(text!=null)e.textContent=text;if(cn)e.className=cn;return e}
function btn(t,fn,cn){let b=el('button',t,cn);b.onclick=fn;return b}
function msg(t){(modal.open?modal:document.body).append($('status'));clearTimeout(timer);$('status').hidden=false;$('status').textContent=t;timer=setTimeout(()=>$('status').hidden=true,5500)}
function dialog(h,p){$('heading').textContent=h;$('intro').textContent=p;$('inner').replaceChildren();if(!modal.open)modal.showModal();return $('inner')}
$('close').onclick=()=>modal.close();
$('help').onclick=()=>{let a=dialog('Your first edit','Use a short MP4 with audio to check your setup.');for(let t of [
'1. Import your screen recording. Add track brings in a second camera file. Pick the track you want to hear.',
'2. Scrub to either side of a mistake and split twice. Select the middle section and remove it. Drag clip edges to trim. Double-click a layer to edit or right-click to remove. Press R and click twice to mark an MP4 export range. Trim changes the selected section only.',
'3. Open Transcript to transcribe speech or import timed subtitles. In Remix, choose up to 30 shorts. Use AI Chat for custom edits.',
'4. Review the crop and export each video. Use MP4 for precise exports or live export for compatibility. Approve edits to plan posts. CSV schedules do not publish anything.',
'5. Save an edit file before leaving. It contains your text, captions and cuts. Keep the original media to reconnect later. Browser data can be cleared.'])a.append(el('p',t))};
function choose(accept,cb){let input=el('input');input.type='file';input.accept=accept;input.onchange=async()=>{if(input.files[0])try{await cb(input.files[0])}catch(e){msg(e.message)}};input.click()}
function download(data,name){let url=URL.createObjectURL(data),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function io(op,key,value){return new Promise((resolve,reject)=>{if(!db)return reject(Error('Storage unavailable'));let tx=db.transaction('projects',op==='get'||op==='getAll'?'readonly':'readwrite'),store=tx.objectStore('projects'),q=op==='put'?store.put(value,key):op==='getAll'?store.getAll(key):store[op](key);tx.oncomplete=()=>resolve(q.result);tx.onabort=()=>reject(tx.error)})}
let serial=Promise.resolve(),libVersion=0,pendingWrites=0,unsafeProject=false;
const linked=new Set();
window.addEventListener('beforeunload',e=>{
 if(pendingWrites||busy||recording||unsafeProject){e.preventDefault();e.returnValue=true}
});
function backupFields(){
 return {v:1,bytes:P.file.size,camName:P.camera?.name,camBytes:P.camera?.size,rolls:[...assets].map(([id,a])=>({id,name:a.file.name,size:a.file.size}))}
}
function persist(media=false){
 if(!P)return;
 P.updated=Date.now();
 const {file,camera,...meta}=P,copy=structuredClone({...meta,...backupFields()});
 const mediaEntry=media?{file,camera,rolls:[...assets].map(([id,v])=>[id,v.file])}:null;
 pendingWrites++;$('storage').textContent='Saving…';
 serial=serial.then(async()=>{
  if(!db)throw Error('Unavailable');
  if(copy.relink||linked.has(copy.id))copy.relink=true;
  if(mediaEntry&&!copy.relink){
   try{
    await new Promise((ok,no)=>{
     let tx=db.transaction('projects','readwrite'),s=tx.objectStore('projects');
     s.put(mediaEntry,'media'+copy.id);s.put(copy,copy.id);tx.oncomplete=ok;tx.onabort=no
    })
   }catch{
    copy.relink=true;linked.add(copy.id);
    if(P?.id===copy.id)msg('There was not enough room for media. Keep your originals to reopen this project.')
   }
  }
  if(!mediaEntry||copy.relink)await io('put',copy.id,copy);
  if(P?.id===copy.id){
   unsafeProject=false;P.relink=!!copy.relink;
   $('storage').textContent=copy.relink?'Edits saved · Keep original files':'Saved on this device'
  }
 }).catch(()=>{if(P?.id===copy.id){unsafeProject=true;$('storage').textContent='Session only · Save edit file';msg('Storage unavailable or full. Save your edit file and original footage.')}}).finally(()=>pendingWrites--);
 return serial
}
async function library(){let n=++libVersion;let a=$('library');a.replaceChildren();if(!db)return;await serial;let rows=await io('getAll',IDBKeyRange.upperBound('g'));if(libVersion!==n)return;for(let m of rows.filter(x=>x.id&&matchesProject(x)).sort((a,b)=>(b.updated??0)-(a.updated??0))){let e=el('div',null,'card');if(m.thumb){let im=el('img',null,'projectThumb');im.src=m.thumb;e.append(im)}e.append(el('h3',m.name),el('p',m.edits.length+(m.edits.length===1?' edit · ':' edits · ')+Core.clock(m.d)),btn(m.marketing?'Unmark marketing':'Mark marketing',async()=>{m.marketing=!m.marketing;if(P?.id===m.id){P.marketing=m.marketing;await persist()}else await io('put',m.id,m);library()}),btn(m.relink?'Reconnect files':'Open',async()=>{if(m.relink)return reconnect(m,true);let media=await io('get','media'+m.id);if(!media?.file&&m.bytes)return reconnect(m,true);if(!media?.file)return msg('Missing media. Restore from your edit file.');let shorts=sectionKey==="shorts";await load(media.file,m,media.camera,media.rolls);if(P&&shorts)select(Math.max(0,P.edits.findIndex(c=>c.type==="Short")))}),btn('Remove',async()=>{if(confirm('Remove this local project and saved edits? Original files stay untouched.')){await serial;await io('delete',m.id);await io('delete','media'+m.id);if(P?.id===m.id){P=null;unsafeProject=false;clearAssets();pcmCache=pcmFile=null;$('storage').textContent='Local workspace';unload(v);unload(w)}library()}},'plain danger'));a.append(e)}}
function page(id){stop();if(id==="planner")return route("approval");if(!P&&id!=='home')return msg('Import or open a project first.');shellPage(id);['home','desk','planner'].forEach((s,i)=>{$(s).hidden=s!==id;$(['projects','editor','review'][i]).classList.toggle('on',s===id)});if(id==='home')library();if(id==='planner')plans();if(id==='desk')refresh()}
$('projects').onclick=()=>page('home');$('editor').onclick=()=>page('desk');$('review').onclick=()=>page('planner');
try{let q=indexedDB.open('smooth-studio-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('projects');q.onsuccess=()=>{db=q.result;getShelf('references').then(r=>refs=r);library()};q.onerror=()=>$('storage').textContent='Session only'}catch{$('storage').textContent='Session only'}
function unload(e){e.pause();if(e.src)URL.revokeObjectURL(e.src);e.removeAttribute('src');e.load()}
async function attach(e,f){unload(e);if(!f)return;await new Promise((yes,no)=>{e.onloadeddata=()=>{e.onerror=null;e.onloadeddata=null;yes()};e.onerror=()=>{e.onloadeddata=null;no(Error('Cannot decode this video. Try an H.264 MP4 with AAC sound.'))};e.src=URL.createObjectURL(f)});if(e.duration===Infinity){await new Promise(resolve=>{e.addEventListener('seeked',resolve,{once:true});e.currentTime=1e9;setTimeout(resolve,1500)});e.currentTime=0}if(!Number.isFinite(e.duration)||e.duration<.15||!e.videoWidth)throw Error('This file has no playable video or duration.')}
let loading=false;
async function load(file,m,cam,rolls=[]){
 if(loading||busy)return;
 if(unsafeProject&&!confirm('This project has unsaved changes. Open another recording anyway?'))return;
 unsafeProject=false;
 loading=true;stop();clearAssets();pcmCache=pcmFile=waveData=null;P=null;
 try{
 await attach(v,file);await attach(w,cam);
 for(let [id,asset] of rolls||[])await addAsset(asset,id);
 P={relink:pref('storageMode','Save media')==='Edits only',marketing:sectionKey==='marketing',id:crypto.randomUUID(),name:file.name,d:v.duration,sub:[],edits:[Core.item('Full',file.name.replace(/\.[^.]+$/,'')||'Untitled',0,v.duration)],...m,file,camera:cam};
 if(!m&&sectionKey==='shorts')P.edits[0].type='Short';if(!P.thumb){let t=el('canvas');t.width=320;t.height=180;composite(t.getContext('2d'),v,0,0,320,180,false);P.thumb=t.toDataURL('image/jpeg',.68)}
 history=[];future=[];ci=ri=0;page('desk');await persist(!m?.id)
 }catch(e){P=null;page('home');msg(e.message)}finally{loading=false}
}
$('import').onclick=()=>choose('video/*',f=>load(f));$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)load(e.dataTransfer.files[0])};
$('webcam').onclick=()=>choose('video/*',async f=>{stop();try{await attach(w,f)}catch(e){await attach(w,P.camera);throw e}if(!P.camera)P.edits.forEach(c=>c.faceOnly=true);P.camera=f;waveData=waveFile=null;P.edits.forEach(c=>{if(c.cam!=='off'||c.audio!=='main'||c.effects?.some(z=>z.kind==='camera'))c.approved=false});clip().cam='pip';clip().approved=false;history=[];future=[];refresh();persist(true)});
$('sub').onclick=()=>choose('.vtt,.srt',async f=>{let sub=Core.cues(await f.text());if(!sub.length)throw Error('No subtitle timestamps found.');P.sub=sub;P.edits.forEach(c=>{if(c.caption)c.approved=false});history=[];future=[];refresh();persist();msg(sub.length+' captions loaded')});
$('save').onclick=()=>{let {file,camera,thumb,...meta}=P;download(new Blob([JSON.stringify({...meta,v:1,bytes:file.size,camName:camera?.name,camBytes:camera?.size,rolls:[...assets].map(([id,a])=>({id,name:a.file.name,size:a.file.size}))})],{type:'application/json'}),'Smooth-project.json')};
$('restore').onclick=()=>choose('.json',async f=>{
 reconnect(JSON.parse(await f.text()))});
function reconnect(m,existing=false){
 if(m.v!==1||!Array.isArray(m.edits)||typeof m.name!=='string'||!Number.isFinite(m.d)||!Array.isArray(m.sub)||!m.sub.every(c=>Number.isFinite(c.a)&&Number.isFinite(c.b)&&typeof c.line==='string'))throw Error('Invalid project.');
 const edits=restoreEdits(m);
 const a=dialog('Reconnect media','Choose your original files. The project opens when every matching source is connected.');
 const needs=[{id:'main',name:m.name,size:m.bytes}];if(m.camName)needs.push({id:'camera',name:m.camName,size:m.camBytes});needs.push(...(m.rolls||[]));
 const found=new Map();
 const list=el('div');a.append(list);
 function redraw(){
 list.replaceChildren();
 for(let x of needs){let b=btn((found.has(x.id)?'✓ ':'Choose ')+x.name,()=>choose('video/*,image/*',async file=>{
 if(file.name!==x.name||(x.size&&file.size!==x.size))throw Error('File name or size does not match.');found.set(x.id,file);redraw()
 }));list.append(b,el('br'))}
 const open=btn('Open project',async()=>{modal.close();await load(found.get('main'),{sub:m.sub,edits,marketing:!!m.marketing,...(existing?{id:m.id,relink:true}:{})},found.get('camera'),(m.rolls||[]).map(x=>[x.id,found.get(x.id)]))},'blue');
 open.disabled=needs.some(x=>!found.has(x.id));list.append(open)
 }redraw()
}
function state(){return {ci,ri,edits:structuredClone(P.edits),sub:P.sub}}
function snapshot(){stop();future=[];history.push(state());if(history.length>30)history.shift()}
function changed(){clip().approved=false;refresh();persist()}
function rewind(from,to){let h=from.pop();if(!h)return;stop();to.push(state());P.edits=h.edits;P.sub=h.sub;ci=h.ci;ri=h.ri;refresh();persist()}
$('undo').onclick=()=>rewind(history,future);$('redo').onclick=()=>rewind(future,history);
function select(i){stop();ci=i;ri=0;page('desk')}
$('edits').onchange=e=>select(+e.target.value);
$('copy').onclick=()=>{if(P.edits.length>=100)return msg('100 edit limit');snapshot();let c=structuredClone(clip());c.title=c.title.slice(0,94)+' copy';c.platforms=c.date='';c.approved=false;P.edits.push(c);select(P.edits.length-1);persist()};
$('deleteEdit').onclick=()=>{if(P.edits.length<=1)return;snapshot();P.edits.splice(ci,1);select(0);persist()};
function refresh(){let c=clip();$('edits').replaceChildren(...P.edits.map((x,i)=>new Option(x.type+' · '+x.title,i)));$('edits').value=ci;
 for(let k of ['type','fit','x','zoom','cam','offset','audio','headline'])$(k).value=c[k];
 $('editName').value=c.title;$('caption').checked=c.caption;$('caption').disabled=!P.sub.length;$('zoomValue').textContent=c.zoom+'×';
 $('webcam').textContent=P.camera?'Replace':'Add track';for(let k of ['cam','audio','offset'])$(k).disabled=!P.camera;
 $('approve').textContent=c.approved?'Approved ✓ · Reopen':'Approve edit';$('undo').disabled=!history.length;$('cut').disabled=c.ranges.length<2;$('deleteEdit').disabled=P.edits.length<2;
 $('mode').textContent=P.sub.length?'Subtitle timing':'Timed cuts';$('seek').max=P.d;cv.width=c.type==='Short'?1080:1920;cv.height=c.type==='Short'?1920:1080;
 $('total').textContent='Length '+Core.clock(c.ranges.reduce((s,[a,b])=>s+b-a,0));highlight();seek(range()[0]);tools();renderTracks();showPanel()}
function highlight(){
 $('film').querySelector('.base.active')?.classList.remove('active');
 $('film').querySelector('[data-part="'+ri+'"]')?.classList.add('active');
 $('from').value=round(range()[0]);$('to').value=round(range()[1])
}
for(let k of ['editName','type','fit','x','zoom','cam','offset','audio','headline','caption'])$(k).onchange=()=>{let x=$(k);snapshot();clip()[k==='editName'?'title':k]=k==='caption'?x.checked:['x','zoom','offset'].includes(k)?Number(x.value):x.value|| (k==='editName'?'Untitled':'');let t=v.currentTime;changed();seek(t);};
$('split').onclick=()=>{let t=v.currentTime,r=Core.split(clip().ranges,t);if(r.length===clip().ranges.length)return msg('Move inside a kept section, away from its edges.');snapshot();clip().ranges=r;ri=r.findIndex(x=>x[0]===t);changed()};
$('cut').onclick=()=>{if(clip().ranges.length<2)return;snapshot();clip().ranges.splice(ri,1);ri=Math.min(ri,clip().ranges.length-1);changed()};
$('markIn').onclick=()=>$('from').value=round(v.currentTime);$('markOut').onclick=()=>$('to').value=round(v.currentTime);
$('apply').onclick=()=>{let a=+$('from').value,b=+$('to').value,r=clip().ranges;if(!Number.isFinite(a+b)||a<(r[ri-1]?.[1]??0)||b>(r[ri+1]?.[0]??P.d+.001)||b-a<.15)return msg('Keep this section inside the video and clear of other sections.');snapshot();r[ri]=[a,Math.min(P.d,b)];changed()};
$('seek').oninput=()=>{stop();let t=+$('seek').value,i=clip().ranges.findIndex(([a,b])=>t>=a&&t<b);if(i>=0&&i!==ri){ri=i;highlight()}seek(t)};
function append(list){if(!list.length||P.edits.length+list.length>100)return msg('Keep between 1 and 100 edits per project.');snapshot();for(let c of list)if(P.camera&&c.cam==='off'&&clip().cam!=='off'){c.cam=c.type==='Short'?'stack':clip().cam;c.offset=clip().offset;c.audio=clip().audio}let start=P.edits.length;P.edits.push(...list);select(start);persist();msg(list.length+(list.length===1?' editable draft added':' editable drafts added'))}
$('remix').onclick=()=>append(Timeline.remix(clip(),P.sub));
$('ai').onclick=()=>{let a=dialog('AI edit plan','Copy this prompt to your assistant. Review the transcript before sharing. Paste the JSON reply below to add drafts. Nothing is sent automatically.');
let prompt=el('textarea');prompt.rows=6;prompt.value='Act as my video editor. Return only a JSON array of objects with keys type (Full, Medium or Short), title (string), and ranges (array of [start,end] pairs in original seconds). Make one edited full cut and standalone clips. Keep context. Use increasing, nonoverlapping pairs within 0 to '+P.d+' seconds. Optional copy field for post copy. Optional effects array with kind, start and end in original seconds. For text include text. For zoom include amount from 1 to 1.4. '+(P.camera?'For camera use layout face or pip. ':'')+'No invented timestamps. If no transcript is attached, ask me for timed notes.\n'+referenceText()+P.sub.map(x=>x.a+'–'+x.b+' '+x.line).join('\n');
let reply=el('textarea');reply.rows=5;reply.placeholder='Paste JSON here';a.append(prompt,btn('Select prompt',()=>{prompt.focus();prompt.select()}),reply,btn('Add drafts',()=>{try{let list=Timeline.drafts(clip(),JSON.parse(reply.value.replace(/^```(?:json)?|```$/g,'').trim()),P.d,!!P.camera);if(P.edits.length+list.length>100)throw Error('Maximum 100 edits per project.');modal.close();append(list)}catch(e){msg(e.message);reply.setCustomValidity(e.message);reply.reportValidity()}},'blue'));reply.oninput=()=>reply.setCustomValidity('')};
function plans(){let a=$('plans');a.replaceChildren();function count(){let n=P.edits.filter(c=>c.approved).length,m=P.edits.filter(c=>c.approved).reduce((n,c)=>n+new Set(c.platforms.split(',').map(x=>x.trim()).filter(Boolean)).size,0);$('count').textContent=n+' approved edit'+(n===1?'':'s')+' · '+m+' planned post'+(m===1?'':'s')+'. Export the CSV to track publishing manually.'}count();
P.edits.forEach((c,i)=>{if(!c.approved)return;let d=el('div',null,'card stack');d.append(el('span',c.type,'badge'),el('h3',c.title),el('p',c.approved?'Approved':'Needs review'),btn('Open edit',()=>select(i)),btn('Post copy',()=>postCopy(c)),btn(c.approved?'Reopen':'Approve',()=>{c.approved=!c.approved;persist();plans()},'plain'));
let note=el('textarea');note.placeholder='Revision notes';note.rows=2;note.value=c.note||'';note.onchange=()=>{c.note=note.value;persist()};d.append(note);
if(c.approved){for(let k of ['platforms','date']){let label=el('label',k==='date'?'Local date & time':'Platforms, separated by commas'),x=el('input',null,'fill');if(k==='date')x.type='datetime-local';x.value=c[k];x.onchange=()=>{c[k]=x.value;persist();count()};label.append(x);d.append(label);
if(k==='platforms'){
 let picks=el('div',null,'row');
 function rebuild(){
  let chosen=new Set(x.value.split(',').map(t=>t.trim()).filter(Boolean));picks.replaceChildren();
  for(let platform of destinations(c)){
   let b=btn(platform,()=>{if(chosen.has(platform))chosen.delete(platform);else chosen.add(platform);x.value=[...chosen].join(', ');x.onchange()},'destination'+(chosen.has(platform)?' on':''));
   picks.append(b)
  }
 }
 let update=x.onchange;x.onchange=()=>{update();rebuild()};rebuild();d.append(picks)
}
}}a.append(d)})}
$('approve').onclick=()=>{clip().approved=!clip().approved;persist();page('planner')};
$('csv').onclick=()=>{let s=Core.csv(P.edits);if(!s.includes('\r\n'))return msg('Approve an edit and add a platform first.');download(new Blob([s],{type:'text/csv'}),'Smooth-schedule.csv')};
function seek(t){v.currentTime=Math.min(P.d,Math.max(0,t));if(P.camera)w.currentTime=Math.max(0,Math.min(w.duration,t-clip().offset));draw()}
function elapsed(){return clip().ranges.slice(0,ri).reduce((s,[a,b])=>s+b-a,0)+Math.max(0,v.currentTime-range()[0])}
function draw(){if(!P||precisionBusy)return;
 let ct=v.currentTime-clip().offset,face=P.camera&&ct>=0&&ct<w.duration?w:null;
 compose(ctx,v,face,clip(),v.currentTime,elapsed(),updateOverlay(v.currentTime));moveHead();
 $('time').textContent=Core.clock(elapsed())+' / '+Core.clock(Timeline.duration(clip().ranges));$('seek').value=v.currentTime;
 if(recording)$('progress').value=elapsed()
}
v.onseeked=w.onseeked=draw;
function stop(){for(let a of assets.values())if(!a.image)a.node.pause();playing=false;cancelAnimationFrame(frame);v.pause();w.pause();$('play').textContent='Play'}
async function audio(){if(!ac){ac=new AudioContext();dest=ac.createMediaStreamDestination();gains=[v,w].map(e=>{let src=ac.createMediaElementSource(e),g=ac.createGain();src.connect(g);g.connect(dest);g.connect(ac.destination);return g})}await ac.resume();let c=clip();gains[0].gain.value=c.audio==='camera'?0:c.mainGain??1;gains[1].gain.value=c.audio==='main'?0:c.cameraGain??1}
function hold(){if(recording&&rec.state==='recording')rec.pause();if(P?.camera)w.pause()}
v.addEventListener('waiting',hold);
v.addEventListener('seeking',hold);
function tick(){if(!playing)return;let t=v.currentTime;
 if(t>=range()[1]||v.ended){if(ri===clip().ranges.length-1){stop();if(recording)finish(true);return}
 ri++;highlight();if(Math.abs(range()[0]-t)>.04)seek(range()[0]);v.play().catch(fail)}
 if(recording&&rec.state==='paused'&&!v.seeking&&v.readyState>=2&&!v.paused)rec.resume();if(P.camera&&!v.seeking){let h=v.currentTime-clip().offset;if(h>=0&&h<w.duration){if(Math.abs(w.currentTime-h)>.12&&!w.seeking)w.currentTime=h;if(w.paused)w.play().catch(fail)}else w.pause()}
 draw();frame=requestAnimationFrame(tick)}
function fail(e){stop();if(recording)finish(false);msg(e.message)}
async function start(){try{await audio();if(v.currentTime<range()[0]||v.currentTime>=range()[1]-.01){if(v.currentTime>=clip().ranges.at(-1)[1]-.01)ri=0;seek(range()[0]);highlight()}playing=true;$('play').textContent='Pause';await v.play();tick()}catch(e){fail(e)}}
$('play').onclick=()=>playing?stop():start();
let discard,chunks,stream;
function finish(ok){stop();discard=!ok;recording=false;if(rec&&rec.state!=='inactive')rec.stop();modal.close()}
modal.onclose=()=>{document.body.append($('status'));if(!modal.open)$('inner').replaceChildren()};modal.oncancel=e=>{if(recording){e.preventDefault();finish(false)}};
$('close').onclick=()=>recording?finish(false):modal.close();
document.onvisibilitychange=()=>{if(document.hidden&&recording){finish(false);msg('Export cancelled. Keep the tab visible while exporting.')}};
$('export').onclick=async()=>{
 if(busy)return;
 stop();let c=clip();try{
 if(!window.MediaRecorder)throw Error('Use a recent Chrome or Edge browser with MediaRecorder.');
 let mime=['video/mp4;codecs=avc1.42E02A,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
 if(!mime)throw Error('No supported video encoder found.');
 let ext=mime.includes('mp4')?'mp4':'webm';
 let a=dialog('Export '+ext.toUpperCase(),'Real-time export at up to 60 fps. Keep this tab visible. Long exports use considerable memory. Check camera sync and audio after saving.');
 let go=btn('Start export',async()=>{try{
 busy=true;go.disabled=true;await audio();ri=0;highlight();seek(c.ranges[0][0]);
 await Promise.all([v,w].filter(e=>e.seeking).map(e=>new Promise(resolve=>e.addEventListener('seeked',resolve,{once:true}))));
 if(!modal.open){busy=false;return}draw();
 stream=cv.captureStream(60);stream.addTrack(dest.stream.getAudioTracks()[0].clone());
 rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});chunks=[];discard=false;
 rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 rec.onerror=e=>fail(e.error||Error('Encoder unavailable.'));
 rec.onstop=()=>{let diff=Math.abs((performance.now()-started)/1000-meter.max);stream.getTracks().forEach(t=>t.stop());busy=false;$('close').textContent='Close';if(!discard&&chunks.length){let blob=new Blob(chunks,{type:mime});let box=dialog('Export ready',diff>.3?'Playback stalled. Check timing and sync before using this render.':'Save your video before closing this window.');box.append(btn('Save '+ext.toUpperCase(),()=>download(blob,c.title.replace(/[^a-z0-9 -]/gi,'_')+'.'+ext),'blue'))}chunks=[]};
 let meter=el('progress',null,'fill');meter.id='progress';meter.max=c.ranges.reduce((s,[x,y])=>s+y-x,0);a.replaceChildren(meter);$('close').textContent='Cancel export';let started=performance.now();rec.start(1000);recording=true;await start()
 }catch(e){busy=false;stream?.getTracks().forEach(t=>t.stop());modal.close();fail(e)}},'blue');a.append(go)
 }catch(e){msg(e.message)}};
