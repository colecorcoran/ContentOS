'use strict';
// ISO BMFF movie fragments with explicit offsets, used by screen recorders.
const movieFragments=new WeakMap();
async function fragments(file){
 let pos=0,tracks=new Map(),entries=0;
 while(pos+8<=file.size){
  let header=new DataView(await file.slice(pos,pos+16).arrayBuffer()),size=header.getUint32(0),h=8;
  if(size===1){size=Number(header.getBigUint64(8));h=16}
  if(!size)break;
  if(size<h||size>file.size-pos)throw Error('Incomplete MP4 fragment');
  if(header.getUint32(4)===0x6d6f6f66){
   if(size>16000000)throw Error('Oversized fragment');
   let b=new DataView(await file.slice(pos,pos+size).arrayBuffer()),u=i=>b.getUint32(i);
   function all(i,end,type){
    let out=[];while(i+8<=end){let n=u(i);if(n<8||i+n>end)throw Error('Invalid MP4 fragment');
     if(u(i+4)===type)out.push([i+8,i+n]);i+=n
    }return out
   }
   for(let [start,end] of all(h,size,0x74726166)){
    let a=all(start,end,0x74666864)[0][0],flags=u(a)&0xffffff,id=u(a+4),j=a+8;
    let base=pos;if(flags&1){base=Number(b.getBigUint64(j));j+=8}
    if(flags&2)j+=4;
    let dur=0,len=0,def=0;
    if(flags&8){dur=u(j);j+=4}if(flags&16){len=u(j);j+=4}if(flags&32)def=u(j);
    let tf=all(start,end,0x74666474)[0]?.[0];
    if(!tracks.has(id))tracks.set(id,{samples:[],time:0});
    let tr=tracks.get(id),time=tf?(b.getUint8(tf)?Number(b.getBigUint64(tf+4)):u(tf+4)):tr.time,off;
    for(let [i,stop] of all(start,end,0x7472756e)){
     let version=b.getUint8(i),f=u(i)&0xffffff,n=u(i+4);i+=8;
     entries+=n;if(entries>3500000)throw Error('Too many MP4 samples');
     if(f&1){off=base+b.getInt32(i);i+=4}
     if(!Number.isSafeInteger(off))throw Error('No explicit fragment offset');
     let first=def;if(f&4){first=u(i);i+=4}
     for(let k=0;k<n;k++){
      let d=dur,s=len,flag=k?def:first,delta=0;
      if(f&256){d=u(i);i+=4}if(f&512){s=u(i);i+=4}if(f&1024){flag=u(i);i+=4}
      if(f&2048){delta=version?b.getInt32(i):u(i);i+=4}
      if(i>stop||!s||s>64000000||off<0||off+s>file.size)throw Error('Invalid MP4 sample size');
      tr.samples.push({off,size:s,ts:time+delta,key:!(flag&65536)});time+=d;off+=s
     }
    }tr.time=time
   }
  }pos+=size
 }
 return tracks
}
async function fragmentSamples(file,id,scale,skip){
 if(!movieFragments.has(file))movieFragments.set(file,fragments(file));
 let source=(await movieFragments.get(file)).get(id)?.samples;
 if(!source?.length)return;
 return source.map(x=>({...x,ts:Math.round((x.ts-skip)*1e6/scale)}))
}
if(typeof module!=='undefined')module.exports=fragmentSamples;
