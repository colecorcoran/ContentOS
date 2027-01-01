'use strict';
// Test-only driver. The distributed app never includes this file.
const fs=require('node:fs'), path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync:run}=require('node:child_process');
const root=__dirname;
async function build(){
 assert.equal(process.platform,'win32');
 assert.equal(process.arch,'x64');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ContentOS Windows '));
 const archive=path.join(dir,'electron.zip'),pkg=path.join(dir,'package'),out=path.join(dir,'Fresh install');
 const zip=await fetch('https://github.com/electron/electron/releases/download/v45.8.3/electron-v45.8.3-win32-x64.zip');
 assert.ok(zip.ok,'Electron download failed '+zip.status);
 const bytes=Buffer.from(await zip.arrayBuffer());
 assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),'ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600');
 fs.writeFileSync(archive,bytes);
 fs.mkdirSync(pkg);fs.mkdirSync(out);
 run('tar',['-xf',archive,'-C',pkg]);
 run(process.execPath,['build.cjs'],{cwd:root});
 const app=path.join(pkg,'resources','app');
 fs.rmSync(path.join(pkg,'resources','default_app.asar'),{force:true});
 fs.mkdirSync(app);
 for(const f of ['main.cjs','preload.cjs','stream.cjs','chatgpt.cjs','plan.cjs','package.json','icon.png','LICENSE','NOTICE','ContentOS.html'])
  fs.copyFileSync(path.join(root,f),path.join(app,f==='ContentOS.html'?'index.html':f));
 fs.renameSync(path.join(pkg,'electron.exe'),path.join(pkg,'ContentOS.exe'));
 const portable=path.join(dir,'ContentOS.zip');
 run('tar',['-a','-cf',portable,'-C',pkg,'.']);
 run('tar',['-xf',portable,'-C',out]);
 const extracted=path.join(out,'resources','app');
 for(const f of fs.readdirSync(app))assert.deepEqual(fs.readFileSync(path.join(app,f)),fs.readFileSync(path.join(extracted,f)));
 const exe=path.join(out,'ContentOS.exe');
 console.log('Windows x64 portable package extracted and verified');
 const ff=run('python',['-c','import imageio_ffmpeg as f; print(f.get_ffmpeg_exe())'],{encoding:'utf8'}).trim();
 const video=path.join(dir,'sample.mp4');
 const long=path.join(dir,'long.mp4');
 // Different colors make a wrong seek visible in decoded output.
 run(ff,['-loglevel','error','-f','lavfi','-i','color=c=red:s=640x360:r=30:d=700','-f','lavfi','-i','color=c=lime:s=640x360:r=30:d=700','-f','lavfi','-i','color=c=blue:s=640x360:r=30:d=700','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=2100','-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]','-map','[v]','-map','3:a','-c:v','libx264','-preset','ultrafast','-g','60','-pix_fmt','yuv420p','-c:a','aac','-b:a','32k',long]);
 console.log('Generated 35 minutes of 30 fps H.264 with AAC');
 run(ff,['-loglevel','error','-f','lavfi','-i','testsrc2=size=640x360:rate=30','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',video]);
 // Instrument only this disposable installation, leaving the ZIP untouched.
 fs.copyFileSync(__filename,path.join(extracted,'windows-test.cjs'));
 const main=path.join(extracted,'main.cjs');
 fs.writeFileSync(main,fs.readFileSync(main,'utf8').replaceAll("app.getPath('appData')","process.env.COS_TEMP"));
 fs.appendFileSync(path.join(extracted,'main.cjs'),"\nrequire('./windows-test.cjs');\n");
 for(const phase of ['edit','reopen','long','restoreLong']){
  const marker=path.join(dir,phase+'.txt');
  try{run(exe,[],{cwd:out,timeout:240000,stdio:'inherit',env:{...process.env,COS_PHASE:phase,COS_TEMP:dir}})}
  finally{if(fs.existsSync(marker))console.log(fs.readFileSync(marker,'utf8'))}
  assert.equal(fs.readFileSync(marker,'utf8'),'PASS '+phase);
 }
 let file=path.join(dir,'result.mp4');
 const decode=(...args)=>run(ff,['-loglevel','error','-xerror','-i',file,...args,'pipe:1'],{maxBuffer:8000000});
 const frames=decode('-map','0:v:0','-vf','scale=16:16','-fps_mode','passthrough','-pix_fmt','gray','-f','rawvideo');
 const pcm=decode('-map','0:a:0','-ac','1','-ar','48000','-f','s16le');
 assert.equal(frames.length/256,120);
 assert.ok(Math.abs(pcm.length/96000-2)<0.06&&pcm.some(v=>v!==0),'Missing sound or incorrect duration');
 console.log('PASS simulated OAuth callback and Windows encrypted storage across restart');
 console.log('PASS decoded 120 frames and two seconds of audio');
 file=path.join(dir,'highlights.mp4');
 const rgb=decode('-map','0:v:0','-vf','scale=8:8','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo');
 assert.equal(rgb.length,360*192);
 for(let i=0;i<360;i++)assert.ok(rgb[i*192+Math.floor(i/120)]>180,'Wrong source color at frame '+i);
 const audio=decode('-map','0:a:0','-ac','1','-ar','48000','-f','s16le');
 assert.ok(Math.abs(audio.length/96000-6)<0.06);
 for(const start of [0,2,4])assert.ok(audio.subarray(start*96000+24000,start*96000+48000).some(b=>b!==0));
 console.log('PASS 35-minute source, restart, 360 correctly ordered frames and 6 seconds of audio');
}
async function exercise(phase,content){
 const wait=async(fn,label)=>{for(let i=0;i<900;i++){if(fn())return;await new Promise(resolve=>setTimeout(resolve,80))}throw Error(label+' timed out: '+document.querySelector('#status')?.textContent)};
 if(modal.open)modal.close();
 await wait(()=>db,'storage');
 if(!window.chatPlan||!window.studioDisk)throw Error('Desktop bridge unavailable');
 const isLong=phase==='long'||phase==='restoreLong';
 const expected=isLong?[[1,3],[1050,1052],[2097,2099]]:[[0,2]];
 if(phase==='long'){
  await load(new File([Uint8Array.from(atob(content),x=>x.charCodeAt(0))],'long.mp4',{type:'video/mp4'}));
  if(!P||Math.abs(P.d-2100)>.1)throw Error('Long import failed');
  for(const [t] of expected){
   seek(t);await wait(()=>!v.seeking,'seek long video');
   if(Math.abs(v.currentTime-t)>.1)throw Error('Seek mismatch')
  }
  const edits=RouterAI.parse(JSON.stringify([{type:'Full',title:'Highlights',ranges:expected}]),clip(),P.d,false);
  append(edits);await serial;
 }else if(phase==='edit'){
  if((await io('getAll',IDBKeyRange.upperBound('g'))).some(m=>m.id))throw Error('Expected blank profile');
  await load(new File([Uint8Array.from(atob(content),x=>x.charCodeAt(0))],'sample.mp4',{type:'video/mp4'}));
  if(!P)throw Error('Video import failed');
  seek(2);await wait(()=>!v.seeking,'seek');
  $('split').click();$('cut').click();await serial;
 }else{
  await wait(()=>$('library').querySelector('button'),'library');
  const project=[...$('library').querySelectorAll('.card')].find(e=>e.querySelector('h3')?.textContent===(isLong?'long.mp4':'sample.mp4'));
  const open=[...project.querySelectorAll('button')].find(b=>b.textContent==='Open');
  if(!open)throw Error('Saved project did not retain its footage');
  open.click();await wait(()=>P&&!loading,'reopen');if(isLong)select(1);
 }
 if(JSON.stringify(clip().ranges)!==JSON.stringify(expected))throw Error('Wrong edit '+JSON.stringify(clip().ranges));
 if(phase==='reopen'||phase==='restoreLong'){
  $('exact').click();
  const encode=[...modal.querySelectorAll('button')].find(b=>b.textContent==='Encode MP4');
  if(!encode)throw Error('MP4 controls missing');
  encode.click();
  await wait(()=>['MP4 ready','Export stopped'].includes($('heading').textContent),'export');
  if($('heading').textContent!=='MP4 ready')throw Error($('intro').textContent);
 }
 return 'PASS '+phase;
}
if(process.versions.electron){
 const {app,dialog}=require('electron'),phase=process.env.COS_PHASE,dir=process.env.COS_TEMP;
 dialog.showSaveDialog=async()=>({filePath:path.join(dir,phase==='restoreLong'?'highlights.mp4':'result.mp4'),canceled:false});
 const finish=(msg,code)=>{fs.writeFileSync(path.join(dir,phase+'.txt'),msg);app.exit(code)};
 app.once('browser-window-created',(_,win)=>{
  win.webContents.once('did-finish-load',async()=>{
   const b64=['edit','long'].includes(phase)?fs.readFileSync(path.join(dir,phase==='long'?'long.mp4':'sample.mp4'),'base64'):'';
   try{
    const storage=require('electron').safeStorage;
    const secret=path.join(dir,'synthetic.bin');
    if(phase==='edit'){
     assert.ok(storage.isEncryptionAvailable());
     fs.writeFileSync(secret,storage.encryptString('synthetic test'));
     const {authorize}=require('./plan.cjs');
     const reply=await authorize('urn:uuid:'+require('node:crypto').randomUUID(),{},async url=>{
      const target=new URL(url),q=target.searchParams;
      assert.equal(target.origin,'https://auth.openai.com');
      const callback=new URL(q.get('redirect_uri'));
      assert.equal(callback.hostname,'127.0.0.1');
      callback.search=new URLSearchParams({code:'demo',client_id:'test',state:q.get('state')});
      await fetch(callback);
     });
     assert.equal(reply.code,'demo');
    }else if(phase==='reopen'){
     assert.equal(storage.decryptString(fs.readFileSync(secret)),'synthetic test');
    }
    finish(await win.webContents.executeJavaScript('('+exercise.toString()+')('+JSON.stringify(phase)+','+JSON.stringify(b64)+')'),0)}
   catch(e){finish(String(e),1)}
  });
 });
}else if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
