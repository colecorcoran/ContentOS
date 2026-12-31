'use strict';
let precisionBusy=false;let pcmCache=null,pcmFile=null;
async function pcm(file){
 if(pcmFile===file&&pcmCache)return pcmCache;
 pcmCache=null;pcmFile=null;
 if(!file||file.size>256*1024*1024)throw Error('Use AAC-LC MP4 for long recordings.');
 const context=new OfflineAudioContext(2,1,48000);
 const data=await context.decodeAudioData(await file.arrayBuffer());
 pcmFile=file;pcmCache=data;return data
}
async function precise({c,project,fps=60,sink,progress,abort,silent=false,slow=false}){
 const W=c.type==='Short'?1080:1920,H=c.type==='Short'?1920:1080;
 if(!sink&&Timeline.duration(c.ranges)>600)throw Error("Use direct saving for exports over ten minutes to keep memory use low.");
 if(!window.VideoEncoder||(!silent&&!window.AudioEncoder))throw Error('This browser lacks the required hardware codecs. Try live export.');
 let config={codec:'avc1.42002a',width:W,height:H,bitrate:fps===60?12000000:8500000,framerate:fps,avc:{format:'avc'},latencyMode:'realtime'};
 if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('H.264 encoding unavailable. Try live export.');
 let sound={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:160000};
 if(!silent&&!(await AudioEncoder.isConfigSupported(sound)).supported)throw Error('AAC is unavailable. Use live export for sound.');
 let total=Math.round(Timeline.duration(c.ranges)*fps),mux=new MP4.Writer(W,H,fps,sink),fail,video,audioEnc,main,camera,rolls=new Map();
 const check=()=>{abort();if(fail||mux.error)throw fail||mux.error};
 const locate=Timeline.locator(c.ranges);
 try{
 const readers=async(f,e)=>Frames.reader(f,e,check,slow);
 let needCamera=project.camera&&(c.cam!=='off'||c.effects?.some(e=>e.kind==='camera'));
 main=await readers(project.file,v);if(needCamera)camera=await readers(project.camera,w);
 let pcmMain,pcmCam;
 if(!silent){
  progress(0,'Reading audio');
  if(c.audio!=='camera')pcmMain=await audioSource(project.file,check);
  if(c.audio!=='main')pcmCam=await audioSource(project.camera,check);
  audioEnc=new AudioEncoder({output:(b,m)=>mux.add(b,m,true),error:e=>fail=e});audioEnc.configure(sound)
 }
 video=new VideoEncoder({output:(b,m)=>mux.add(b,m),error:e=>fail=e});video.configure(config);
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const context=canvas.getContext('2d',{alpha:false});let sample=0;
 const length=Math.round(48000*total/fps);
 async function audioUntil(goal){
  while(audioEnc&&sample<Math.min(length,goal)){
   const n=Math.min(1024,length-sample),data=new Float32Array(n*2);
   let cursor=0;
   while(cursor<n){
    let s=locate((sample+cursor)/48000),base=Math.round(s.time*48000);
    let take=Math.min(n-cursor,Math.max(1,Math.round(c.ranges[s.i][1]*48000)-base));
    await mixBlock(pcmMain,base,take,data,cursor,n,c.mainGain??1);
    await mixBlock(pcmCam,base-Math.round(c.offset*48000),take,data,cursor,n,c.cameraGain??1);
    cursor+=take
   }
   for(let k=0;k<data.length;k++)data[k]=Math.max(-1,Math.min(1,data[k]));
   const a=new AudioData({format:'f32-planar',sampleRate:48000,numberOfChannels:2,numberOfFrames:n,timestamp:Math.round(sample*1e6/48000),data});
   audioEnc.encode(a);a.close();sample+=n
  }
 }
 for(let i=0;i<total;i++){
  check();
  let stalled=performance.now();
  while(video.encodeQueueSize>6||audioEnc?.encodeQueueSize>20){
   check();if(performance.now()-stalled>30000)throw Error('Encoder stalled. Try 30 fps.');
   await waitForCodec(video.encodeQueueSize>6?video:audioEnc)
  }
  const t=locate(i/fps).time;
  const screen=await main.at(t),face=camera&&t>=c.offset&&t-c.offset<w.duration?await camera.at(t-c.offset):null;
  let overlay=null,fx=Timeline.stats(c,t).overlay.find(x=>x.kind==='roll');
  if(fx){
   let asset=assets.get(fx.asset);if(!asset)throw Error('Reconnect the B-roll file in Layers before exporting.');
   if(asset.image)overlay=asset.node;else{
    if(!rolls.has(fx.asset))rolls.set(fx.asset,await readers(asset.file,asset.node));
    overlay=await rolls.get(fx.asset).at((t-fx.start)%asset.node.duration)
   }
  }
  compose(context,screen,face,c,t,i/fps,overlay);
  let frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round((i+1)*1e6/fps)-Math.round(i*1e6/fps)});
  video.encode(frame,{keyFrame:i%(fps*2)===0});frame.close();await audioUntil((i+1)*48000/fps);
  if(i%12===0){progress(i/total,'Encoding '+fps+' fps · '+(i+1)+' / '+total);await mux.chain;await codecYield()}
 }
 await video.flush();if(audioEnc)await audioEnc.flush();check();
 if(mux.video.length!==total)throw Error('Frame count mismatch. Try 30 fps.');
 progress(1,'Finishing MP4');return await mux.finish()
 }finally{
 for(let q of [main,camera,...rolls.values()])q?.close();
 for(let e of [video,audioEnc])if(e?.state==='configured')e.close()
 }
}
function precisionDialog(options={}){
 stop();let c=exportClip();if(!c)return msg('Select at least 0.15 seconds within a clip.');let a=dialog(bounds?'Export selected range · '+Core.clock(Timeline.duration(c.ranges)):'Frame-accurate MP4','Encode locally at 1080p. Keep this tab open. Direct saving reduces memory use. For large files, test a short range first.');
 let rate=el('select');for(let n of [60,30])rate.add(new Option(n+' fps',n));rate.value=String(options.fps??pref('fps','60'));
 function box(t,initial=false){let l=el('label'),i=el('input');i.type='checkbox';i.checked=initial;l.append(i,document.createTextNode(' '+t));a.append(l);return i}
 a.append(rate);let mute=box('Export without sound'),slow=box('Compatibility mode for rotated or unusual videos');
 let disk=(window.studioDisk||window.showSaveFilePicker)?box('Write directly to disk',true):null;
 mute.checked=!!options.silent;slow.checked=!!options.slow;
 let duration=Timeline.duration(c.ranges),estimate=el('p');
 const updateEstimate=()=>{
  let size=duration*((+rate.value===60?12:8.5)+(mute.checked?0:.16))/8000;
  estimate.textContent='Duration '+Core.clock(duration)+' · Estimated output '+(size>=1?size.toFixed(1)+' GB':Math.ceil(size*1000)+' MB')+'. Allow extra disk space for temporary files.';
 };
 rate.onchange=mute.onchange=updateEstimate;updateEstimate();a.append(estimate);
 if(duration>600&&disk){disk.checked=true;disk.disabled=true}
 if(duration>600&&!disk){a.append(el('p','For long exports, reopen this file in desktop Chrome or Edge with direct disk saving available.'));return}
 let run=btn('Encode MP4',async()=>{
  if(busy)return;
  let sink,handle,oldTime=v.currentTime,cancelled=false;
  const filename=(c.title.replace(/[^a-z0-9 -]/gi,'_')||'Smooth')+'-'+Date.now()+'.mp4';
  const oldClose=$('close').onclick,oldCancel=modal.oncancel;
  try{
   busy=true;precisionBusy=true;run.disabled=true;
   if(disk?.checked&&window.studioDisk){
    const bridge=window.studioDisk,name=await bridge.pick(filename);
    if(!name)throw new DOMException('Cancelled','AbortError');
    handle={name};sink={write:async b=>bridge.write(b instanceof Blob?new Uint8Array(await b.arrayBuffer()):b),seek:n=>bridge.seek(n),close:()=>bridge.finish(),abort:()=>bridge.abort()}
   }else if(disk?.checked){handle=await showSaveFilePicker({suggestedName:filename,types:[{description:'MPEG-4',accept:{'video/mp4':['.mp4']}}]});
    if((await handle.getFile()).size)throw Error('Choose a new file to keep existing media safe.');sink=await handle.createWritable()}
   let meter=el('progress',null,'fill'),text=el('p','Preparing video…');a.replaceChildren(text,meter);
   $('close').textContent='Cancel';$('close').onclick=()=>{cancelled=true;text.textContent='Stopping…'};modal.oncancel=e=>{e.preventDefault();cancelled=true};
   let notice=el('p','Keep the export window visible. Browsers may slow or pause hidden tabs.');a.append(notice);
   let started=performance.now(),previous=started;let blob=await precise({c,project:P,fps:+rate.value,silent:mute.checked,slow:slow.checked,sink,progress:(p,s)=>{meter.value=p;let now=performance.now();if(now-previous>3000)notice.textContent='Rendering slowed down. Keep the tab visible and your computer awake.';previous=now;let elapsed=(performance.now()-started)/1000;
      text.textContent=s+(p>0&&p<1?' · '+Math.floor(p*100)+'%'+(elapsed>8?' · About '+Core.clock(elapsed*(1-p)/p).split('.')[0]+' left':''):'')},abort:()=>{if(cancelled)throw Error('Export cancelled.')}});
   sink=null;let area=dialog('MP4 ready',handle?'Saved '+handle.name:'Save the export before closing.');
   if(blob)area.append(btn('Save MP4',()=>download(blob,filename),'blue'))
  }catch(e){
   if(sink)await sink.abort().catch(()=>{});
   if(e.name==='AbortError')modal.close();else dialog('Export stopped',e.message+' You can also use live export.')
  }finally{precisionBusy=false;busy=false;$('close').textContent='Close';$('close').onclick=oldClose;modal.oncancel=oldCancel;seek(oldTime)}
 },'blue');
 a.append(btn('Test a short sample',()=>tryExport(c,{fps:+rate.value,silent:mute.checked,slow:slow.checked})),run)
}

