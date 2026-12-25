const assert=require("node:assert/strict");
const {demandTrials,fixedSupplyComparison}=require("../src/demand");
const {supplyReplay}=require("../src/supply_replay");
const {surgePlan}=require("../src/surge");
const {access}=require("../src/trajectory");
const sites=["Harbor","Valley","Ridge"];
const lanes={Harbor:2,Valley:1,Ridge:3};
const required=access("Harbor",24).map(s=>s.name);
const cases=Array.from({length:80},(_,i)=>({origin:sites[i%3],arrival:i%13,budget:i%11?40:0,deadline:24,required}));
const {selected}=surgePlan({cases,lanes,delay:0,outage:null},access);
const trials=demandTrials(selected,lanes,20,2);
for(const site of sites){
 const starts=selected.encounters.flatMap(c=>c.items.filter(j=>j.name==="Blood count"&&j.site===site).map(j=>j.start)).sort((a,b)=>a-b);
 assert.deepEqual(trials[0].starts[site],starts);
 trials[1].starts[site].forEach((t,i)=>assert(t>=0&&t<=starts[i]&&t>=starts[i]-6));
 for(const trial of trials){
   const times=trial.starts[site];
   times.forEach((t,i)=>{if(i>=lanes[site])assert(t>times[i-lanes[site]]);});
 }
}
for(const dispatch of [0,6,168])for(const depot of [0,10,60,1000]){
 const replay=supplyReplay(selected,lanes,{opening:4,dispatch,depot});
 const comparison=fixedSupplyComparison(trials,replay.ledger,depot,lanes);
 assert.equal(comparison.current[0].missed,replay.rows.filter(r=>r.start!==r.planned).length);
 assert(comparison.protected.every(r=>r.missed===0&&r.unfilled===0));
 assert.equal(comparison.proposed.reduce((n,p)=>n+p.ship,0)+comparison.depotRemaining,depot);
 for(const row of comparison.protected)assert.equal(row.unused+row.requests,comparison.openingTotal+depot-comparison.depotRemaining);
}
for(const value of [-1,501,NaN,0.1])assert.throws(()=>demandTrials(selected,lanes,value,0));
// Exhaustive enumeration, independent of the maxima formula. No plan changes between trials.
let checked=0;
for(let n=0;n<48;n++){
 const depot=n%5;
 const ledger=sites.map((site,i)=>({site,arrival:1+(i+n)%4,capacity:(i+n)%4,opening:0,ship:0}));
 const ts=[0,1,2].map(k=>({label:String(k),starts:Object.fromEntries(sites.map((site,i)=>[site,
   Array.from({length:(i+k+n)%4},(_,j)=>j+((n*k+i)%3))]))}));
 const result=fixedSupplyComparison(ts,ledger,depot,lanes);
 let best=Infinity;
 function visit(i,stock,left,feasible){
   if(i===sites.length){checked++;if(feasible)best=Math.min(best,stock);return;}
   const {site,arrival,capacity}=ledger[i];
   for(let open=0;open<=3;open++)for(let ship=0;ship<=Math.min(left,capacity);ship++){
     const ok=feasible&&ts.every(t=>{
       let available=open,sent=false;
       for(const hour of t.starts[site]){
         if(!sent&&hour>=arrival){available+=ship;sent=true;}
         if(--available<0)return false;
       }
       return true;
     });
     visit(i+1,stock+open,left-ship,ok);
   }
 }
 visit(0,0,depot,true);
 assert.equal(best,result.openingTotal);
 assert(result.protected.every(r=>!r.missed));
}
console.log(checked,"candidate plans checked across 48 networks, baseline queue and conservation passed");

// Both starts slip by one hour even though the shipment is present at hour one.
const cascade=fixedSupplyComparison([{label:"queue",starts:{Harbor:[0,1]}}],
 [{site:"Harbor",opening:0,ship:2,arrival:1,capacity:2}],2,{Harbor:1});
assert.equal(cascade.current[0].missed,2);
assert.equal(cascade.current[0].unfilled,0);
assert.equal(cascade.openingTotal,1);
const {burstRisk}=require("../src/demand");
const frozen=supplyReplay(selected,lanes,{opening:4,dispatch:6,depot:10});
for(const extra of [0,20]){
 const batch=demandTrials(selected,lanes,extra,2);
 const data=fixedSupplyComparison(batch,frozen.ledger,10,lanes);
 for(const chance of [0,5,20,63,100])for(const shared of [0,47,100]){
   const {scale,rows,sites:active}=burstRisk(batch,data,lanes,chance,shared);
   assert.deepEqual(active,sites.filter(site=>batch[0].starts[site].length>0));
   for(const [i,r] of rows.entries()){
     assert.equal(r.outcomes.reduce((n,x)=>n+x.mass,0),scale);
     for(const site of active)assert.equal(r.outcomes.filter(x=>x.sites.split(", ").includes(site))
       .reduce((n,x)=>n+x.mass,0),scale*chance/100);
     if(i%2)assert.equal(r.mean,rows[i-1].mean);
     if(r.stock==="Fixed split")assert.equal(r.any,0);
     const sum=pred=>r.outcomes.filter(pred).reduce((n,x)=>n+x.mass,0);
     assert(sum(x=>x.missed<r.p95)<scale*.95);
     assert(sum(x=>x.missed<=r.p95)>=scale*.95);
   }
 }
 assert.throws(()=>burstRisk(batch,data,lanes,5.5,0));
}
console.log("Joint surge probability mass, site marginals, means and quantiles passed");
