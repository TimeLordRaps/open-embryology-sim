"use strict";
const assert=require("node:assert/strict");
const {visits,simulate}=require("./allocation_attendance");
const {designations,candidates}=require("./allocation_eligibility");
const {reserved}=require("./allocation_staggered");
const rules=["any","block","named","hold"];
function ledger(plan,lists,rule,assigned=designations(plan,lists),people=candidates(plan,lists,assigned)){
 if(!rules.includes(rule))throw RangeError("Invalid eligibility");
 const {live}=simulate(plan,d=>people.map(c=>+(c[d-1].length>0&&(rule==="any"||c[d-1][0][rule]))),true);
 const entries=[],due=new Map(),blocks=new Map();
 for(const [i,row] of assigned.entries())for(const [b,v] of row.entries()){
   if(!v)continue;
   const item={cohort:i+1,opens:b*plan.every+1,planned:v.planned,arrival:v.day,substitute:null,status:"open",closed:null};
   entries.push(item);
   due.set(v,item);
   blocks.set(i+"/"+b,item);
 }
 const close=(r,day,status)=>{
   assert.ok(r.status==="open"&&day>=r.opens&&r.arrival===day);
   r.status=status;r.closed=day;
 };
 for(let d=1;d<=120;d++){
   const booked=live[d-1],block=Math.floor((d-1)/plan.every);
   let spare=plan.cap-reserved(d,plan.reserve)-booked.length;
   assert.ok(spare>=0);
   for(const i of booked){
     const {visit,named}=people[i][d-1][0],r=due.get(visit);
     const current=blocks.get(i+"/"+block);
     if(!named&&current)current.substitute=d;
     if(named)close(r,d,"direct");
     else if(r&&r.opens<=d)close(r,d,"credited");
   }
   const pending=[];
   for(const c of people)for(const {visit} of c[d-1]){
     const r=due.get(visit);
     if(r&&r.opens<=d&&r.status==="open")pending.push(r);
   }
   pending.sort((a,b)=>a.planned-b.planned||a.cohort-b.cohort);
   for(const r of pending){
     if(!spare)break;
     close(r,d,d>=r.opens+plan.every?"later":"same");
     spare--;
   }
 }
 const summary={requests:entries.length,filled:live.reduce((s,x)=>s+x.length,0),direct:0,credited:0,same:0,later:0,cancelled:0,early:0,capacity:0,subOpen:0};
 for(const r of entries){
   if(r.status==="open"){
     r.status=r.arrival===null?"cancelled":r.arrival<r.opens?"early":"capacity";
     if(r.substitute!==null)summary.subOpen++;
   }
   summary[r.status]++;
 }
 return {summary,entries,live};
}
function build(observer=null){
 const out=[];
 for(const site of require("../fixtures/allocation_irregular.json")){
   const plans=site.rows.filter(r=>r.mode==="end"&&r.policy==="match"&&r.direction==="fall");
   for(const kind of Object.keys(site.counts))for(const rate of [0,20,40])for(const shock of (rate?["individual","shared","cancel"]:["individual"])){
     const cases=plans.filter(r=>r.kind===kind).map(plan=>({plan,trials:[]}));
     for(let trial=0;trial<(rate?12:1);trial++){
       const lists=visits(site.counts[kind],site.id,rate,trial,shock);
       for(const {plan,trials} of cases){
         const assigned=designations(plan,lists),people=candidates(plan,lists,assigned);
         trials.push(rules.map(k=>{
           const result=ledger(plan,lists,k,assigned,people);
           if(observer)observer(result,plan,k,trial,{kind,rate,shock});
           return result.summary;
         }));
       }
     }
     for(const {plan:{cap,reserve,every},trials} of cases)out.push({id:site.id,kind,rate,shock,cap,reserve,every,trials});
   }
 }
 return out;
}
module.exports={ledger,build,rules};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_repeat_ledger.json"),JSON.stringify(build()));
