'use strict';
const SpeechTools=(()=>{
 const model='openai/whisper-large-v3',chunk=240;
 async function wav(src,start,end,abort){
  const count=Math.round((end-start)*16000);
  if(count<1||count>chunk*16000)throw Error('Invalid audio length.');
  const bytes=new Uint8Array(44+count*2),v=new DataView(bytes.buffer);
  function textAt(n,s){bytes.set(new TextEncoder().encode(s),n)}
  function u(n,x){v.setUint32(n,x,true)}
  textAt(0,'RIFF');u(4,bytes.length-8);textAt(8,'WAVEfmt ');u(16,16);
  v.setUint16(20,1,true);v.setUint16(22,1,true);u(24,16000);u(28,32000);v.setUint16(32,2,true);v.setUint16(34,16,true);textAt(36,'data');u(40,count*2);
  let sample=Math.round(start*48000),last=-1,channels;
  for(let i=0;i<count;i++){
   let sum=0;
   for(let n=0;n<3;n++,sample++){
    if(sample<0||sample>=src.length)continue;
    let index=Math.floor(sample/288000);
    if(index!==last){abort();channels=await src.read(index);last=index}
    const k=sample%288000;sum+=(channels[0][k]||0)+(channels[1][k]||0)
   }
   v.setInt16(44+i*2,Math.min(32767,Math.max(-32768,Math.round(sum*32767/6))),true)
  }
  abort();let parts=[];
  for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
  return parts.join('')
 }
 function cues(response,start,end){
  if(!Array.isArray(response?.segments)||(!response.segments.length&&response.text?.trim()))throw Error('No usable timestamps returned. Check your transcription provider.');
  return response.segments.map(s=>{
   if(!Number.isFinite(s.start)||!Number.isFinite(s.end)||typeof s.text!=='string')throw Error('Invalid transcript timing.');
   return {a:Math.max(start,start+s.start),b:Math.min(end,start+s.end),line:s.text.trim()}
  }).filter(q=>q.line&&q.a<q.b).sort((x,y)=>x.a-y.a)
 }
 function intervals(ranges){
  let out=[];
  for(let [a,b] of ranges){
   if(out.length&&Math.abs(out.at(-1)[1]-a)<.00001)out.at(-1)[1]=b;else out.push([a,b])
  }
  return out.flatMap(([a,b])=>{let parts=[];for(let t=a;t<b-.00001;t+=chunk)parts.push([t,Math.min(b,t+chunk)]);return parts})
 }
 return {model,wav,cues,intervals}
})();
if(typeof module!=='undefined')module.exports=SpeechTools;
function transcribeDialog(){
 stop();
 if(!RouterAI.connected())return authorizeAI();
 const c=clip(),project=P,root=dialog('Transcribe speech','Only the selected audio is sent to OpenRouter and its transcription provider. Video stays on your device. Paid usage comes from your account.');
 let source=selectBox(root,'Audio track',P.camera?{main:'Main recording',camera:'Webcam'}:{main:'Main recording'},c.audio==='camera'?'camera':'main');
 let scope=selectBox(root,'Audio to send',{edit:'Kept sections of this edit',test:'First 30 seconds of this edit'},'edit');
 let summary=el('p'),notice=el('p'),run=btn('Transcribe using my credits',start,'blue'),resume=btn('Resume saved progress',()=>start(true));
 const info=el('p','You can review the result before replacing this project’s captions. Avoid sending sensitive content. Each section is billed separately, including completed requests if you stop.');
 root.append(summary,routerLink('Check Whisper pricing','https://openrouter.ai/models'),info,notice,run,resume);
 let parts,key;
 function update(){
  parts=SpeechTools.intervals(scope.value==='test'?Timeline.slice(c.ranges,0,30):c.ranges);
  let file=source.value==='camera'?P.camera:P.file;
  key=JSON.stringify([source.value,file.name,file.size,file.lastModified,source.value==='camera'?c.offset:0,parts]);
  summary.textContent=SpeechTools.model+' · '+Core.clock(Timeline.duration(parts))+' · '+parts.length+' request'+(parts.length===1?'':'s');
  resume.hidden=P.speechProgress?.key!==key;
  run.disabled=!parts.length||parts.length>100;
  notice.textContent=parts.length>100?'Too many separate requests. Choose a shorter edit.':resume.hidden?'':'A saved transcript is available. Starting over may bill you twice.';
  resume.textContent=P.speechProgress?.next===parts.length?'Review saved transcript':'Resume using my credits'
 }
 source.onchange=scope.onchange=update;update();
 async function start(again){
  let state=again===true?P.speechProgress:{key,next:0,lines:[]},cam=source.value==='camera',offset=cam?c.offset:0;
  let stopped=false;const cancel=()=>{stopped=true;RouterAI.cancel()};
  const guard=()=>{if(stopped||P!==project)throw Error('Stopped.')};
  if(busy)return;
  busy=true;modal.addEventListener('close',cancel,{once:true});
  run.disabled=resume.disabled=source.disabled=scope.disabled=true;
  try{
   if(state.next<parts.length){
    const src=await audioSource(cam?P.camera:P.file,guard);
    while(state.next<parts.length){
     guard();let [a,b]=parts[state.next];
     notice.textContent='Transcribing '+(state.next+1)+' of '+parts.length+'. Close to stop. Completed sections are saved.';
     const audio=await SpeechTools.wav(src,a-offset,b-offset,guard);guard();
     const result=await RouterAI.transcribe(SpeechTools.model,audio);guard();
     state.lines.push(...SpeechTools.cues(result,a,b));state.next++;P.speechProgress=state;await persist()
    }
   }
   guard();
   if(!state.lines.length){delete P.speechProgress;await persist();throw Error('No speech detected. Check the audio track.')}
   let preview=el('textarea');preview.readOnly=true;preview.rows=8;preview.value=state.lines.map(q=>Core.clock(q.a)+'  '+q.line).join('\n');
   function apply(){
    snapshot();let keep=P.sub.filter(q=>!parts.some(([a,b])=>q.a<b&&q.b>a));
    P.sub=keep.concat(state.lines).sort((x,y)=>x.a-y.a);delete P.speechProgress;
    P.edits.forEach(x=>{if(x.caption)x.approved=false});modal.close();tab='Transcript';refresh();persist();msg('Transcript ready. Use AI Chat to create clips.')
   }
   root.replaceChildren(el('p',state.lines.length+' timed captions. Applying replaces any captions overlapping these sections. Undo is available.'),preview,btn('Apply transcript',apply,'blue'),btn('Save SRT',()=>download(new Blob([Timeline.srt(c.ranges,state.lines)],{type:'text/plain'}),'Transcript.srt')))
  }catch(e){if(!stopped){update();notice.textContent=e.message;source.disabled=scope.disabled=resume.disabled=false;if(!RouterAI.connected()){run.disabled=resume.disabled=true;root.append(btn('Reconnect OpenRouter',()=>{modal.close();setTimeout(authorizeAI,0)}))}}}
  finally{busy=false;modal.removeEventListener('close',cancel)}
 }
}
