"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const plan={id:19,cap:1,reserve:false};
const access={reachable:(c,d)=>c===1||d===7,attendance:()=>1};
function run(day,p,w){
 const live=Array.from({length:120},(_,i)=>i<6?[1]:[]);
 const entries=[day,6].map((planned,i)=>({planned,cohort:i+1,closed:null,arrival:null,status:"cancelled"}));
 return standby({live,entries},plan,0,1,2,.5,()=>0,p,access,w).log.map(x=>[x.day,x.cohort]);
}
assert.deepEqual(run(6,"tie",false),[[7,2],[8,1]]);
assert.deepEqual(run(5,"tie",false),[[7,1]]);
assert.deepEqual(run(5,"tie",true),[[7,1],[7,2]]);
assert.deepEqual(run(6,"oldest",false),[[7,1]]);
console.log("Tie ordering, older request protection and weekly slot passed");
const sites=require("../fixtures/allocation_balance.json");
const groups=new Map();
for(const r of sites){
 const k=JSON.stringify(r.key.slice(0,6));
 if(!groups.has(k))groups.set(k,[]);
 groups.get(k).push(r);
}
assert.equal(groups.size,504);
for(const policy of ["tie","extra","combined"]){
 let gain=0,loss=0,both=0,used=0;
 for(const rows of groups.values()){
   assert.equal(new Set(rows.map(r=>r.key[6])).size,4);
   const sums=[0,0,0,0];
   let worse=false;
   for(const r of rows){
     const v=r.counts[policy];
     assert(v[4]<=17*r.n);
     used+=v[4];
     sums.forEach((_,i)=>{
       const d=v[i]-r.counts.base[i];
       if(d<0)worse=true;
       sums[i]+=d;
     });
   }
   if(worse)loss++;
   else if(sums[0]>0&&sums[1]>0){
     gain++;
     if(sums.every(x=>x>0))both++;
   }
 }
 console.log(policy,{gain,loss,both,used});
}
