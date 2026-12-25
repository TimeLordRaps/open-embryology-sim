"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies,withCapacityPrices,withCapacityStress}=require("../src/shared_pregnancies");
const {cases}=require("../src/trajectory");
const {readMaternal}=require("../src/maternal");
const input={step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,batch:1,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:4,profiles:"varied",
 hospital:{capacity:6,backlog:6,other:3,closed:0},blood:{capacity:1,hold:2},capacityPrices:{credits:12,scanPrice:2,labPrice:1}};
const settings={order:2,offset:0,measure:"both",extra:5,duration:2};
const example=sharedPregnancies({...input,stress:settings});
assert.deepEqual(sharedPregnancies(JSON.parse(JSON.stringify(example.inputs))),example);
assert.equal(example.stress.winners[0].worst,6);
assert.equal(example.stress.baselinePlans[0].worst,5);
assert.equal(example.stress.scenarios,60);
assert.ok(!withCapacityPrices(example,input.capacityPrices).stress);
let checks=0,adaptiveChecks=0,prefixChecks=0;
let waitChecks=0,censoredChecks=0;
let rotationChecks=0;
let reserveChecks=0;
let openChecks=0,bookedChecks=0;
let drainsChecked=0;
let tailsChecked=0;
let windowsChecked=0,challengesChecked=0;
let protectedChecks=0,trialChecks=0,retries=0,affectedTrials=0;
function verifyProtection(plan,reference,price,floors,outcomes,cfg){
 assert.deepEqual(plan.floors,floors);
 assert.deepEqual(plan.rows,outcomes.map(({surge,pause,cases})=>({surge,pause,covered:cases})));
 assert.equal(plan.weekly.length,floors.length);
 assert.equal(plan.lead,cfg.lead);
 assert.equal(plan.fee,cfg.fee);
 // Independent backward search over every feasible transition, without
 // the implementation's cheapest-prefix shortcut.
 const memo=new Map();
 function best(j,x,y){
   if(j===floors.length)return [0,0];
   const key=[j,x,y].join();
   if(memo.has(key))return memo.get(key);
   let answer=[Infinity,Infinity];
   for(let a=floors[j].scan;a<=reference.scan;a++)
     for(let b=floors[j].lab;b<=reference.lab;b++){
       const change=Number(a!==x||b!==y);
       if(j<cfg.lead&&change)continue;
       const spend=price.scanPrice*a+price.labPrice*b+change*cfg.fee;
       if(spend>price.credits)continue;
       const [later,switches]=best(j+1,a,b);
       if(spend+later<answer[0]||spend+later===answer[0]&&switches+change<answer[1])
         answer=[spend+later,switches+change];
     }
   memo.set(key,answer);
   return answer;
 }
 let previous=reference,total=0,changes=0;
 for(const [j,w] of plan.weekly.entries()){
   assert.equal(w.week,floors[j].week);
   for(const k of ["scan","lab"])assert.ok(Number.isInteger(w[k])&&w[k]>=floors[j][k]&&w[k]<=reference[k]);
   const changed=Number(w.scan!==previous.scan||w.lab!==previous.lab);
   if(j<cfg.lead)assert.equal(changed,0);
   assert.equal(w.charge,cfg.fee*changed);
   assert.equal(w.cost,price.scanPrice*w.scan+price.labPrice*w.lab+w.charge);
   assert.ok(w.cost<=price.credits);
   changes+=changed;
   total+=w.cost;
   previous=w;
 }
 assert.deepEqual([total,changes],best(0,reference.scan,reference.lab));
 assert.deepEqual([plan.total,plan.changes,plan.saved],[total,changes,reference.cost*floors.length-total]);
 protectedChecks+=outcomes.length;
}
function verify(r){
 const {people,inputs,stress}=r;
 const {hospital:h,step,capacityPrices:price,stress:cfg}=inputs;
 const deadlines=people.map(p=>p.review+cfg.offset);
 const end=Math.max(...deadlines);
 const ids=people.map((_,i)=>i);
 if(cfg.order%2)ids.reverse();
 const order=cfg.order<2?ids.flatMap(i=>[i,i,i]):[...ids,...ids,...ids];
 const samples=people.flatMap((p,i)=>cases.find(c=>c.name===p.profile).visits
   .map(([week])=>({i,week,start:p.start+week-p.first})).filter(x=>x.week>=p.anchor.week&&x.week<p.first+2*step))
   .sort((a,b)=>a.start-b.start||a.i-b.i);
 const due=people.map((p,i)=>samples.filter(j=>j.i===i&&j.start<=deadlines[i]).length);
 function verifyTrials(p,plan){
   const result=plan.holdout;
   assert.deepEqual(result.names,people.map(v=>v.name));
   assert.equal(result.extra,cfg.extra);
   const all=[result.control,...result.unseen];
   assert.equal(all.length,6*(1+2*people.length));
   const keys=new Set();
   // Assign each ticket to the next available dated service slot.
   function replay(r,weeks){
     const scanSlots=[],labSlots=[];
     let remote=h.partner?.backlog??0;
     for(const b of weeks){
       const w=b.week;
       labSlots.push(...Array(b.lab).fill(w));
       if(w<0)continue;
       let cap=w<h.closed?0:b.scan;
       if(h.partner){
         remote+=h.partner.other;
         cap+=Math.min(h.partner.limit,Math.max(0,h.partner.capacity-remote));
         remote=Math.max(0,remote-h.partner.capacity);
       }
       scanSlots.push(...Array(cap).fill(w));
     }
     const scans=people.map(()=>[]),labs=people.map(()=>[]);
     function take(slots,arrival){
       while(slots.length&&slots[0]<arrival)slots.shift();
       return slots.shift()??Infinity;
     }
     labSlots.splice(0,r.labBurst);
     for(const job of samples){
       const released=take(labSlots,job.start)+inputs.blood.hold;
       if(released<=deadlines[job.i]&&Number.isFinite(readMaternal(people[job.i].profile,job.week)))
         labs[job.i].push(released);
     }
     scanSlots.splice(0,h.backlog);
     for(let w=0;w<=end;w++){
       for(let j=0;j<h.other+(r.repeat&&w<=1?cfg.extra:0);j++)take(scanSlots,w);
       for(const i of order){
         const first=r.index!==i?people[i].start:r.attendance==="late"?people[i].start+1:Infinity;
         for(const visit of [first,people[i].review])if(visit===w){
           const ready=take(scanSlots,w);
           if(ready<=deadlines[i])scans[i].push(ready);
         }
       }
     }
     const firstBoth=people.map((_,i)=>scans[i].length&&labs[i].length?Math.max(scans[i][0],labs[i][0]):null);
     const covered=people.flatMap((v,i)=>firstBoth[i]!==null&&
       (cfg.measure==="both"||scans[i].length===6&&labs[i].length===due[i])?[v.name]:[]);
     return {covered,firstBoth};
   }
   for(const r of all){
     keys.add(JSON.stringify([r.index,r.attendance,r.repeat,r.labBurst]));
     const fixed=replay(r,plan.weekly.map(({week})=>({week,scan:p.scan,lab:p.lab})));
     const planned=replay(r,plan.weekly);
     assert.deepEqual(r.fixed,fixed);
     assert.deepEqual(r.planned,planned);
     assert.deepEqual(r.lost,fixed.covered.filter(n=>!planned.covered.includes(n)));
     assert.deepEqual(r.gained,planned.covered.filter(n=>!fixed.covered.includes(n)));
     assert.deepEqual(r.delayed,result.names.filter((_,i)=>Number.isFinite(fixed.firstBoth[i])&&
       Number.isFinite(planned.firstBoth[i])&&fixed.firstBoth[i]<planned.firstBoth[i]));
     trialChecks++;
   }
   for(const index of [null,...ids])for(const status of index===null?["on time"]:["late","missed"])
     for(const repeat of [false,true])for(const lab of [0,cfg.extra,cfg.extra+1])
       assert.ok(keys.has(JSON.stringify([index,status,repeat,lab])));
   assert.deepEqual(result.control.fixed.covered,plan.rows[0].covered);
   const recovery=result.recovery;
   assert.equal(recovery.credits,price.credits);
   assert.equal(recovery.lastProcessing,end-inputs.blood.hold);
   const missed=result.unseen.filter(r=>r.attendance==="missed");
   const timed=recovery.timed;
   const schedules=[{window:null,weekly:plan.weekly}];
   for(let start=Math.max(h.closed,cfg.lead-step);start<=end;start++){
     for(let stop=start;stop<=end;stop++){
       if(stop-start>=4&&stop!==end)continue;
       for(let add=1;add<=3;add++){
         const weekly=[];
         for(const b of plan.weekly){
           const prev=weekly.at(-1)??p;
           const inside=b.week>=start&&b.week<=stop;
           const scan=b.scan+(inside?add:0);
           const feasible=slots.filter(([x,y])=>x===scan&&y<=b.lab&&(inside||y===b.lab))
             .map(([x,lab])=>{
               const charge=prev.scan===x&&prev.lab===lab?0:cfg.fee;
               return {week:b.week,scan:x,lab,charge,cost:charge+x*price.scanPrice+lab*price.labPrice};
             }).filter(v=>v.cost<=price.credits);
           if(!feasible.length)break;
           weekly.push(feasible.at(-1));
         }
         if(weekly.length===plan.weekly.length)schedules.push({window:{start,end:stop,add},weekly});
       }
     }
   }
   const regular=all.filter(r=>!r.labBurst&&!r.repeat);
   function compare(event,weekly){
     const {index,labBurst,repeat,attendance,planned}=event;
     const actual=replay(event,weekly);
     const lost=planned.covered.filter(n=>!actual.covered.includes(n));
     const gained=actual.covered.filter(n=>!planned.covered.includes(n));
     const delayed=result.names.filter((_,i)=>planned.firstBoth[i]!==null&&
       (actual.firstBoth[i]??Infinity)>planned.firstBoth[i]);
     return {index,labBurst,repeat,attendance,actual,lost,gained,delayed};
   }
   const scored=schedules.map(({window,weekly})=>{
     const tests=regular.map(r=>compare(r,weekly));
     return {window,total:weekly.reduce((s,w)=>s+w.cost,0),
       covered:tests.filter(r=>r.attendance==="late"&&r.actual.covered.includes(result.names[r.index])).length,
       delays:tests.flatMap(r=>r.delayed).length,losses:tests.flatMap(r=>r.lost).length};
   });
   assert.deepEqual(timed.search.candidates,scored);
   const winner=scored.filter(r=>!r.losses).sort((a,b)=>b.covered-a.covered||a.delays-b.delays||a.total-b.total)[0];
   assert.deepEqual(timed.search.winner,winner);
   assert.deepEqual(timed.weekly,schedules[scored.indexOf(winner)].weekly);
   assert.equal(timed.overBy,0);
   assert.deepEqual(timed.search.selection,regular.map(r=>compare(r,timed.weekly)));
   const challenge=all.filter(r=>r.labBurst||r.repeat).map(r=>compare(r,timed.weekly));
   assert.deepEqual(timed.search.challenge,challenge);
   // Assign tickets in submission order to a finite list of dated slots.
   function tail(weekly,burst){
     const jobs=Array.from({length:burst},()=>({index:null,submitted:-step}))
       .concat(samples.map(j=>({index:j.i,submitted:j.start})));
     const prev=weekly.at(-1);
     const change=prev.scan!==p.scan||prev.lab!==p.lab?cfg.fee:0;
     const restore=p.cost+change<=price.credits;
     const {scan,lab}=restore?p:prev;
     const slots=weekly.flatMap(w=>Array(w.lab).fill(w.week));
     const limit=Math.max(end,...jobs.map(j=>j.submitted))+jobs.length;
     for(let w=end+1;w<=limit;w++)slots.push(...Array(lab).fill(w));
     for(const j of jobs){
       const n=slots.findIndex(w=>w>=j.submitted);
       j.processed=n<0?null:slots.splice(n,1)[0];
       j.release=n<0?null:j.processed+inputs.blood.hold;
     }
     const unresolved=jobs.filter(j=>j.processed===null).length;
     const queued=jobs.filter(j=>j.submitted<=end&&(j.processed??Infinity)>end).length;
     const pending=jobs.filter(j=>j.processed!==null&&j.processed<=end&&j.release>end).length;
     const future=jobs.filter(j=>j.submitted>end).length;
     const weeks=Math.max(0,...jobs.map(j=>j.processed-end));
     const tailCost=unresolved?null:weeks*(price.scanPrice*scan+price.labPrice*lab)+(weeks&&restore?change:0);
     const finalRelease=unresolved||!jobs.length?null:Math.max(...jobs.map(j=>j.release));
     return {review:end,hold:inputs.blood.hold,queued,pending,future,restore,scan,lab,unresolved,finalRelease,tailCost,jobs};
   }
   const base=tail(plan.weekly,0);
   const guard=scored.filter((r,i)=>{
     const q=tail(schedules[i].weekly,0);
     return !r.losses&&!q.unresolved&&q.jobs.every((j,k)=>j.release<=(base.jobs[k].release??Infinity));
   }).sort((a,b)=>b.covered-a.covered||a.delays-b.delays||a.total-b.total)[0];
   assert.deepEqual(recovery.guarded?.weekly,schedules[scored.indexOf(guard)]?.weekly);
   assert.deepEqual(timed.search.guardedWindow,guard?.window??null);
   assert.deepEqual(recovery.followup.map(f=>f.burst),[0,cfg.extra,cfg.extra+1]);
   for(const f of recovery.followup){
     const baseline=tail(plan.weekly,f.burst);
     assert.deepEqual(f.baseline,baseline);
     for(const key of ["timed","guarded"]){
       if(!recovery[key]){assert.equal(f[key],null);continue;}
       const expected=tail(recovery[key].weekly,f.burst);
       const delayed=[];
       baseline.jobs.forEach((j,k)=>{
         if(j.release!==null&&(expected.jobs[k].release??Infinity)>j.release)delayed.push(k);
       });
       assert.deepEqual(f[key],{...expected,delayed});
       tailsChecked++;
     }
   }
   windowsChecked+=scored.length;
   challengesChecked+=challenge.length;
   const joint=recovery.joint.choice;
   assert.deepEqual(recovery.arrivals.sustained.reserveTrials.map(v=>[v.seed,v.maximum,v.alternating,v.variable]),[[208031,3,false,false],[782913,5,false,false],[962041,5,true,false],[210073,5,false,true],[211217,5,false,true]]);
   for(const mode of ["short","long","routine","heavy","alternating","variable","aligned"]){
   const long=mode!=="short";
   const trial=mode==="routine"?recovery.arrivals.sustained.reserveTrials[0]:
     mode==="heavy"?recovery.arrivals.sustained.reserveTrials[1]:mode==="alternating"?recovery.arrivals.sustained.reserveTrials[2]:mode==="variable"?recovery.arrivals.sustained.reserveTrials[3]:mode==="aligned"?recovery.arrivals.sustained.reserveTrials[4]:null;
   const arrivals=long?recovery.arrivals.sustained:recovery.arrivals;
   const horizon=end+(long?26:12);
   assert.equal(arrivals.seed,long?205031:204031);
   assert.equal(arrivals.review,end);
   assert.equal(arrivals.through,horizon);
   assert.equal(arrivals.rows.length,32);
   let seed=BigInt(trial?.seed??arrivals.seed);
   function random(n){
     seed=seed*16807n%2147483647n;
     return Number(seed*BigInt(n)/2147483647n);
   }
   const other=long?arrivals.rows.map((_,i)=>["rotation",plan.weekly,i]):[];
   const outcomes=[];
   const paths=trial?.tests??arrivals.rows;
   assert.equal(paths.length,32);
   for(const [path,row] of paths.entries()){
     outcomes.push([]);
     assert.deepEqual(row.visits,people.map(person=>{
       const v=random(8);
       return !v?null:person.start+(v===1?1:0);
     }));
     if(mode==="variable"||mode==="aligned"){
       const limit=mode==="aligned"?63:horizon;
       const busy=Array(1+random(9)).fill(false);
       const phases=[{start:0,duration:busy.length,busy:false}];
       while(busy.length<=limit){
         const phase={start:busy.length,duration:2+random(8),busy:!busy.at(-1)};
         phases.push(phase);
         busy.push(...Array(phase.duration).fill(phase.busy));
       }
       assert.deepEqual(row.phases,phases.filter(p=>p.start<=horizon));
       assert.deepEqual(row.arrivals,busy.slice(0,limit+1).map(high=>high?3+random(3):random(2)).slice(0,horizon+1));
     }else assert.deepEqual(row.arrivals,Array.from({length:horizon+1},(_,w)=>mode==="alternating"?(w%12<6?random(2):random(3)+3):random(trial?trial.maximum+1:4)));
     for(const [key,weekly,donor] of trial?[["standard",plan.weekly],["reserved",plan.weekly],["rolling",plan.weekly],["buffered",plan.weekly],["targeted",plan.weekly]]:[["fixed",plan.weekly],long?["adaptive",plan.weekly]:["joint",joint?.weekly],...other]){
       if(!weekly){assert.equal(row[key],null);continue;}
       const dynamic=!!trial||key==="adaptive"||key==="rotation";
       const bookings=trial?row[key].bookings:arrivals.rows[donor??path].response?.adaptive.bookings;
       const last=weekly.at(-1);
       const fee=p.scan===last.scan&&p.lab===last.lab?0:cfg.fee;
       const restore=p.cost+fee<=price.credits;
       const post=restore?p:last;
       let remote=h.partner?.backlog??0,spend=0;
       const slots=[[],[]],requests=[[],[]],ledger=[],incoming=[];
       for(let w=-step;w<=horizon;w++){
         const b=dynamic?bookings[w+step]:w<=end?weekly[w+step]:post;
         spend+=b.scan*price.scanPrice+b.lab*price.labPrice+(dynamic||w<=end?b.charge:w===end+1&&restore?fee:0);
         slots[1].push(...Array(b.lab).fill(w));
         for(const sample of samples)if(sample.start===w)requests[1].push({w,sample});
         if(w>=0){
           let count=w<h.closed?0:b.scan;
           if(h.partner){
             remote+=h.partner.other;
             count+=Math.min(h.partner.limit,Math.max(0,h.partner.capacity-remote));
             remote=Math.max(0,remote-h.partner.capacity);
           }
           slots[0].push(...Array(count).fill(w));
           for(let j=0;j<h.other+(w===0?h.backlog:0);j++)requests[0].push({w});
           for(const i of order)if(row.visits[i]===w||people[i].review===w)requests[0].push({w,i});
           for(let j=0;j<row.arrivals[w];j++){
             const item={week:w,scan:null,lab:null};
             incoming.push(item);
             for(const queue of requests)queue.push({w,item});
           }
         }
         ledger.push({week:w,remote,scan:0,lab:0});
       }
       const original=people.map((_,i)=>({scans:[],labs:[],due:due[i],values:0}));
       for(const k of [0,1]){
         let at=0;
         for(const {w,item,i,sample} of requests[k]){
           while(slots[k][at]<w)at++;
           const service=slots[k][at++]??Infinity;
           const type=k?"lab":"scan";
           for(let t=w;t<service&&t<=horizon;t++)ledger[t+step][type]++;
           if(service===Infinity)continue;
           const ready=service+(k?inputs.blood.hold:0);
           if(item)item[type]=ready;
           if(i!==undefined)original[i].scans.push(ready);
           if(sample){
             const id=sample.i;
             original[id].labs.push(ready);
             if(ready<=deadlines[id]&&Number.isFinite(readMaternal(people[id].profile,sample.week)))original[id].values++;
           }
         }
       }
       for(const t of incoming){
         const ready=Math.max(t.scan??Infinity,t.lab??Infinity);
         t.pair=ready<=horizon?ready:null;
       }
       const covered=people.flatMap((v,i)=>{
         const n=original[i].scans.filter(w=>w<=deadlines[i]).length;
         return n&&original[i].values&&(cfg.measure==="both"||n===6&&original[i].values===due[i])?[v.name]:[];
       });
       if(key==="rotation"){
         const waiting=ledger.reduce((n,b)=>n+incoming.filter(t=>t.week<=b.week&&(t.pair===null||t.pair>b.week)).length,0);
         outcomes[path][donor]={covered,incoming,waiting,spend};
         rotationChecks++;
         continue;
       }
       if(key==="reserved"||key==="rolling"||key==="buffered"||key==="targeted"){
         const targeted=key==="targeted",buffered=key==="buffered",rolling=key==="rolling"||buffered||targeted;
         assert.deepEqual(row[key],{bookings,total:spend,original,incoming,covered});
         const a=row.standard;
         assert.equal(bookings.length,a.bookings.length);
         for(const [j,b] of bookings.entries()){
           const prior=bookings[j-1]??p,base=a.bookings[j],week=j-step;
           const scheduled=samples.filter(t=>t.start===week).length;
           const decision=week-cfg.lead;
           let allowance=3;
           if(rolling&&decision>=3){
             const history=[0,1,2,3].map(i=>row.arrivals[decision-i]);
             allowance=0;
             for(let n=1;n<=3;n++)if(history.filter(x=>x>=n).length>=2)allowance=n;
           }
           if(buffered&&allowance<2)allowance=2;
           const density=samples.filter(t=>t.start===week||t.start===week-1).length;
           if(targeted&&density>=3)allowance=3;
           const eligible=cfg.lead>0&&j>=cfg.lead&&week>=0&&week+inputs.blood.hold<=horizon&&scheduled+allowance>base.lab;
           const scan=base.scan;
           function priced(lab){
             const charge=scan===prior.scan&&lab===prior.lab?0:cfg.fee;
             return {lab,charge,cost:charge+scan*price.scanPrice+lab*price.labPrice};
           }
           const add=eligible&&base.lab<16&&priced(base.lab+1).cost<=price.credits&&
             base.cost-base.charge+cfg.fee<=price.credits;
           assert.deepEqual(b,{week,bookedAt:base.bookedAt,scan,scheduled,eligible,add,...(targeted?{density}:{}),...(rolling?{allowance}:{}),...priced(base.lab+Number(add))});
           assert.ok(b.cost<=price.credits);
           reserveChecks++;
         }
         const d=targeted?row.targetedDelta:buffered?row.bufferedDelta:rolling?row.rollingDelta:row.delta;
         const earlier=(before,after)=>before.flatMap((v,i)=>(after[i]??Infinity)<(v??Infinity)?[i]:[]);
         assert.deepEqual(d.earlier,earlier(a.incoming.map(t=>t.pair),incoming.map(t=>t.pair)));
         assert.deepEqual(d.earlierLab,incoming.flatMap((t,i)=>t.lab!==null&&t.lab<=horizon&&t.lab<(a.incoming[i].lab??Infinity)?[i]:[]));
         let saved=0;
         for(const [i,t] of incoming.entries()){
           assert.equal(t.scan,a.incoming[i].scan);
           assert.ok((t.lab??Infinity)<=(a.incoming[i].lab??Infinity));
           for(let w=t.week;w<=horizon;w++)saved+=Number((a.incoming[i].pair??Infinity)>w)-Number((t.pair??Infinity)>w);
         }
         assert.equal(d.saved,saved);
         assert.deepEqual(d.gained,covered.filter(n=>!a.covered.includes(n)));
         assert.deepEqual(d.advancedOriginal,people.flatMap((v,i)=>original[i].labs.some((w,j)=>w<=horizon&&w<(a.original[i].labs[j]??Infinity))?[v.name]:[]));
         for(const [i,c] of a.original.entries()){
           assert.deepEqual(original[i].scans,c.scans);
           assert.ok(c.labs.every((w,j)=>original[i].labs[j]<=w));
         }
         assert.ok(a.covered.every(n=>covered.includes(n)));
         if(rolling){
           const fixed=row.reserved;
           const incomingDates=(arr,k)=>arr.map(t=>t[k]!==null&&t[k]<=horizon?t[k]:null);
           const x=incomingDates(fixed.incoming,"pair"),y=incomingDates(incoming,"pair");
           const l=incomingDates(fixed.incoming,"lab"),r=incomingDates(incoming,"lab");
           const advanced=(a,b)=>people.flatMap((v,i)=>b[i].labs.some((w,j)=>w<=horizon&&w<(a[i].labs[j]??Infinity))?[v.name]:[]);
           assert.deepEqual(targeted?row.targetedVersusFixed:buffered?row.bufferedVersusFixed:row.versusFixed,{
             earlier:earlier(x,y),later:earlier(y,x),earlierLab:earlier(l,r),laterLab:earlier(r,l),
             advancedOriginal:advanced(fixed.original,original),delayedOriginal:advanced(original,fixed.original),
             gained:covered.filter(n=>!fixed.covered.includes(n)),lost:fixed.covered.filter(n=>!covered.includes(n)),
             saved:d.saved-row.delta.saved
           });
         }
         if(targeted&&mode==="aligned"){
           for(const [i,person] of people.entries()){
             const review=trial.reviews[i],deadline=deadlines[i];
             assert.equal(review.name,person.name);
             assert.equal(review.deadline,deadline);
             const changes=review.changes.filter(c=>c.path===path+1);
             const expected=[],fixed=row.reserved.original[i];
             const observed=w=>w<=horizon?w:null;
             for(const [j,sample] of samples.filter(t=>t.i===i).entries()){
               const before=observed(fixed.labs[j]),after=observed(original[i].labs[j]);
               if(before===after)continue;
               const usable=Number.isFinite(readMaternal(person.profile,sample.week));
               const change=!usable?0:(before??Infinity)<=deadline&&(after??Infinity)>deadline?-1:
                 (after??Infinity)<=deadline&&(before??Infinity)>deadline?1:0;
               expected.push({path:path+1,week:sample.week,before,after,usable,change});
             }
             assert.deepEqual(changes,expected);
             assert.equal(changes.reduce((n,c)=>n+c.change,0),original[i].values-fixed.values);
           }
         }
         assert.deepEqual([d.lost,d.later,d.delayedOriginal],[[],[],[]]);
         continue;
       }
       if(dynamic){
         assert.deepEqual(trial?row.standard:row.response.adaptive,{bookings,total:spend,original,incoming,ledger,covered});
         assert.equal(bookings.length,ledger.length);
         for(const [j,b] of bookings.entries()){
           if(j<cfg.lead){assert.deepEqual(b,{...weekly[j],bookedAt:null});continue;}
           const w=j-step-cfg.lead;
           const before=ledger[j-cfg.lead-1];
           let scanNeed=(before?.scan??0)+requests[0].filter(t=>t.w===w).length;
           let labNeed=(before?.lab??0)+requests[1].filter(t=>t.w===w).length;
           if(h.partner&&w>=0)scanNeed=Math.max(0,scanNeed-Math.min(h.partner.limit,Math.max(0,
             h.partner.capacity-(before?.remote??h.partner.backlog)-h.partner.other)));
           for(let v=w;v<j-step;v++){
             scanNeed=Math.max(0,scanNeed-(v<h.closed?0:bookings[v+step].scan))+
               (v< -1?0:h.other+(v===-1?h.backlog:0));
             labNeed=Math.max(0,labNeed-bookings[v+step].lab);
           }
           if(j-step<h.closed)scanNeed=0;
           const previous=bookings[j-1]??p;
           const floor=weekly[j]??post;
           const next=j===bookings.length-1?null:weekly[j+1]??post;
           const eligible=[];
           for(let scan=floor.scan;scan<=Math.min(50,Math.floor(price.credits/price.scanPrice));scan++)
             for(let lab=floor.lab;lab<=16;lab++){
               const charge=previous.scan===scan&&previous.lab===lab?0:cfg.fee;
               const cost=scan*price.scanPrice+lab*price.labPrice+charge;
               if(cost>price.credits)break;
               if(next&&(next.scan!==scan||next.lab!==lab)&&
                 next.scan*price.scanPrice+next.lab*price.labPrice+cfg.fee>price.credits)continue;
               const score=Math.max(0,scanNeed-scan)**2+Math.max(0,labNeed-lab)**2;
               eligible.push({week:j-step,bookedAt:w,scan,lab,cost,charge,score,scanNeed,labNeed});
             }
           eligible.sort((a,b)=>a.score-b.score||a.cost-b.cost||a.lab-b.lab||a.charge-b.charge);
           assert.deepEqual(b,eligible[0]);
           bookedChecks++;
         }
         if(trial)continue;
         const a=row.fixed,s=row.response;
         assert.deepEqual(s.lost,a.covered.filter(n=>!covered.includes(n)));
         assert.deepEqual(s.gained,covered.filter(n=>!a.covered.includes(n)));
         assert.deepEqual(s.earlier,incoming.flatMap((v,i)=>(v.pair??Infinity)<(a.incoming[i].pair??Infinity)?[i]:[]));
         assert.deepEqual(s.neither,incoming.flatMap((v,i)=>v.pair===null&&a.incoming[i].pair===null?[i]:[]));
         for(const [i,v] of incoming.entries())for(const k of ["lab","scan"])
           assert.ok((v[k]??Infinity)<=(a.incoming[i][k]??Infinity));
         for(const [i,v] of original.entries())for(const k of ["labs","scans"])
           assert.ok(a.original[i][k].every((w,j)=>v[k][j]<=w));
         for(const [name,series] of [["before",a.ledger],["after",ledger]])
           for(const k of ["scan","lab"])assert.equal(s[name][k],series.at(-1)[k]-series[end+step][k]);
       }else assert.deepEqual(row[key],{restore,total:spend,original,incoming,ledger,covered});
       openChecks++;
     }
     if(row.joint){
       const a=row.fixed,b=row.joint;
       assert.deepEqual(row.lost,a.covered.filter(n=>!b.covered.includes(n)));
       assert.deepEqual(row.gained,b.covered.filter(n=>!a.covered.includes(n)));
       assert.deepEqual(row.delayedLab,people.flatMap((person,i)=>a.original[i].labs.some((w,j)=>
         w<=horizon&&(b.original[i].labs[j]??Infinity)>w)?[person.name]:[]));
       const pairs=a.incoming.map((t,i)=>[t.pair??Infinity,b.incoming[i].pair??Infinity]);
       assert.deepEqual(row.neither,pairs.flatMap(([x,y],i)=>Math.min(x,y)===Infinity?[i]:[]));
       assert.deepEqual(row.earlier,pairs.flatMap(([x,y],i)=>y<x?[i]:[]));
       assert.deepEqual(row.later,pairs.flatMap(([x,y],i)=>y>x?[i]:[]));
     }
   }
   if(long&&!trial){
     const m=arrivals.matched;
     assert.equal(m.rotations.length,31);
     const expected=outcomes.map(()=>({earlier:0,later:0,neither:0,gained:0,lost:0}));
     for(const [shift,stats] of [m.own,...m.rotations].entries()){
       const roster=people.map(()=>0),missing=people.map(()=>0);
       const weekly=Array.from({length:horizon+step+1},(_,j)=>({week:j-step,scan:0,lab:0,cost:0,charge:0}));
       let cost=0,covered=0,completed=0,waiting=0,earlier=0,later=0,neither=0;
       for(let donor=0;donor<32;donor++){
         const path=(donor+32-shift)%32;
         const a=outcomes[path][path],b=outcomes[path][donor];
         cost+=b.spend;
         covered+=b.covered.length;
         waiting+=b.waiting;
         completed+=b.incoming.filter(t=>t.pair!==null).length;
         const bookings=arrivals.rows[donor].response.adaptive.bookings;
         for(const [j,w] of weekly.entries()){
           for(const k of ["scan","lab","cost","charge"])w[k]+=bookings[j][k];
         }
         if(!shift)continue;
         for(const [j,t] of a.incoming.entries()){
           const x=t.pair??Infinity,y=b.incoming[j].pair??Infinity;
           if(x<y){expected[path].earlier++;earlier++;}
           if(x>y){expected[path].later++;later++;}
           if(x===Infinity&&y===Infinity){expected[path].neither++;neither++;}
         }
         people.forEach(({name},i)=>{
           if(a.covered.includes(name)&&!b.covered.includes(name)){roster[i]++;expected[path].gained++;}
           if(b.covered.includes(name)&&!a.covered.includes(name)){missing[i]++;expected[path].lost++;}
         });
       }
       assert.deepEqual(m.weekly,weekly);
       assert.deepEqual(stats,{shift,cost,covered,completed,waiting,earlier,later,neither,gained:roster,lost:missing});
     }
     // Rebuild from independent ticket dates in case order, counting
     // pending week ends explicitly even when neither pair is observed.
     const bins=()=>({completed:Array(horizon+1).fill(0),pending:Array(horizon+2).fill(0)});
     const dist={through:horizon,own:bins(),rotated:bins(),exact:Array(horizon+1).fill(0),minimum:Array(horizon+2).fill(0),cases:[]};
     for(const [path,plans] of outcomes.entries()){
       for(const [j,own] of plans[path].incoming.entries()){
         const comparisons=[];
         const duration=t=>{
           let n=0;
           for(let w=t.week;w<=horizon&&(!Number.isFinite(t.pair)||w<t.pair);w++)n++;
           return n;
         };
         for(const [donor,plan] of plans.entries()){
           const t=plan.incoming[j];
           const group=path===donor?dist.own:dist.rotated;
           assert.equal(t.week,own.week);
           group[t.pair===null?"pending":"completed"][duration(t)]++;
           waitChecks++;
           if(duration(t)>=duration(own))continue;
           const weeks=duration(own)-duration(t);
           const lowerBound=own.pair===null;
           if(lowerBound)censoredChecks++;
           dist[lowerBound?"minimum":"exact"][weeks]++;
           comparisons.push({shift:(donor-path+32)%32,donor:donor+1,scan:t.scan,lab:t.lab,pair:t.pair,weeks,lowerBound});
         }
         if(comparisons.length){
           const pending=k=>own[k]===null||own[k]>horizon;
           const limiting=own.pair===null?[pending("scan")?"scan":"",pending("lab")?"laboratory":""].filter(Boolean).join(" and "):
             own.scan===own.lab?"both":own.lab===own.pair?"laboratory":"scan";
           dist.cases.push({path:path+1,caseNumber:j+1,own,limiting,comparisons:comparisons.sort((a,b)=>a.shift-b.shift)});
         }
       }
     }
     assert.deepEqual(m.distribution,dist);
     assert.deepEqual(m.perPath,expected);
   }
   }
   const trials=all.filter(r=>!r.labBurst);
   assert.equal(recovery.scanTrials.length,trials.length);
   function scanSlots(weekly,event,q){
     const tickets=Array.from({length:h.backlog},()=>[0,null]);
     for(let w=0;w<=end;w++){
       for(let i=0;i<h.other+(event.repeat&&w<2?cfg.extra:0);i++)tickets.push([w,null]);
       for(const i of order){
         const visit=i!==event.index?people[i].start:event.attendance==="late"?people[i].start+1:Infinity;
         if(visit===w||people[i].review===w)tickets.push([w,i]);
       }
     }
     const dates=[],byCase=people.map(()=>[]);
     let remote=h.partner?.backlog??0,slot=0,w=-1;
     const limit=Math.max(end,h.closed)+remote+(end+1)*(h.partner?.other??0)+tickets.length+1;
     for(const [arrival,index] of tickets){
       while((w<arrival||!slot)&&w<limit){
         w++;
         slot=w<h.closed?0:w>end?q.scan:weekly[w+step].scan;
         if(h.partner){
           if(w<=end)remote+=h.partner.other;
           slot+=Math.min(h.partner.limit,Math.max(0,h.partner.capacity-remote));
           remote=Math.max(0,remote-h.partner.capacity);
         }
       }
       const date=slot?w:null;
       if(slot)slot--;
       dates.push(date);
       if(index!==null)byCase[index].push(date);
     }
     const queued=dates.filter(x=>x===null||x>end).length;
     const unresolved=dates.filter(x=>x===null).length;
     const finalScan=dates.at(-1)??null;
     const finish=unresolved||q.unresolved?null:Math.max(end,finalScan,...q.jobs.map(j=>j.processed));
     const prev=weekly.at(-1);
     const charge=prev.scan===q.scan&&prev.lab===q.lab?0:cfg.fee;
     const tailCost=finish===null?null:(finish-end)*(q.scan*price.scanPrice+q.lab*price.labPrice)+(finish>end?charge:0);
     return {dates,summary:{queued,unresolved,finalScan,finish,tailCost,byCase}};
   }
   let worst=0;
   for(const [n,event] of trials.entries()){
     const row=recovery.scanTrials[n];
     assert.deepEqual([row.index,row.attendance,row.repeat],[event.index,event.attendance,event.repeat]);
     const before=scanSlots(plan.weekly,event,base);
     assert.deepEqual(row.baseline,before.summary);
     for(const [key,option] of [["timed",timed],["guarded",recovery.guarded],["joint",joint]]){
       if(!option){assert.equal(row[key],null);continue;}
       const {summary,dates}=scanSlots(option.weekly,event,tail(option.weekly,0));
       const later=dates.filter((v,i)=>(v??Infinity)>(before.dates[i]??Infinity)).length;
       assert.deepEqual(row[key],{...summary,later});
       drainsChecked++;
       if(key==="joint"){
         assert.equal(later+summary.unresolved,0);
         for(const [i,q] of recovery.joint.labs.entries()){
           const finish=Math.max(end,summary.finalScan,...q.jobs.map(j=>j.processed));
           const prev=joint.weekly.at(-1);
           const charge=prev.scan===q.scan&&prev.lab===q.lab?0:cfg.fee;
           worst=Math.max(worst,joint.total+(finish-end)*(q.scan*price.scanPrice+q.lab*price.labPrice)+(finish>end?charge:0));
         }
       }
     }
   }
   if(joint){
     assert.equal(joint.worstCost,worst);
     assert.equal(joint.overBy,0);
     for(const [i,f] of recovery.followup.entries()){
       const q=tail(joint.weekly,f.burst);
       assert.deepEqual(q,recovery.joint.labs[i]);
       assert.equal(q.unresolved,0);
       assert.ok(q.jobs.every((j,k)=>j.release<=(f.baseline.jobs[k].release??Infinity)));
     }
   }
   const distinct=new Set();
   for(const [k,o] of [...recovery.options,timed,...(joint?[joint]:[])].entries()){
     assert.equal(o.weekly.length,plan.weekly.length);
     if(o!==timed&&o!==joint)assert.ok(!distinct.has(JSON.stringify(o.weekly)));
     distinct.add(JSON.stringify(o.weekly));
     let prev=p,peak=0,total=0;
     for(const [j,b] of o.weekly.entries()){
       const base=plan.weekly[j];
       assert.equal(b.week,base.week);
       assert.ok(b.scan<=50&&b.lab<=16);
       if(j<plan.lead)assert.deepEqual(b,base);
       if(o!==timed&&o!==joint){
       const late=o.releaseLate&&j>=plan.lead&&b.week+inputs.blood.hold>end;
       assert.equal(b.lab,late?0:o.restoreLab?p.lab:base.lab);
       if(late&&b.week>=h.closed){
         assert.ok(b.scan>=base.scan);
         if(b.scan>base.scan)assert.ok(b.scan*price.scanPrice+cfg.fee<=price.credits);
         assert.ok(b.scan===50||(b.scan+1)*price.scanPrice+cfg.fee>price.credits);
       }else assert.equal(b.scan,base.scan+(b.week>=h.closed&&j>=plan.lead?o.extraScan:0));
       }
       const fee=b.scan===prev.scan&&b.lab===prev.lab?0:cfg.fee;
       assert.equal(b.charge,fee);
       assert.equal(b.cost,fee+b.scan*price.scanPrice+b.lab*price.labPrice);
       total+=b.cost;
       peak=Math.max(peak,b.cost);
       prev=b;
     }
     assert.deepEqual([o.peak,o.total,o.overBy],[peak,total,Math.max(0,peak-price.credits)]);
     assert.equal(o.rows.length,missed.length);
     let affected=0,recovered=0,covered=0;
     for(const [j,r] of o.rows.entries()){
       const event=missed[j];
       assert.deepEqual([r.index,r.labBurst,r.repeat],[event.index,event.labBurst,event.repeat]);
       const a=replay(event,o.weekly),b=replay({...event,attendance:"late"},o.weekly);
       assert.deepEqual(r.absent,a);
       assert.deepEqual(r.retry,b);
       if(!k)assert.deepEqual(a,event.planned);
       const name=result.names[r.index];
       assert.equal(r.recovered,b.covered.includes(name)&&!a.covered.includes(name));
       assert.deepEqual(r.displaced,a.covered.filter(n=>!b.covered.includes(n)));
       const later=[],lost=[];
       for(const [i,n] of result.names.entries()){
         if(i===r.index||a.firstBoth[i]===null)continue;
         if(b.firstBoth[i]===null)lost.push(n);
         else if(b.firstBoth[i]>a.firstBoth[i])later.push(n);
       }
       assert.deepEqual(r.later,later);
       assert.deepEqual(r.lostPair,lost);
       if(later.length||lost.length||r.displaced.length)affected++;
       if(r.recovered)recovered++;
       if(b.covered.includes(name))covered++;
       retries++;
     }
     assert.deepEqual([o.affected,o.recovered,o.covered],[affected,recovered,covered]);
     affectedTrials+=affected;
   }
   assert.deepEqual(recovery.options[0].weekly,plan.weekly);
   assert.equal(result.lossCount,result.unseen.filter(r=>r.lost.length).length);
   assert.equal(result.delayCount,result.unseen.filter(r=>r.delayed.length).length);
 }
 const slots=[];
 for(let a=0;a<=50;a++)for(let b=0;b<=16;b++)
   if(a*price.scanPrice+b*price.labPrice<=price.credits)slots.push([a,b]);
 assert.deepEqual(stress.plans.map(p=>[p.scan,p.lab]),slots);
 assert.equal(stress.scenarios,(end+2)*(end+step+2));
 for(const p of stress.plans){
   assert.equal(p.cost,p.scan*price.scanPrice+p.lab*price.labPrice);
   const outcomes=[];
   const floors=Array.from({length:end+step+1},(_,i)=>({week:i-step,scan:0,lab:0}));
   for(let a=-1;a<=end;a++)for(let b=-step-1;b<=end;b++){
     const surge=a<0?null:a,pause=b< -step?null:b;
     const scanLine=Array(h.backlog).fill(null),labLine=[],scans=people.map(()=>0),labs=people.map(()=>0);
     let remote=h.partner?.backlog??0;
     for(let w=-step;w<=end;w++){
       labLine.push(...samples.filter(j=>j.start===w));
       const floor=floors[w+step];
       if(pause===null||w<pause||w>=pause+cfg.duration)
         floor.lab=Math.max(floor.lab,Math.min(p.lab,labLine.length));
       if(pause===null||w<pause||w>=pause+cfg.duration)
         for(const job of labLine.splice(0,p.lab)){
           if(w+inputs.blood.hold<=deadlines[job.i]&&readMaternal(people[job.i].profile,job.week)!==null)labs[job.i]++;
         }
       if(w<0)continue;
       scanLine.push(...Array(h.other+(w===surge?cfg.extra:0)).fill(null));
       scanLine.push(...order.filter(i=>people[i].start===w||people[i].review===w));
       const pending=scanLine.length;
       let availableHelp=0;
       const served=scanLine.splice(0,w<h.closed?0:p.scan);
       if(h.partner){
         remote+=h.partner.other;
         const used=Math.min(remote,h.partner.capacity);
         remote-=used;
         availableHelp=Math.min(h.partner.limit,h.partner.capacity-used);
         served.push(...scanLine.splice(0,Math.min(h.partner.limit,h.partner.capacity-used)));
       }
       if(w>=h.closed)floor.scan=Math.max(floor.scan,Math.min(p.scan,pending-availableHelp));
       for(const i of served)if(i!==null&&w<=deadlines[i])scans[i]++;
     }
     const covered=people.filter((_,i)=>labs[i]&&scans[i]&&(cfg.measure==="both"||scans[i]===6&&labs[i]===due[i])).map(v=>v.name);
     outcomes.push({surge,pause,cases:covered});
     checks++;
   }
   if(p===stress.winners[0]){
     if(cfg.lead||cfg.fee)verifyTrials(p,stress.adaptive.protectedPlan);
     if(cfg.lead||cfg.fee)verifyProtection(stress.adaptive.protectedPlan,p,price,floors,outcomes,cfg);
     else assert.ok(!stress.adaptive.protectedPlan);
     assert.deepEqual(stress.adaptive.rows.map(row=>row.fixed),outcomes.map(x=>x.cases));
   }
   const base=outcomes[0].cases;
   assert.equal(p.baseline,base.length);
   assert.equal(p.total,outcomes.reduce((sum,v)=>sum+v.cases.length,0));
   assert.equal(p.worst,Math.min(...outcomes.map(v=>v.cases.length)));
   assert.deepEqual(p.witness,outcomes.find(v=>v.cases.length===p.worst));
   assert.deepEqual(p.always,base.filter(n=>outcomes.every(v=>v.cases.includes(n))));
   assert.equal(p.unchanged,outcomes.filter(v=>v.cases.join()===base.join()).length);
 }
 let pool=stress.plans;
 for(const field of ["worst","total","cost"]){
   const target=(field==="cost"?Math.min:Math.max)(...pool.map(p=>p[field]));
   pool=pool.filter(p=>p[field]===target);
 }
 assert.deepEqual(stress.winners,pool);
 function outcomesCount(){return stress.surges.length*stress.pauses.length;}
 for(const a of [stress.adaptive,stress.committed,stress.calendar].filter(Boolean)){
 const advance=a!==stress.adaptive;
 const lookup=new Map(a.rows.map(r=>[JSON.stringify([r.surge,r.pause]),r]));
 let fees=0;
 const prefixes=new Map();
 let before=0,after=0;
 assert.equal(a.rows.length,outcomesCount());
 for(const row of a.rows){
   const line=[],lab=[],served=people.map(()=>0),values=people.map(()=>0);
   let remote=h.partner?.backlog??0,spend=0;
   assert.equal(row.weekly.length,end+step+1);
   for(const [j,log] of row.weekly.entries()){
     const w=j-step;
     assert.equal(log.week,w);
     const key=JSON.stringify([w,row.surge<=w?row.surge:null,row.pause<=w?row.pause:null]);
     if(prefixes.has(key)){assert.deepEqual(log,prefixes.get(key));prefixChecks++;}
     else prefixes.set(key,log);
     lab.push(...samples.filter(t=>t.start===w));
     let help=0;
     if(w>=0){
       if(!w)line.push(...Array(h.backlog).fill(null));
       line.push(...Array(h.other+(w===row.surge?cfg.extra:0)).fill(null));
       line.push(...order.filter(i=>people[i].start===w||people[i].review===w));
       if(h.partner){
         remote+=h.partner.other;
         const used=Math.min(remote,h.partner.capacity);
         remote-=used;
         help=Math.min(line.length,h.partner.limit,h.partner.capacity-used);
       }
     }
     const paused=row.pause!==null&&w>=row.pause&&w<row.pause+cfg.duration;
     const scanNeed=w<h.closed?0:line.length-help,labNeed=paused?0:lab.length;
     let choice;
     if(advance&&j<cfg.lead){
       const {scan,lab,cost}=pool[0];
       choice={scan,lab,cost,charge:0,bookedAt:null};
     }else{
       let seen=advance&&cfg.lead?row.weekly[j-cfg.lead]:{scanNeed,labNeed};
       let prediction={};
       if(a===stress.calendar){
         // Delete only events not observed by the booking week. The actual
         // queues in that paired run are an oracle for the no-new-shock forecast.
         const decision=w-cfg.lead;
         const key=JSON.stringify([row.surge,row.pause].map(t=>t!==null&&t>decision?null:t));
         const paired=lookup.get(key).weekly[j];
         assert.deepEqual([log.scan,log.lab,log.cost],[paired.scan,paired.lab,paired.cost]);
         seen={scanNeed:paired.scanNeed,labNeed:paired.labNeed};
         prediction={forecast:seen};
       }
       const prev=row.weekly[j-1]??pool[0];
       const choices=[];
       for(const [scan,blood] of slots){
         const charge=advance&&(prev.scan!==scan||prev.lab!==blood)?cfg.fee:0;
         const cost=price.scanPrice*scan+price.labPrice*blood+charge;
         if(cost>price.credits)continue;
         const x=Math.min(scan,seen.scanNeed),y=Math.min(blood,seen.labNeed);
         choices.push({kept:Math.min(pool[0].scan,x)+Math.min(pool[0].lab,y),jobs:x+y,
           scan,lab:blood,cost,charge});
       }
       choices.sort((x,y)=>y.kept-x.kept||y.jobs-x.jobs||x.cost-y.cost||x.lab-y.lab);
       const {scan,lab:blood,cost,charge}=choices[0];
       choice={scan,lab:blood,cost,...(advance?{charge,bookedAt:w-cfg.lead,...prediction}:{})};
       fees+=charge;
     }
     for(const i of line.splice(0,(w<h.closed?0:choice.scan)+help))if(i!==null&&w<=deadlines[i])served[i]++;
     for(const t of lab.splice(0,paused?0:choice.lab))
       if(w+inputs.blood.hold<=deadlines[t.i]&&readMaternal(people[t.i].profile,t.week)!==null)values[t.i]++;
     assert.deepEqual(log,{week:w,paused,help,scanNeed,labNeed,...choice,scanRemaining:line.length,labRemaining:lab.length});
     spend+=choice.cost;
     if(w<0)before+=choice.cost;else after+=choice.cost;
     adaptiveChecks++;
   }
   assert.equal(spend,row.cost);
   assert.deepEqual(row.covered,people.filter((p,i)=>served[i]&&values[i]&&
     (cfg.measure==="both"||served[i]===6&&values[i]===due[i])).map(p=>p.name));
 }
 assert.equal(a.meanBeforeScan,before/(a.rows.length*step));
 assert.equal(a.meanFromScan,after/(a.rows.length*(end+1)));
 assert.equal(a.meanWeeklyCost,(before+after)/(a.rows.length*a.weeks));
 assert.equal(a.improved,a.rows.filter(x=>x.covered.length>x.fixed.length).length);
 assert.equal(a.worse,a.rows.filter(x=>x.covered.length<x.fixed.length).length);
 assert.equal(a.worst,Math.min(...a.rows.map(x=>x.covered.length)));
 assert.deepEqual(a.always,people.map(p=>p.name).filter(n=>a.rows.every(x=>x.covered.includes(n))));

 if(advance)assert.equal(a.fees,fees);
 }
}
verify(example);
assert.deepEqual(withCapacityStress(example,{...settings,lead:0,fee:0}),example);
for(const patch of [{lead:-1},{lead:4},{lead:1.5},{fee:null},{fee:11},{fee:-1}])
 assert.throws(()=>withCapacityStress(example,{...settings,...patch}),RangeError);
