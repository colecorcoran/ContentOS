'use strict';
let sectionKey='home',tab='Media',urls=[],refs=[],libMode='home';
const sections={record:'Record Screen',home:'Recordings & Editor',marketing:'Marketing',shorts:'Shorts',footy:'Extra Footage',references:'References',remix:'Remix',approval:'Remix Approval',schedule:'Scheduler',settings:'Settings'};
const symbols=['◉','▤','◈','▯','⊞','▧','⇄','☑','▦','⚙'];
for(const [i,[key,name]] of Object.entries(sections).entries()){
 const b=btn('',()=>route(key));b.dataset.key=key;b.append(el('span',symbols[i]),document.createTextNode(name));$('sidebar').append(b)
}
function active(key){
 document.body.classList.remove("showSidebar");sectionKey=key;for(const b of $('sidebar').children)b.classList.toggle('on',b.dataset.key===key);
 document.body.classList.toggle('editing',key==='desk');
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[]
}
function shellPage(id){
 active(id);$('extra').hidden=true;libMode='home';$('home').querySelector('h1').textContent=sections.home
}
function matchesProject(p){return libMode==='marketing'?p.marketing:libMode==='shorts'?p.edits.some(c=>c.type==='Short'):true}
function referenceText(){return refs.filter(r=>r.use&&r.note).map(r=>'Style direction: '+r.note+'\n').join('')}
async function getShelf(kind){return db?(await io('get','shelf-'+kind))||[]:[]}
async function shelf(kind,a){
 let data=await getShelf(kind);if(sectionKey!==kind)return;
 let ref=kind==='references',grid=el('div',null,'grid'),input=el('input');input.type='file';input.multiple=true;input.accept='image/*,video/*';
 async function add(files){
  try{
   let valid=[...files].filter(f=>/^(image|video)\//.test(f.type));
   if(!valid.length)return msg('Choose images or video.');
   data.push(...valid.map(file=>({file,note:'',use:false})));await io('put','shelf-'+kind,data);if(sectionKey===kind)route(kind)
  }catch{msg('Unable to store media. Check available browser space.')}
 }
 input.onchange=()=>add(input.files);
 let zone=el('div',null,'card row');zone.append(btn(ref?'Add references':'Add footage',()=>input.click(),'blue'),el('span',ref?'Drop media here. Selected notes go into AI edit plans.':'Drop media here. Open a project to insert B-roll.'));
 zone.ondragover=e=>e.preventDefault();zone.ondrop=e=>{e.preventDefault();add(e.dataTransfer.files)};
 if(!ref){let folder=el('input');folder.type='file';folder.webkitdirectory=true;folder.onchange=()=>add(folder.files);zone.append(btn('Add folder',()=>folder.click()))}
 a.append(zone,grid);if(ref)refs=data;
 for(let r of data){
  let card=el('div',null,'card stack'),media=el(r.file.type.startsWith('image')?'img':'video');media.controls=true;media.src=URL.createObjectURL(r.file);urls.push(media.src);card.append(media,el('b',r.file.name));
  if(ref){
   let n=el('textarea'),check=el('input'),l=el('label','Use in AI plan ');check.type='checkbox';check.checked=r.use;n.value=r.note;n.placeholder='Editing notes';l.append(check);
   n.onchange=check.onchange=()=>{r.note=n.value;r.use=check.checked;io('put','shelf-'+kind,data).catch(()=>msg('Notes could not be saved'))};card.append(n,l)
  }else card.append(btn('Insert at playhead',()=>useRoll(r.file)));
  card.append(btn('Remove',async()=>{if(confirm('Remove this library copy?')){await io('put','shelf-'+kind,data.filter(x=>x!==r));route(kind)}},'plain danger'));grid.append(card)
 }
}
async function useRoll(file){
 if(!P)return msg('Open a project first.');
 let t=v.currentTime;try{let id=await addAsset(file);page('desk');atTime(t);layerDialog('roll',{},id)}catch(e){msg(e.message)}
}
function route(key){
 if(key==='home')return page('home');
 stop();active(key);for(let id of ['desk','home','planner','extra'])$(id).hidden=true;
 if(['marketing','shorts'].includes(key)){libMode=key;$('home').hidden=false;$('home').querySelector('h1').textContent=sections[key];library();return}
 let a=$('extra');a.hidden=false;a.replaceChildren(el('h1',sections[key]));
 if(key==='record'){
  let box=el('div',null,'card hero');box.append(el('h2','Screen, microphone and camera'),el('p','Record the screen and webcam separately so you can change layouts later.'));
  let rec=$('restore').nextElementSibling;
  if(rec)box.append(btn('Record screen',()=>rec.click(),'blue'));else box.append(el('p','Screen capture is unavailable in this browser.'));
  box.append(btn('Import recording',()=>$('import').click()));a.append(box);return
 }
 if(['references','footy'].includes(key))return shelf(key,a).catch(e=>msg(e.message));
 if(key==='settings'){
  let box=el('div',null,'card stack');a.append(box);
  accountControls(box);box.append(btn('Check this computer',()=>deviceCheck(false)));
  for(let [id,name,options,def] of [['storageMode','New projects',['Save media','Edits only'],'Save media'],['fps','MP4 frame rate',['60','30'],'60'],['duration','Default layer duration in seconds',['2','4','6','10'],'4'],['density','Timeline height',['Compact','Regular','Large'],'Regular']]){
   let s=selectBox(box,name,Object.fromEntries(options.map(x=>[x,x])),pref(id,def));s.onchange=()=>{try{localStorage.setItem('smooth.'+id,s.value)}catch{msg('Preferences unavailable')}}
  }
  box.append(el('p','Edits only saves space and asks for your originals when reopening a project. Save media stores a browser copy for quick access. Keep original files and save an edit file for backup.'),btn('Quick start',()=>$('help').click()));return
 }
 if(!P){a.append(el('p','Open a recording to work on its clips.'),btn('Choose recording',()=>page('home'),'blue'),btn('Import video',()=>$('import').click()));return}
 let row=el('div',null,'row');row.append(el('b',P.name),btn('Change recording',()=>page('home')));a.append(row);
 if(key==='remix'){
  let s=selectBox(a,'Source edit',Object.fromEntries(P.edits.map((x,i)=>[i,x.title])),ci),box=el('div',null,'card stack');a.append(box);
  let quantity=selectBox(a,'Drafts',{0:'Automatic shorts and medium clips',5:'Up to 5 shorts',10:'Up to 10 shorts',20:'Up to 20 shorts',30:'Up to 30 shorts'},0);
  box.before(quantity.parentElement);quantity.onchange=options;
  function options(){
   let drafts=Timeline.remix(P.edits[+s.value],P.sub,+quantity.value);box.replaceChildren(el('h3',drafts.length+' drafts to review'),el('p',P.sub.length?'Starts use transcript cues. Check context before approving.':'Timed excerpts only. Add a transcript for speech-based suggestions.'));
   let checks=drafts.map(c=>{let l=el('label'),x=el('input');x.type='checkbox';x.checked=true;l.append(x,document.createTextNode(' '+c.type+' · '+c.title+' · '+Core.clock(Timeline.duration(c.ranges))));box.append(l);return x});
   box.append(btn('Create selected drafts',()=>{let list=drafts.filter((_,i)=>checks[i].checked);if(!list.length||P.edits.length+list.length>100)return msg('Select drafts within the 100 edit limit.');ci=+s.value;ri=0;append(list);route('approval')},'blue'),btn('AI edit plan',()=>{select(+s.value);$('ai').click()}))
  }s.onchange=options;options();return
 }
 if(key==='schedule'){
  $('planner').hidden=false;$('planner').querySelector('h1').hidden=true;plans();return
 }
 let board=el('div',null,'board');a.append(board);
 for(let title of ['To review','Needs work','Checked']){
  let column=el('div');column.append(el('h3',title));board.append(column);
  P.edits.forEach((c,i)=>{
   if((c.approved?'Checked':c.note?'Needs work':'To review')!==title)return;
   let card=el('div',null,'card stack'),n=el('textarea');n.value=c.note||'';n.placeholder='Revision notes';n.rows=2;
   card.append(el('small',c.type+' · '+Core.clock(Timeline.duration(c.ranges))),el('b',c.title),btn('Open edit',()=>select(i)),n);
   function update(ok){c.note=n.value.trim();c.approved=ok;persist();route(key)}
   n.oninput=()=>{c.note=n.value;c.approved=false;persist()};
   card.append(btn('Needs work',()=>{if(!n.value.trim())return n.focus();update(false)}),btn(title==='Checked'?'Reopen':'Approve',()=>update(title!=='Checked'),'blue'));column.append(card)
  })
 }
}
function pref(k,d){try{return localStorage.getItem('smooth.'+k)||d}catch{return d}}
function showPanel(){
 let panel=$('panel');panel.replaceChildren();let tabs=el('div',null,'tabs');
 for(let name of ['Media','Transcript','AI Chat'])tabs.append(btn(name,()=>{tab=name;showPanel()},tab===name?'on':''));panel.append(tabs);
 const link=(title,id)=>btn(title,()=>$(id).click());
 if(tab==='Media'){
  panel.append(el('small','SOURCE'),el('b',P.name),link(P.camera?'Replace webcam':'Add webcam','webcam'),el('small','EXTRA FOOTAGE'),link('Import B-roll','addRoll'),btn('Browse library',()=>route('footy')));
  for(let [id,r] of assets)panel.append(btn(r.file.name,()=>layerDialog('roll',{},id)))
 }else if(tab==='Transcript'){
  panel.append(btn(RouterAI.connected()?'Transcribe speech':'Connect OpenRouter to transcribe',transcribeDialog,'blue'),link('Load SRT or VTT','sub'),link('Edit transcript','dialogText'),link('Auto cut','autoCut'));
  for(let q of P.sub)panel.append(btn(Core.clock(q.a)+'  '+q.line,()=>{stop();atTime(q.a)},'cue'))
 }else{
  accountControls(panel);panel.append(el('small','OTHER OPTIONS'),link('Local assistant','assistant'),link('AI edit plan','ai'),btn('Style references',()=>route('references')),btn('Post copy',()=>postCopy(clip())))
 }
}
$('editor').onclick=()=>{if(!P)return page('home');let t=v.currentTime;page('desk');atTime(t)};
$('review').textContent='Approval';
$('projects').textContent='Library';
$('approve').onclick=()=>{clip().approved=!clip().approved;persist();route('approval')};
page('home');
const toggleSections=btn('☰ Sections',()=>{
 const open=document.body.classList.toggle('showSidebar');
 toggleSections.setAttribute('aria-expanded',String(open))
});
toggleSections.id='toggleSections';document.querySelector('header').prepend(toggleSections);
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('showSidebar')});
function destinations(c){return c.type==='Short'?['YouTube Shorts','Instagram Reels','TikTok','Instagram Trial Reels']:['YouTube '+(c.type==='Full'?'Main':'Second'),'X']}
function fillSchedule(){
 let edits=P.edits.filter(c=>c.approved&&!c.date);
 if(!edits.length)return msg('Approve an unscheduled edit first.');
 let root=dialog('Plan approved edits','Assign times to '+edits.length+' unscheduled edits. Existing times stay unchanged. Nothing publishes automatically.');
 let date=el('input');date.type='datetime-local';
 const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 date.value=local(new Date(Date.now()+3600000));root.append(el('label','First post'),date);
 let gap=number(root,'Minutes between edits',60,1,10080,1);
 let all=el('input'),label=el('label','Use suggested platforms where empty ');all.type='checkbox';label.append(all);root.append(label);
 root.append(btn('Set times',()=>{
  if(!date.value||!gap.value||!gap.checkValidity())return msg('Set a date and valid interval.');
  edits.forEach((c,i)=>{c.date=local(new Date(new Date(date.value).getTime()+i*60000*Number(gap.value)));if(!c.platforms&&all.checked)c.platforms=destinations(c).join(', ')});
  persist();modal.close();plans()
 },'blue'))
}
$('csv').before(btn('Set posting times',fillSchedule));
