'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
module.exports=function register({ipcMain,dialog},getWindow){
 let output=null,active=false;
 async function abort(){
  let f=output;output=null;if(!f)return;
  await f.handle.close().catch(()=>{});await fs.unlink(f.temp).catch(()=>{})
 }
 ipcMain.handle('export-stream',async(e,cmd,value)=>{
  const w=getWindow();
  if(!w||e.sender!==w.webContents||e.senderFrame!==w.webContents.mainFrame||active)throw Error('Invalid output request');
  active=true;
  try{
   if(cmd==='abort')return await abort();
   if(cmd==='pick'){
    if(output)throw Error('An export is already open.');
    let name=String(value).replace(/[^a-zA-Z0-9 _.-]/g,'_').slice(0,140);
    const pick=await dialog.showSaveDialog(w,{title:'Save a new video',defaultPath:name,filters:[{name:'Video',extensions:['mp4']}]});
    if(pick.canceled)return null;
    let dest=pick.filePath;
    if(path.extname(dest).toLowerCase()!=='.mp4')throw Error('Choose an MP4 filename.');
    if(await fs.lstat(dest).catch(e=>{if(e.code!=='ENOENT')throw e}))throw Error('Choose a new filename. Existing files are preserved.');
    let temp=path.join(path.dirname(dest),'.smooth-'+crypto.randomUUID()+'.part');
    output={dest,temp,handle:await fs.open(temp,'wx',0o600),position:0,length:0};return path.basename(dest)
   }
   if(!output)throw Error('Select a new output first.');
   const f=output;
   if(cmd==='write'){
    if(!(value instanceof Uint8Array)||value.byteLength>33554432)throw Error('Bad output chunk.');
    let pos=0;while(pos<value.byteLength){
     const {bytesWritten}=await f.handle.write(value,pos,value.byteLength-pos,f.position);
     if(!bytesWritten)throw Error('Disk write failed.');
     f.position+=bytesWritten;pos+=bytesWritten
    }
    f.length=Math.max(f.length,f.position)
   }else if(cmd==='seek'){
    if(!Number.isSafeInteger(value)||value<0||value>f.length)throw Error('Bad position.');f.position=value
   }else if(cmd==='finish'){
    await f.handle.sync();await f.handle.close();
    try{await fs.link(f.temp,f.dest)}catch(e){
     if(e.code==='EEXIST')throw Error('Destination already exists.');
     await fs.copyFile(f.temp,f.dest,require('node:fs').constants.COPYFILE_EXCL)
    }
    output=null;await fs.unlink(f.temp).catch(()=>{})
   }else throw Error('Unknown command')
  }finally{active=false}
 });
 return abort
};
