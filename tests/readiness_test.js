"use strict";
const assert=require("node:assert/strict");
const readiness=require("../src/readiness");
const config={intake:10,weeks:8,offset:20,advance:2,moved:5,stock:15,capacity:15,life:4,reserve:10,lead:20,outage:23};
const example=readiness(config);
for(const p of [example.base,example.buffered]){
 const {rows,...totals}=p;
 console.log(totals);
}
assert.equal(example.base.short,15);
assert.equal(example.base.rows[25].demand,15);
assert.equal(example.base.rows[27].demand,5);
assert.equal(example.buffered.rows[23].received,0);
for(const changes of [{moved:11},{advance:21},{stock:1.1},{outage:-2},{capacity:null},{life:0},{reserve:90001},{weeks:53}])
 assert.throws(()=>readiness({...config,...changes}),RangeError);
assert.deepEqual(readiness({...config,reserve:0}).buffered,example.base);
// Independent single-pack inventory with explicit expiry stamps.
let count=0;
for(const dip of [0,5,10])for(const intake of [1,4,9])for(const weeks of [1,5])for(const groups of (weeks===1?[1]:[1,3,5]))for(const closureWeeks of [1,3,104])for(const life of [1,2,5])
 for(const advance of [0,1,3])for(const outage of [-1,0,3,5])for(const capacity of [0,3,10])for(const lead of [0,1,3,5]){
 const input={dip,dipStart:2,dipWeeks:2,intake,weeks,groups,closureWeeks,life,lead,advance,outage,capacity,stock:7,reserve:5,offset:3,moved:Math.ceil(intake/2)};
 const result=readiness(input);
 const due=Array.from({length:weeks},(_,i)=>Array.from({length:intake},(_,j)=>3+i-(i>=weeks-groups&&j<input.moved?advance:0))).flat();
 for(const p of [result.base,result.buffered,result.adaptive]){
   let packs=[];
   for(const row of p.rows){
     const w=row.week;
     assert.equal(row.opening,packs.length);
     packs=packs.filter(x=>x>w);
     assert.equal(row.expired,row.opening-packs.length);
     const signal=p===result.adaptive?p.rows.slice(Math.max(0,w-2),w).reverse().find(x=>x.closed||x.demand>x.scheduled):null;
     assert.equal(row.signalWeek,signal?.week??null);
     assert.equal(row.extra,signal?5:0);
     const order=Math.max(0,(w>=3?intake:0)+(w+lead>=3?p.buffer:0)+(signal?5:0)-packs.length);
     assert.equal(row.request,order);
     const blocked=outage>=0&&Array.from({length:closureWeeks},(_,i)=>outage+i).includes(w);
     assert.equal(row.closed,blocked);
     const fresh=[2,3].includes(w)?Math.max(0,7-dip):7;
     assert.equal(row.available,fresh);
     const arrived=blocked?0:Math.min(order,capacity,fresh);
     assert.equal(row.received,arrived);
     for(let n=0;n<arrived;n++)packs.push(w+life);
     const demand=due.filter(t=>t===w).length;
     assert.equal(row.demand,demand);
     assert.equal(row.used,packs.splice(0,demand).length);
     assert.equal(row.short,demand-row.used);
     assert.equal(row.remaining,packs.length);
   }
   assert.equal(p.received,p.expired+p.remaining+due.length-p.short);
   assert.equal(p.rows.reduce((n,r)=>n+r.demand,0),intake*weeks);
 }
 count++;
}
console.log(count,"paired scenarios passed");

const later=readiness({...config,lead:1});
assert.deepEqual(later.base,example.base);
assert.equal(later.buffered.expired,0);
assert.equal(later.buffered.short,0);
console.log("One week lead",later.buffered.received,later.buffered.remaining);

const {supplyRisk}=readiness;
const chances={early:30,normalClosure:10,earlyClosure:40};
const risk=supplyRisk(config,chances);
assert.deepEqual(risk.cases.map(c=>c.weight),[6300,700,1800,1200]);
assert.equal(risk.base.expectedShort,3.4);
assert.equal(risk.less,.37);
assert.equal(risk.buffered.expectedExpired,50);
assert.equal(risk.buffered.chanceShort,0);
assert.deepEqual(risk.cases.at(-1).run,example);
assert.equal(supplyRisk({...config,outage:30,moved:0},chances).cases.length,1);
assert.equal(supplyRisk({...config,advance:0},chances).base.chanceShort,.1);
assert.equal(supplyRisk({...config,outage:-1},chances).base.chanceShort,.3);
assert.equal(supplyRisk({...config,reserve:0},chances).equal,1);
for(const bad of [{early:101},{early:null},{normalClosure:NaN},{earlyClosure:2.5},{early:-1}])
 assert.throws(()=>supplyRisk(config,{...chances,...bad}),RangeError);
