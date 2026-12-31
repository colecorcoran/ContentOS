'use strict';
// Read the AVC sample table only. Unsupported containers use HTML video seeking.
function codecYield(){
 if(globalThis.scheduler?.yield)return globalThis.scheduler.yield();
 return new Promise(r=>setTimeout(r,0))
}
function waitForCodec(codec){
 return new Promise(resolve=>{
  const finish=()=>{clearTimeout(timer);codec.removeEventListener('dequeue',finish);resolve()};
  const timer=setTimeout(finish,300);
  codec.addEventListener('dequeue',finish,{once:true})
 })
}
const Frames=(()=>{
async function table(file,audio=false){
 let pos=0,b;
 while(pos+8<=file.size){
  const head=new DataView(await file.slice(pos,pos+16).arrayBuffer());
  let n=head.getUint32(0),h=8;if(n===1){n=Number(head.getBigUint64(8));h=16}
  if(n<h||n>file.size-pos)break;
  if(head.getUint32(4)===0x6d6f6f76){if(n>64000000)break;b=new DataView(await file.slice(pos+h,pos+n).arrayBuffer());break}
  pos+=n
 }
 if(!b)return;
 const u=i=>b.getUint32(i),str=i=>String.fromCharCode(...new Uint8Array(b.buffer,i,4));
 function boxes(p,end,name){let r=[];while(p+8<=end){let n=u(p);if(n<8||p+n>end)break;if(str(p+4)===name)r.push([p+8,p+n]);p+=n}return r}
 function child(parent,name,skip=0){if(!parent)return;return boxes(parent[0]+skip,parent[1],name)[0]}
 for(let tr of boxes(0,b.byteLength,'trak')){
  let md=child(tr,'mdia');if(str(child(md,'hdlr')[0]+8)!==(audio?'soun':'vide'))continue;
  let info=child(md,'mdhd')[0],scale=u(info+(b.getUint8(info)?20:12));
  let st=child(child(md,'minf'),'stbl'),at=k=>child(st,k)?.[0],av=child(child(st,'stsd'),'avc1',8),conf=child(av,'avcC',78);
  let codec,description,skip=0,rate,channels;
  if(!scale)return;
  if(audio){
   const entry=child(child(st,'stsd'),'mp4a',8),es=child(entry,'esds',28);
   if(!es)return;
   const length=()=>{let value=0;for(let j=0;j<4;j++){let d=b.getUint8(i++);value=value*128+(d&127);if(d<128)return value}throw Error('Invalid AAC descriptor')};
   let i=es[0]+4;
   if(b.getUint8(i++)!==3)return;length();i+=2;
   let flags=b.getUint8(i++);if(flags&128)i+=2;if(flags&64)i+=1+b.getUint8(i);if(flags&32)i+=2;
   if(b.getUint8(i++)!==4)return;length();if(b.getUint8(i)!==64)return;i+=13;
   if(b.getUint8(i++)!==5)return;let len=length();if(len<2||len>64||i+len>es[1])return;
   description=new Uint8Array(b.buffer.slice(i,i+len));
   if(description[0]>>3!==2)return;
   rate=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000][(description[0]&7)*2+(description[1]>>7)];
   channels=(description[1]>>3)&15;if(!rate||![1,2].includes(channels))return;
   codec='mp4a.40.2';
   let edit=child(child(tr,'edts'),'elst');
   if(edit&&u(edit[0]+4)){let i=edit[0];skip=b.getUint8(i)?Number(b.getBigInt64(i+16)):b.getInt32(i+12);if(skip<0)return}
  }else{
   if(!conf)return;
   description=new Uint8Array(b.buffer.slice(...conf));codec='avc1.'+Array.from(description.slice(1,4),n=>n.toString(16).padStart(2,'0')).join('');
  }
  let sz=at('stsz'),n=u(sz+8),fixed=u(sz+4),co=at('stco'),co64=at('co64'),sc=at('stsc');
  if(!n){
   const tk=child(tr,'tkhd')[0],id=u(tk+(b.getUint8(tk)?20:12));
   let samples=await fragmentSamples(file,id,scale,skip);
   if(!samples)return;
   return {samples,config:audio?{codec,description,sampleRate:rate,numberOfChannels:channels}:{codec,description,optimizeForLatency:true}}
  }
  if(n>1500000||!(co||co64))return;
  let samples=[],entry=0;
  for(let j=1;j<=u((co||co64)+4)&&samples.length<n;j++){
   let off=co?u(co+4+4*j):Number(b.getBigUint64(co64+j*8));
   if(entry+1<u(sc+4)&&u(sc+8+(entry+1)*12)<=j)entry++;
   let count=u(sc+12+12*entry);
   for(let k=0;k<count&&samples.length<n;k++){
    let size=fixed||u(sz+12+4*samples.length);
    if(off<0||!size||off+size>file.size||size>64000000)return;
    samples.push({off,size,ts:0,key:false});off+=size
   }
  }
  if(samples.length!==n)return;
  for(let name of ['stts','ctts']){
   let start=at(name);if(!start)continue;
   let j=0,time=0;
   for(let k=0;k<u(start+4);k++){
    let count=u(start+8+k*8),delta=name==='ctts'&&b.getUint8(start)===1?b.getInt32(start+12+k*8):u(start+12+k*8);
    if(count+j>n)return;
    for(let end=j+count;j<end;j++){samples[j].ts+=name==='ctts'?delta:time;time+=delta}
   }
   if(j!==n)return
  }
  let sync=at('stss');if(sync){for(let j=0;j<u(sync+4);j++)samples[u(sync+8+j*4)-1].key=true}else samples.forEach(s=>s.key=true);
  let zero=samples.reduce((a,s)=>Math.min(a,s.ts),Infinity);for(let s of samples)s.ts=Math.round((s.ts-zero-skip)*1e6/scale);
  if(audio)return {samples,config:{codec,description,sampleRate:rate,numberOfChannels:channels}};
  if(!samples[0].key)return;
  return {samples,config:{codec,description,optimizeForLatency:true}}
 }
}
async function reader(file,video,abort,slow=false){
 let track;
 if(!slow&&window.VideoDecoder)try{track=await table(file);if(track&&!(await VideoDecoder.isConfigSupported(track.config)).supported)track=null}catch{track=null}
 if(!track){
  return {mode:'seek',close(){},async at(t){
  t=Math.min(Math.max(0,t),video.duration-.001);
  if(!video.seeking&&Math.abs(video.currentTime-t)<.0001&&video.readyState>=2)return video;
  await new Promise((yes,no)=>{
   const done=()=>{clearTimeout(id);video.removeEventListener('seeked',done);yes()};
   const id=setTimeout(()=>{video.removeEventListener('seeked',done);no(Error('A source frame could not be read.'))},8000);
   video.addEventListener('seeked',done);video.currentTime=t
  });return video}}
 }
 let cache,begin=0;let {samples,config}=track, queue=[],decoder,j=0,last=-1,ended=false,bad,closed=false;
 function release(){if(decoder?.state==='configured')decoder.close();for(let f of queue)f.close();queue=[]}
 function init(target){release();ended=false;j=0;while(j+1<samples.length&&samples[j+1].ts<=target)j++;while(j>0&&!samples[j].key)j--;
 decoder=new VideoDecoder({output:f=>{if(closed)f.close();else queue.push(f)},error:e=>bad=e});decoder.configure(config)}
 return {mode:'decode',close(){closed=true;release()},async at(t){
 let target=Math.round(Math.max(0,t)*1e6);
 if(!decoder||target<last||target-last>2500000)init(target);
 last=target;
 let wait=0,started=performance.now();
 while(!ended&&(!queue.length||queue.at(-1).timestamp<=target)){
  abort();if(performance.now()-started>15000)throw Error('Decoding stalled. Retry in compatibility mode.');if(bad)throw bad;
  while(queue.length>1&&queue[1].timestamp<=target)queue.shift().close();
  if(j===samples.length){await decoder.flush();ended=true;break}
  if(decoder.decodeQueueSize>=4){await waitForCodec(decoder);continue}if(wait++>16){await codecYield();wait=0;continue}
  let s=samples[j++];if(!cache||s.off<begin||s.off+s.size>begin+cache.byteLength){begin=s.off;cache=await file.slice(begin,begin+Math.max(4194304,s.size)).arrayBuffer()}
  let data=new Uint8Array(cache,s.off-begin,s.size);
  decoder.decode(new EncodedVideoChunk({type:s.key?'key':'delta',timestamp:s.ts,data}))
 }
 if(bad)throw bad;
 while(queue.length>1&&queue[1].timestamp<=target)queue.shift().close();
 if(!queue.length)throw Error('No frame returned by the decoder.');
 return queue[0]
 }}
}
return {table,reader}
})();
if(typeof module!=='undefined')module.exports=Frames;
