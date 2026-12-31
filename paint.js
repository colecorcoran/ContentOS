'use strict';
const assets=new Map();
function composite(g,e,x,y,b,h,fill=true,zoom=1,fx=.5,fy=.5,r=0){
 if(!e||e.readyState<2)return;
 let vw=e.videoWidth||e.displayWidth||e.naturalWidth,vh=e.videoHeight||e.displayHeight||e.naturalHeight;
 if(!vw||!vh)return;
 let s=(fill?Math.max:Math.min)(b/vw,h/vh)*zoom,W=vw*s,H=vh*s;
 g.save();g.beginPath();g.roundRect(x,y,b,h,r);g.clip();g.drawImage(e,x+(b-W)*(W>b?fx:.5),y+(h-H)*(H>h?fy:.5),W,H);g.restore()
}
function bubble(g,s,x,y,size,plain=false){
 if(!s)return;
 const {width:W,height:H}=g.canvas;
 g.save();g.font='bold '+size+'px -apple-system,Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';
 let lines=[''];for(let word of s.split(/\s+/)){let i=lines.length-1;if(g.measureText(lines[i]+word).width>W*.83&&lines[i])lines.push('');lines[lines.length-1]+=word+' '}
 let limit=Math.min(4,lines.length);y=Math.max(size*.65,Math.min(y,H-size*(.7+(limit-1)*1.27)));
 lines.slice(0,limit).forEach((line,i)=>{
  const b=Math.min(W*.94,g.measureText(line.trim()).width+40),mid=y+i*size*1.27,left=Math.max(b/2+5,Math.min(x,W-b/2-5));
  if(plain){g.lineJoin='round';g.lineWidth=size*.12;g.strokeStyle='#101116';g.strokeText(line.trim(),left,mid,b-20);g.fillStyle='white'}
  else{g.fillStyle='white';g.beginPath();g.roundRect(left-b/2,mid-size*.6,b,size*1.2,17);g.fill();g.fillStyle='#0f1115'}
  g.fillText(line.trim(),left,mid,b-20)
 });g.restore()
}
function compose(g,screen,face,c,t,out,roll){
 const {width:W,height:H}=g.canvas,{cam,zoom,focus,vertical,camZoom,overlay}=Timeline.stats(c,t);
 const top=face&&cam==='stack'?H/3:0;
 g.fillStyle='#0e111a';g.fillRect(0,0,W,H);
 composite(g,screen,0,top,W,H-top,c.fit==='cover',zoom,focus/100,vertical/100);
 if(face){
  if(cam==='stack')composite(g,face,0,0,W,top,true,camZoom);
  if(cam==='face')composite(g,face,0,0,W,H,true,camZoom);
  if(cam==='pip'){
   let b=W*(c.cameraScale??25)/100,h=b*.75,x=12+(W-b-24)*(c.cameraX??98)/100,y=12+(H-h-24)*(c.cameraY??97)/100;
   g.fillStyle='white';g.beginPath();g.roundRect(x-5,y-5,b+10,h+10,28);g.fill();composite(g,face,x,y,b,h,true,camZoom,.5,.5,23)
  }
 }
 if(roll)composite(g,roll,0,0,W,H);
 if(out<(c.titleLength??3))bubble(g,c.headline,W*(c.titleX??50)/100,H*(c.titleY??12)/100,c.titleSize??65,true);
 for(let e of overlay)if(e.text)bubble(g,e.text,W*e.x/100,H*e.y/100,e.size,true);
 if(c.caption&&(!c.faceOnly||cam==='face'&&face&&!roll))bubble(g,Timeline.cueAt(P.sub,t)?.line,W*(c.captionX??50)/100,H*(c.captionY??76)/100,c.captionSize??52)
}
function updateOverlay(t){
 let e=Timeline.stats(clip(),t).overlay.find(e=>e.kind==='roll'),pick=assets.get(e?.asset);
 for(let asset of assets.values())if(!asset.image&&(asset!==pick||!playing))asset.node.pause();
 if(!pick)return null;
 if(!pick.image){
  let video=pick.node,at=(t-e.start)%video.duration;
  if(!video.seeking&&Math.abs(video.currentTime-at)>(playing?.11:.008))video.currentTime=at;
  if(playing&&video.paused)video.play().catch(()=>{})
 }
 return pick.node
}
async function addAsset(file,id=crypto.randomUUID()){
 let image=file.type.startsWith('image/'),node=el(image?'img':'video');
 if(image){node.src=URL.createObjectURL(file);await node.decode()}else{node.muted=true;node.playsInline=true;node.preload='auto';await attach(node,file);node.onseeked=()=>{if(P&&!busy&&!playing)draw()} }
 assets.set(id,{node,file,image});return id
}
function clearAssets(){for(let {node,image} of assets.values()){if(!image)node.pause();URL.revokeObjectURL(node.src)}assets.clear()}