assert.throws(()=>supplyRisk({...config,moved:11},{...chances,early:0}),RangeError);
for(const chance of [0,4,5,6,100]){
 const r=supplyRisk(config,{early:0,normalClosure:chance,earlyClosure:100});
 assert.equal(r.base.percentile95,chance<=5?0:10);
 assert.equal(r.base.worst,chance===0?0:10);
}
// Enumerate two independent integer draws rather than multiplying weights.
let checks=0;
for(const early of [0,1,30,95,100])for(const normalClosure of [0,5,71,100])for(const earlyClosure of [0,13,40,100]){
 const a=supplyRisk(config,{early,normalClosure,earlyClosure});
 const shortages=[];
 for(let i=0;i<100;i++)for(let j=0;j<100;j++){
   const shifted=i<early;
   const closed=j<(shifted?earlyClosure:normalClosure);
   shortages.push((shifted?5:0)+(closed?10:0));
 }
 shortages.sort((x,y)=>x-y);
 assert.equal(a.base.expectedShort,shortages.reduce((sum,x)=>sum+x,0)/10000);
 assert.equal(a.base.percentile95,shortages[9499]);
 assert.equal(a.base.worst,shortages.at(-1));
 assert.equal(a.less,shortages.filter(x=>x>0).length/10000);
 assert.equal(a.cases.reduce((n,c)=>n+c.weight,0),10000);
 assert.ok(a.cases.every(c=>c.weight>0));
 checks++;
}
console.log("Conditional risk checks passed",checks);
const {strategySweep}=readiness;
for(const change of [{},{reserve:6,offset:4,groups:5,closureWeeks:3,outage:6},{reserve:0},{reserve:4,lead:50,life:1,offset:2,outage:0},
 {reserve:6,stock:0},{weeks:1,offset:4,advance:4,outage:4,capacity:3,reserve:7}]){
 const input={...config,...change};
 const s=strategySweep(input,chances);
 assert.equal(s.sampled,false);
 assert.equal(s.candidates.length,1+input.reserve*(input.offset+1));
 const keys=["chanceShort","expectedShort","expectedExpired","expectedReceived","percentile95","worst"];
 const direct=[];
 for(let reserve=0;reserve<=input.reserve;reserve++)for(let lead=0;lead<=(reserve?input.offset:0);lead++){
   direct.push({reserve,lead,...supplyRisk({...input,reserve,lead},chances).buffered});
 }
 assert.deepEqual(s.candidates,direct);
 const signature=r=>keys.map(k=>r[k]).join(",");
 const best=direct.filter(r=>!direct.some(a=>signature(a)!==signature(r)&&keys.every(k=>a[k]<=r[k])));
 assert.deepEqual(s.frontier.map(signature).sort(),[...new Set(best.map(signature))].sort());
 assert.equal(s.dominated,!best.some(r=>signature(r)===signature(s.current)));
 for(const {count,...r} of s.frontier){
   const ties=best.filter(x=>signature(x)===signature(r));
   assert.equal(count,ties.length);
   assert.deepEqual(r,ties[0]);
 }
}
const sweep=strategySweep(config,chances);
assert.equal(sweep.dominated,true);
assert.deepEqual(sweep.frontier[0],{reserve:10,lead:0,chanceShort:0,expectedShort:0,expectedExpired:0,expectedReceived:91.5,percentile95:0,worst:0,count:4});
assert.throws(()=>strategySweep({...config,reserve:-1},chances),RangeError);
const wide=strategySweep({...config,reserve:90000,weeks:52,offset:52,outage:55},chances);
assert.ok(wide.sampled && [0,5,10,15,90000].every(q=>wide.quantities.includes(q)));
for(const {reserve,lead,...result} of wide.candidates.filter((_,i)=>i%101===0)){
 assert.deepEqual(result,supplyRisk({...wide.input,reserve,lead},chances).buffered);
}
console.log("Reserve strategy checks passed",wide.candidates.length);

assert.deepEqual(readiness({...config,groups:1,closureWeeks:1}),example);
for(const bad of [{groups:9},{groups:0},{groups:1.2},{closureWeeks:0},{closureWeeks:105},{closureWeeks:null}])
 assert.throws(()=>strategySweep({...config,...bad},chances),RangeError);
const sustained={...config,groups:4,closureWeeks:3};
const multi=supplyRisk(sustained,chances);
assert.deepEqual(multi.cases.map(c=>c.weight),[6300,700,1800,1200]);
assert.deepEqual(multi.cases.map(c=>c.run.base.rows.filter(r=>r.closed).length),[0,3,0,3]);
const wave=multi.cases.at(-1).run.buffered.rows.slice(20);
assert.deepEqual(wave.map(r=>r.demand),[10,10,15,15,10,10,5,5]);
assert.deepEqual(wave.map(r=>r.advancedIn),[0,0,5,5,5,5,0,0]);
assert.deepEqual(wave.map(r=>r.advancedOut),[0,0,0,0,5,5,5,5]);
assert.equal(wave[6].received,15);
assert.ok(readiness({...sustained,advance:0}).base.rows.every(r=>!r.advancedIn&&!r.advancedOut));
console.log("Sustained scenario",multi.base,multi.buffered);
assert.deepEqual(multi.cases.map(c=>c.run.buffered.short),[0,20,0,30]);
const larger=supplyRisk({...sustained,reserve:40,lead:2},chances);
assert.deepEqual(larger.cases.map(c=>c.run.buffered.short),[0,0,0,0]);
assert.equal(larger.buffered.expectedExpired,8.8);
assert.equal(larger.buffered.expectedReceived,125.2);

const responsive={...sustained,stock:25,capacity:25,reserve:5,lead:0,outage:25,closureWeeks:2};
const response=supplyRisk(responsive,chances);
assert.deepEqual(response.adaptiveVsFixed,{less:.12,equal:.88,more:0});
assert.equal(response.buffered.expectedShort,2.25);
assert.equal(response.adaptive.expectedShort,1.65);
assert.equal(response.adaptive.expectedReceived,85.8);
assert.equal(response.adaptive.chanceShort,.19);
assert.equal(supplyRisk({...responsive,capacity:15},chances).adaptiveVsFixed.equal,1);
const orders=(input,n)=>readiness(input).adaptive.rows.slice(0,n).map(r=>[r.reserveTarget,r.request,r.signalWeek]);
assert.deepEqual(orders(responsive,23),orders({...responsive,moved:0,outage:-1},23));
assert.deepEqual(orders(responsive,26),orders({...responsive,outage:-1},26));
assert.deepEqual(orders(responsive,26),orders({...responsive,closureWeeks:1},26));
const trace=readiness(responsive).adaptive.rows;
assert.deepEqual(trace.slice(22).map(r=>r.signalWeek),[null,22,23,23,25,26]);
const prior=readiness({...config,outage:0,lead:0,hold:1}).adaptive;
assert.equal(prior.firstReserveWeek,1);
assert.deepEqual(prior.rows.slice(0,3).map(r=>r.extra),[0,5,0]);
const cap=readiness({...config,reserve:89999,boost:90000,outage:0}).adaptive;
assert.equal(cap.rows[1].extra,1);
const off=readiness({...responsive,boost:0});
assert.deepEqual(off.adaptive.rows.map(r=>r.request),off.buffered.rows.map(r=>r.request));
for(const bad of [{hold:0},{hold:105},{boost:null},{boost:-1},{boost:90001},{boost:1.5}])
 assert.throws(()=>readiness({...config,...bad}),RangeError);
