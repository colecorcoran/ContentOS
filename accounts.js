'use strict';
const RouterAI=(()=>{
 const base='https://openrouter.ai',free='openrouter/free';
 const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 let key='',verifier='',pending,stamp=0;
 function clear(){stamp++;pending?.abort();key=verifier=''}
 async function begin(){
  clear();let id=stamp;
  const secret=encode(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret))));
  if(id!==stamp)throw Error('Connection cancelled.');
  verifier=secret;
  return base+'/auth?'+new URLSearchParams({code_challenge:challenge,code_challenge_method:'S256',key_label:'Smooth Content OS',limit:'1.00'})
 }
 async function post(path,body,token,ms){
  if(pending)throw Error('Wait for the current request to finish.');
  const ctl=new AbortController();pending=ctl;
  let timer=setTimeout(()=>ctl.abort(),ms);
  try{
   let headers={'Content-Type':'application/json'};
   if(token)headers.Authorization='Bearer '+token;
   const r=await fetch(base+'/api/v1/'+path,{method:'POST',headers,body:JSON.stringify(body),signal:ctl.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
   if(!r.ok){
    if(r.status===401&&token)clear();
    throw Error(({400:'Check the code, model or transcript length.',401:'Authorization expired. Reconnect your account.',402:'Your account has insufficient credits or has reached its limit. Use a free model.',403:'Access denied. Check your account and model permissions.',404:'Model unavailable. Try a different model.',429:'Rate limit reached. Wait before trying again.'})[r.status]||'OpenRouter could not complete the request ('+r.status+').')
   }
   let data=await r.json();
   if(data.error)throw Error('The provider could not finish the request.');
   return data
  }catch(e){
   if(e.name==='AbortError')throw Error('Request stopped. Check account activity before retrying.');
   if(e instanceof TypeError)throw Error('Unable to reach OpenRouter. Check your connection or use the manual AI edit plan.');
   throw e
  }finally{clearTimeout(timer);pending=null}
 }
 async function connect(code){
  if(!verifier||!code||code.length>2048||/\s|^sk-|https?:/i.test(code))throw Error('Paste only the one-time authorization code from this sign-in.');
  const id=stamp;
  const data=await post('auth/keys',{code,code_verifier:verifier,code_challenge_method:'S256'},null,30000);
  if(id!==stamp||typeof data.key!=='string'||!data.key)throw Error('Connection cancelled or invalid.');
  verifier='';key=data.key
 }
 async function send(model,messages,paid=false){
  if(!key)throw Error('Connect your account first.');
  if(!/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(model)||model.length>150)throw Error('Enter a valid model ID.');
  if(model!==free&&!paid)throw Error('Confirm spending on your own account.');
  const id=stamp;
  let data=await post('chat/completions',{model,messages,max_tokens:4096,stream:false},key,150000);
  if(id!==stamp)throw Error('Disconnected.');
  let text=data.choices?.[0]?.message?.content;
  if(typeof text!=='string'||!text.trim()||data.choices[0].finish_reason==='length')throw Error('Incomplete response. Try a shorter section or fewer clips.');
  return {text,cost:Number.isFinite(data.usage?.cost)?data.usage.cost:null}
 }
 function parse(text,c,d,cam){
  const raw=JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));
  if(!Array.isArray(raw)||!raw.length||raw.length>12)throw Error('Expected 1–12 edits.');
  const drafts=Timeline.drafts(c,raw,d,cam);
  for(let draft of drafts)for(let [a,b] of draft.ranges){
   let cursor=a;
   for(let [x,y] of c.ranges){if(x>cursor+.00001)break;if(y>cursor)cursor=y;if(cursor>=b-.00001)break}
   if(cursor<b-.00001)throw Error('A proposed edit includes removed footage.')
  }
  return drafts
 }
 async function transcribe(model,data){
  if(!key)throw Error('Connect your account first.');
  const id=stamp;
  const r=await post('audio/transcriptions',{model,input_audio:{format:'wav',data},response_format:'verbose_json'},key,180000);
  if(id!==stamp)throw Error('Disconnected.');
  return r
 }
 return {begin,connect,send,transcribe,parse,clear,free,connected:()=>!!key,cancel:()=>pending?.abort()}
})();
if(typeof module!=='undefined')module.exports=RouterAI;