const delayed=withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits:10}),{...settings,lead:1,fee:2});
verify(delayed);
assert.equal(delayed.stress.committed.worst,0);
assert.equal(delayed.stress.committed.worse,60);
const firstSurge=delayed.stress.committed.rows.find(r=>r.surge===0&&r.pause===null);
assert.deepEqual([firstSurge.fixed.length,firstSurge.covered.length],[6,0]);
assert.deepEqual(firstSurge.weekly.slice(4,6).map(w=>[w.bookedAt,w.scanNeed,w.scan,w.charge]),
 [[-1,38,0,0],[0,41,3,2]]);
assert.deepEqual(sharedPregnancies(delayed.inputs),delayed);
const projected=delayed.stress.calendar.rows.find(r=>r.surge===0&&r.pause===null);
assert.deepEqual(projected.weekly[4].forecast,{scanNeed:33,labNeed:2});
assert.deepEqual([projected.weekly[4].scanNeed,projected.weekly[4].scan,projected.covered.length],[38,3,1]);
assert.equal(delayed.stress.calendar.worst,1);
assert.equal(delayed.stress.calendar.worse,60);
const noFee=withCapacityStress(delayed,{...settings,lead:1,fee:0});
verify(noFee);
assert.equal(noFee.stress.calendar.worst,5);
assert.equal(noFee.stress.calendar.worse,0);
assert.ok(!example.stress.calendar);


