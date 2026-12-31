'use strict';
const windowFrames=48000*6,indices=new WeakMap();
async function audioSource(file,abort=()=>{}){
 if(!file)throw Error('Reconnect the selected audio track.');
 let track;
 if(window.AudioDecoder){
  if(!indices.has(file))indices.set(file,Frames.table(file,true).catch(()=>null));
  track=await indices.get(file)
 }
 if(!track||!(await AudioDecoder.isConfigSupported(track.config)).supported){
  if(file.size>256*1024*1024)throw Error('Large files need a standard MP4 with mono or stereo AAC-LC. For other formats use Live export.');
  const buffer=await pcm(file);
  return {length:buffer.length,async read(index){return [0,1].map(ch=>buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1)).subarray(index*windowFrames,(index+1)*windowFrames))}}
 }
 const {samples,config}=track;
 let length=Math.ceil(samples.at(-1).ts*.048+1024*48000/config.sampleRate),cache=new Map();
 async function read(index){
  if(index<0||index*windowFrames>=length)return null;
  if(cache.has(index))return cache.get(index);
  let base=index*windowFrames,lo=0,hi=samples.length;
  while(lo<hi){let mid=(lo+hi)>>1;if(samples[mid].ts*.048<base)lo=mid+1;else hi=mid}
  let first=Math.max(0,lo-4),last=lo;
  while(last<samples.length&&samples[last].ts*.048<base+windowFrames)last++;
  const planes=[new Float32Array(windowFrames),new Float32Array(windowFrames)];
  let fail,decoded=0;
  let dec=new AudioDecoder({error:e=>fail=e,output:a=>{
   try{
    let start=Math.round(a.timestamp*.048)-base,ratio=a.sampleRate/48000;
    for(let ch=0;ch<2;ch++){
     let arr=new Float32Array(a.numberOfFrames);
     a.copyTo(arr,{planeIndex:Math.min(ch,a.numberOfChannels-1),format:'f32-planar'});
     for(let j=Math.max(0,-start);j<Math.min(windowFrames-start,Math.round(arr.length/ratio));j++){
      let p=j*ratio,k=Math.floor(p);
      planes[ch][start+j]=arr[k]+((arr[k+1]??arr[k])-arr[k])*(p-k)
     }
    }decoded++
   }catch(e){fail=e}finally{a.close()}
  }});
  try{
   dec.configure(config);
   for(let i=first;i<last;){
    abort();if(fail)throw fail;
    let off=samples[i].off,end=off+samples[i].size,j=i+1;
    while(j<last&&samples[j].off>=off&&samples[j].off+samples[j].size-off<4194304){end=Math.max(end,samples[j].off+samples[j].size);j++}
    let data=await file.slice(off,end).arrayBuffer();
    for(;i<j;i++){let s=samples[i];dec.decode(new EncodedAudioChunk({type:'key',timestamp:s.ts,data:new Uint8Array(data,s.off-off,s.size)}))}
   }
   await dec.flush();if(fail)throw fail;if(!decoded)throw Error('No sound decoded.');
  }finally{if(dec.state!=='closed')dec.close()}
  if(cache.size>=2)cache.delete(cache.keys().next().value);cache.set(index,planes);return planes
 }
 return {length,read}
}
async function audioPeaks(file,current,progress){
 const stop=()=>{if(!current())throw Error('Analysis cancelled')};
 let src=await audioSource(file,stop),peaks=new Float32Array(Math.ceil(src.length/960));
 for(let i=0;i*windowFrames<src.length;i++){
  stop();let planes=await src.read(i);
  let data=Timeline.peaks({length:Math.min(src.length-i*windowFrames,windowFrames),numberOfChannels:2,sampleRate:48000,getChannelData:j=>planes[j]});
  peaks.set(data,i*300);progress((i+1)*windowFrames/src.length)
 }
 return peaks
}
async function mixBlock(src,start,count,data,dest,n,gain){
 if(!src||!gain)return;
 if(start<0){let pad=Math.min(-start,count);start+=pad;count-=pad;dest+=pad}
 while(count>0&&start<src.length){
  let ix=start%windowFrames,take=Math.min(count,windowFrames-ix,src.length-start),planes=await src.read(Math.floor(start/windowFrames));
  for(let ch=0;ch<2;ch++)for(let j=0;j<take;j++)data[ch*n+dest+j]+=planes[ch][ix+j]*gain;
  start+=take;count-=take;dest+=take
 }
}
