const assert=require('node:assert/strict');
const {controller,install}=require('./chatgpt.cjs');
(async()=>{
 let sharing=false,calls=0;
 const client={
  getSession:async()=>({sharing,token:'private'}),
  signIn:async()=>{sharing=true},
  disconnect:async()=>{sharing=false},
  listModels:async()=>[{slug:'mock'}],
  streamResponse:async({input})=>{calls++;return {text:input,token:'private'}}
 };
 const run=controller(()=>client);
 assert.ok((await run('ask','edit')).error);
 assert.deepEqual(await run('login'),{connected:true});
 assert.ok((await run('ask','x'.repeat(160001))).error);
 const a=run('ask','edit');
 assert.ok((await run('ask','duplicate')).error);
 assert.deepEqual(await a,{text:'edit'});
 assert.equal(calls,1);
 assert.deepEqual(await run('logout'),{connected:false});
 assert.ok((await run('ask','edit')).error);
 assert.ok(!JSON.stringify(await controller(()=>{throw Error('private')})('status')).includes('private'));
 let ipc;
 install({ipcMain:{handle:(_,fn)=>ipc=fn}},()=>true);
 assert.ok(ipc({sender:{mainFrame:{}},senderFrame:{}},'login').error);
 console.log('Simulated plan, privacy and IPC checks passed');
})();
