"use strict";
const {createHash}=require("node:crypto");
const {reserved}=require("./allocation_staggered");
const {match}=require("./allocation_irregular");

function visits(counts,id,rate,trial,shock='individual'){
 if(!['individual','shared','cancel'].includes(shock))throw RangeError('Unknown shock');
 if(![0,20,40].includes(rate))throw RangeError("Invalid disruption");
 return counts.map((row,i)=>{
   const events=[];
   row.forEach((n,d)=>{
     for(let j=0;j<n;j++){
       const h=createHash("sha256").update([id,shock==='shared'?'site':i,trial,d,j].join("/")).digest();
       events.push({d,j,rank:h.readUInt32LE(),to:(d+1+h.readUInt32LE(4)%119)%120});
     }
   });
   events.sort((a,b)=>a.rank-b.rank);
   return events.map(({d,j,to},k)=>({cohort:i,planned:d+1,index:j,
     day:k<rate*120/100?(shock==="cancel"?null:to+1):d+1}));
 });
}
function attendance(...args){
 return visits(...args).map(list=>{
   const counts=Array(120).fill(0);
   for(const v of list)if(v.day!==null)counts[v.day-1]++;
   return counts;
 });
}
function simulate(plan,readDay,early=false){
 const {days,cap,reserve,every}=plan;
 const fixed=[],live=[],limit=[];
 for(let start=0;start<120;start+=every){
   const booked=days.map(ds=>ds.find(d=>d>start&&d<=start+every)??0);
   const served=new Set(),options=days.map(()=>[]),capacity=[];
   for(let d=start+1;d<=start+every;d++){
     const today=readDay(d);
     if(today.length!==12||!today.every(x=>Number.isInteger(x)&&x>=0))throw RangeError("Invalid attendance");
     const room=cap-reserved(d,reserve);
     capacity.push(room);
     const present=[];
     today.forEach((n,i)=>{if(n){present.push(i);options[i].push(d-start-1);}});
     const keep=present.filter(i=>booked[i]===d);
     if(keep.length>room)throw Error("Overbooked");
     const done=keep.filter(i=>!served.has(i));
     const extra=present.filter(i=>!served.has(i)&&booked[i]!==d&&(early||booked[i]<d));
     const rank=i=>!booked[i]?1:booked[i]<d?0:2;
     extra.sort((a,b)=>rank(a)-rank(b)||(a+d)%12-(b+d)%12);
     done.push(...extra.slice(0,room-done.length));
     done.forEach(i=>served.add(i));
     fixed.push(keep);live.push(done);
   }
   // Only the retrospective upper bound sees the completed block.
   limit.push(...match(options,capacity,true));
 }
 return {fixed,live,limit};
}
function build(){
 const rows=[];
 for(const site of require("../fixtures/allocation_irregular.json")){
   const plans=site.rows.filter(r=>r.mode==="end"&&r.policy==="match"&&r.direction==="fall");
   for(const kind of Object.keys(site.counts))for(const rate of [0,20,40])for(const shock of (rate?['individual','shared','cancel']:['individual'])){
     const cases=plans.filter(r=>r.kind===kind).map(plan=>({plan,trials:[]}));
     for(let trial=0;trial<(rate?12:1);trial++){
       const actual=attendance(site.counts[kind],site.id,rate,trial,shock);
       const read=d=>actual.map(c=>c[d-1]);
       for(const {plan,trials} of cases){
         const {fixed,live,limit}=simulate(plan,read);
         const early=simulate(plan,read,true).live;
         trials.push([fixed,live,early,limit].map(a=>a.flat().length));
       }
     }
     for(const {plan:{cap,reserve,every,days},trials} of cases)
       rows.push({id:site.id,kind,rate,shock,cap,reserve,every,planned:days.flat().length,trials});
   }
 }
 return rows;
}
module.exports={visits,attendance,simulate,build};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_attendance.json"),JSON.stringify(build()));
