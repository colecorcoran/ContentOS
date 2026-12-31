'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
global.Core=require('./core');global.Timeline=require('./timeline');
const ai=require('./accounts');
(async()=>{
 let calls=[],status=200;
 global.fetch=async(url,options)=>{
  assert.ok(url.startsWith('https://openrouter.ai/api/v1/'));
  calls.push({url,...options,body:JSON.parse(options.body)});
  return {ok:status===200,status,json:async()=>url.endsWith('/keys')?{key:'mock-only'}:{choices:[{message:{content:'ok'}}],usage:{cost:0}}}
 };
 const url=new URL(await ai.begin());assert.equal(url.searchParams.get('limit'),'1.00');
 await assert.rejects(ai.connect('sk-incorrect'));assert.equal(calls.length,0);
 await ai.connect('testcode');assert.ok(ai.connected());
 assert.equal(url.searchParams.get('code_challenge'),createHash('sha256').update(calls[0].body.code_verifier).digest('base64url'));
 await assert.rejects(ai.send('vendor/test',[]));assert.equal(calls.length,1);
 assert.equal((await ai.send(ai.free,[])).cost,0);
 assert.equal(calls[1].body.model,'openrouter/free');assert.equal(calls[1].headers.Authorization,'Bearer mock-only');
 await ai.send('vendor/test',[],true);assert.equal(calls.length,3);
 status=429;await assert.rejects(ai.send(ai.free,[]),/Rate limit/);assert.equal(calls.length,4);
 status=401;await assert.rejects(ai.send(ai.free,[]));assert.ok(!ai.connected());
 await assert.rejects(ai.send(ai.free,[]));assert.equal(calls.length,5);
 let c=Core.item('Full','Original',0,100);c.ranges=[[0,10],[25,100]];
 let before=JSON.stringify(c),obj={type:'Short',title:'Clip',ranges:[[2,8],[27,30]],effects:[{kind:'zoom',amount:1.3,start:2,end:4}]};
 const drafts=ai.parse(JSON.stringify([obj]),c,100,false);
 assert.equal(drafts[0].effects[0].amount,1.3);assert.equal(JSON.stringify(c),before);
 assert.throws(()=>ai.parse(JSON.stringify([{...obj,ranges:[[3,29]]}]),c,100,false));
 assert.throws(()=>ai.parse('[{}]',c,100,false));
 console.log('Account, consent, error and edit safety checks passed')
})().catch(e=>{console.error(e);process.exitCode=1})