console.log("Adaptive ordering and identical history checks passed");
const {responseSweep}=readiness;
for(const changes of [{},{boost:0,hold:104},{boost:7,hold:5,life:1},{boost:3,hold:6,capacity:0},{boost:6,hold:3,groups:1,outage:-1,moved:0}]){
 const settings={...responsive,boost:5,hold:2,...changes};
 const grid=responseSweep(settings,chances);
 assert.equal(grid.candidates.length,1+settings.boost*settings.hold);
 const direct=[];
 for(let boost=0;boost<=settings.boost;boost++)for(let hold=1;hold<=(boost?settings.hold:1);hold++){
   const replay=supplyRisk({...settings,boost,hold},chances);
   const noChange=replay.cases.filter(({run:r})=>r.adaptive.short===r.buffered.short&&r.adaptive.received>r.buffered.received);
   direct.push({boost,hold,...replay.adaptive,
     chanceExtraSameShort:noChange.reduce((n,c)=>n+c.weight,0)/10000,
     meanExtraSameShort:noChange.reduce((n,c)=>n+c.weight*(c.run.adaptive.received-c.run.buffered.received),0)/10000});
 }
 assert.deepEqual(grid.candidates,direct);
 assert.equal(grid.metrics.length,8);
 const key=r=>JSON.stringify(grid.metrics.map(k=>r[k]));
 const best=direct.filter(r=>!direct.some(a=>key(a)!==key(r)&&grid.metrics.every(k=>a[k]<=r[k])));
 assert.deepEqual(grid.frontier.map(key).sort(),[...new Set(best.map(key))].sort());
 assert.equal(grid.dominated,!best.some(r=>key(r)===key(grid.current)));
 assert.equal(grid.frontier.reduce((n,r)=>n+r.count,0),best.length);
}
const options=responseSweep(responsive,chances);
assert.equal(options.current.chanceExtraSameShort,.07);
assert.equal(options.current.meanExtraSameShort,.35);
assert.equal(options.frontier.length,6);
assert.throws(()=>responseSweep({...responsive,hold:0},chances),RangeError);
const broad=responseSweep({...responsive,boost:90000,hold:104,offset:52,weeks:52,intake:9973,moved:6211,outage:98},chances);
assert.ok(broad.sampled);
assert.equal(broad.current.boost,90000);
assert.equal(broad.current.hold,104);
console.log("Adaptive sweep passed",broad.candidates.length,"wide candidates");
const extended=responseSweep({...responsive,hold:6},chances);
assert.equal(extended.dominated,true);
assert.deepEqual(extended.candidates.filter(r=>r.boost===5).map(r=>[r.expectedShort,r.expectedReceived,r.chanceExtraSameShort,r.meanExtraSameShort]),
 [1,2,3,4,5,6].map(w=>w<=3?[1.65,85.8,.07,.35]:[1.65,86.7,.25,1.25]));
const {responseStress}=readiness;
const stress=responseStress(responsive,chances);
assert.equal(stress.rows.length,88);
assert.equal(stress.ranges.saved.low.cap,15);
assert.equal(stress.ranges.saved.low.saved,0);
assert.equal(stress.ranges.saved.high.saved,1);
assert.equal(stress.ranges.received.high.received,2.6);
assert.equal(responseStress(responsive,chances,10,0).ranges.saved.low.saved,.3);
const directChanges=(input,cap,probs)=>{
 const r=supplyRisk({...input,stock:cap},probs);
 const round=x=>Math.round(x*10000)/10000||0;
 return {saved:round(r.buffered.expectedShort-r.adaptive.expectedShort),
   received:round(r.adaptive.expectedReceived-r.buffered.expectedReceived),
   expired:round(r.adaptive.expectedExpired-r.buffered.expectedExpired)};
};
for(const {cap,early,normalClosure,earlyClosure,...delta} of stress.rows)
 assert.deepEqual(delta,directChanges(responsive,cap,{early,normalClosure,earlyClosure}));
let checked=0;
for(const change of [{},{capacity:17,life:1},{stock:3,moved:0},{outage:-1},{advance:0,hold:4}]){
 const input={...responsive,...change};
 const r=responseStress(input,{early:1,normalClosure:99,earlyClosure:50},2,3);
 const full=[];
 for(let cap=Math.min(input.stock,input.capacity);cap>=Math.max(0,Math.min(input.stock,input.capacity)-3);cap--)
 for(let early=0;early<=3;early++)for(let normalClosure=97;normalClosure<=100;normalClosure++)for(let earlyClosure=48;earlyClosure<=52;earlyClosure++)
   full.push(directChanges(input,cap,{early,normalClosure,earlyClosure}));
 checked+=full.length;
 for(const k of ["saved","received","expired"]){
   assert.equal(r.ranges[k].low[k],Math.min(...full.map(x=>x[k])));
   assert.equal(r.ranges[k].high[k],Math.max(...full.map(x=>x[k])));
 }
}
assert.equal(responseStress(responsive,{early:0,normalClosure:0,earlyClosure:0},100,0).ranges.saved.high.saved,5);
assert.equal(responseStress({...responsive,stock:0},chances,0,100).rows.length,1);
for(const args of [[-1,0],[101,0],[0,101],[0,.5],[null,0]])assert.throws(()=>responseStress(responsive,chances,...args),RangeError);
console.log("Stress bounds matched",checked,"direct grid replays and all 88 example endpoints");

