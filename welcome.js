'use strict';
function welcome(){
 const root=dialog('Welcome to ContentOS','Turn one recording into an edited video and reusable clips.');
 const image=document.querySelector('header img').cloneNode();image.width=76;image.height=76;image.style.borderRadius='19px';
 const stack=el('div',null,'stack');root.append(stack);
 const markStarted=()=>{try{localStorage.setItem('smooth.started','1')}catch{}};
 const finish=()=>{markStarted();modal.close()};
 const setup=btn(window.chatPlan?'Set up ChatGPT':'Set up OpenRouter',()=>{markStarted();route('settings');if(window.chatPlan)modal.close();else authorizeAI()});
 stack.append(image,el('p','Start with an MP4 recording or record your screen. You can edit and export locally without signing in.'),btn('Import my first video',()=>{finish();$('import').click()},'blue'),btn('Record my screen',()=>{finish();route('record')}),setup,btn('Check this computer',()=>deviceCheck(true)),btn('Explore the workspace',finish,'plain'),el('small','AI is optional. ChatGPT sign-in requires the desktop edition. Automatic transcription uses your OpenRouter credits. Import SRT or VTT subtitles at no charge. Keep original footage and save an edit file for backup.'));
}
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
 if(result.isConnected&&root.contains(result))root.append(el('p',window.showSaveFilePicker?'Direct file saving is available. Keep this tab open during export.':'Direct saving unavailable. Use desktop Chrome for long exports.'),el('small','Keep your originals. Use Save edit file before moving the app or clearing browser data.'))
}
