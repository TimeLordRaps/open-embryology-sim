const assert=require("node:assert/strict");
const {supplyReplay}=require("../src/supply_replay");
const sites=["Harbor","Valley","Ridge"];
const lanes={Harbor:1,Valley:1,Ridge:1};
const keyed=f=>Object.fromEntries(sites.map((s,i)=>[s,f(i)]));
let trials=0;
for(let n=0;n<120;n++){
 const encounters=[];
 const routes=keyed(i=>({capacity:(n+3*i)%5,delay:Math.floor(n/(i+2))%4}));
 const dispatch=n%3,depot=Math.floor(n/3)%9;
 const counts=[n%5,(n*3+2)%5,Math.floor(n/5)%5];
 sites.forEach((site,i)=>{
   for(let j=0;j<counts[i];j++){
     const start=j*3+i;
     encounters.push({caseNumber:encounters.length+1,complete:start+2,due:start+2,
       items:[{name:"Blood count",site,start,eligible:start,hours:2}]});
   }
 });
 const run=opening=>supplyReplay({encounters},lanes,{opening,routes,depot,dispatch});
 const proposal=run(0);
 let best=Infinity,equal=Infinity;
 for(let a=0;a<=4;a++)for(let b=0;b<=4;b++)for(let c=0;c<=4;c++){
   const opening={Harbor:a,Valley:b,Ridge:c};
   const result=run(opening);
   // Independent physical check at each planned start, no use of replay ledger.
   let demand=0,works=true;
   sites.forEach((site,i)=>{
     let local=opening[site],capacity=routes[site].capacity;
     for(const job of encounters.map(c=>c.items[0]).filter(j=>j.site===site)){
       if(local){local--;continue;}
       if(dispatch+[1,4,3][i]+routes[site].delay>job.start||capacity===0)works=false;
       else {capacity--;demand++;}
     }
   });
   works=works&&demand<=depot;
   assert.equal(result.rows.every(r=>r.start===r.planned),works);
   assert.equal(result.remaining+result.ledger.reduce((n,s)=>n+s.ship,0),depot);
   for(const s of result.ledger)assert(s.ship<=routes[s.site].capacity);
   if(works){best=Math.min(best,a+b+c);if(a===b&&b===c)equal=Math.min(equal,a);}
   trials++;
 }
 assert.equal(proposal.minimumTotal,best);
 assert.equal(proposal.minimumOpening,equal);
 assert.equal(run(proposal.allocation).onTime,encounters.length);
}
const invalid={opening:0,depot:1,dispatch:0};
for(const routes of [null,{},keyed(()=>({capacity:-1,delay:0})),keyed(()=>({capacity:1,delay:169}))])
 assert.throws(()=>supplyReplay({encounters:[]},lanes,{...invalid,routes}));
for(const opening of [{},null,[],keyed(()=>0.2)])
 assert.throws(()=>supplyReplay({encounters:[]},lanes,{...invalid,opening}));
console.log(trials,"stock splits checked across 120 synthetic networks");