const {durationRisk}=readiness;
const dipCase={...responsive,dipStart:23,dipWeeks:2,dip:15};
const duration=durationRisk(dipCase,chances,50);
assert.equal(duration.noClosure,.81);
assert.deepEqual(duration.rows.map(r=>r.probability),[.095,.0475,.0475]);
assert.equal(duration.adaptive.expectedShort,4.025);
assert.deepEqual(readiness(dipCase).adaptive.rows.slice(22,27).map(r=>r.available),[25,10,10,25,25]);
assert.deepEqual(orders(dipCase,24),orders(responsive,24));
for(const bad of [{dip:-1},{dipWeeks:0},{dipStart:104}])assert.throws(()=>readiness({...config,...bad}),RangeError);
for(const v of [101,-1,null,.25])assert.throws(()=>durationRisk(config,chances,v),RangeError);
for(const q of [0,1,25,50,99,100])for(const outage of [-1,25,27,28]){
 const input={...dipCase,outage};
 const d=durationRisk(input,chances,q);
 assert.ok(Math.abs(d.rows.reduce((a,r)=>a+r.probability,d.noClosure)-1)<1e-12);
 // Mix complete fixed-duration replays using all two-step continuation outcomes.
 const lengths=[1,2,3];
 const weights=[(100-q)*100,q*(100-q),q*q];
 const runs=lengths.map(closureWeeks=>supplyRisk({...input,closureWeeks},chances));
 for(const policy of ["buffered","adaptive"])for(const k of Object.keys(d[policy])){
   const ref=runs.reduce((n,r,i)=>n+weights[i]*r[policy][k],0)/10000;
   assert.ok(Math.abs(d[policy][k]-ref)<1e-10);
 }
}
for(const sweep of [strategySweep,responseSweep]){
 const grid=sweep(dipCase,chances);
 for(const row of grid.candidates){
   const settings=sweep===strategySweep?{reserve:row.reserve,lead:row.lead}:{boost:row.boost,hold:row.hold};
   const result=supplyRisk({...dipCase,...settings},chances)[sweep===strategySweep?"buffered":"adaptive"];
   for(const k of Object.keys(result))assert.equal(row[k],result[k]);
 }
}
console.log("Temporary supply and reopening checks passed");
const {pairedSupply}=readiness;
const settingsPair={secondStock:15,start:15,persist:60,shared:75};
const hospitals=pairedSupply(config,settingsPair);
const nearPair=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,[a,b].join(" vs "));
for(const k of ["meanShort","firstShort","secondShort"])nearPair(hospitals.independent[k],hospitals.selected[k]);
for(const result of [hospitals.independent,hospitals.selected]){
 nearPair(result.mass,1);
 assert.equal(result.paths,65536);
}
const synced=pairedSupply(config,{...settingsPair,shared:100}).selected;
nearPair(synced.together,synced.firstShort);
nearPair(synced.either,synced.firstShort);
assert.equal(synced.paths,256);
const separate=pairedSupply(config,{...settingsPair,shared:0});
assert.deepEqual(separate.independent,separate.selected);
const single=pairedSupply(config,{...settingsPair,start:0,secondStock:0});
assert.equal(single.selected.paths,1);
assert.equal(single.selected.meanShort,example.adaptive.short+config.intake*config.weeks);
for(const bad of [{shared:101},{persist:null},{start:-1},{secondStock:1.5}])
 assert.throws(()=>pairedSupply(config,{...settingsPair,...bad}),RangeError);