async function batchRender(list,folder,fps,notify,abort,render=precise){
 let done=0;
 for(const c of list){
  abort();
  const name=String(done+1).padStart(2,'0')+' - '+c.title.replace(/[^a-z0-9 _-]/gi,'_').slice(0,76)+'.mp4';
  const handle=await folder.getFileHandle(name,{create:true});
  if((await handle.getFile()).size)throw Error('File already exists. Choose a new folder.');
  const sink=await handle.createWritable();
  try{
   await render({c,project:P,fps,sink,abort,progress:(p,s)=>notify(done,p,name,s)});
  }catch(e){await sink.abort().catch(()=>{});throw e}
  notify(++done,0,name,'Saved')
 }
}
if(window.showDirectoryPicker)window.addEventListener("DOMContentLoaded",()=>{
 $('csv').before(btn('Export approved MP4s',()=>{
  const list=P.edits.filter(c=>c.approved);
  if(!list.length)return msg('Approve at least one edit first.');
  let area=dialog('Export approved edits',list.length+' videos with audio. A new subfolder will hold the MP4 files. Keep this tab open.');
  const rate=el('select');for(let n of [60,30])rate.add(new Option(n+' fps',n));rate.value=pref('fps','60');
  const run=btn('Choose folder',async()=>{
   if(busy)return;
   let stopped=false,saved=0,prev=$('close').onclick,cancel=modal.oncancel,time=v.currentTime;
   try{
    busy=precisionBusy=true;run.disabled=true;
    const root=await showDirectoryPicker({mode:'readwrite'});
    const folder=await root.getDirectoryHandle('Smooth '+Date.now(),{create:true});
    let meter=el('progress',null,'fill'),label=el('p','Starting…');area.replaceChildren(label,meter);
    $('close').textContent='Stop';$('close').onclick=()=>{stopped=true;label.textContent='Stopping…'};
    modal.oncancel=e=>{e.preventDefault();stopped=true};
    await batchRender(list,folder,+rate.value,(n,p,name,s)=>{saved=n;meter.value=(n+p)/list.length;label.textContent=name+' · '+s},()=>{if(stopped)throw Error('Cancelled.')});
    dialog('Export complete',saved+' MP4 files saved in '+folder.name)
   }catch(e){dialog('Batch stopped',saved+' of '+list.length+' saved. '+e.message)}
   finally{busy=precisionBusy=false;$('close').textContent='Close';$('close').onclick=prev;modal.oncancel=cancel;seek(time)}
  },'blue');
  area.append(rate,run)
 }))
}
)