const partner=sharedPregnancies({...input,pairs:2,interval:1,offset:-1,hospital:{...input.hospital,closed:1,
 partner:{capacity:7,backlog:9,other:4,limit:3,shared:true}},blood:{capacity:1,hold:0}});
for(const [lead,fee] of [[3,10],[2,0],[0,2],[1,2]])verify(withCapacityStress(partner,{...settings,lead,fee,offset:2}));
for(const order of [0,1,2,3])verify(withCapacityStress(partner,{...settings,lead:2,fee:1,order,offset:2,duration:4,measure:"complete"}));
verify(withCapacityStress(withCapacityPrices(partner,{...input.capacityPrices,credits:0}),settings));
for(const patch of [{order:4},{offset:4},{measure:"invalid"},{extra:0},{duration:5},{duration:1.5}])
 assert.throws(()=>withCapacityStress(example,{...settings,...patch}),RangeError);

const lower=withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits:10}),settings);
verify(lower);
assert.equal(lower.stress.adaptive.improved,4);
assert.equal(lower.stress.adaptive.worst,6);

const spare=withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits:15}),{...settings,lead:1,fee:2});
verify(spare);
assert.equal(spare.stress.adaptive.protectedPlan.saved,26);
assert.equal(delayed.stress.adaptive.protectedPlan.changes,0);
verify(withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits:0}),{...settings,lead:3,fee:10}));

