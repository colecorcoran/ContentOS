const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {identity,readStream}=require('./plan.cjs');
const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const keys=[{...publicKey.export({format:'jwk'}),kid:'local-test'}];
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const payload={iss:'https://auth.openai.com',aud:'app',nonce:'once',exp:Date.now()/1000+60,sub:'test'};
function issue(p){
 const input=encode({alg:'RS256',kid:'local-test'})+'.'+encode(p);
 return input+'.'+crypto.sign('RSA-SHA256',Buffer.from(input),privateKey).toString('base64url')
}
const verify=p=>identity(issue(p),keys,'app','once','test');
assert.equal(verify(payload),'test');
for(const wrong of [{nonce:'wrong'},{exp:0},{iss:'wrong'},{aud:'wrong'},{sub:'other'}])assert.throws(()=>verify({...payload,...wrong}));
(async()=>{
 const s='data: '+JSON.stringify({type:'response.output_text.delta',delta:'[{"type":"Short","title":"Demo","copy":"Demo","ranges":[[2,6]]}]'})+'\n\n';
 await assert.rejects(readStream(new Response(s).body));
 const stream=x=>readStream(new Response(s+x).body);
 for(const type of ['response.failed','response.incomplete','error'])await assert.rejects(stream('data: '+JSON.stringify({type})+'\n\n'));
 await assert.rejects(stream('data: {"type":"response.output_text.done"}\n\n'));
 await assert.rejects(stream('data: {"type":"response.completed","response":{"status":"incomplete"}}\n\n'));
 for(const end of ['event: response.completed\r\ndata: {}\r\n\r\n','data: {"type":"response.completed"}'])assert.match((await stream(end)).text,/Demo/);
 const answer=await readStream(new Response(s+'data: {"type":"response.completed","response":{"status":"completed"}}\n\n').body);
 global.Core=require('./core');global.Timeline=require('./timeline');
 const [d]=require('./accounts').parse(answer.text,Core.item('Full','Demo',0,8),8,false);
 assert.deepEqual(d.ranges,[[2,6]]);
 console.log('Offline identity, stream completion and sample cut checks passed')
})();