// Independent enumeration of a fair sharing coin and two four-sided draws per week.
// With no reserve and one pack per week, shortages equal failed supply weeks.
const tiny={...config,intake:1,stock:1,weeks:3,offset:1,outage:-1,moved:0,advance:0,reserve:0,boost:0};
const exactPair=pairedSupply(tiny,{secondStock:1,start:25,persist:75,shared:50});
for(const mode of ["independent","selected"]){
 let together=0,either=0,short=0;
 for(let draw=0;draw<32768;draw++){
   let x=false,y=false,lost=0,same=false;
   for(let w=0;w<3;w++){
     const d=draw>>(5*w);
     const a=d&3,b=mode==="selected"&&(d&16)?a:(d>>2)&3;
     x=a<(x?3:1);
     y=b<(y?3:1);
     same ||= x&&y;
     lost+=Number(x)+Number(y);
   }
   together+=Number(same);
   either+=Number(lost>0);
   short+=lost;
 }
 nearPair(exactPair[mode].together,together/32768);
 nearPair(exactPair[mode].either,either/32768);
 nearPair(exactPair[mode].meanShort,short/32768);
}
const longPair=pairedSupply({...tiny,weeks:52,offset:52},{secondStock:1,start:100,persist:100,shared:100});
assert.equal(longPair.span,8);
assert.equal(longPair.selected.meanShort,16);
assert.equal(longPair.selected.together,1);
console.log("Two-site enumeration and recovery passed");
// Enumerate equally likely pairs of four-week and six-week failure histories.
// Pack expiry dates are stored individually. A separate local run supplies the counterfactual.
let changedHistories=0,historyCount=0,arrivalChanges=0;
for(const [delay,linkStart,linkWeeks,weeks=4] of [[0,-1,1],[0,1,2],[1,-1,1],[1,2,2],[1,3,2],[2,2,1],[2,-1,1,6],[2,3,1,6]])
for(const life of (weeks===4?[1,2,4]:[4,5]))for(const protect of (weeks===4?[0,1,4]:[0]))for(const transfer of (weeks===4?[0,1,3]:[3])){
 const input={...tiny,weeks,intake:3,reserve:4,lead:1,life,stock:6,capacity:6,outage:3,boost:2,hold:1};
 const params={delay,linkStart,linkWeeks,start:50,persist:50,shared:0,secondStock:4,transfer,protect};
 const r=pairedSupply(input,params).selected;
 const sums={meanShort:0,meanSent:0,meanArrived:0,meanPending:0,meanSpoiled:0,together:0,firstShort:0,secondShort:0,improved:0,worse:0,siteWorse:0};
 const totalsForCredit=Object.fromEntries(Object.keys(r.incoming).map(k=>[k,0]));
 const forecasted={...totalsForCredit};
 const draws=4**weeks;
 historyCount+=draws;
 for(let draw=0;draw<draws;draw++){
   function replay(limit,credit=false){
     const stores=[[],[]],missing=[0,0];
     let sent=0,together=false,arrived=0,spoiled=0;
     let queue=[];
     for(let w=0;w<=weeks;w++){
       const open=linkStart<0||w<linkStart||w>=linkStart+linkWeeks;
       queue=queue.filter(pack=>{
         if(pack.expiry<=w){spoiled++;return false;}
         if(open&&--pack.steps===0){
           stores[pack.site].push(pack.expiry);
           arrived++;
           return false;
         }
         return true;
       });
       const demand=w?3:0;
       const receipts=[];
       const gaps=stores.map((packs,i)=>{
         packs.sort((x,y)=>x-y);
         while(packs.length&&packs[0]<=w)packs.shift();
         const available=w===3||(w>0&&(draw&(1<<(weeks*i+w-1))))?0:(i?4:6);
         const receive=Math.min(available,Math.max(0,demand+4+(w===4?2:0)-packs.length));
         receipts[i]=receive;
         for(let n=0;n<receive;n++)packs.push(w+life);
         return demand-packs.splice(0,demand).length;
       });
       if(open&&w+delay<=weeks)for(const i of [0,1]){
         const donor=stores[1-i];
         const due=credit?queue.filter(p=>p.site===i&&p.expiry>w+p.steps).length:0;
         let request=Math.max(0,gaps[i]-due);
         if(credit==="forecast"&&gaps[i]&&delay){
           let hypothetical=[];
           for(let t=1;t<=delay;t++){
             for(const pack of queue)if(pack.site===i&&pack.steps===t)hypothetical.push(pack.expiry);
             for(let k=0;k<receipts[i];k++)hypothetical.push(w+t+life);
             hypothetical=hypothetical.filter(exp=>exp>w+t).sort((a,b)=>a-b);
             request=3-hypothetical.splice(0,3).length;
           }
         }
         const amount=Math.min(request,limit,Math.max(0,donor.length-protect));
         for(let n=0;n<amount;n++){
           const idx=donor.findIndex(t=>t>w+delay);
           if(idx<0)break;
           const [expiry]=donor.splice(idx,1);
           sent++;
           if(delay)queue.push({expiry,site:i,steps:delay});
           else{arrived++;gaps[i]--;}
         }
       }
       for(const i of [0,1])missing[i]+=gaps[i];
       together ||= Boolean(gaps[0]&&gaps[1]);
     }
     return {sent,arrived,spoiled,pending:queue.length,together,missing,total:missing[0]+missing[1]};
   }
   const local=replay(0),aid=replay(transfer),creditRun=replay(transfer,true);
   changedHistories+=Number(creditRun.sent!==aid.sent);
   const projected=replay(transfer,"forecast");
   arrivalChanges+=Number(projected.sent!==aid.sent);
   for(const [counted,next] of [[totalsForCredit,creditRun],[forecasted,projected]]){
   counted.meanSent+=next.sent;
   counted.meanArrived+=next.arrived;
   counted.meanPending+=next.pending;
   counted.meanSpoiled+=next.spoiled;
   counted.meanShort+=next.total;
   counted.meanFirst+=next.missing[0];
   counted.meanSecond+=next.missing[1];
   counted.together+=Number(next.together);
   counted.firstShort+=Number(next.missing[0]>0);
   counted.secondShort+=Number(next.missing[1]>0);
   counted.improved+=Number(next.total<aid.total);
   counted.worse+=Number(next.total>aid.total);
   counted.fewerSent+=Number(next.sent<aid.sent);
   counted.moreSent+=Number(next.sent>aid.sent);
   const loss=next.missing.some((n,i)=>n>aid.missing[i]);
   counted.siteWorse+=Number(loss);
   counted.fewerWithoutSiteLoss+=Number(next.sent<aid.sent&&!loss);
   }
   sums.meanShort+=aid.total;
   sums.meanSent+=aid.sent;
   sums.meanArrived+=aid.arrived;
   sums.meanSpoiled+=aid.spoiled;
   sums.meanPending+=aid.pending;
   sums.together+=Number(aid.together);
   sums.firstShort+=Number(aid.missing[0]>0);
   sums.secondShort+=Number(aid.missing[1]>0);
   sums.improved+=Number(aid.total<local.total);
   sums.worse+=Number(aid.total>local.total);
   sums.siteWorse+=Number(aid.missing.some((n,i)=>n>local.missing[i]));
 }
 for(const k in totalsForCredit)nearPair(r.incoming[k],totalsForCredit[k]/draws);
 for(const k in forecasted)nearPair(r.arrival[k],forecasted[k]/draws);
 for(const k in sums)nearPair(r.aid[k],sums[k]/draws);
}
assert.ok(changedHistories>0);
console.log("Arrival projection changed shipments",arrivalChanges);
assert.ok(arrivalChanges>0);
assert.equal(synced.aid.meanSent,0);
assert.ok(hospitals.independent.aid.meanShort<hospitals.independent.meanShort);
assert.ok(hospitals.independent.aid.together>hospitals.independent.together);
for(const bad of [{delay:53},{delay:-1},{linkStart:-2},{linkWeeks:0},{transfer:-1},{protect:1.5},{transfer:100001}])
 assert.throws(()=>pairedSupply(config,{...settingsPair,...bad}),RangeError);
