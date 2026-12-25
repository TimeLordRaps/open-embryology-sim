"use strict";
const assert=require("node:assert/strict");
const {study,project,sequential,modes}=require("../src/observation_replay");
const rows=study();
assert.equal(rows.length,211);
assert.equal(new Set(rows.map(r=>[r.site,r.trial,r.cohort,r.planned].join("/"))).size,211);
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const embedded=JSON.parse(html.split("const cases=")[1].split(",by=id")[0]);
assert.equal(embedded.length,rows.length);
for(const [i,r] of rows.entries()){
 const {prior,updated,laterOnly,both,...record}=embedded[i];
 assert.deepEqual(record,r);
 assert.deepEqual(project(r,"same",42,0,[999,999,999]).values,prior);
 for(const m of modes){
   const offer=r.offers[m];
   for(const delay of [0,3,14]){
     for(const t of [83+delay,84+delay]){
       const early=!!offer?.accepted&&offer.day<=t;
       const late=t===84+delay;
       const poison=[999,999,999];
       const actual=sequential(r,m,t,0,delay,early?null:poison,late?null:poison);
       assert.deepEqual(actual,{ready:early,later:late,values:late?(early?both:laterOnly):(early?updated:prior)});
     }
   }
   for(const lag of [0,3,14]){
     const release=offer?.accepted?offer.day+lag:Infinity;
     const before=Math.min(120,release-1);
     assert.deepEqual(project(r,m,before,lag,[999,999,999]),{ready:false,values:prior});
     if(release<=120){
       assert.deepEqual(project(r,m,release,lag),{ready:true,values:updated});
       assert.notDeepEqual(prior,updated);
     }
   }
 }
}
for(const lag of [0,3,14])console.log(lag,modes.map(m=>rows.filter(r=>r.offers[m]?.accepted&&r.offers[m].day+lag<=120).length));
assert.throws(()=>project(rows[0],"same",121),RangeError);
console.log("211 linked records and release boundaries passed");
const {jointUpdate}=require("../src/joint_update");
for(const [i,c] of rows.entries()){
 const k=(c.cohort*13+c.planned*3+c.site+7*c.trial)%9-4;
 const scans=[[18,149,125,26],[24,217,196,43],[30,276,259,56]].map(([week,h,a,f])=>({week,sizes:[h+k,a+k,f+k/4]}));
 const input={anchor:scans[0],scans,now:30,step:6,noise:3,spread:3,persistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed:73};
 const comparison=jointUpdate(input).future[0].updated;
 for(let j=0;j<3;j++)for(const field of ["mean","low","high"])
   assert(Math.abs(comparison[j][field]-embedded[i].both[j][field])<1e-8);
}
assert.throws(()=>sequential(rows[0],"same",90,0,-1),RangeError);
console.log("Week 36 projections matched the joint filter for all three measurements");
const {widthTable,scanImpact}=require("../src/observation_replay");
const widths=widthTable();
const closeWidth=(a,b)=>assert(Math.abs(a-b)<1e-8);
let comparisons=0;
for(const record of embedded){
 for(const [mask,key] of ["prior","updated","laterOnly","both"].entries()){
   for(let metric=0;metric<3;metric++){
     const span=k=>record[k][metric].high-record[k][metric].low;
     const v=scanImpact(widths,metric,84,!!(mask&1),!!(mask&2));
     closeWidth(v.width,span(key));
     closeWidth(v.combined,span(key)-span("both"));
     if(mask&1)assert.equal(v.first,null);
     else closeWidth(v.first,span(key)-span(mask&2?"both":"updated"));
     if(mask&2)assert.equal(v.second,null);
     else closeWidth(v.second,span(key)-span(mask&1?"both":"laterOnly"));
     assert(v.combined>=0);
     comparisons++;
   }
 }
}
const early=scanImpact(widths,0,83,false,false);
assert.equal(early.second,null);
assert.equal(early.first,early.combined);
assert.throws(()=>scanImpact(widths,0,83,false,true),RangeError);
const concurrent=scanImpact(widths,0,84,false,false);
assert(concurrent.first+concurrent.second>concurrent.combined);
console.log(comparisons,"interval comparisons and due-date boundary passed");
const profiles=JSON.parse(html.split("const profiles=")[1].split(";")[0]);
assert.equal(Object.keys(profiles).length,9);
let checked=0;
for(const noise of [1,3,6])for(const biasShare of [0,.5,.9]){
 const quality={noise,biasShare},p=profiles[noise+"/"+biasShare];
 assert.equal(Object.keys(p.states).length,9);
 for(const [i,r] of rows.entries()){
   const index=(r.cohort*13+r.planned*3+r.site+7*r.trial)%9-4;
   const states=p.states[index];
   for(const [mask,key] of ["prior","updated","laterOnly","both"].entries()){
     const sample={...r,offers:{same:{day:60,accepted:!!(mask&1)}}};
     const expected=sequential(sample,"same",120,0,mask&2?0:null,null,null,quality).values;
     assert.deepEqual(states[key],expected);
     if(noise===3&&!biasShare)assert.deepEqual(expected,embedded[i][key]);
     for(const [j,v] of expected.entries()){
       closeWidth(v.high-v.low,p.widths[mask][j]);
       if(mask!==3){
         const base=profiles[noise+"/0"].states[index][key][j];
         for(const field of ["mean","high","low"])closeWidth(v[field],base[field]);
       }
       if(mask===0)closeWidth(v.mean,embedded[i].prior[j].mean);
       checked++;
     }
   }
 }
}
assert.throws(()=>widthTable({noise:0,biasShare:0}),RangeError);
assert.throws(()=>widthTable({noise:3,biasShare:1}),RangeError);
console.log(checked,"case, reliability, state and metric comparisons passed");
