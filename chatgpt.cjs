'use strict';
// The renderer never receives account credentials or the provider's raw error.
function controller(load) {
 let busy=false;
 return async function handle(action,input) {
  if(busy)return {error:'Wait for the current ChatGPT request to finish.'};
  busy=true;
  try {
   if(!['login','logout','status','ask'].includes(action))return {error:'Unknown request.'};
   const client=await load();
   if(action==='logout'){
    await client.disconnect();
    return {connected:false};
   }
   if(action==='login'){
    const session=await client.getSession();
    await client.signIn(session.status==='connected'?{reconsent:true}:{});
   }
   const {sharing}=await client.getSession();
   if(action==='status')return {connected:!!sharing};
   if(!sharing)return {error:'Allow ChatGPT plan usage during sign-in. Check your plan and workspace settings.'};
   if(action==='login')return {connected:true};
   if(typeof input!=='string'||!input.trim()||input.length>160000)return {error:'Check your request length.'};
   const [model]=await client.listModels();
   if(!model?.slug)return {error:'No models available on this account.'};
   const {text}=await client.streamResponse({model:model.slug,input});
   if(typeof text!=='string'||!text.trim())return {error:'Empty response. Try a shorter request.'};
   return {text};
  }catch(e){
   return {error:e.code==='ERR_MODULE_NOT_FOUND'?'Install the OpenAI development kit as described in README.md.':'ChatGPT request failed. Check connectivity, sign-in and plan limits.'};
  }finally{busy=false}
 };
}
function install({app,ipcMain,safeStorage,shell},valid){
 let client;
 const handle=controller(async()=>{
  if(client)return client;
  const {createChatGPT}=await import('@siwc/local');
  const available=()=>safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend?.()!=='basic_text');
  function check(){if(!available())throw Error('Secure storage unavailable')}
  check();
  client=createChatGPT({
   appName:'ContentOS',appId:'contentos',redirectPort:8787,sendHostId:true,
   storageDir:require('node:path').join(app.getPath('userData'),'chatgpt'),
   credentialEncryption:{
    id:'contentos-os-v1',isAvailable:available,
    encrypt(value){check();return safeStorage.encryptString(value)},
    decrypt(bytes){check();return safeStorage.decryptString(Buffer.from(bytes))}
   },
   openBrowser:async url=>{
    const u=new URL(url);
    if(u.origin!=='https://auth.openai.com'||u.username||u.password)throw Error('Unexpected destination');
    await shell.openExternal(u.href);
   }
  });
  return client;
 });
 ipcMain.handle('contentos-plan',(e,action,input)=>{
  if(!valid(e.sender)||!e.senderFrame||e.senderFrame!==e.sender.mainFrame)return {error:'Invalid window.'};
  return handle(action,input);
 });
}
module.exports={controller,install};