const unseen=withCapacityStress(example,{...settings,lead:1,fee:0});
verify(unseen);
const trial=unseen.stress.adaptive.protectedPlan.holdout;
assert.deepEqual([trial.unseen.length,trial.lossCount,trial.delayCount],[101,30,47]);
const witness=trial.unseen.find(t=>!t.repeat&&t.labBurst===6&&t.index===null);
assert.deepEqual(witness.lost,["Clover 2"]);
assert.deepEqual(witness.delayed,["Aster 1"]);
for(const credits of [15,16]){
 const trialReport=withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits}),{...settings,lead:1,fee:0});
 verify(trialReport);
 const t=trialReport.stress.adaptive.protectedPlan.holdout.recovery.timed;
 assert.equal(t.search.winner.covered,7);
 assert.equal(t.search.challenge.filter(r=>r.lost.length).length,credits===15?30:0);
 if(credits===16){
   assert.deepEqual(t.search.winner.window,{start:2,end:4,add:3});
   const routine=trialReport.stress.adaptive.protectedPlan.holdout.recovery.followup[0];
   assert.deepEqual([routine.timed.queued,routine.timed.delayed.length,routine.timed.finalRelease,routine.baseline.finalRelease],[5,6,9,9]);
   assert.deepEqual(routine.guarded.delayed,[]);
 }
}
const jointExample=withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits:17}),{...settings,lead:1,fee:0});
verify(jointExample);
const combined=jointExample.stress.adaptive.protectedPlan.holdout.recovery;
assert.deepEqual([combined.joint.choice.covered,combined.joint.choice.worstCost],[21,214]);
assert.deepEqual([combined.scanTrials[0].baseline.queued,combined.scanTrials[0].joint.queued],[44,35]);
const higherLimit=withCapacityStress(withCapacityPrices(example,{...input.capacityPrices,credits:20}),{...settings,lead:1,fee:0});
const lateReview=sharedPregnancies({...input,interval:1,blood:{...input.blood,hold:0},
 capacityPrices:{...input.capacityPrices,credits:20},stress:{...settings,offset:3,lead:1,fee:0}});
