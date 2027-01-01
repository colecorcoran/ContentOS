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
   if(/^PLAN_[a-z_.]{1,90}$/.test(e.code))return {error:'No edits applied. ChatGPT response '+e.code.slice(5).replaceAll('_',' ')+'.'};
   return {error:({LISTENER:'Unable to open a local sign-in port.',LOGIN:'Sign in again to refresh your connection.',TIMEOUT:'Sign-in timed out. Try again.',LIMIT:'Plan limit reached. Check Manage usage.',DENIED:'Access declined. Check your plan and workspace permissions.',IDENTITY:'Account verification failed. Use the original account.',REVOKE:'Disconnected locally. Review access in ChatGPT settings.',STREAM:'Incomplete response. No edits applied.',HTTP:'OpenAI rejected the request. Review plan access and try again.'})[e.code]||'ChatGPT request failed. Check connectivity, sign-in and plan limits.'};
  }finally{busy=false}
 };
}
function install({app,ipcMain,safeStorage,shell},valid){
 let client;
 const handle=controller(async()=>{
  if(client)return client;
  if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))throw Error();
  client=require('./plan.cjs').create({safeStorage,storageDir:require('node:path').join(app.getPath('userData'),'plan-v1'),openBrowser:url=>shell.openExternal(url)});
  return client;
 });
 ipcMain.handle('contentos-plan',(e,action,input)=>{
  if(!valid(e.sender)||!e.senderFrame||e.senderFrame!==e.sender.mainFrame)return {error:'Invalid window.'};
  return handle(action,input);
 });
}
module.exports={controller,install};
