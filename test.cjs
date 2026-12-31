const C=require('./core.js'),a=require('node:assert/strict');
a.equal(C.cues('1\n00:00:02,000 --> 00:00:06,300\nHello')[0].b,6.3);
a.equal(C.cues('WEBVTT\n\n00:00.300 --> 00:02.000\nHow?')[0].a,.3);
a.deepEqual(C.split([[0,5]],3),[[0,3],[3,5]]);
a.throws(()=>C.plan([{title:'bad',type:'Short',ranges:[[0,3],[2,5]]}],10));
a.throws(()=>C.plan([{title:'bad',type:'Short',ranges:[[-1,3]]}],10));
a.throws(()=>C.plan([{title:'bad',type:'Short',ranges:[[0,123]]}],10));
for(let d of [1,4,44,120,180,600,3600,9000]){
 let plan=C.remix([[0,d]],[]);a.ok(C.plan(plan,d).length);a.ok(plan.every(x=>x.ranges[0][1]<=d))}
let p=C.item('Full','test',0,4);p.platforms='X, X, YouTube';a.equal(C.csv([p]).split('\r\n').length,1);p.approved=true;a.equal(C.csv([p]).split('\r\n').length,3);
console.log('Core tests passed');