verify(lateReview);
const changedReports=lateReview.stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.reserveTrials[4].reviews;
assert.equal(changedReports.flatMap(r=>r.changes.filter(c=>c.change<0)).length,2);
assert.ok(changedReports.find(r=>r.name==="Clover 3").changes.some(c=>
 c.path===29&&c.week===32&&c.before===9&&c.after===10&&c.change===-1));
let prefixes;
for(const interval of [0,1,2]){
 const model=interval===0?higherLimit:sharedPregnancies({...input,interval,
   capacityPrices:{...input.capacityPrices,credits:20},stress:{...settings,lead:1,fee:0}});
 verify(model);
 const stream=model.stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.reserveTrials[4];
 const draws=stream.tests.map(t=>[t.arrivals.slice(0,31),t.visits.map((w,i)=>w===null?null:w-Math.floor(i/2)*interval)]);
 prefixes??=draws;
 assert.deepEqual(draws,prefixes);
 const rows=["standard","reserved","rolling","buffered","targeted"].map(key=>{
   let credits=0,completed=0,later=0,waiting=0,incoming=0;
   for(const t of stream.tests){
     for(const b of t[key].bookings)if(b.week<=30)credits+=2*b.scan+b.lab;
     for(const [i,x] of t[key].incoming.entries()){
       if(x.week>30)continue;
       incoming++;
       const ready=x.pair??Infinity,fixed=t.reserved.incoming[i].pair??Infinity;
       if(ready<=30)completed++;
       if(fixed<=30&&ready>fixed)later++;
       for(let week=x.week;week<=30;week++)if(week<ready)waiting++;
     }
   }
   return {key,credits,completed,later,waiting,incoming};
 });
 assert.deepEqual(stream.common,{cutoff:30,rows});
 assert.deepEqual(rows[4].later,[13,90,315][interval]);
}
const higher=higherLimit.stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.matched;
assert.equal(higher.rotations.reduce((n,r)=>n+r.later,0),12);
assert.ok(higher.own.waiting<higher.rotations.reduce((n,r)=>n+r.waiting,0)/higher.rotations.length);
console.log(drainsChecked,"scan clearances and joint booking costs matched");
console.log(windowsChecked,"affordable schedules and",challengesChecked,"excluded workload trials matched");
console.log(checks,"fixed-plan scenario replays, exact case sets, costs and ties matched");
console.log(adaptiveChecks,"adaptive bookings and",prefixChecks,"identical observed histories passed");
console.log(protectedChecks,"protected roster checks and backward minimum-cost search passed");
console.log(trialChecks,"frozen trial pairs matched dated service slots");

