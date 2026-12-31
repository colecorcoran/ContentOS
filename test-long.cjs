'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({console,window:{desktop:true},Float32Array,Blob,Error,queueMicrotask,Math});
for(let script of ['fragments.js','frames.js','audio.js','capture.js'])vm.runInContext(fs.readFileSync(script,'utf8'),ctx);
const Frames=vm.runInContext('Frames',ctx);
(async()=>{
 const source={length:576000,read:async i=>[new Float32Array(288000).fill(i+1),new Float32Array(288000).fill(i+2)]};
 const out=new Float32Array(8);
 await ctx.mixBlock(source,287998,4,out,0,4,.5);assert.deepEqual([...out],[.5,.5,1,1,1,1,1.5,1.5]);
 out.fill(0);await ctx.mixBlock(source,-2,4,out,0,4,1);assert.deepEqual([...out],[0,0,1,1,0,0,2,2]);
 const r={start(){this.ondataavailable({data:new Blob(['a'])});this.ondataavailable({data:new Blob(['b'])});this.onstop()}};
 let bytes='',closed=false;
 const target={sink:{async write(b){bytes+=await b.text()},async close(){closed=true}},h:{async getFile(){return new Blob([bytes])}}};
 assert.equal(await (await ctx.recordToFile(r,target,()=>{})).text(),'ab');assert.ok(closed);
 let end=false;
 await assert.rejects(ctx.recordToFile(r,{sink:{async write(){throw Error('disk full')},async close(){},async abort(){}}},()=>end=true),/disk full/);assert.ok(end);
 for(let path of process.argv.slice(2)){
  const fd=fs.openSync(path,'r');let read=0;
  const file={size:fs.fstatSync(fd).size,slice(a,b){b=Math.min(this.size,b);let buf=Buffer.alloc(b-a);assert.equal(fs.readSync(fd,buf,0,b-a,a),b-a);read+=b-a;return new Blob([buf])}};
  let vid=await Frames.table(file),aud=await Frames.table(file,true);
  assert.ok(aud.samples.length&&vid.samples.length);
  for(let tr of [vid,aud])for(let s of tr.samples)assert.ok(s.off>=0&&s.off+s.size<=file.size);
  if(file.size>2**31)assert.ok(read<file.size/20);
  console.log(path,'video',vid.samples.length,'audio',aud.samples.length,'index bytes',read);fs.closeSync(fd)
 }
 console.log('Streaming audio, recording and index checks passed')
})().catch(e=>{console.error(e);process.exitCode=1});
