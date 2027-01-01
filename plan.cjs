'use strict';
// Independent local OAuth client. See https://developers.openai.com/siwc/token-sharing-open-source
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const issuer='https://auth.openai.com', resource='https://api.openai.com/v1',grant='chatgpt.tokens.use.direct';
const random=()=>crypto.randomBytes(32).toString('base64url');
function fail(code){throw Object.assign(new Error('Plan request failed'),{code})}
function authorize(host,account,openBrowser){
 const state=random(),nonce=random(),verifier=random();
 return new Promise((resolve,reject)=>{
  let redirect,finished=false;
  const server=http.createServer((req,res)=>{
   res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
   res.setHeader('Content-Type','text/plain; charset=utf-8');
   let url;
   try{url=new URL(req.url,redirect)}catch{return res.writeHead(400).end()}
   const q=url.searchParams;
   if(finished||req.method!=='GET'||req.headers.host!==new URL(redirect).host||url.origin+url.pathname!==redirect||q.getAll('state').length!==1||q.get('state')!==state)return res.writeHead(400).end('Invalid sign-in attempt.');
   const client=q.get('client_id')||account.client;
   const bad=q.has('error')||!client||client==='dynamic_agent_client'||(account.client&&client!==account.client)||!q.get('code');
   res.setHeader('Connection','close');
   res.end(bad?'Sign-in cancelled. Return to ContentOS.':'Return to ContentOS to check your connection.');
   finish(bad?{code:'DENIED'}:null,{client,nonce,code:q.get('code'),redirect,verifier});
  });
  function finish(error,value){
   if(finished)return;
   finished=true;clearTimeout(timer);server.close();server.closeIdleConnections();
   if(error)reject(error);else resolve(value)
  }
  const timer=setTimeout(()=>finish({code:'TIMEOUT'}),180000);
  server.on('error',()=>finish({code:'LISTENER'}));
  server.listen(0,'127.0.0.1',async()=>{
   redirect='http://127.0.0.1:'+server.address().port+'/auth/callback';
   const params=new URLSearchParams({client_id:account.client||'dynamic_agent_client',...(!account.client?{agent_name_hint:'ContentOS'}:{}),
    ext_agent_host_id:host,response_type:'code',redirect_uri:redirect,scope:'openid profile email offline_access resource.invoke '+grant,
    resource,state,nonce,code_challenge_method:'S256',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url')});
   try{await openBrowser(issuer+'/api/accounts/authorize?'+params)}catch{finish({code:'BROWSER'})}
  });
 });
}
async function request(url,opts={},timeout=30000){
 const r=await fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(timeout)});
 if(!r.ok)fail(({401:'LOGIN',403:'DENIED',429:'LIMIT'})[r.status]||'HTTP');
 return r
}
async function discovery(field){
 const cfg=await (await request(issuer+'/.well-known/openid-configuration')).json();
 if(cfg.issuer!==issuer||new URL(cfg[field]).origin!==issuer)fail('IDENTITY');
 return cfg[field]
}
function identity(token,keys,client,nonce,sub){
 const parts=token.split('.');
 if(parts.length!==3)fail('IDENTITY');
 const parse=x=>JSON.parse(Buffer.from(x,'base64url').toString('utf8'));
 const h=parse(parts[0]);
 if(h.alg!=='RS256'||!h.kid||h.crit)fail('IDENTITY');
 const jwk=keys.find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.use||k.use==='sig')&&(!k.alg||k.alg===h.alg));
 if(!jwk||!crypto.verify('RSA-SHA256',Buffer.from(parts.slice(0,2).join('.')),crypto.createPublicKey({key:jwk,format:'jwk'}),Buffer.from(parts[2],'base64url')))fail('IDENTITY');
 const p=parse(parts[1]),now=Date.now()/1000;
 if(p.iss!==issuer||![].concat(p.aud).includes(client)||(p.azp&&p.azp!==client)||!Number.isFinite(p.exp)||p.exp<=now||p.nbf>now||!p.sub||typeof p.sub!=='string'||(sub&&p.sub!==sub)||(nonce&&nonce!==p.nonce))fail('IDENTITY');
 return p.sub
}
async function readStream(body){
 let buffer='',text='',bytes=0,eventName='',parts=[],last='empty';
 function dispatch(){
  const raw=parts.join('\n').trim(),name=eventName;
  parts=[];eventName='';
  if(!raw||raw==='[DONE]')return;
  const event=JSON.parse(raw),type=event.type||name;
  last=/^response\.[a-z_.]{1,60}$/.test(type)?type:'unknown';
  if(type==='response.output_text.delta'&&typeof event.delta==='string')text+=event.delta;
  const r=event.response;
  if(['error','response.failed','response.incomplete'].includes(type)||r?.error||['failed','incomplete','cancelled'].includes(r?.status)){
   const code=r?.error?.code||event.error?.code||event.code||r?.incomplete_details?.reason;
   fail('PLAN_'+(type==='response.incomplete'?'incomplete':'failed')+(/^[a-z_]{1,48}$/.test(code||'')?'_'+code:''));
  }
  if(type!=='response.completed')return;
  if(r?.status&&r.status!=='completed')fail('STREAM');
  const full=(r?.output||[]).flatMap(o=>o.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join('');
  return {text:full||text};
 }
 function line(value){
  if(!value)return dispatch();
  if(value.startsWith('event:'))eventName=value.slice(6).trim();
  if(value.startsWith('data:'))parts.push(value.slice(5).trimStart());
 }
 for await(const chunk of body.pipeThrough(new TextDecoderStream())){
  bytes+=chunk.length;if(bytes>8000000)fail('STREAM');
  const lines=(buffer+chunk).split('\n');buffer=lines.pop();
  for(const value of lines){
   const result=line(value.replace(/\r$/,''));
   if(result)return result;
  }
 }
 if(buffer)line(buffer.trimEnd());
 const final=dispatch();
 if(final)return final;
 fail('PLAN_ended_after_'+last)
}
function create({storageDir,safeStorage,openBrowser}){
 fs.mkdirSync(storageDir,{recursive:true,mode:0o700});
 const file=path.join(storageDir,'connection.bin');
 function load(){
  if(!fs.existsSync(file))return {};
  return JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))
 }
 function save(value){
  const temp=file+'.'+random();
  fs.writeFileSync(temp,safeStorage.encryptString(JSON.stringify(value)),{mode:0o600,flag:'wx'});
  fs.renameSync(temp,file)
 }
 async function exchange(a,fields,nonce){
  const body=new URLSearchParams({...fields,client_id:a.client,resource});
  const t=await (await request(issuer+'/api/accounts/oauth/token',{method:'POST',body})).json();
  if(!t.access_token||!Number.isFinite(t.expires_in)||!(t.scope??(nonce?'':a.scope)).split(' ').includes(grant))fail('DENIED');
  let sub=a.sub;
  if(t.id_token){
   const {keys}=await (await request(await discovery('jwks_uri'))).json();
   sub=identity(t.id_token,keys,a.client,nonce,a.sub)
  }else if(nonce||!sub)fail('IDENTITY');
  const updated={...a,sub,scope:t.scope??a.scope,access:t.access_token,refresh:t.refresh_token||a.refresh,expires:Date.now()+1000*t.expires_in};
  save(updated);return updated
 }
 async function headers(){
  let a=load();
  if(!a.access)fail('LOGIN');
  if(a.expires<Date.now()+60000){
   if(!a.refresh)fail('LOGIN');
   try{a=await exchange(a,{grant_type:'refresh_token',refresh_token:a.refresh})}
   catch{save({host:a.host,client:a.client,sub:a.sub});fail('LOGIN')}
  }
  return {Authorization:'Bearer '+a.access}
 }
 return {
  async getSession(){const a=load();return {sharing:!!a.access&&!!(a.refresh||a.expires>Date.now()+60000)}},
  async signIn(){
   const a=load();if(!a.host){a.host='urn:uuid:'+crypto.randomUUID();save(a)}
   const r=await authorize(a.host,a,openBrowser);
   a.client=r.client;save(a);
   await exchange(a,{grant_type:'authorization_code',code:r.code,code_verifier:r.verifier,redirect_uri:r.redirect},r.nonce)
  },
  async disconnect(){
   const a=load();save({host:a.host,client:a.client,sub:a.sub});
   if(a.refresh)try{await request(await discovery('revocation_endpoint'),{method:'POST',body:new URLSearchParams({client_id:a.client,token:a.refresh,token_type_hint:'refresh_token'})})}catch{fail('REVOKE')}
  },
  async listModels(){
   const data=await (await request(resource+'/models',{headers:await headers()})).json();
   return data.models.filter(m=>m.visibility==='list'&&m.slug)
  },
  async streamResponse({model,input}){
   const r=await request(resource+'/responses',{method:'POST',headers:{...await headers(),'Content-Type':'application/json'},body:JSON.stringify({model,store:false,stream:true,input:[{role:'user',content:input}]})},180000);
   return readStream(r.body)
  }
 }
}
module.exports={create,identity,readStream,authorize};
