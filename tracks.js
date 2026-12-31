'use strict';
const film=$('film'),scroller=$('tracks'),bar=$('transport'),gutter=82;
let scale=1,px=1;
const minus=btn('−',()=>magnify(.67)),plus=btn('+',()=>magnify(1.5));
function magnify(mult){scale=cap(scale*mult,1,100);renderTracks();scroller.scrollLeft=elapsed()*px-scroller.clientWidth*.45}
function pickLayer(){
 let a=dialog('Add at playhead','Choose a layer for this moment.');
 for(let [label,id] of [['Zoom','addZoom'],['Text','addText'],['Text + B-roll','addRoll'],['Camera scene','addScene'],['Captions','sub']]){
 let b=btn(label,()=>{modal.close();$(id).click()});b.disabled=$(id).disabled;a.append(b)
 }
 if(P.camera)a.append(btn('Webcam zoom',()=>{modal.close();layerDialog('facezoom')}));
}
bar.append(btn('＋ Add',pickLayer,'blue'),$('prev'),$('play'),$('next'),$('time'),$('split'),$('cut'),$('autoCut'),btn('Remix',()=>route('remix')),minus,btn('Fit',()=>magnify(0)),plus);
let trim=$('from').closest('.card');document.querySelector('#desk aside').append(trim);
document.querySelector('#desk aside details').hidden=true;
function scrubEdited(t){
 stop();let c=clip(),q=Timeline.source(c.ranges,cap(t,0,Timeline.duration(c.ranges)-.00001));
 if(q.i!==ri){ri=q.i;highlight()}seek(q.time);moveHead()
}
function moveHead(){
 let h=$('needle');if(!h||!P)return;
 let x=gutter+elapsed()*px;h.style.left=x+'px';
 if(playing&&(x>scroller.scrollLeft+scroller.clientWidth-8||x<scroller.scrollLeft+gutter))scroller.scrollLeft=x-gutter-10
}
function renderTracks(){
 if(!P||$('desk').hidden)return;
 let c=clip(),ranges=c.ranges,total=Timeline.duration(ranges),width=Math.max(200,scroller.clientWidth-gutter-12)*scale;
 px=width/total;film.style.width=width+gutter+'px';film.replaceChildren();
 film.style.setProperty('--lane',({Compact:23,Regular:29,Large:38})[pref('density','Regular')]+'px');
 let parts=[],offset=0;
 ranges.forEach(([a,b],i)=>{parts.push({a,b,i,left:offset});offset+=b-a});
 const point=e=>(e.clientX-film.getBoundingClientRect().left-gutter)/px;
 function lane(name,cls){
  let l=el('div',null,'lane '+cls);l.append(el('b',name));film.append(l);
  l.onpointerdown=e=>{if(e.button||point(e)<0)return;l.setPointerCapture(e.pointerId);scrubEdited(point(e))};
  l.onpointermove=e=>{if(l.hasPointerCapture(e.pointerId))scrubEdited(point(e))};return l
 }
 let ruler=lane('Time','ruler'),step=[.05,.1,.25,.5,1,2,5,10,15,30,60,120,300,600,1800,3600].find(x=>x*px>=70)||Math.ceil(90/px);
 for(let t=0;t<total;t+=step){let n=el('span',step<1?t.toFixed(2):Core.clock(t));n.style.left=gutter+t*px+'px';ruler.append(n)}
 function block(l,p,a,b,title,obj,kind){
  let left=p.left+a-p.a,n=el('div',title,'piece '+kind);n.title=title+' · '+Core.clock(a)+' – '+Core.clock(b);
  let size=(b-a)*px;
  n.style.left=gutter+left*px+'px';n.style.width=Math.max(2,size)+'px';l.append(n);
  const cue=kind==='cue',base=kind==='base',web=kind==='web';
  function edit(){
   if(base)return;
   if(web)return layerDialog('camera',{start:p.a,end:p.b,layout:c.cam});
   if(cue){
    let root=dialog('Edit caption','Changes apply to all edits using this caption.'),text=el('textarea');text.value=obj.line;root.append(text,btn('Save',()=>{if(!text.value.trim())return;snapshot();P.sub=P.sub.map(x=>x===obj?{...x,line:text.value.trim()}:x);P.edits.forEach(x=>{if(x.caption)x.approved=false});modal.close();refresh();atTime(a);persist()},'blue'));return
   }
   layerDialog(obj.kind,obj)
  }
  n.ondblclick=edit;
  n.oncontextmenu=e=>{e.preventDefault();stop();if(base||web||cue)return edit();
   let box=dialog('Selected layer',title);box.append(btn('Edit',()=>{modal.close();edit()}),btn('Remove',()=>{modal.close();change(x=>x.effects=x.effects.filter(y=>y!==obj))},'danger'))};
  n.onpointerdown=e=>{
   e.stopPropagation();if(e.button)return;stop();
   let origin=e.clientX,within=origin-n.getBoundingClientRect().left,edge=Math.min(8,size*.27),mode=within<edge?'left':within>size-edge?'right':'move',delta=0;
   n.setPointerCapture(e.pointerId);
   const applyDrag=m=>{
    if(Math.abs(m.clientX-origin)<3){delta=0;n.style.transform='';n.style.width=size+'px';return}
    if(web||base&&mode==='move'){scrubEdited(point(m));return}
    let shift=(m.clientX-origin)/px;
    let min=base?(ranges[p.i-1]?.[1]??0)-a:-a,max=base?(ranges[p.i+1]?.[0]??P.d)-b:P.d-b;
    if(!base){let aa=cue?obj.a:obj.start,bb=cue?obj.b:obj.end;min=-aa;max=P.d-bb}
    delta=cap(shift,mode==='right'?.15-(b-a):min,mode==='left'?b-a-.15:max);
    n.style.transform='translateX('+(mode==='right'?0:delta*px)+'px)';n.style.width=size+(mode==='move'?0:mode==='left'?-1:1)*delta*px+'px'
   };
   n.onpointermove=m=>{if(n.hasPointerCapture(m.pointerId))applyDrag(m)};
   n.onpointercancel=()=>renderTracks();
   n.onpointerup=m=>{
    n.onpointermove=null;n.onpointerup=null;
    applyDrag(m);if(!delta){scrubEdited(point(m));return}
    snapshot();let start=mode==='right'?0:delta,end=mode==='left'?0:delta;
    if(base)ranges[p.i]=[a+start,b+end];
    else if(cue){P.sub=P.sub.map(q=>q===obj?{...q,a:q.a+start,b:q.b+end}:q).sort((x,y)=>x.a-y.a);P.edits.forEach(x=>{if(x.caption)x.approved=false})}
    else{obj.start+=start;obj.end+=end}
    ri=p.i;changed();atTime(a+start)
   }
  };return n
 }
 function layers(name,items,kind){
  let ends=[],rows=[];
  for(let e of [...items].sort((x,y)=>(x.start??x.a)-(y.start??y.a))){
   let start=e.start??e.a,end=e.end??e.b,k=ends.findIndex(v=>v<=start);if(k<0)k=ends.length;
   ends[k]=end;
   let begin=0,limit=parts.length;
   while(begin<limit){let mid=(begin+limit)>>1;if(parts[mid].b<=start)begin=mid+1;else limit=mid}
   for(let j=begin;j<parts.length&&parts[j].a<end;j++){
    let p=parts[j],a=Math.max(start,p.a),b=Math.min(end,p.b);if(b<=a)continue;
    let row=rows[k]??=lane(name,kind+'Lane');
    block(row,p,a,b,e.line||e.text||e.layout||(e.amount?(e.kind==='facezoom'?'Face ':'')+e.amount+'×':assets.get(e.asset)?.file.name||name),e,kind)
   }
  }
 }
 let fx=c.effects||[];
 if(c.caption)layers('Captions',P.sub,'cue');
 layers('Text',fx.filter(e=>e.kind==='text'),'words');
 if(P.camera){let web=lane('Webcam','');for(let p of parts)block(web,p,p.a,p.b,c.cam,null,'web')}
 layers('Camera',fx.filter(e=>e.kind==='camera'),'scene');
 layers('Zoom',fx.filter(e=>e.kind.includes('zoom')),'magnify');
 layers('B-roll',fx.filter(e=>e.kind==='roll'),'roll');
 let video=lane('Clip','videoLane');
 for(let p of parts){
  let b=block(video,p,p.a,p.b,(p.i?'✂  ':'')+Core.clock(p.b-p.a),null,'base');
  b.dataset.part=p.i;b.classList.toggle("active",p.i===ri);if(waveData){
   let can=el('canvas');can.width=Math.max(1,Math.min(4096,Math.round(px*(p.b-p.a))));can.height=32;b.append(can);
   let g=can.getContext('2d');g.fillStyle='#2367c0';
   for(let j=0;j<can.width;j++){
    let t=p.a+j*(p.b-p.a)/can.width-(c.audio==='camera'?c.offset:0),i=Math.floor(t*50),peak=0;
    for(let k=0;k<Math.ceil(50*(p.b-p.a)/can.width);k++)peak=Math.max(peak,waveData[i+k]||0);
    let h=Math.min(15,peak*65);g.fillRect(j,16-h,1,1+2*h)
   }
  }
 }
 let head=el('div');head.id='needle';film.append(head);updateBand();moveHead()
}
new ResizeObserver(()=>renderTracks()).observe(scroller);
scroller.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();magnify(e.deltaY>0?.8:1.25)}},{passive:false});
document.addEventListener('keydown',e=>{
 if(!P||$('desk').hidden||modal.open||busy||e.metaKey||e.ctrlKey||e.target.matches('input,textarea,select'))return;
 if(e.key.toLowerCase()==='c')$('addText').click();
 if(e.key.toLowerCase()==='f'&&P.camera)$('addScene').click()
})
let bounds=null,markNext=false,markedClip=null,rangeKey='';
const rangeBtn=btn('Range · R',()=>{markNext=true;bounds=null;updateBand();msg('Click the start and end on the timeline.')});
const resetBtn=btn('Clear',()=>{markNext=false;bounds=null;updateBand()});
bar.insertBefore(rangeBtn,minus);bar.insertBefore(resetBtn,minus);
function markEdge(which,t){
 let duration=Timeline.duration(clip().ranges);
 bounds??=[0,duration];bounds[which]=cap(t,0,duration);if(bounds[0]>bounds[1])bounds.reverse();updateBand()
}
function updateBand(){
 if(!P)return;
 const key=JSON.stringify(clip().ranges);
 if(markedClip!==clip()||key!==rangeKey){bounds=null;markNext=false;markedClip=clip();rangeKey=key}
 $('band')?.remove();resetBtn.hidden=!bounds&&!markNext;
 rangeBtn.textContent=markNext?'Pick range…':bounds?'Range '+Core.clock(bounds[1]-bounds[0]):'Range · R';
 $('exact').textContent=bounds?'Export range':'Export MP4';
 if(!bounds)return;
 let band=el('div');band.id='band';film.append(band);
 const drawBand=()=>{band.style.left=gutter+bounds[0]*px+'px';band.style.width=(bounds[1]-bounds[0])*px+'px'};
 drawBand();
 for(let i of [0,1]){
  let handle=el('i');band.append(handle);handle.style[i?'right':'left']='-4px';
  handle.onpointerdown=e=>{stop();handle.setPointerCapture(e.pointerId)};
  handle.onpointermove=e=>{if(!handle.hasPointerCapture(e.pointerId))return;
   bounds[i]=cap((e.clientX-film.getBoundingClientRect().left-gutter)/px,i?bounds[0]:0,i?Timeline.duration(clip().ranges):bounds[1]);drawBand()};
  handle.onpointerup=()=>updateBand()
 }
}
film.addEventListener('pointerdown',e=>{
 if(!markNext||e.target.closest('#band')||e.button)return;
 let t=(e.clientX-film.getBoundingClientRect().left-gutter)/px;if(t<0)return;
 e.stopPropagation();stop();scrubEdited(t);
 if(!bounds){bounds=[t,t];updateBand()}else{markNext=false;markEdge(1,t)}
},true);
document.addEventListener('keydown',e=>{
 if(!P||$('desk').hidden||modal.open||busy||e.metaKey||e.ctrlKey||e.target.matches('input,textarea,select'))return;
 let k=e.key.toLowerCase();if(k==='r')rangeBtn.click();if(k==='escape')resetBtn.click();
 if(k==='i'||k==='o'){markNext=false;markEdge(k==='i'?0:1,elapsed())}
});
function exportClip(){
 if(!bounds)return clip();
 let c=structuredClone(clip());c.ranges=Timeline.slice(c.ranges,...bounds);
 if(!c.ranges.length)return null;
 c.title+=' excerpt';c.titleLength=Math.max(0,(c.titleLength??3)-bounds[0]);return c
}