assert.deepEqual(trial.recovery.options.slice(0,4).map(o=>[o.recovered,o.overBy]),[[0,0],[0,2],[20,4],[20,6]]);
assert.equal(trial.recovery.options[6].recovered,21);
assert.ok(affectedTrials>0);
console.log(retries,"rebooking comparisons matched including",affectedTrials,"with other cases affected");

console.log(tailsChecked,"post-review laboratory schedules matched independent service slots");

assert.equal(combined.arrivals.rows.filter(r=>r.lost.length).length,7);
assert.equal(combined.arrivals.rows.flatMap(r=>r.neither).length,355);
console.log(openChecks,"continuing admission paths matched independent ticket assignments");

console.log(bookedChecks,"adaptive decisions matched exhaustive affordable allocations");

const matched=combined.arrivals.sustained.matched;
assert.equal(matched.own.waiting,4547);
assert.ok(matched.rotations.every(r=>r.waiting>matched.own.waiting&&r.covered===204&&r.cost===16186));
console.log(rotationChecks,"matched workload and schedule combinations independently replayed");

assert.equal(higher.distribution.cases.length,6);
assert.equal(higher.distribution.exact[1],12);
for(const c of higher.distribution.cases){
 assert.equal(c.limiting,"laboratory");
 assert.deepEqual(c.own,{week:3,scan:5,lab:6,pair:6});
 assert.equal(c.comparisons.length,2);
 assert.ok(c.comparisons.every(t=>t.lab===5&&t.scan===5));
}
console.log(waitChecks,"independent incoming waits checked including",censoredChecks,"lower bounds");

