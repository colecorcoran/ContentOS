'use strict';
const assert=require('node:assert/strict'),s=require('./speech');
(async()=>{
 const src={length:580000,read:async i=>[new Float32Array(288000).fill(i?.5:.25),new Float32Array(288000).fill(i?.5:.25)]};
 const b=Buffer.from(await s.wav(src,5,7,()=>{}),'base64');
 assert.equal(b.length,64044);assert.equal(b.readUint32LE(24),16000);assert.equal(b.readInt16LE(44),8192);assert.equal(b.readInt16LE(32044),16384);
 assert.deepEqual(s.intervals([[0,500],[510,512]]),[[0,240],[240,480],[480,500],[510,512]]);
 assert.deepEqual(s.cues({segments:[{start:.45,end:2.7,text:' Hi '}]},510,512),[{a:510.45,b:512,line:'Hi'}]);
 assert.throws(()=>s.cues({text:'test'},0,4));
 await assert.rejects(s.wav(src,0,1,()=>{throw Error('Stop')}));
 let calls=[];
 global.fetch=async(url,opts)=>{calls.push([url,opts]);return {ok:true,json:async()=>url.endsWith('keys')?{key:'test-key'}:{segments:[{start:0,end:1,text:'Hello'}]}}};
 const ai=require('./accounts');await assert.rejects(ai.transcribe(s.model,'test'));assert.equal(calls.length,0);
 await ai.begin();await ai.connect('mock');let r=await ai.transcribe(s.model,b.toString('base64'));
 assert.equal(r.segments[0].text,'Hello');assert.equal(calls[1][0],'https://openrouter.ai/api/v1/audio/transcriptions');
 assert.equal(JSON.parse(calls[1][1].body).response_format,'verbose_json');assert.equal(calls[1][1].headers.Authorization,'Bearer test-key');
 console.log('Audio boundaries, WAV, timestamps, cancellation and simulated API passed')
})().catch(e=>{console.error(e);process.exitCode=1});
