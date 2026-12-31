'use strict';
const Timeline=(()=>{
const duration=r=>r.reduce((s,[a,b])=>s+b-a,0);
function locator(r){
 let end=0,ends=r.map(([a,b])=>end+=b-a);
 return t=>{
  let low=0,high=r.length-1;
  while(low<high){let mid=(low+high)>>1;if(t<ends[mid]-1e-8)high=mid;else low=mid+1}
  let [a,b]=r[low];return {i:low,time:Math.min(b,a+Math.max(0,t-(ends[low-1]||0)))}
 }
}
function source(r,t){
 for(let i=0;i<r.length;i++){const [a,b]=r[i];if(t<b-a-.00000001||i===r.length-1)return {i,time:Math.min(b,a+Math.max(0,t))};t-=b-a}
}
function slice(r,l,h){
 const out=[];let t=0;
 for(let [a,b] of r){let x=Math.max(a,a+l-t),y=Math.min(b,a+h-t);if(y-x>=.15-1e-8)out.push([x,y]);t+=b-a}
 return out
}
const cueIndex=new WeakMap();
function cueAt(cues,t){
 if(!cueIndex.has(cues)){
  let latest=0;
  cueIndex.set(cues,cues.map(x=>latest=Math.max(latest,x.b)))
 }
 let ends=cueIndex.get(cues),i=0,h=ends.length;
 while(i<h){let m=(i+h)>>1;if(ends[m]<=t)i=m+1;else h=m}
 if(cues[i]?.a<=t)return cues[i]
}
function flatten(r,cues){
 let offset=0,out=[];
 for(let [x,y] of r){
  for(let q of cues){if(q.a>=y)break;if(q.b<=x)continue;
   const a=offset+Math.max(0,q.a-x),b=offset+Math.min(q.b,y)-x;
   if(b-a>.01)out.push({a,b,line:q.line})
  }offset+=y-x
 }return out
}
function inherit(c,x){
  let kind=x.type,ranges=x.ranges;Object.assign(x,{offset:c.offset,audio:c.audio,caption:c.caption,fit:c.fit,x:c.x,zoom:c.zoom,cam:kind==='Short'&&c.cam==='pip'?'stack':c.cam});
  for(let key of ['captionY','captionX','captionSize','cameraX','cameraY','cameraScale','faceOnly','mainGain','cameraGain','effects','camZoom'])if(c[key]!=null)x[key]=structuredClone(c[key]);
  if(x.effects)x.effects=x.effects.filter(e=>ranges.some(([a,b])=>e.start<b&&e.end>a));
  return x
}
function drafts(c,raw,d,hasCamera){
 return Core.plan(raw,d).map((x,i)=>{
  let data=raw[i];inherit(c,x);
  x.copy=typeof data.copy==='string'?data.copy.slice(0,5000):'';
  if(data.effects!=null){
   if(!Array.isArray(data.effects)||data.effects.length>500)throw Error('Expected an array of up to 500 effects.');
   x.effects=x.effects||[];
   for(let e of data.effects){
    if(!e||![e.start,e.end].every(Number.isFinite)||e.start<0||e.end>d||e.start>=e.end)throw Error('Invalid effect timing.');
    let z={kind:e.kind,start:e.start,end:e.end};
    if(e.kind==='camera'&&hasCamera&&['face','pip','off','stack'].includes(e.layout))z.layout=e.layout;
    else if(e.kind==='text'&&typeof e.text==='string')Object.assign(z,{text:e.text.slice(0,180),x:50,y:18,size:62});
    else if(e.kind==='zoom'&&Number.isFinite(e.amount)&&e.amount>=1&&e.amount<=3)Object.assign(z,{amount:e.amount,x:50,y:50});
    else throw Error('Invalid effect or missing camera.');
    x.effects.push(z)
   }
  }
  return x
 })
}
function remix(c,cues,wanted=0){
 let d=duration(c.ranges),s=flatten(c.ranges,cues),out=[];
 const add=(kind,title,a,b)=>{
  const ranges=slice(c.ranges,a,b);
  if(!ranges.length)return;
  let x=Core.item(kind,title,0,d);
  x.ranges=ranges;inherit(c,x);
  out.push(x)
 };
 const count=wanted?Math.max(1,Math.min(30,Math.floor(d/24),Math.floor(wanted))):Math.min(16,Math.max(1,Math.ceil(d/175)));
 const used=new Set();
 for(let j=0;j<count;j++){
  let lo=d*j/count,hi=d*(j+1)/count;
  let choices=s.filter(q=>q.a>=lo&&q.a<=hi-24);
  function score(q){
   const line=q.line.trim().toLowerCase();
   if(used.has(line))return -100;
   let value=/^(why|how|what|when|this |if |you |the |i |most |here)/.test(line)?2:0;
   if(/\?|\d|mistake|reason|problem|instead|step |trick|secret|never|always/.test(line))value+=2;
   if(/^(and|so|but|then|um|uh|yeah)\b/.test(line))value-=3;
   return value+Math.min(1,line.length/60)
  }
  let first=choices.sort((x,y)=>score(y)-score(x))[0];
  let a=first?.a??lo;
  let stop=s.filter(q=>q.b>=a+24&&q.b<=Math.min(hi,a+58)&&/[.!?]$/.test(q.line)).sort((q,p)=>Math.abs(q.b-a-43)-Math.abs(p.b-a-43))[0];
  let title=first&&score(first)>-100?first.line.slice(0,70):'Short '+(j+1);
  if(first)used.add(first.line.trim().toLowerCase());
  add('Short',title,a,stop?.b??Math.min(hi,a+44))
 }
 if(wanted)return out;
 if(d>=150){let n=Math.min(6,Math.max(1,Math.floor(d/210)));for(let i=0;i<n;i++){
  const a=i*d/n;add('Medium','Medium '+(i+1),a,a+Math.min(d/n,240))
 }}
 return out
}
function peaks(buffer,step=.02){
 const hop=Math.round(buffer.sampleRate*step),out=new Float32Array(Math.ceil(buffer.length/hop));
 for(let ch=0;ch<buffer.numberOfChannels;ch++){
  let data=buffer.getChannelData(ch);
  for(let i=0,k=0;i<data.length;i+=hop,k++){
   let v=0,end=Math.min(data.length,i+hop);
   for(let j=i;j<end;j+=4)v+=data[j]*data[j];
   out[k]=Math.max(out[k],Math.sqrt(4*v/(end-i)))
  }
 }return out
}
function pauses(p,threshold,min,pad,offset=0){
 let out=[],start=null;
 for(let i=0;i<=p.length;i++){
  if(i<p.length&&p[i]<10**(threshold/20)){if(start===null)start=i}
  else if(start!==null){if((i-start)*.02>=min&&.02*(i-start)>2*pad+.09)out.push({a:start*.02+pad+offset,b:i*.02-pad+offset,reason:'Pause'});start=null}
 }
 return out
}
function speech(cues){
 let out=[];for(let i=0;i<cues.length;i++){
 let q=cues[i],n=cues[i+1],s=q.line.toLowerCase().replace(/[^a-z0-9 ]/g,'').trim();
 if(/^(u+h+|um+|erm+|ah+|hmm+|uhm+)$/.test(s))out.push({a:q.a,b:q.b,reason:'Filler'});
 else if(n&&s.length>10&&n.a-q.b<3&&n.line.toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().startsWith(s))out.push({a:q.a,b:Math.min(q.b,n.a),reason:'Repeated take'})
 }return out
}
function remove(ranges,cuts){
 const result=[];const list=[...cuts].sort((a,b)=>a.a-b.a);
 for(let [a,b] of ranges){let left=a;
  for(let gap of list){if(gap.b<=left||gap.a>=b)continue;
   if(gap.a-left>=.15)result.push([left,gap.a]);left=Math.max(left,gap.b)}
  if(b-left>=.15)result.push([left,b])
 }return result
}
function srt(r,cues){
 const stamp=t=>new Date(Math.round(t*1000)).toISOString().slice(11,23).replace('.',',');
 return flatten(r,cues).map((c,i)=>(i+1)+'\n'+stamp(c.a)+' --> '+stamp(c.b)+'\n'+c.line+'\n').join('\n')
}
function stats(c,t){
 let cam=c.cam,zoom=c.zoom,focus=c.x,vertical=50,camZoom=c.camZoom||1,overlay=[];
 for(let e of c.effects||[])if(t>=e.start&&t<e.end){
 let u=Math.min(1,(t-e.start)/.25,(e.end-t)/.25);u=u*u*(3-2*u);
 if(e.kind==='camera')cam=e.layout;
 if(e.kind==='zoom'){zoom+=(e.amount-zoom)*u;focus+=(e.x-focus)*u;vertical+=(e.y-50)*u}
 if(e.kind==='facezoom')camZoom+=(e.amount-camZoom)*u;
 if(e.kind==='text'||e.kind==='roll')overlay.push(e)
 }
 return {cam,zoom,focus,vertical,camZoom,overlay}
}
return {cueAt,locator,drafts,duration,source,slice,flatten,remix,peaks,pauses,remove,speech,srt,stats};
})();
if(typeof module!=='undefined')module.exports=Timeline;