// Isolate the week-three laboratory slot on the six identified paths.
// All scan bookings remain unchanged and this fixture has no switching fee.
const affectedPaths=higherLimit.stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.rows;
assert.equal(higherLimit.inputs.stress.fee,0);
for(const c of higher.distribution.cases){
 const r=affectedPaths[c.path-1];
 const bookings=r.response.adaptive.bookings;
 const w3=bookings.find(b=>b.week===3);
 assert.deepEqual([w3.scan,w3.lab,w3.cost],[8,3,19]);
 for(const v of c.comparisons)
   assert.equal(affectedPaths[v.donor-1].response.adaptive.bookings.find(b=>b.week===3).lab,4);
 function release(extra){
   const line=[];
   let seen=0;
   for(const b of bookings){
     for(const job of higherLimit.blood.work)if(job.submitted===b.week)line.push(null);
     for(let k=0;k<(r.arrivals[b.week]??0);k++)line.push(++seen);
     const added=b.week===3?extra:0;
     assert.ok(b.cost+added*higherLimit.inputs.capacityPrices.labPrice<=20);
     const served=line.splice(0,b.lab+added);
     if(served.includes(c.caseNumber))return b.week+higherLimit.inputs.blood.hold;
   }
 }
 assert.equal(release(0),6);
 assert.equal(release(1),5);
}
console.log("Six isolated laboratory slot replays moved release from week six to five");