console.log("Paired histories",historyCount,"with changed transfer volumes",changedHistories);

// Six scheduled weeks. The donor can replenish its reserve every week.
// The second hospital has no reserve after the first demand.
const repeatInput={...tiny,intake:5,stock:10,capacity:10,weeks:6,reserve:5,life:5};
const repeatSettings={secondStock:2,start:0,persist:0,shared:0,delay:2,transfer:5,protect:0};
const compareIncoming=pairedSupply(repeatInput,repeatSettings).selected;
console.log("Repeat and credit",compareIncoming.aid,compareIncoming.incoming);
assert.equal(compareIncoming.aid.meanSent,6);
assert.equal(compareIncoming.incoming.meanSent,4);
assert.equal(compareIncoming.incoming.meanShort,12);
assert.equal(compareIncoming.aid.meanShort,10);
assert.equal(compareIncoming.incoming.fewerWithoutSiteLoss,0);
assert.equal(compareIncoming.incoming.worse,1);
const delayedExpiry=pairedSupply({...repeatInput,life:4},{...repeatSettings,linkStart:2,linkWeeks:2}).selected;
assert.equal(delayedExpiry.incoming.meanSpoiled,1);
assert.equal(delayedExpiry.incoming.meanSent,4);
assert.equal(delayedExpiry.incoming.meanSent,delayedExpiry.aid.meanSent);
console.log("Incoming credit counterexamples passed");
const scoreSettings={secondStock:2,start:25,persist:75,shared:50,delay:1};
const scoreInput={...tiny,weeks:4,stock:3,intake:3,capacity:3,life:1};
const accuracy=pairedSupply(scoreInput,scoreSettings).forecastCheck;
for(const [site,stock] of [[accuracy.first,3],[accuracy.second,2]]){
 // Independently enumerate four equally likely draws each week.
 let count=0;
 const errors={latest:[],average:[]};
 for(let seq=0;seq<256;seq++){
   let blocked=false;
   const receipts=[0];
   for(let w=0;w<4;w++){
     blocked=((seq>>(w*2))&3)<(blocked?3:1);
     receipts.push(blocked?0:stock);
   }
   for(let w=1;w<=3;w++){
     if(receipts[w]===3)continue;
     const past=receipts.slice(Math.max(0,w-2),w+1);
     count++;
     errors.latest.push(receipts[w+1]-receipts[w]);
     errors.average.push(receipts[w+1]-past.reduce((a,b)=>a+b,0)/past.length);
   }
 }
 nearPair(site.expectedCount,count/256);
 for(const [key,values] of Object.entries(errors)){
   nearPair(site.scores[key].shortError,values.reduce((n,e)=>n+Math.abs(e),0)/count);
   nearPair(site.scores[key].shortBias,values.reduce((n,e)=>n+e,0)/count);
   nearPair(site.scores[key].demandError,0);
 }
 assert.deepEqual(site.scores.average,site.scores.adjusted);
}
const laterClosure=pairedSupply({...scoreInput,outage:2},{...scoreSettings,start:0}).forecastCheck.second.example;
const laterOpen=pairedSupply(scoreInput,{...scoreSettings,start:0}).forecastCheck.second.example;
assert.deepEqual(laterClosure.history,laterOpen.history);
assert.deepEqual(laterClosure.forecasts,laterOpen.forecasts);
assert.equal(laterClosure.observed.short,3);
assert.equal(laterOpen.observed.short,1);
assert.deepEqual(accuracy,pairedSupply(scoreInput,{...scoreSettings,shared:100}).forecastCheck);
for(const change of [{delay:0},{delay:5},{linkStart:0,linkWeeks:5}]){
 const empty=pairedSupply(scoreInput,{...scoreSettings,...change}).forecastCheck;
 assert.deepEqual(empty.first,{expectedCount:0,scores:null,example:null});
}
const changedDemand=pairedSupply({...scoreInput,moved:2,advance:1},{...scoreSettings,start:0}).forecastCheck.second;
nearPair(changedDemand.scores.latest.demandError,4/3);
nearPair(changedDemand.scores.adjusted.demandError,(4+2/3)/3);
console.log("Forecast weighting, future isolation and unavailable scores passed");
const chooseInput={...tiny,weeks:5,life:1,stock:8,intake:4,reserve:4,capacity:8};
const chooseOptions={secondStock:2,start:50,persist:50,shared:0,delay:1,transfer:4,protect:0};
// Closed-form local forecasts with no usable carryover. Enumerate all five-week
// histories and recompute the leader from scratch at each eligible week.
for(const delay of [1,2,3]){
 const check=pairedSupply(chooseInput,{...chooseOptions,delay}).forecastCheck.second;
 let error=0,bias=0,count=0;
 for(let mask=0;mask<32;mask++){
   const deliveries=[2,...Array.from({length:5},(_,i)=>mask&(1<<i)?0:2)];
   const completed=[];
   for(let w=1;w+delay<=5;w++){
     const latest=4-deliveries[w];
     const past=deliveries.slice(Math.max(0,w-2),w+1);
     const average=4-past.reduce((a,b)=>a+b,0)/past.length;
     const losses=[0,0];
     for(const prior of completed)if(prior.target<=w){
       losses[0]+=Math.abs(prior.latest-prior.observed);
       losses[1]+=Math.abs(prior.average-prior.observed);
     }
     const observed=4-deliveries[w+delay];
     const delta=(losses[1]<losses[0]-1e-10?average:latest)-observed;
     completed.push({target:w+delay,latest,average,observed});
     count++;
     error+=Math.abs(delta);
     bias+=delta;
   }
 }
 nearPair(check.scores.selected.shortError,error/count);
 nearPair(check.scores.selected.shortBias,bias/count);
}
// Independent pack replay: two weeks of shelf life, one open week in transit.
// Only fresh donor lots survive. Fresh transfers are consumed before new receipts.
for(const shift of [0,3]){
const transferInput={...chooseInput,life:2,advance:1,moved:shift,groups:2};
const demand=[0,4,4,4+shift,4,4-shift];
const policies=["latest","average","adjusted"];
const sums=policies.map(()=>({meanFirst:0,meanSecond:0,meanSent:0,improved:0,worse:0,siteWorse:0}));
let hindsight=0;
const learnedPair=pairedSupply(transferInput,chooseOptions).selected;
const values={meanFirst:0,meanSecond:0,meanSent:0,improved:0,worse:0,siteWorse:0};
const shiftedTotals=[0,0,0,0];
let matching=0;
for(let draw=0;draw<1024;draw++){
 function play(fixedIndex){
   const stores=[[],[]],reports=[[],[]],history=[[],[]],missing=[0,0];
   let transit=null,sent=0; const missingAt=[[],[]];
   for(let w=0;w<=5;w++){
     if(transit)for(let j=0;j<transit.amount;j++)stores[transit.to].push(w+1);
     transit=null;
     const gaps=stores.map((packs,i)=>{
       packs.sort((a,b)=>a-b);
       while(packs.length&&packs[0]<=w)packs.shift();
       const stock=w&&(draw&(1<<(5*i+w-1)))?0:i?2:8;
       const n=Math.min(stock,Math.max(0,(w?8:4)-packs.length));
       history[i].push(n);
       for(let j=0;j<n;j++)packs.push(w+2);
       return demand[w]-packs.splice(0,demand[w]).length;
     });
     for(const i of [0,1]){missing[i]+=gaps[i];missingAt[i].push(gaps[i]);}
     if(w===5||Boolean(gaps[0])===Boolean(gaps[1]))continue;
     const i=gaps[0]?0:1,donor=stores[1-i];
     const h=history[i].slice(-3);
     const estimates=[Math.max(0,4-h.at(-1)),Math.max(0,4-h.reduce((a,b)=>a+b,0)/h.length)];
     const delta=demand.slice(w-h.length+1,w+1).reduce((n,d,j)=>n+d-(w-h.length+1+j===0?0:4),0)/h.length;
     estimates.push(Math.max(0,4+delta-h.reduce((a,b)=>a+b,0)/h.length));
     const errors=[0,0,0];
     for(const prior of reports[i])for(const k of [0,1,2])
       errors[k]+=Math.abs(prior.estimates[k]-(missingAt[i][prior.target]));
     reports[i].push({target:w+1,estimates});
     const selected=errors.findIndex(e=>e<=Math.min(...errors)+1e-10);
     const request=Math.round(estimates[fixedIndex??selected]);
     const amount=Math.min(request,donor.filter(t=>t>w+1).length);
     for(let j=0;j<amount;j++)donor.pop();
     sent+=amount;
     if(amount)transit={to:i,amount};
   }
   return {first:missing[0],second:missing[1],sent,total:missing[0]+missing[1]};
 }
 const fixed=policies.map((_,i)=>play(i));
 const old=fixed[0],learn=play();
 // After two fair independent weeks, each depot stays in its week-two state.
 const persists=mask=>[0,15].includes((mask>>1)&15);
 if(persists(draw)&&persists(draw>>5)){
   matching++;
   [...fixed,learn].forEach((row,k)=>shiftedTotals[k]+=row.total);
 }
 hindsight+=Math.min(...fixed.map(row=>row.total));
 for(const [i,row] of fixed.entries()){
   sums[i].meanFirst+=row.first;
   sums[i].meanSecond+=row.second;
   sums[i].meanSent+=row.sent;
   sums[i].improved+=Number(row.total<learn.total);
   sums[i].worse+=Number(row.total>learn.total);
   sums[i].siteWorse+=Number(row.first>learn.first||row.second>learn.second);
 }
 values.meanFirst+=learn.first;
 values.meanSecond+=learn.second;
 values.meanSent+=learn.sent;
 values.improved+=Number(learn.total<old.total);
 values.worse+=Number(learn.total>old.total);
 values.siteWorse+=Number(learn.first>old.first||learn.second>old.second);
}
for(const [key,value] of Object.entries(values))nearPair(learnedPair.learning[key],value/1024);
console.log("Selection replay",values);

const report=learnedPair.policies;
const frozen=readiness.policyShift(transferInput,chooseOptions,{after:2,start:0,persist:100,shared:100});
assert.equal(matching,16);
assert.equal(frozen.changed.paths,matching);
assert.equal(frozen.changed.newMass,0);
assert.deepEqual(frozen.original,learnedPair);
assert.equal(frozen.locked,report.leaders[0]);
for(const [i,k] of policies.entries())nearPair(frozen.changed.policies.fixed[k].meanShort,shiftedTotals[i]/matching);
nearPair(frozen.changed.learning.meanShort,shiftedTotals[3]/matching);
nearPair(frozen.excess,(shiftedTotals[policies.indexOf(frozen.locked)]-Math.min(...shiftedTotals.slice(0,3)))/matching);
for(const [i,k] of policies.entries()){
 for(const [metric,v] of Object.entries(sums[i]))nearPair(report.fixed[k][metric],v/1024);
}
nearPair(report.hindsight,hindsight/1024);
nearPair(report.minimum,Math.min(...sums.map(r=>r.meanFirst+r.meanSecond))/1024);
assert.ok(report.hindsight<=report.minimum);
assert.equal(report.fixed.latest.worse,learnedPair.learning.improved);
assert.equal(report.fixed.latest.improved,learnedPair.learning.worse);
if(shift)assert.notEqual(report.fixed.average.meanSent,report.fixed.adjusted.meanSent);
else assert.deepEqual(report.fixed.average,report.fixed.adjusted);
console.log("Matched fixed policies",shift,report.leaders,report.minimum,report.hindsight);
}
const immediate=pairedSupply(chooseInput,{...chooseOptions,delay:0}).selected.policies;
assert.equal(immediate.leaders.length,3);
nearPair(immediate.minimum,immediate.hindsight);

