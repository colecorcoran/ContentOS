'use strict';
const {app,BrowserWindow,session,shell,dialog,desktopCapturer,Menu}=require('electron');
const {join}=require('node:path'),{pathToFileURL}=require('node:url');
const file=join(__dirname,'index.html'),local=pathToFileURL(file).href;
app.setName('Smooth Studio');
require('node:fs').mkdirSync(join(app.getPath('appData'),'ContentOS Community'),{recursive:true});
app.setPath('userData',join(app.getPath('appData'),'ContentOS Community'));
if(!app.requestSingleInstanceLock())app.exit(0);
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.show();win.focus()}});
function stage(event){
 try{require('node:fs').appendFileSync(join(app.getPath('userData'),'startup.log'),new Date().toISOString()+' '+event+'\n')}catch{}
}
stage('started');
let win;
const abortExport=require('./stream.cjs')(require('electron'),()=>win);
const valid=w=>w&&w===win?.webContents&&w.getURL()===local;
require('./chatgpt.cjs').install(require('electron'),valid);
function create(){
 stage('creating window');
 win=new BrowserWindow({width:1390,height:930,minWidth:930,minHeight:680,title:'Smooth Content OS',backgroundColor:'#f5f6f8',icon:join(__dirname,'icon.png'),show:false,webPreferences:{preload:join(__dirname,"preload.cjs"),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false,webviewTag:false}});
 const current=win;
 const show=()=>{if(!current.isDestroyed()){current.show();stage('window visible')}};
 const timer=setTimeout(show,5000);
 current.once('ready-to-show',()=>{clearTimeout(timer);show()});
 current.webContents.once('did-finish-load',()=>stage('loaded'));
 current.webContents.on('render-process-gone',(_,d)=>stage('renderer '+d.reason));
 current.webContents.on('did-fail-load',(_,code,desc,url,main)=>{if(main){stage('failed '+code);dialog.showErrorBox('ContentOS could not start','Editor load error '+code)}});
 current.once('closed',()=>clearTimeout(timer));
 win.on('closed',()=>{abortExport();win=null});
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.on('will-redirect',e=>e.preventDefault());
 win.webContents.setWindowOpenHandler(({url})=>{
  try{
   let u=new URL(url);if(valid(win.webContents)&&u.href==='https://chatgpt.com/settings/usage')shell.openExternal(u.href).catch(()=>{});
   if(valid(win.webContents)&&u.origin==='https://openrouter.ai'&&!u.username&&!u.password&&['/auth','/settings/keys','/models'].includes(u.pathname))shell.openExternal(u.href).catch(()=>dialog.showErrorBox('Unable to open browser','Check your default browser settings.'));
  }catch{}
  return {action:'deny'}
 });
 win.webContents.on('will-prevent-unload',e=>{
  if(dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep working','Leave'],defaultId:0,cancelId:0,message:'An edit, recording or export is still pending. Leave and risk losing it?'})===1)e.preventDefault()
 });
 win.loadFile(file)
}
app.on('second-instance',()=>{if(win){win.restore();win.show();win.focus()}else if(app.isReady())create()});
app.whenReady().then(()=>{
 const ses=session.defaultSession;
 const allowed=(wc,p)=>(valid(wc)||(!wc&&p==="fileSystem"&&valid(win?.webContents)))&&['media','display-capture','clipboard-sanitized-write','speaker-selection','fileSystem','file-system-access'].includes(p);
 ses.setPermissionCheckHandler((wc,p)=>!!allowed(wc,p));
 ses.setPermissionRequestHandler((wc,p,cb,d)=>{
  if(!allowed(wc,p))return cb(false);
  if(p!=='media')return cb(true);
  cb(dialog.showMessageBoxSync(win,{message:'Allow access to the selected microphone or camera for recording?',buttons:['Allow','Cancel'],defaultId:1,cancelId:1})===0)
 });
 ses.setDisplayMediaRequestHandler(async(req,reply)=>{
  try{
   if(req.frame?.url!==local||!req.userGesture||!win)return reply({});
   const sources=await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:0,height:0}});
   const list=sources.filter(x=>x.id.startsWith('screen:'));
   if(!list.length)return reply({});
   const {response}=await dialog.showMessageBox(win,{message:'Choose a display to record',buttons:['Cancel',...list.map((s,i)=>s.name||'Display '+(i+1))],defaultId:0,cancelId:0});
   if(!response)return reply({});
   const answer={video:list[response-1]};
   if(req.audioRequested&&process.platform==='win32')answer.audio='loopback';
   reply(answer)
  }catch{reply({})}
 },{useSystemPicker:true});
 Menu.setApplicationMenu(Menu.buildFromTemplate([
  ...(process.platform==='darwin'?[{role:'appMenu'}]:[]),{role:'fileMenu'},{role:'editMenu'},
  {label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]},{role:'windowMenu'}
 ]));
 create();app.on('activate',()=>{if(!win)create()})
});
app.on('window-all-closed',()=>app.quit());
