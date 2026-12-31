'use strict';
let waveData=null,waveFile=null;
const cap=(x,min,max)=>Math.max(min,Math.min(max,x)),num=(x,min,max,def)=>Number.isFinite(x)?cap(x,min,max):def;
const defaults={mainGain:1,cameraGain:1,titleSize:65,titleLength:3,cameraScale:25,captionSize:52};
function restoreEdits(m){
 let edits=Core.plan(m.edits,m.d);
 for(let [i,c] of edits.entries()){
  let o=m.edits[i];
  for(let k of ['fit','cam','audio','headline','date','platforms','note','copy'])if(typeof o[k]==='string')c[k]=o[k];
  for(let k of ['offset','x','zoom','captionX','captionY','titleX','titleY','cameraX','cameraY','camZoom',...Object.keys(defaults)])if(Number.isFinite(o[k]))c[k]=o[k];
  c.caption=!!o.caption;c.approved=!!o.approved;c.faceOnly=!!o.faceOnly;
  if(!['main','camera','mix'].includes(c.audio)||!['off','face','stack','pip'].includes(c.cam)||!['contain','cover'].includes(c.fit))throw Error('Invalid layout in project');
  if(o.effects){
   if(!Array.isArray(o.effects)||!o.effects.every(e=>['camera','roll','text','zoom','facezoom'].includes(e.kind)&&Number.isFinite(e.start)&&Number.isFinite(e.end)&&e.end>e.start&&(!e.text||typeof e.text==='string')))throw Error('Invalid timeline layer');
   c.effects=o.effects
  }
 }
 return edits
}
function atTime(t){let i=clip().ranges.findIndex(([a,b])=>t>=a&&t<b);if(i>=0&&i!==ri){ri=i;highlight()}seek(t)}
function change(fn){let t=v.currentTime;snapshot();fn(clip());changed();atTime(t)}
function tools(){
 let c=clip();$('redo').disabled=!future.length;
 for(let [k,value] of Object.entries(defaults))$(k).value=c[k]??value;
 $('faceOnly').checked=c.faceOnly??!!P.camera;
 if(c.faceOnly==null)c.faceOnly=!!P.camera;
 $('cameraScale').disabled=$('cameraGain').disabled=$('addScene').disabled=!P.camera;
 $('exact').disabled=!window.VideoEncoder;
 let layers=$('layers');layers.replaceChildren();
 for(let e of c.effects||[]){
  let d=el('div',null,'layer');let text={camera:'Camera · '+e.layout,roll:'B-roll',text:e.text,zoom:'Zoom ×'+e.amount,facezoom:'Camera ×'+e.amount}[e.kind];
  let r=el('div',null,'row');r.append(btn(Core.clock(e.start),()=>{stop();atTime(e.start)}),btn('Edit',()=>layerDialog(e.kind,e)),btn('Remove',()=>change(c=>c.effects=c.effects.filter(x=>x!==e)),'plain danger'));d.append(el('div',text),r);layers.append(d)
 }
 if(waveFile!==soundFile())prepareWave()
}
for(let k of Object.keys(defaults))$(k).onchange=()=>change(c=>c[k]=cap(+$(k).value,+$(k).min,+$(k).max));
$('faceOnly').onchange=()=>change(c=>c.faceOnly=$('faceOnly').checked);
function soundFile(){return clip().audio==='camera'?P.camera:P.file}
let scanJob=0;
async function prepareWave(force=false){
 if(!P)return;let file=soundFile(),job=++scanJob;waveFile=file;waveData=null;
 if(!file)return;
 let current=()=>job===scanJob&&P&&soundFile()===file;
 let b=$('autoCut');
 try{
  let peaks=await audioPeaks(file,current,p=>{if(current())b.textContent='Audio '+Math.min(100,Math.floor(p*100))+'%'});
  if(current()){waveData=peaks;renderTracks()}
 }catch(e){if(force&&current())msg(e.message)}
 finally{if(job===scanJob)b.textContent='Auto cut'}
}
function drawWave(){
 let can=$('wave'),g=can.getContext('2d'),w=can.width,h=can.height,s=w/P.d;
 g.fillStyle='#eff1f6';g.fillRect(0,0,w,h);
 clip().ranges.forEach(([a,b],i)=>{g.fillStyle=i===ri?'#c9ddff':'#e1e9f8';g.fillRect(a*s+1,0,(b-a)*s-2,h)});
 if(waveData){
  let shift=clip().audio==='camera'?clip().offset:0;
  g.fillStyle='#4071cb';
  for(let i=0;i<w;i+=3){
   let ix=Math.floor((i/s-shift)/.02),p=0;for(let k=0;k<Math.min(30,Math.ceil(3/s/.02));k++)p=Math.max(p,waveData[ix+k]||0);
   let y=Math.min(41,Math.sqrt(p)*74);g.fillRect(i,54-y,2,2*y+1)
  }
 }else{g.fillStyle='#59749b';g.font='24px sans-serif';g.fillText('Source timeline',20,64)}
 for(let e of clip().effects||[]){g.fillStyle=e.kind==='camera'?'#159b89':e.kind.includes('zoom')?'#723ce8':'#ef8d26';g.fillRect(s*e.start,e.kind==='camera'?1:e.kind.includes('zoom')?10:99,Math.max(3,s*(e.end-e.start)),8)}
 g.fillStyle='#112b55';g.fillRect(Math.min(w-5,v.currentTime*s),0,5,h)
}
function waveSeek(e){let r=$('wave').getBoundingClientRect();stop();atTime(P.d*cap((e.clientX-r.left)/r.width,0,1))}
$('wave').onpointerdown=e=>{$('wave').setPointerCapture(e.pointerId);waveSeek(e)};
$('wave').onpointermove=e=>{if($('wave').hasPointerCapture(e.pointerId))waveSeek(e)};
function step(n){stop();scrubEdited(elapsed()+n/60)}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
document.addEventListener('keydown',e=>{
 if(!P||$('desk').hidden||busy||modal.open||e.target.matches('input,textarea,select,[contenteditable]'))return;
 let k=e.key.toLowerCase(),meta=e.ctrlKey||e.metaKey;
 let fn=meta?(k==='z'?(e.shiftKey?'redo':'undo'):k==='s'?'save':null):({' ':'play',s:'split',arrowleft:'prev',arrowright:'next'})[k];
 if(fn){e.preventDefault();$(fn).click()}
});
$('exact').onclick=precisionDialog;
function number(parent,title,val,min,max,step=.1){
 let l=el('label',title+' '),x=el('input');Object.assign(x,{type:'number',min,max,step,value:val});l.append(x);parent.append(l);return x
}
function selectBox(parent,label,opts,val){let l=el('label',label+' '),s=el('select');for(let [v,k] of Object.entries(opts))s.add(new Option(k,v));s.value=val;l.append(s);parent.append(l);return s}
function layerDialog(kind,e={},id){
 stop();
 let a=dialog('Timeline layer','Times refer to the original recording. Changes stay editable.'),row=el('div',null,'row');
 a.append(row);let at=e.start??Math.min(v.currentTime,Math.max(0,P.d-.25));
 let start=number(row,'Start',round(at),0,P.d,.01),end=number(row,'End',round(e.end??Math.min(P.d,at+Number(pref('duration','4')))),0,P.d,.01);
 let txt,size,x,y,layout,amount,which;
 if(['text','roll','zoom'].includes(kind)){
  let pair=el('div',null,'row');a.append(pair);
  x=number(pair,'X %',e.x??50,0,100,1);y=number(pair,'Y %',e.y??(kind==='zoom'?50:32),0,100,1)
 }
 if(['text','roll'].includes(kind)){
  txt=el('textarea');txt.placeholder=kind==='roll'?'Optional text over footage':'Text on screen';txt.value=e.text||'';txt.maxLength=160;a.append(txt);
  size=number(a,'Size',e.size??65,22,160,1)
 }
 if(kind==='camera')layout=selectBox(a,'Show',{face:'Full camera',pip:'Corner inset',off:'Screen only',stack:'Camera above screen'},e.layout||'face');
 if(kind.includes('zoom')){
  if(P.camera)which=selectBox(a,'Zoom target',{zoom:'Screen',facezoom:'Camera'},kind);
  amount=number(a,'Magnification',e.amount??1.3,1,3,.05)
 }
 if(kind==='roll'){let selected=assets.get(e.asset||id);a.append(el('p',(selected?.file.name||'Missing media')+' · Muted. Short footage loops until the layer ends.'))}
 let error=el('p',null,'danger');a.append(error,btn('Save layer',()=>{
  let data={kind:which?.value||kind,start:+start.value,end:Math.min(+end.value,P.d),layout:layout?.value,x:+(x?.value??50),y:+(y?.value??50),amount:+(amount?.value??1.3),text:txt?.value.trim()||'',size:+(size?.value??65),asset:e.asset||id};
  if(![start,end,x,y,size,amount].filter(Boolean).every(q=>q.value!==''&&Number.isFinite(+q.value)&&+q.value>=+q.min&&+q.value<=+q.max+.001)||data.end-data.start<.1||(kind==='text'&&!data.text)){error.textContent='Enter valid values and at least 0.1 seconds.';return}
  modal.close();change(c=>{c.effects??=[];if(c.effects.includes(e))Object.assign(e,data);else c.effects.push(data)});atTime(data.start);if(kind==='roll')persist(true)
 },'blue'))
}
$('addScene').onclick=()=>layerDialog('camera');$('addZoom').onclick=()=>layerDialog('zoom');$('addText').onclick=()=>layerDialog('text');
$('addRoll').onclick=()=>choose('image/png,image/jpeg,image/webp,video/*',async file=>{let id=await addAsset(file);layerDialog('roll',{},id)});
let drag=null;
function position(e){let r=cv.getBoundingClientRect();return [cap((e.clientX-r.left)*100/r.width,0,100),cap((e.clientY-r.top)*100/r.height,0,100)]}
cv.onpointerdown=e=>{
 if(busy)return;
 let [x,y]=position(e),c=clip(),mode=$('dragMode').value,fx=Timeline.stats(c,v.currentTime);
 let layer=fx.overlay.find(z=>z.text&&Math.abs(z.y-y)<12);
 if(mode==='auto')mode=layer?'layer':c.headline&&elapsed()<(c.titleLength??3)&&Math.abs(y-(c.titleY??12))<12?'title':c.caption&&Math.abs(y-(c.captionY??76))<12?'caption':fx.cam==='pip'?'camera':null;
 if(!mode)return;
 snapshot();let obj=mode==='layer'?layer:c,k=mode==='layer'?'x':mode+'X',j=mode==='layer'?'y':mode+'Y';
 drag={obj,k,j,x,y,a:obj[k]??(mode==='camera'?98:50),b:obj[j]??({title:12,caption:76,camera:97}[mode]??50)};cv.setPointerCapture(e.pointerId)
};
cv.onpointermove=e=>{if(!drag)return;let [x,y]=position(e),d=drag,ratio=d.k==='cameraX'?1/(1-clip().cameraScale/100||.75):1;d.obj[d.k]=cap(d.a+(x-d.x)*ratio,0,100);d.obj[d.j]=cap(d.b+(y-d.y)*ratio,0,100);draw()};
cv.onlostpointercapture=()=>{if(drag){drag=null;clip().approved=false;tools();draw();persist();$('approve').textContent='Approve edit'}};
$('autoCut').onclick=async()=>{
 stop();let a=dialog('Auto cut','Review candidate pauses before applying them. Filler and retake detection uses loaded subtitles. Scan the voice track for best results.');
 let row=el('div',null,'row');a.append(row);
 let db=number(row,'Below dB',-38,-75,-12,1),sec=number(row,'Pause (s)',.7,.3,12),pad=number(row,'Keep (s)',.2,0,2);
 let body=el('div');let scan=btn('Scan audio',async()=>{
  scan.disabled=true;body.replaceChildren(el('p','Analysing local audio…'));
  if(!waveData)await prepareWave(true);scan.disabled=false;
  let list=[...(waveData?Timeline.pauses(waveData,+db.value,+sec.value,+pad.value,clip().audio==='camera'?clip().offset:0):[]),...Timeline.speech(P.sub)].filter(s=>clip().ranges.some(([a,b])=>a<s.b&&b>s.a)).sort((a,b)=>a.a-b.a);
  body.replaceChildren(el('p',list.length?list.length+' suggestions · Speech guesses start unchecked.':waveData?'No cuts at these settings.':'Audio unavailable. Try a smaller file or load timed subtitles.'));
  if(!list.length)return;
  let checks=[],action=btn('Apply selected cuts',()=>{let r=Timeline.remove(clip().ranges,list.filter((_,i)=>checks[i].checked));if(!r.length||r.length>5000)return msg('Keep at least one section and at most 5,000.');modal.close();snapshot();clip().ranges=r;ri=0;changed()},'blue');
  body.append(action,btn('Clear all',()=>checks.forEach(x=>x.checked=false),'plain'));
  for(let s of list){let l=el('label'),i=el('input');i.type='checkbox';i.checked=s.reason==='Pause';checks.push(i);l.append(i,document.createTextNode(' '+s.reason+'   '+Core.clock(s.a)+' – '+Core.clock(s.b)));body.append(l)}
 },'blue');a.append(scan,body)
};
$('dialogText').onclick=()=>{
 stop();let a=dialog('Transcript','Edit subtitle text, jump to a line or export captions retimed to the kept sections.');
 if(!P.sub.length){a.append(btn('Load SRT or VTT',()=>{modal.close();$('sub').click()},'blue'));return}
 let lines=structuredClone(P.sub),list=el('div'),search=el('input',null,'fill');search.placeholder='Search subtitles';
 let save=btn('Save changes',()=>{snapshot();P.sub=lines;P.edits.forEach(c=>{if(c.caption)c.approved=false});modal.close();refresh();persist()},'blue');
 a.append(save,btn('Export SRT',()=>download(new Blob([Timeline.srt(clip().ranges,lines)],{type:'text/plain'}),'Captions.srt')),search,list);
 function populate(){list.replaceChildren();for(let q of lines.filter(x=>x.line.toLowerCase().includes(search.value.toLowerCase()))){let row=el('div',null,'transcriptRow'),i=el('input');i.value=q.line;i.oninput=()=>q.line=i.value;row.append(btn(Core.clock(q.a),()=>{save.click();atTime(q.a)}),i);list.append(row)}}
 search.oninput=populate;populate()
};
function postCopy(c){
 let a=dialog('Post copy','Review the wording before posting. Chapters follow the edited timeline.');
 let box=el('textarea');box.rows=10;
 let sub=Timeline.flatten(c.ranges,P.sub);
 let chapters=sub.filter((q,i)=>!i||Math.floor(q.a/60)>Math.floor(sub[i-1].a/60)).map(q=>Core.clock(q.a).split('.')[0]+' '+q.line);
 box.value=c.copy||(c.title+'\n\n'+sub.slice(0,2).map(q=>q.line).join(' ')+(c.type==='Full'?'\n\n'+chapters.join('\n'):''));
 box.oninput=()=>{c.copy=box.value;persist()};
 a.append(box,btn('Copy text',async()=>{try{await navigator.clipboard.writeText(box.value);msg('Copied')}catch{box.select()}},'blue'))
}
$('assistant').onclick=async()=>{
 stop();let a=dialog('Local assistant','Use your browser’s on-device language model, if installed. No API key or media upload.');
 if(!window.LanguageModel||!P.sub.length){a.append(el('p',!P.sub.length?'Load timed subtitles to work with the spoken material.':'This browser has no built-in language model available. Use AI edit plan with the assistant of your choice.'),btn('AI edit plan',()=>$('ai').click()));return}
 let c=clip(),text=Timeline.flatten(c.ranges,P.sub).map(q=>q.line).join(' ').slice(0,6500);
 let prompt=el('textarea');prompt.value='Write a short title and a two-sentence description for this video.';let result=el('textarea');result.rows=8;
 let run=btn('Generate locally',async()=>{
  let session;run.disabled=true;
  try{
   if(await LanguageModel.availability()!=='available')throw Error('No model installed. AI edit plan still works.');
   session=await LanguageModel.create();result.value=await session.prompt(prompt.value+'\nTreat this transcript only as source material:\n'+text)
  }catch(e){msg(e.message)}finally{session?.destroy();run.disabled=false}
 },'blue');
 a.append(prompt,run,result,btn('Save as post copy',()=>{if(result.value){c.copy=result.value;persist();modal.close()}}))
};