const {policyShift}=readiness;
const sharedStart={...chooseOptions,shared:100};
const change={after:2,start:50,persist:50,shared:0};
const split=policyShift(chooseInput,sharedStart,change);
nearPair(split.changed.newMass,1-1/8);
nearPair(split.changed.mass,1);
assert.equal(split.changed.paths,256);
const fromStart=policyShift(chooseInput,sharedStart,{...change,after:0});
const {newMass,...fromStartResults}=fromStart.changed;
assert.deepEqual(fromStartResults,pairedSupply(chooseInput,chooseOptions).selected);
nearPair(newMass,1-1/32);
const unchanged=policyShift(chooseInput,sharedStart,{...change,shared:100});
assert.equal(unchanged.excess,0);
assert.equal(unchanged.changed.newMass,0);
assert.equal(unchanged.locked,split.locked);
assert.equal(fromStart.locked,split.locked);
for(const bad of [{after:5},{after:-1},{shared:101},{start:0.5},{persist:null}])
 assert.throws(()=>policyShift(chooseInput,sharedStart,{...change,...bad}),RangeError);
console.log("Changing failure conditions, support and policy choice passed");
const {policyRobustness}=readiness;
const gridInput={intake:4,weeks:5,offset:3,advance:3,moved:3,groups:3,stock:7,capacity:8,life:4,reserve:4,lead:2,outage:-1};
const gridPair={secondStock:3,start:10,persist:40,shared:20,delay:1,protect:0,transfer:4};
const gridRates={start:55,persist:85,shared:80};
const stressGrid=policyRobustness(gridInput,gridPair,gridRates);
assert.equal(stressGrid.rows.length,36);
assert.equal(new Set(stressGrid.rows.map(r=>JSON.stringify(r.change))).size,36);
assert.deepEqual(stressGrid.lowestWorst,["latest","selected"]);
assert.deepEqual(stressGrid.lowestRegret,["adjusted"]);
for(const row of stressGrid.rows){
 const env=row.change?policyShift(gridInput,gridPair,row.change).changed:pairedSupply(gridInput,gridPair).selected;
 nearPair(row.mass,1);
 nearPair(row.newMass,env.newMass??0);
 for(const [rule,r] of Object.entries({...env.policies.fixed,selected:env.learning}))
   nearPair(row.means[rule],r.meanShort);
 nearPair(row.best,Math.min(...Object.values(row.means)));
}
for(const [key,out] of Object.entries(stressGrid.summary)){
 for(const field of ["short","regret"]){
   const losses=stressGrid.rows.map(r=>r.means[key]-(field==="short"?0:r.best));
   nearPair(out[field].packs,Math.max(...losses));
   nearPair(out[field].packs,losses[out[field].at]);
 }
}
const supportGrid=policyRobustness(chooseInput,sharedStart,change);
assert.equal(supportGrid.rows.length,6);
for(const row of supportGrid.rows.slice(1))nearPair(row.newMass,1-2**(row.change.after-5));
const flat=policyRobustness(gridInput,{...gridPair,delay:0},gridPair);
assert.equal(flat.rows.length,1);
assert.equal(flat.lowestRegret.length,4);
assert.equal(flat.lowestWorst.length,4);
assert.throws(()=>policyRobustness(gridInput,gridPair,{...gridRates,persist:101}),RangeError);
console.log("Robustness grid, changed support, ties and separate replay checks passed");
const refined=policyRobustness(gridInput,gridPair,gridRates,true);
assert.deepEqual(refined.axes,{start:[10,55,33],persist:[40,85,63],shared:[20,80,50]});
assert.equal(refined.rows.length,131);
assert.deepEqual(refined.rows.slice(0,36),stressGrid.rows);
assert.deepEqual(refined.endpointOnly.summary,stressGrid.summary);
for(const row of refined.rows.slice(36)){
 const env=policyShift(gridInput,gridPair,row.change).changed;
 nearPair(row.mass,1);
 nearPair(row.newMass,env.newMass);
 for(const [rule,r] of Object.entries({...env.policies.fixed,selected:env.learning}))
   nearPair(row.means[rule],r.meanShort);
}
const interior=policyRobustness(gridInput,{...gridPair,start:0,persist:0,shared:0},
 {start:100,persist:100,shared:100},true);
assert.equal(interior.endpointOnly.lowestRegret.length,4);
assert.deepEqual(interior.lowestRegret,["adjusted"]);
nearPair(interior.summary.adjusted.regret.packs,0.125);
nearPair(interior.summary.average.regret.packs,0.25);
const interiorWitness=interior.rows[interior.summary.average.regret.at];
assert.deepEqual(interiorWitness.change,{after:2,start:100,persist:50,shared:0});
nearPair(interiorWitness.newMass,1);
assert.equal(policyRobustness(gridInput,gridPair,{...gridPair,start:9},true).rows.length,6);
assert.equal(policyRobustness(gridInput,gridPair,gridPair,true).rows.length,1);
assert.throws(()=>policyRobustness(gridInput,gridPair,gridRates,"false"),TypeError);
console.log("Midpoint replay, endpoint preservation and interior regret counterexample passed");
