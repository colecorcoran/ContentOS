const assert=require('node:assert/strict');
global.Core=require('./core.js');
const t=require('./timeline.js'),r=[[2,6],[9,14]];
assert.equal(t.source(r,4).time,9);
assert.deepEqual(t.slice(r,3,6),[[5,6],[9,11]]);
assert.deepEqual(t.remove(r,[{a:3,b:5},{a:4,b:10}]),[[2,3],[10,14]]);
assert.equal(t.pauses(new Float32Array(50),-35,.5,.1).length,1);
assert.equal(t.speech([{a:1,b:2,line:'Um.'}])[0].reason,'Filler');
assert.match(t.srt(r,[{a:10,b:11,line:'Hello'}]),/00:00:05,000/);
let c=Core.item('Full','Test',0,400);
c.ranges=[[0,155],[200,400]];c.effects=[{kind:'camera',layout:'face',start:1,end:5}];
let list=t.remix(c,[]);
assert.ok(list.some(q=>q.type==='Medium')&&list.some(q=>q.type==='Short'));
assert.ok(list.every(q=>q.ranges.every(([a,b])=>b<=155||a>=200)));
assert.equal(t.stats(list[0],2).cam,'face');
list[0].effects.pop();assert.equal(c.effects.length,1);
console.log('Studio tests passed')
c.cam='pip';c.mainGain=.5;
let ai={type:'Short',title:'Example',ranges:[[0,10]],effects:[{kind:'zoom',amount:1.35,start:2,end:3}],copy:'Test'};
let draft=t.drafts(c,[ai],400,true)[0];
assert.equal(draft.cam,'stack');assert.equal(draft.effects.length,2);assert.equal(draft.mainGain,.5);assert.equal(draft.copy,'Test');
assert.throws(()=>t.drafts(c,[{...ai,effects:[{kind:'camera',layout:'face',start:0,end:3}]}],400,false));
assert.throws(()=>t.drafts(c,[{...ai,effects:[{kind:'zoom',amount:100,start:0,end:3}]}],400,true));
console.log('AI draft tests passed')
let many=Array.from({length:5000},(_,i)=>[i*2,i*2+1]),loc=t.locator(many);
for(let sec of [0,1,1.005,2345.25,2600,4999.8,5000])assert.deepEqual(loc(sec),t.source(many,sec));
console.log('5000-cut mapping passed')
const subtitles=Array.from({length:10000},(_,i)=>({a:i,b:i+1.25}));
for(let x of [0,.05,1,1.1,4,1200.8,9998,10001])assert.equal(t.cueAt(subtitles,x),subtitles.find(c=>c.a<=x&&c.b>x));
console.log('Caption index passed')
const long=Core.item('Full','Tutorial',0,905);
let thirty=t.remix(long,[{a:3,b:4,line:'And then'},{a:5,b:8,line:'How do you save 10 minutes?'}],30);
assert.equal(thirty.length,30);assert.equal(thirty[0].ranges[0][0],5);
assert.ok(thirty.every((v,i)=>v.type==='Short'&&(!i||v.ranges[0][0]>=thirty[i-1].ranges.at(-1)[1])));
console.log('30-short selection passed')