assert.deepEqual(higherLimit.stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.reserveTrials.map(stream=>[
 stream.tests.flatMap(t=>t.delta.earlier).length,
 stream.tests.reduce((n,t)=>n+t.reserved.total-t.standard.total,0)
]),[[20,221],[123,155],[228,217],[115,200],[71,185]]);
console.log(reserveChecks,"prospective reserve decisions and ticket outcomes passed");

const demandTrials=higherLimit.stress.adaptive.protectedPlan.holdout.recovery.arrivals.sustained.reserveTrials;
assert.deepEqual(demandTrials.map(s=>[s.tests.flatMap(t=>t.versusFixed.later).length,
 s.tests.reduce((n,t)=>n+t.reserved.total-t.rolling.total,0),
 s.tests.flatMap(t=>t.versusFixed.delayedOriginal).length]),[[3,38,0],[6,16,2],[228,71,21],[78,47,6],[33,43,6]]);
assert.ok(demandTrials[2].tests.every(t=>t.versusFixed.later.length>0));

assert.deepEqual(demandTrials.map(s=>[s.tests.flatMap(t=>t.bufferedVersusFixed.later).length,
 s.tests.reduce((n,t)=>n+t.reserved.total-t.buffered.total,0),
 s.tests.flatMap(t=>t.bufferedVersusFixed.delayedOriginal).length]),[[3,24,0],[2,9,0],[84,25,0],[31,19,0],[18,15,0]]);
const varying=demandTrials[3].tests;
assert.deepEqual(Array.from({length:9},(_,i)=>varying.filter(t=>t.phases[1].start===i+1)
 .flatMap(t=>t.bufferedVersusFixed.later).length),[0,0,0,0,0,11,20,0,0]);
console.log("Variable surge timing and buffered reserve comparisons passed");
