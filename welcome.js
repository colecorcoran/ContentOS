'use strict';
function welcome(){
 const root=dialog('Welcome to ContentOS','Turn one recording into an edited video and reusable clips.');
 const image=document.querySelector('header img').cloneNode();image.width=76;image.height=76;image.style.borderRadius='19px';
 const stack=el('div',null,'stack');root.append(stack);
 const markStarted=()=>{try{localStorage.setItem('smooth.started','1')}catch{}};
 const finish=()=>{markStarted();modal.close()};
 const setup=btn('Connect ChatGPT',()=>{finish();route('settings')});
 const header=el('div',null,'startHeader');
 header.append(image,el('p','Start with one MP4. Your first goal is a short cut you can play back with sound.'));
 stack.append(header,btn('Import a video',()=>{finish();$('import').click()},'blue'),btn('Record my screen',()=>{finish();route('record')}));
 if(window.chatPlan)stack.append(setup);
 stack.append(el('small','Editing and export work without an account. ChatGPT is optional and uses your eligible plan. You can connect later in Settings.'),btn('Check this computer',()=>deviceCheck(true)),btn('Explore the workspace',finish,'plain'));
}
function firstEdit(){
 const a=dialog('Your first edit','Make a short clip, check the sound and save your work.');
 const list=el('div',null,'stack');a.append(list);
 const step=(title,body,action,fn)=>{
  const item=el('div',null,'startStep');
  item.append(el('b',title),el('p',body));
  if(action)item.append(btn(action,()=>{modal.close();fn()}));
  list.append(item)
 };
 const editor=label=>{page('desk');tab=label;showPanel()};
 step('1   Choose your footage',P?'Working on '+P.name+'. Keep your original file.':'Import a short MP4 with sound. You can add a webcam track later.',P?'Open editor':'Import a video',()=>P?editor('Media'):$('import').click());
 step('2   Make a cut','Pause where you want the clip to end. Click Split, select the section on the right and click Remove section. Undo restores the cut.');
 step('3   Try AI if you want','Connect ChatGPT in Settings. For spoken highlights, load SRT or VTT subtitles in Transcript first. Review the text before sending, then add the drafts you like. Automatic transcription uses separate OpenRouter credits.',P?'Open AI Chat':'Open Settings',()=>P?editor('AI Chat'):route('settings'));
 step('4   Export and back up','Choose Export MP4, then Encode MP4. Play the file to check the picture and sound. Save edit file keeps your cuts and captions separately from your footage.',P?'Save edit file':null,()=>$('save').click());
 list.append(el('small','Next, use Remix for short drafts and Remix Approval to review them. Scheduler exports a CSV for planning. You still publish each post yourself.'));
}
$('help').onclick=firstEdit;
if(!pref('started',''))welcome();
async function deviceCheck(first){
 const root=dialog('Check this computer','Testing a blank 1080p frame and silent audio locally. No footage, permissions or credits needed.');
 const result=el('p','Checking MP4 export…');
 root.append(result);
 if(first)root.append(btn('Back to setup',welcome,'blue'));
 let failed=false;
 async function probe(Encoder,config,input){
  let count=0,encoder,frame,timer;
  try{
   encoder=new Encoder({output:()=>count++,error:()=>{failed=true}});
   encoder.configure(config);
   frame=input();encoder.encode(frame);
   await Promise.race([encoder.flush(),new Promise((_,reject)=>timer=setTimeout(reject,7000))]);
   if(!count)failed=true
  }catch{failed=true}finally{clearTimeout(timer);frame?.close();if(encoder?.state==='configured')encoder.close()}
 }
 const fps=Number(pref('fps','60'));
 await probe(window.VideoEncoder,{codec:'avc1.42002a',width:1920,height:1080,bitrate:fps===60?12000000:8500000,framerate:fps,avc:{format:'avc'},latencyMode:'realtime'},()=>{
  const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;canvas.getContext('2d').fillRect(0,0,1920,1080);return new VideoFrame(canvas,{timestamp:0})
 });
 await probe(window.AudioEncoder,{codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:160000},()=>new AudioData({format:'f32-planar',sampleRate:48000,numberOfChannels:2,numberOfFrames:4096,timestamp:0,data:new Float32Array(8192)}));
 result.textContent=failed?'MP4 encoding check failed. Try current desktop Chrome or use Live export.':'H.264 video and AAC audio encoded successfully. Try a short export with your own footage next.';
 if(result.isConnected&&root.contains(result))root.append(el('p',(window.studioDisk||window.showSaveFilePicker)?'Direct file saving is available. Keep this tab open during export.':'Direct saving unavailable. Try the desktop app for long exports.'),el('small','Keep your originals. Use Save edit file before moving the app or clearing browser data.'))
}