// Render a few real sections before committing to a long export.
function sampleRanges(ranges){
 const d=Timeline.duration(ranges);
 if(d<=12)return ranges.map(r=>r.slice());
 return [0,d/2-1.5,d-3].flatMap(x=>Timeline.slice(ranges,x,x+3))
}
async function tryExport(c,settings){
 if(busy)return;
 stop();
 let test={...c,ranges:sampleRanges(c.ranges)},oldTime=v.currentTime,stopNow=false,prior=$('close').onclick,cancel=modal.oncancel;
 let a=dialog('Checking your footage','Rendering samples from the beginning, middle and end. Your original and edit stay unchanged.');
 const meter=el('progress',null,'fill'),label=el('p','Checking codecs…');a.append(meter,label);
 busy=precisionBusy=true;
 $('close').textContent='Cancel';$('close').onclick=()=>{stopNow=true};
 modal.oncancel=e=>{e.preventDefault();stopNow=true};
 try{
  const start=performance.now();
  let blob=await precise({...settings,c:test,project:P,progress:(p,s)=>{meter.value=p;label.textContent=s},abort:()=>{if(stopNow)throw Error('Check cancelled.')}});
  const seconds=(performance.now()-start)/1000;
  let t=await Frames.table(blob),length=Timeline.duration(test.ranges);
  if(t?.samples.length!==Math.round(length*settings.fps))throw Error('Frame count did not match.');
  let audio='';
  if(!settings.silent){
   const sound=await new OfflineAudioContext(2,1,48000).decodeAudioData(await blob.arrayBuffer());
   if(Math.abs(sound.duration-length)>.1)throw Error('Audio duration did not match.');
   let peaks=Timeline.peaks(sound);
   audio=peaks.some(x=>x>.001)?'Audio detected.':'The sampled audio is silent. Check the selected track before exporting.'
  }
  const root=dialog('Sample ready',t.samples.length+' frames in '+seconds.toFixed(1)+' seconds. '+audio+' Play it to check timing and framing. A short sample cannot verify a full export.');
  let player=el('video'),url=URL.createObjectURL(blob);player.controls=true;player.src=url;player.style.cssText='width:100%;max-height:35vh;background:#111';
  modal.addEventListener('close',()=>{player.pause();URL.revokeObjectURL(url)},{once:true});
  root.append(player,btn('Back to export',()=>{modal.close();setTimeout(()=>precisionDialog(settings),0)},'blue'))
 }catch(e){dialog('Sample stopped',e.message)}
 finally{busy=precisionBusy=false;$('close').onclick=prior;$('close').textContent='Close';modal.oncancel=cancel;seek(oldTime)}
}
