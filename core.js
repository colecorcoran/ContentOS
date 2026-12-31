'use strict';
const Core=(()=>{
const names=['Full','Medium','Short'];
function clock(s){return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+Math.floor(s*10+1e-5)%10}
function stamp(s){return s.replace(',','.').split(':').reduce((v,x)=>v*60+Number(x),0)}
function cues(text){
 const data=[];
 for(const block of text.replace(/\r/g,'').split(/\n\s*\n/)){
  let m=block.match(/([\d:]+[.,]\d+)\s*-->\s*([\d:]+[.,]\d+)[^\n]*\n([\s\S]+)/);
  if(m){let a=stamp(m[1]),b=stamp(m[2]),line=m[3].replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();if(a>=0&&b>a&&line)data.push({a,b,line})}
 }
 return data.sort((x,y)=>x.a-y.a)
}
function item(type,title,a,b){return {type,title,ranges:[[a,b]],fit:'contain',x:50,zoom:1,cam:'off',offset:0,audio:'main',caption:false,headline:'',approved:false,platforms:'',date:''}}
function plan(raw,d){
 if(!Array.isArray(raw)||!raw.length||raw.length>100)throw Error('Use an array of 1–100 edits.');
 return raw.map(c=>{
 if(!c||!names.includes(c.type)||typeof c.title!=='string'||!c.title.trim()||!Array.isArray(c.ranges)||!c.ranges.length||c.ranges.length>5000)throw Error('Each edit needs type, title and ranges.');
 let last=0;
 for(let r of c.ranges){if(!Array.isArray(r)||r.length!==2||!r.every(Number.isFinite)||r[0]<last||r[1]-r[0]<.14999||r[1]>d+.001)throw Error('Use ordered, non-overlapping ranges of at least 0.15 seconds within the video.');last=r[1]}
 return {...item(c.type,c.title.trim().slice(0,100),0,d),ranges:c.ranges}
 })
}
function split(ranges,t){return ranges.flatMap(([a,b])=>t>a+.15&&t<b-.15?[[a,t],[t,b]]:[[a,b]])}
function remix(ranges,sub){
 let out=[];
 for(let [a,b] of ranges){
  const count=Math.max(1,Math.ceil((b-a)/200));
  for(let i=0;i<count && out.length<25;i++){
   let l=a+(b-a)*i/count,h=a+(b-a)*(i+1)/count;
   let candidates=sub.filter(c=>c.a>=l&&c.a<h-25);
   let start=candidates.find(c=>/^(how|what|why|if |here|this |the |you )/i.test(c.line))||candidates[0];
   let x=start?.a??l,y=Math.min(h,x+45);
   let stop=sub.filter(c=>c.b>x+24&&c.b<=Math.min(h,x+58)&&/[.!?]$/.test(c.line)).sort((u,v)=>Math.abs(u.b-y)-Math.abs(v.b-y))[0];
   if(y-x>=.15)out.push(item('Short',start?.line.slice(0,52)||'Short '+(out.length+1),x,stop?.b??y))
  }
  if(b-a>=150&&out.length<25)out.push(item('Medium','Extended excerpt',a,Math.min(b,a+300)))
 }
 return out
}
function csv(items){
 const safe=s=>{let t=String(s).replace(/"/g,'""');return '"'+(/^[\s]*[=+@-]/.test(t)?"'":'')+t+'"'};
 const rows=items.filter(c=>c.approved).flatMap(c=>[...new Set(c.platforms.split(',').map(t=>t.trim()).filter(Boolean))].map(p=>[c.title,c.type,p,c.date,'Planned',c.copy||'']));
 return [['Title','Format','Platform','Local time','Status','Post copy'],...rows].map(r=>r.map(safe).join(',')).join('\r\n')
}
return {clock,cues,item,plan,split,remix,csv,names}
})();
if(typeof module!=='undefined')module.exports=Core;
