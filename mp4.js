'use strict';
// ISO BMFF writer for monotone AVC frames and optional AAC-LC audio.
// Each frame is an independent chunk, with absolute offsets in co64.
const MP4=(()=>{
 const u8=(...n)=>Uint8Array.of(...n),z=n=>new Uint8Array(n),u16=n=>u8(n>>>8,n),u32=n=>u8(n>>>24,n>>>16,n>>>8,n),u64=n=>cat(u32(Math.floor(n/2**32)),u32(n)),ascii=s=>new TextEncoder().encode(s);
 function cat(...p){let n=0;for(let a of p)n+=a.length;let b=z(n);n=0;for(let a of p){b.set(a,n);n+=a.length}return b}
 function box(tag,...data){const v=cat(...data);return cat(u32(v.length+8),ascii(tag),v)}
 const full=(tag,flags,...data)=>box(tag,u32(flags),...data),matrix=cat(u32(65536),z(12),u32(65536),z(12),u32(1<<30));
 const start=box('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41'));
 function entries(arr,fn){let r=z(arr.length*4),v=new DataView(r.buffer);arr.forEach((a,i)=>v.setUint32(i*4,fn(a)));return r}
 function offsets(arr){let r=z(arr.length*8),v=new DataView(r.buffer);arr.forEach((a,i)=>v.setBigUint64(i*8,BigInt(a.offset)));return r}
 function track(data,config,width,height,fps,movieTicks,sound){
 const id=sound?2:1,tick=sound?1024:1,scale=sound?48000:fps;
 const tk=full('tkhd',7,z(8),u32(id),z(4),u32(movieTicks),z(12),u16(sound?256:0),z(2),matrix,u32(width*65536),u32(height*65536));
 const md=full('mdhd',0,z(8),u32(scale),u32(data.length*tick),u16(0x55c4),z(2));
 const hd=full('hdlr',0,z(4),ascii(sound?'soun':'vide'),z(12),ascii(sound?'Sound':'Video'),z(1));
 const media=sound?full('smhd',0,z(4)):full('vmhd',1,z(8));
 const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
 const common=cat(z(6),u16(1));
 let codec;
 if(sound){
  const asc=config||u8(0x11,0x90);
  const desc=(id,p)=>cat(u8(id,p.length),p);
  const dec=desc(4,cat(u8(0x40,0x15,0,0x10,0),u32(192000),u32(160000),desc(5,asc)));
  const esds=full('esds',0,desc(3,cat(u16(2),z(1),dec,desc(6,u8(2)))));
  codec=box('mp4a',common,z(8),u16(2),u16(16),z(4),u32(48000*65536),esds)
 }else codec=box('avc1',common,z(16),u16(width),u16(height),u32(72*65536),u32(72*65536),z(4),u16(1),z(32),u16(24),u16(65535),box('avcC',config));
 const keys=data.filter(x=>x.key);
 const stbl=box('stbl',full('stsd',0,u32(1),codec),full('stts',0,u32(1),u32(data.length),u32(tick)),full('stsc',0,u32(1),u32(1),u32(1),u32(1)),full('stsz',0,z(4),u32(data.length),entries(data,x=>x.size)),full('co64',0,u32(data.length),offsets(data)),sound?z(0):full('stss',0,u32(keys.length),entries(keys,x=>x.n)));
 const skip=sound&&data[0].ts<0?Math.round(-data[0].ts*.048):0;
 const edit=box('edts',full('elst',0,u32(1),u32(movieTicks),u32(skip),u16(1),z(2)));
 return box('trak',tk,edit,box('mdia',md,hd,box('minf',media,dinf,stbl)))
 }
 class Writer{
 constructor(width,height,fps,sink){
 this.w=width;this.h=height;this.fps=fps;this.video=[];this.audio=[];this.sink=sink;this.offset=0;this.parts=[];this.pending=[];this.buffered=0;this.chain=Promise.resolve();
 this.put(start);this.put(cat(u32(1),ascii('mdat'),z(8)))}
 put(b){this.offset+=b.length;if(!this.sink)this.parts.push(b);else {this.pending.push(b);this.buffered+=b.length;if(this.buffered>2000000)this.flush()}}
 flush(){if(!this.pending.length)return;let out=new Blob(this.pending);this.pending=[];this.buffered=0;this.chain=this.chain.then(()=>this.sink.write(out)).catch(e=>{this.error=e})}
 add(chunk,meta,audio=false){
 let arr=audio?this.audio:this.video;if(arr.length&&chunk.timestamp<=arr.at(-1).ts){this.error=Error('Unsupported frame order. Use live export.');return}
 if(meta?.decoderConfig?.description)this[audio?'asc':'avcc']=new Uint8Array(meta.decoderConfig.description);
 let b=z(chunk.byteLength);chunk.copyTo(b);arr.push({size:b.length,key:chunk.type==='key',n:arr.length+1,offset:this.offset,ts:chunk.timestamp});this.put(b)}
 async finish(){
 if(this.error)throw this.error;
 if(!this.avcc||!this.video.length)throw Error('The encoder did not provide an AVC configuration.');
 let len=this.offset-start.length,t=Math.round(this.video.length*1000/this.fps);
 let moov=box('moov',full('mvhd',0,z(8),u32(1000),u32(t),u32(65536),u16(256),z(10),matrix,z(24),u32(3)),track(this.video,this.avcc,this.w,this.h,this.fps,t,false),this.audio.length?track(this.audio,this.asc,0,0,0,t,true):z(0));
 this.put(moov);
 if(this.sink){this.flush();await this.chain;if(this.error)throw this.error;await this.sink.seek(start.length+8);await this.sink.write(u64(len));await this.sink.close();return}
 this.parts[1]=cat(u32(1),ascii('mdat'),u64(len));return new Blob(this.parts,{type:'video/mp4'})
 }
 }
 return {Writer}
})();
if(typeof module!=='undefined')module.exports=MP4;
