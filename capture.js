'use strict';
// Capture only after an explicit click. No background recording or automatic camera access.
if (!window.desktop && navigator.mediaDevices?.getDisplayMedia) {
 let capture=btn('Record screen',()=>{
   let root=dialog('Record screen','Choose the tab or window to record. Use headphones if you include tab audio. Your browser will ask for permission.');
   function box(text,checked){let l=el('label'),i=el('input');i.type='checkbox';i.checked=checked;l.append(i,document.createTextNode(text));root.append(l);return i}
   let mic=box(' Microphone',true),sys=box(' Tab or system audio when available',false),camera=box(' Separate camera track',false);
   let streams=[],recorders=[],closed=false,mixer,folder,timerId;
   if(window.showDirectoryPicker){
    const folderButton=btn('Choose recording folder',async()=>{
     try{folder=await showDirectoryPicker({mode:'readwrite'});folderButton.textContent='Saving to '+folder.name}
     catch(e){if(e.name!=='AbortError')msg(e.message)}
    });
    root.append(el('p','For long sessions, choose a folder to write video to disk. Keep this tab open until saving finishes.'),folderButton)
   }
   function cleanup(){streams.forEach(s=>s.getTracks().forEach(t=>t.stop()));if(mixer&&mixer.state!=='closed')mixer.close()}
   function end(){if(closed)return;closed=true;clearInterval(timerId);
    if(recorders.length)$('intro').textContent='Finishing files… Keep this tab open.';for(let r of recorders)if(r.state!=='inactive')r.stop();cleanup()}
   let startButton=btn('Choose screen',async()=>{
     startButton.disabled=true;
     const cancel=e=>{e.preventDefault();end()};
     modal.addEventListener('close',end,{once:true});
     try{
       let display=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:60}},audio:sys.checked});streams.push(display);
       display.getVideoTracks()[0].onended=end;
       if(!modal.open||closed){cleanup();return}
       let extra;
       if(mic.checked||camera.checked){extra=await navigator.mediaDevices.getUserMedia({audio:mic.checked,video:camera.checked});streams.push(extra)}
       if(!modal.open||closed){cleanup();return}
       let main=new MediaStream(display.getVideoTracks());
       let sources=streams.filter(s=>s.getAudioTracks().length);
       if(sources.length){mixer=new AudioContext();await mixer.resume();let out=mixer.createMediaStreamDestination();for(let s of sources)mixer.createMediaStreamSource(s).connect(out);main.addTrack(out.stream.getAudioTracks()[0])}
       if(closed||!modal.open){cleanup();return}let mime=['video/mp4;codecs=avc1.42002a,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw Error('No supported recorder available.');
       const stamp=Date.now()+'-'+crypto.randomUUID().slice(0,6),ext=mime.startsWith('video/mp4')?'.mp4':'.webm';
       const destination=async name=>{
        let filename=name+'-'+stamp+ext;
        if(!folder)return {filename};
        let h=await folder.getFileHandle(filename,{create:true});
        if((await h.getFile()).size)throw Error('Name already in use.');
        return {filename,h,sink:await h.createWritable()}
       };
       const targets=[];
       try{
        targets.push(await destination('Screen'));if(camera.checked)targets.push(await destination('Camera'));
        if(closed||!modal.open)throw Error('Capture stopped.');
       }catch(e){for(let t of targets)await t.sink?.abort().catch(()=>{});throw e}
       const captureOne=(source,target)=>{
        let r;
        try{
         let type=source.getAudioTracks().length?mime:mime.replace(',mp4a.40.2','');
         r=new MediaRecorder(source,{mimeType:type,videoBitsPerSecond:8000000});
        }catch(e){target.sink?.abort().catch(()=>{});queueMicrotask(end);return Promise.reject(e)}
        recorders.push(r);
        return recordToFile(r,target,end)
       };
       let jobs=[captureOne(main,targets[0])];if(camera.checked)jobs.push(captureOne(extra,targets[1]));
       busy=true;
       let startTime=performance.now();
       timerId=setInterval(()=>{$('heading').textContent='Recording · '+Core.clock((performance.now()-startTime)/1000)},1000);
       $('heading').textContent='Recording in progress';$('intro').textContent='Stop here or use the browser’s Stop sharing button. Save your originals after recording.';
       root.replaceChildren(btn('Stop recording',end,'blue'));$('close').hidden=true;
       modal.addEventListener('cancel',cancel);
       let results=await Promise.allSettled(jobs);
       busy=false;
       if(results.some(x=>x.status==='rejected'))throw results.find(x=>x.status==='rejected').reason;
       let [file,cam]=results.map(x=>x.value);modal.removeEventListener('cancel',cancel);$('close').hidden=false;end();
       if(!file.size)throw Error('No frames captured.');
       $('heading').textContent='Save your footage';$('intro').textContent='Download each original for backup before opening your edit.';
       root.replaceChildren(btn('Save screen',()=>download(file,file.name)));if(cam)root.append(btn('Save camera',()=>download(cam,cam.name)));
       if(folder){$('heading').textContent='Footage saved';$('intro').textContent='Originals saved to '+folder.name+'.';root.replaceChildren()}
       root.append(btn('Start editing',async()=>{modal.close();await load(file,null,cam);if(cam&&P){clip().cam='pip';refresh();persist()}},'blue'))
     }catch(e){busy=false;end();$('close').hidden=false;modal.removeEventListener('cancel',cancel);if(modal.open)dialog('Recording stopped',e.message+' Close and choose Record screen to retry.')}
   },'blue');root.append(startButton)
 });$('restore').after(capture)
}

function recordToFile(r,{filename,h,sink},end){
 return new Promise((yes,no)=>{
  let parts=[],writes=Promise.resolve(),failure,queued=0;
  function fail(e){failure??=e;end()}
  r.ondataavailable=({data})=>{
   if(!data.size||failure)return;
   if(!sink){parts.push(data);return}
   queued+=data.size;
   if(queued>128*1024*1024)return fail(Error('Storage is too slow to keep up with this recording.'));
   writes=writes.then(async()=>{await sink.write(data);queued-=data.size}).catch(fail)
  };
  r.onerror=()=>fail(Error('Recording interrupted.'));
  r.onstop=async()=>{
   try{
    await writes;
    if(sink)await sink.close();
    if(failure)throw failure;
    yes(h?await h.getFile():new File(parts,filename,{type:r.mimeType.split(';')[0]}))
   }catch(e){if(sink)await sink.abort().catch(()=>{});no(e)}
  };
  try{r.start(1000)}catch(e){sink?.abort().catch(()=>{});no(e);queueMicrotask(end)}
 })
}
