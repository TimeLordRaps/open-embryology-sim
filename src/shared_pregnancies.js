"use strict";

function scanCalendar(people,hospital,interleave,reverse,slots,surgeStart=null,extra=0){
 const {backlog,other,closed,partner}=hospital;
 const last=Math.max(...people.map(p=>p.start+40-p.first));
   const ledger=[],tickets=[];
   let entered=backlog,done=0,remote=partner?.backlog??0;
   const order=people.map((_,i)=>i);
   if(reverse)order.reverse();
   for(let week=0;week<=last;week++){
     const opening=entered-done;
     const demand=other+(week===surgeStart?extra:0);
     entered+=demand;
     const jobs=[];
     for(const i of order){
       const p=people[i];
       if(week!==p.start&&week!==p.review)continue;
       for(let m=0;m<3;m++)jobs.push({i,visit:week===p.start?0:1,m});
     }
     if(interleave)jobs.sort((a,b)=>a.m-b.m);
     for(const job of jobs)tickets.push({...job,rank:++entered,submitted:week,released:null});
     const local=week<closed?0:slots;
     let help=0,own=0;
     if(partner){
       remote+=partner.other;
       own=Math.min(remote,partner.capacity);
       remote-=own;
       help=Math.min(partner.limit,partner.capacity-own,Math.max(0,entered-done-local));
     }
     const completed=Math.min(entered-done,local+help);
     done+=completed;
     for(const job of tickets)if(job.released===null&&job.rank<=done)job.released=week;
     ledger.push({week,opening,other:demand,added:jobs.length,local,help,own,remote,completed,waiting:entered-done});
   }
   return {ledger,tickets,order};
 }

// Compare the four existing orders and a fifth that mirrors each
// alternate measurement group. No forecast or outcome affects the order.
// Only the schedule and model widths enter this fixed-capacity search.
function rosterFrontier(plans,offset,metric){
 const width=c=>c.reviews[offset].metrics[metric].width;
 const rows=plans.map(plan=>{
   const changes=plan.cases.map((c,i)=>{
     const base=plans[0].cases[i];
     return {name:c.name,wait:c.wait-base.wait,width:width(c)-width(base),
       visible:c.reviews[offset].visible-base.reviews[offset].visible};
   });
   const widths=plan.cases.map(width);
   const objectives=[plan.maximum,plan.waitGap,Math.round(1000*widths.reduce((a,b)=>a+b,0)/widths.length),
     Math.round(1000*Math.max(...widths))];
   if(!objectives.every(Number.isFinite))throw RangeError("Invalid schedule objectives");
   return {name:plan.name,objectives,changes};
 });
 return rows.map(row=>({...row,dominatedBy:rows.filter(other=>
   other.objectives.every((v,i)=>v<=row.objectives[i])&&
   other.objectives.some((v,i)=>v<row.objectives[i])).map(x=>x.name)}));
}

function compareRoster(report,expanded=false){
 const steps=rosterSteps(report,expanded);
 let step;
 do{step=steps.next();}while(!step.done);
 return step.value;
}

function* rosterSteps(report,expanded){
 const {people,inputs,schedules}=report;
 const run=typeof module==="undefined"?scannerStudy:require("./scanner_cohort").scannerStudy;
 const ledger=structuredClone(schedules[0].ledger),end=ledger.at(-1).week;
 const sum=f=>ledger.reduce((n,w)=>n+f(w),0);
 const resources={localOffered:sum(w=>w.local),localUsed:sum(w=>w.completed-w.help),
   partnerUsed:sum(w=>w.help),waitingAtEnd:ledger.at(-1).waiting};
 const mirrored=structuredClone(schedules[2].tickets);
 const groups=new Map();
 for(const t of mirrored){
   if((t.visit+t.m)%2===0)continue;
   const key=[t.submitted,t.visit,t.m].join("/");
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(t);
 }
 for(const tickets of groups.values()){
   const ids=tickets.map(t=>t.i).reverse();
   tickets.forEach((t,j)=>{t.i=ids[j];});
 }
 const names=["Grouped forward","Grouped reverse","Alternating forward","Alternating reverse","Mirrored"];
 const orders=[...schedules.map(s=>s.tickets),mirrored];
 if(expanded){
   // One direction per measurement and visit, fixed across submission weeks.
   const identity=list=>list.map(t=>t.i+"/"+t.visit+"/"+t.m).join(",");
   const seen=new Set(orders.map(identity));
   for(let mask=0;mask<64;mask++){
     const list=structuredClone(schedules[2].tickets),blocks=new Map();
     for(const t of list){
       if(!(mask&(1<<(3*t.visit+t.m))))continue;
       const key=[t.submitted,t.visit,t.m].join("/");
       if(!blocks.has(key))blocks.set(key,[]);
       blocks.get(key).push(t);
     }
     for(const block of blocks.values()){
       const reversed=block.map(t=>t.i).reverse();
       block.forEach((t,i)=>{t.i=reversed[i];});
     }
     const key=identity(list);
     if(seen.has(key))continue;
     seen.add(key);
     const label=Array.from({length:6},(_,i)=>mask&(1<<i)?"R":"F").join("");
     names.push(label.slice(0,3)+" / "+label.slice(3));
     orders.push(list);
   }
 }
 const cache=people.map(()=>new Map());
 const plans=[];
 for(const [index,tickets] of orders.entries()){
   function forecast(p,i){
     const dates=[Array(3).fill(null),Array(3).fill(null)];
     let wait=0,pending=0;
     for(const t of tickets)if(t.i===i){
       wait+=(t.released??end+1)-t.submitted;
       if(t.released===null){pending++;continue;}
       const week=p.first+t.released-p.start;
       if(week<=40)dates[t.visit][t.m]=week;
     }
     // Widths and size forecasts depend on visibility at each review.
     const pattern=JSON.stringify(dates.flat().map(w=>w===null||w>=p.first+2*inputs.step?null:Math.max(w,p.first+inputs.step)));
     if(cache[i].has(pattern))return {...cache[i].get(pattern),dates,wait,pending};
     const key=JSON.stringify(dates);
     const study=schedules.map(s=>s.results[i].study).find(s=>JSON.stringify(s.inputs.reportWeeks)===key)
       ??run({...schedules[0].results[i].study.inputs,reportWeeks:dates});
     const reviews=Array.from({length:inputs.step},(_,offset)=>{
       const week=p.first+inputs.step+offset;
       const revision=study.example.revisions.findLast(r=>r.week<=week);
       return {week,visible:revision.visible.flat().filter(v=>v!==null).length,
         metrics:revision.metrics.map(({metric,width,absolute,covered,stress})=>({metric,width,absolute,covered,stress}))};
     });
     const entry={name:p.name,dates,wait,pending,reviews,count:study.count};
     cache[i].set(pattern,entry);
     return entry;
   }
   const cases=[];
   for(const [i,p] of people.entries()){
     yield {index,total:orders.length};
     cases.push(forecast(p,i));
   }
   const waits=cases.map(c=>c.wait),maximum=Math.max(...waits);
   const waitGap=maximum-Math.min(...waits);
   plans.push({name:names[index],tickets:structuredClone(tickets),cases,maximum,waitGap,
     finalGap:cases.some(c=>c.pending)?null:waitGap,totalWait:waits.reduce((a,b)=>a+b,0)});
 }
 if(plans.some(s=>s.totalWait!==plans[0].totalWait))throw Error("A queue order changed total observed waiting");
 const {capacityPrices,stress,...settings}=inputs;
 const access=inputs.blood?rosterAccess(report,plans):null;
 return {version:"0.224.0",inputs:structuredClone(settings),expanded,ledger,resources,schedules:plans,...(access?{access}:{}),
   frontiers:plans[0].cases[0].reviews.map((r,i)=>r.metrics.map((_,m)=>rosterFrontier(plans,i,m))),
   scope:"Fictional reporting schedules. Expanded orders use F for forward and R for reverse in head, abdomen and femur order, first visit then second. Frontiers indexed by review offset then measurement. Minimize maximum observed wait, observed wait gap, mean width and maximum width. Waits use report-weeks and objective widths use thousandths of a millimetre. Changes relative to grouped forward use report-weeks, millimetres and reading counts. Wait sums weeks outstanding across six reports per case through the last hospital week. Null final gap means at least one report remains pending. Local and partner consumption include background work. Case dates and reviews use gestational weeks. Width spans the middle 80% forecast range. Width and mean absolute error are in millimetres. Stress rows vary the generated correlation of reading errors between visits, holding the forecast model fixed. Lost and gained count paired paths leaving and entering the interval relative to matching assumptions. Covered counts synthetic outcomes inside that range. No clinical validation."};
}

// Exchange only same-visit, same-measurement tickets submitted together.
// Each rank still consumes its original service slot, including partner help.
function slotChoices(report,{queue,selected,review}){
 const person=report.people[selected],schedule=report.schedules[queue];
 if(!Number.isInteger(queue)||!schedule||!Number.isInteger(selected)||!person||
    !Number.isInteger(review)||review<person.first+report.inputs.step||review>=person.first+2*report.inputs.step)
   throw RangeError("Invalid queue, case or review");
 const cutoff=person.start+review-person.first;
 const choices=[];
 for(const a of schedule.tickets){
   if(a.i!==selected||a.released===null||a.released<=cutoff||person.first+a.released-person.start>40)continue;
   for(const b of schedule.tickets){
     const donor=report.people[b.i];
     if(b.i===selected||a.submitted!==b.submitted||a.visit!==b.visit||a.m!==b.m||
        b.released===null||b.released>cutoff||donor.first+a.released-donor.start>40)continue;
     choices.push({ticket:3*a.visit+a.m,peer:b.i,from:a.released,to:b.released});
   }
 }
 return choices;
}

function replayExchange({settings,options}){
 return exchangeSlots(sharedPregnancies(settings),options);
}

function exchangeSlots(report,request){
 const {queue,selected,review,metric,visit,persistence,correlation,ticket,peer}=request;
 const options={queue,selected,review,metric,visit,persistence,correlation,ticket,peer};
 const choice=slotChoices(report,options).find(v=>v.ticket===ticket&&v.peer===peer);
 if(!choice||![0,1].includes(visit))throw RangeError("No eligible slot exchange");
 const replay=typeof module==="undefined"?earlierReports:require("./scanner_cohort").earlierReports;
 const schedule=report.schedules[queue],tickets=structuredClone(schedule.tickets);
 const [a,b]=[selected,peer].map(i=>tickets.find(t=>t.i===i&&t.visit*3+t.m===ticket));
 [a.rank,b.rank]=[b.rank,a.rank];
 [a.released,b.released]=[b.released,a.released];
 const cutoff=report.people[selected].start+review-report.people[selected].first;
 const cases=[a,b].map(t=>{
   const p=report.people[t.i],study=schedule.results[t.i].study;
   const local=w=>p.first+w-p.start;
   const before=study.inputs.reportWeeks[t.visit][t.m],after=local(t.released);
   const weeks=structuredClone(study.inputs.reportWeeks);
   weeks[t.visit][t.m]=after;
   // Use only the original forecast of each schedule. No other reports
   // are accelerated. The two runs share growth and observation seeds.
   function run(reportWeeks){
     return replay({study:{...study.inputs,reportWeeks},review:local(cutoff),metric,
       after:study.weeks[visit],persistence,correlation,advance:"all"}).paths;
   }
   const original=run(study.inputs.reportWeeks),exchanged=run(weeks);
   const summary=rows=>({covered:rows.filter(v=>v.original.inside).length,
     absolute:rows.reduce((n,v)=>n+v.original.error,0)/rows.length});
   let recovered=0,lost=0;
   const paths=original.map((v,i)=>{
     const other=exchanged[i];
     if(v.number!==other.number||v.outcome!==other.outcome)throw Error("Unpaired pregnancy paths");
     if(!v.original.inside&&other.original.inside)recovered++;
     if(v.original.inside&&!other.original.inside)lost++;
     return {number:v.number,original:v.original,exchanged:other.original,outcome:v.outcome};
   });
   return {name:p.name,index:t.i,review:local(cutoff),target:study.weeks[2],before,after,
     original:summary(original),exchanged:summary(exchanged),recovered,lost,paths};
 });
 const {blood,capacityPrices,stress,...settings}=report.inputs;
 return {version:"0.224.0",inputs:structuredClone({settings,options}),cutoff,tickets,cases,
   ledger:structuredClone(schedule.ledger),
   scope:"Synthetic exchange of two queue ranks. Cutoff, ledger and ticket dates use hospital weeks. Case dates use gestational weeks. Sizes and absolute errors are in millimetres. Coverage counts outcomes inside the middle 80% range. Paths are paired within each case only. No clinical validation."};
}

// Hospital week zero is the earlier first follow-up. A case's own week
// numbers are used only when its releases are sent to the growth model.
function sharedPregnancies(input){
 const lib=typeof module==="undefined"?{cases,measurements,scanReading,scannerStudy,reportQueue}:
   {...require("./trajectory"),...require("./growth"),...require("./scanner_cohort"),...require("./joint_update")};
 const {pairs=1,interval=0,profiles="fixtures"}=input;
 if(!["fixtures","varied"].includes(profiles))throw RangeError("Unknown profile set");
 let reference;
 if(profiles==="varied"){
   if(typeof module==="undefined")reference=growthReference;
   else{
     const source=require("node:fs").readFileSync(require.resolve("./reference_data.js"),"utf8").trim();
     const prefix="const growthReference = ";
     if(!source.startsWith(prefix)||!source.endsWith(";"))throw Error("Unexpected reference format");
     reference=JSON.parse(source.slice(prefix.length,-1));
   }
 }
 if(!Number.isInteger(pairs)||pairs<1||pairs>8||![0,1,2].includes(interval))
   throw RangeError("Choose one to eight pairs and zero to two weeks between pairs");
 const {hospital,offset,step,spread,noise,persistence,headAbdomen,headFemur,residual,batch,scannerModel}=input;
 if(![4,5,6].includes(step)||!Number.isInteger(offset)||Math.abs(offset)>step||
    !hospital||Object.keys(hospital).some(k=>!["capacity","backlog","other","closed","partner"].includes(k)))
   throw RangeError("Choose baseline hospital settings and a start offset within one visit interval");
 const settings={step,spread,noise,persistence,headAbdomen,headFemur,residual,batch,scannerModel};
 const templates=["Aster","Clover"].map((name,i)=>{
   const example=lib.cases.find(c=>c.name===name);
   const anchor=example.visits.map(([week])=>({week,sizes:lib.measurements.map(m=>lib.scanReading(name,week,m))}))
     .find(row=>row.sizes.every(Number.isFinite));
   const start=Math.max(0,i?offset:-offset);
   return {name,seed:example.seed,anchor,start,review:start+step,first:anchor.week+step};
 });
 const people=Array.from({length:2*pairs},(_,i)=>{
   const template=templates[i%2],pair=Math.floor(i/2);
   const start=template.start+interval*pair;
   let anchor=template.anchor,percentile=null;
   if(reference){
     const week=16+i%7,column=1+i%3;
     percentile=[10,50,90][column-1];
     const sizes=lib.measurements.map(metric=>reference[metric].rows.find(row=>row[0]===week)?.[column]);
     if(!sizes.every(Number.isFinite))throw Error("Missing reference starting sizes");
     anchor={week,sizes};
   }
   return {...template,anchor,percentile,first:anchor.week+step,start,review:start+step,profile:template.name,noiseStream:i,
     name:pairs===1?template.name:template.name+" "+(pair+1),
     seed:(template.seed+Math.imul(pair,0x6a09e667))>>>0};
 });
 const blood=input.blood===undefined?null:(typeof module==="undefined"?sharedBlood:require("./shared_blood").sharedBlood)(people,step,input.blood);
 // Reuse the same queue contract as the one-case study.
 lib.reportQueue([people[0].anchor.week,people[0].first],hospital);
 const {capacity}=hospital;
 const cache=new Map();
 const releaseCalendar=(interleave,reverse,slots)=>scanCalendar(people,hospital,interleave,reverse,slots);
 function schedule(interleave,reverse){
   const {ledger,tickets,order}=releaseCalendar(interleave,reverse,capacity);
   const results=people.map((p,i)=>{
     const reportWeeks=[Array(3).fill(null),Array(3).fill(null)];
     let timely=0;
     for(const t of tickets.filter(t=>t.i===i)){
       if(t.released===null)continue;
       const w=p.first+t.released-p.start;
       if(w<=40)reportWeeks[t.visit][t.m]=w;
       if(t.released<p.review+t.visit)timely++;
     }
     const key=JSON.stringify([i,reportWeeks]);
     if(!cache.has(key))cache.set(key,lib.scannerStudy({...settings,anchor:p.anchor,seed:p.seed,noiseStream:p.noiseStream,reportWeeks}));
     const study=cache.get(key);
     return {name:p.name,timely,study};
   });
   const counts=results.map(r=>r.timely);
   const distribution=Array(7).fill(0);
   for(const count of counts)distribution[count]++;
   return {interleave,reverse,first:people[order[0]].name,ledger,tickets,results,distribution,
     total:counts.reduce((sum,n)=>sum+n,0),gap:Math.max(...counts)-Math.min(...counts)};
 }
 const schedules=[schedule(false,false),schedule(false,true),schedule(true,false),schedule(true,true)];
 const availability=blood?jointAvailability(people,schedules,blood,step):null;
 const report={version:"0.224.0",inputs:structuredClone({...settings,hospital,offset,pairs,interval,profiles,...(blood?{blood:blood.settings}:{})}),people,...(blood?{blood}:{}),
   ...(reference?{sources:lib.measurements.map(metric=>({metric,source:reference[metric].source,sha256:reference[metric].sha256}))}:{}),
   schedules,...(availability?{availability,capacityGrid:capacityComparison(people,step,blood,availability,capacity,releaseCalendar)}:{}),
   scope:"Fictional pairs use fixture sizes or a deterministic stress grid of reference weeks and marginal percentiles. These combinations do not estimate a joint population distribution. Seeds differ across cases. Example is path zero under matching correlation. Visible readings are restricted to each review. Revisions preserve the original deadline counts. Forecast is the third visit scanner mean and middle 80% range. Outcome is held out. Sizes are in millimetres. Interval is hospital weeks between successive pairs. Reverse order reverses the roster within each week. Offset is Clover minus Aster first follow-up in hospital weeks. Ticket indices i and m select the zero-based case and measurement. Null release means pending at the hospital horizon. Each forecast omits releases after gestational week 40. Timely counts first reports before review and second reports through review. Gap is maximum minus minimum timely reports. Distribution index is timely reports per case, value is number of cases. Each case has 2,000 alternative paths under the same queue schedule. No clinical validation."};
 const priced=input.capacityPrices===undefined?report:withCapacityPrices(report,input.capacityPrices);
 return input.stress===undefined?priced:withCapacityStress(priced,input.stress);
}
// Compare like-for-like review offsets, not a single hospital week.
// The anchor is already known. Only follow-up scan measurements count.
function priceDeadlines(deadline,credits,premiums={}){
 const keys=deadline.rows.slice(1).map(r=>String(r.hold));
 if(!Number.isInteger(credits)||credits<0||credits>660||!premiums||typeof premiums!=="object"||
    Array.isArray(premiums)||Object.keys(premiums).some(k=>!keys.includes(k)))
   throw RangeError("Invalid release pricing settings");
 return deadline.rows.map(({hold,cost},i)=>{
   const premium=i===0?0:Object.hasOwn(premiums,hold)?premiums[hold]:null;
   if(premium!==null&&(!Number.isSafeInteger(premium)||premium<0||premium>Number.MAX_SAFE_INTEGER-660))
     throw RangeError("Expected nonnegative whole weekly credits or null");
   const total=cost===null||premium===null?null:cost+premium;
   const ceiling=cost===null||cost>credits?null:credits-cost;
   const status=cost===null?"Unmet":cost>credits?"Over budget":total===null?"Unknown":total>credits?"Over budget":"Within budget";
   return {hold,premium,ceiling,total,status,shortfall:total===null?null:Math.max(0,total-credits)};
 });
}

function priceReviewWindows(deadlines,credits,premiums){
 const reviews=deadlines.map(d=>{
   const options=priceDeadlines(d,credits,premiums);
   const affordable=options.filter(r=>r.status==="Within budget");
   const minimum=affordable.length?Math.min(...affordable.map(r=>r.total)):null;
   const holds=affordable.filter(r=>r.total===minimum).map(r=>r.hold);
   const unknown=options.filter(r=>r.status==="Unknown").map(r=>r.hold);
   return {offset:d.offset,options,minimum,holds,unknown};
 });
 const earliest=reviews.find(r=>r.minimum!==null)?.offset??null;
 const possible=reviews.find(r=>r.minimum!==null||r.unknown.length)?.offset??null;
 return {reviews,earliest,possible,scope:"Earliest uses supplied prices. Possible also permits unpriced delays within the reservation budget. Null means no matching review. Each offset is a separate fixed plan. Minimum excludes unpriced options."};
}

// Rebuild the two queues without using the optimizer's capacity thresholds.
function replayDeadline(report,data,paid,{offset,choice,order,scanLag=paid.scanLag??0,labLag=paid.labLag??0}){
 if(![scanLag,labLag].every(v=>Number.isInteger(v)&&v>=0&&v<=6))
   throw RangeError("Extra reporting delays must be whole weeks from zero through six");
 const plan=paid.combined.reviews[offset]?.choices[choice];
 if(!plan||!paid.rows[plan.backup].deadlines[offset].orders.includes(order))
   throw RangeError("Choose a priced deadline and qualifying order");
 return replayQueues(report,data,paid,{offset,choice,order,scanLag,labLag},plan);
}

// Explicit reservations are experiments, independent of the minimum-cost shortlist.
function priceReservations({scan,laboratory,backup,credits}){
 for(const [value,min,max] of [[scan,4,10],[laboratory,1,6],[backup,0,3],[credits,1,30]])
   if(!Number.isInteger(value)||value<min||value>max)throw RangeError("Reservation outside the experiment range");
 if(backup>laboratory)throw RangeError("Standby slots cannot exceed laboratory slots");
 const cost=2*scan+laboratory,standbyCost=backup,premium=1;
 const total=cost+standbyCost+premium;
 if(total>credits)throw RangeError("Plan costs "+total+" credits, exceeding the budget of "+credits);
 return {scan,laboratory,backup,credits,hold:0,cost,standbyCost,premium,total,remaining:credits-total};
}

function replayReservations(report,data,paid,{offset,order,scanLag,labLag},resources){
 if(![scanLag,labLag].every(v=>Number.isInteger(v)&&v>=0&&v<=6))
   throw RangeError("Extra reporting delays must be whole weeks from zero through six");
 const plan=priceReservations(resources);
 return replayQueues(report,data,{...paid,prices:{credits:plan.credits,scanPrice:2,labPrice:1},slotPrice:1},
   {offset,order,scanLag,labLag,choice:null},plan);
}

function replayQueues(report,data,paid,{offset,choice,order,scanLag,labLag},plan){
 const {people,blood}=report,{step,hospital}=data.inputs;
 const tickets=data.schedules.find(s=>s.name===order).tickets;
 const read=typeof module==="undefined"?readMaternal:require("./maternal").readMaternal;
 const {backlog,other,closed,partner}=hospital;
 const last=Math.max(...people.map(p=>p.review+step-1));
 const starts=first=>[null,...Array.from({length:last-first+1},(_,i)=>first+i)];
 const scans=starts(0).map(surge=>{
   const queue=Array(backlog).fill(null),first=people.map(()=>null);
   const releases=people.map(()=>[Array(3).fill(null),Array(3).fill(null)]);
   let remote=partner?.backlog??0;
   for(let w=0;w<=last;w++){
     queue.push(...Array(other+(w===surge?paid.extra:0)).fill(null),...tickets.filter(t=>t.submitted===w));
     let slots=w<closed?0:plan.scan;
     if(partner){
       remote+=partner.other;
       const served=Math.min(partner.capacity,remote);
       remote-=served;
       slots+=Math.min(partner.limit,partner.capacity-served);
     }
     for(const t of queue.splice(0,slots))if(t){
       first[t.i]??=w+scanLag;
       releases[t.i][t.visit][t.m]=w+scanLag;
     }
   }
   return {surge,first,releases};
 });
 const labs=starts(-step).map(pause=>{
   const queue=[],first=people.map(()=>null);
   for(let w=-step;w<=last;w++){
     queue.push(...blood.work.filter(job=>job.submitted===w));
     const paused=pause!==null&&w>=pause&&w<pause+paid.duration;
     const active=paused&&w-pause>=(paid.activation??0);
     const slots=paused?(active?Math.min(plan.backup,plan.laboratory):0):plan.laboratory;
     const release=w+plan.hold+(paused?paid.returnDelay:0)+labLag;
     for(const job of queue.splice(0,slots)){
       if(Number.isFinite(read(people[job.i].profile,job.week)))
         first[job.i]=Math.min(first[job.i]??Infinity,release);
     }
   }
   return {pause,first};
 });
 const scenarios=scans.length*labs.length;
 const cases=people.map((p,i)=>{
   const due=p.review+offset;
   const baseline=data.access.orders[0].cases[i].reviews.find(r=>r.category==="both");
   let misses=0,latest=-Infinity,witness;
   const late={scanOnly:0,labOnly:0,both:0};
   const margin=events=>{
     const last=Math.max(...events.map(e=>e.first[i]??Infinity));
     return Number.isFinite(last)?due-last:null;
   };
   for(const s of scans)for(const l of labs){
     const scan=s.first[i],blood=l.first[i];
     const ready=Math.max(scan??Infinity,blood??Infinity);
     if(ready>due){
       misses++;
       const scanLate=scan===null||scan>due,labLate=blood===null||blood>due;
       late[scanLate&&labLate?"both":scanLate?"scanOnly":"labOnly"]++;
     }
     if(ready>latest){
       latest=ready;
       witness={surge:s.surge,pause:l.pause,scan,blood};
     }
   }
   const ordinary=Math.max(scans[0].first[i]??Infinity,labs[0].first[i]??Infinity);
   return {name:p.name,due,gestationalDeadline:p.first+step+offset,misses,late,scanMargin:margin(scans),labMargin:margin(labs),
     preserved:!baseline||ordinary<=baseline.hospitalWeek,
     latest:Number.isFinite(latest)?latest:null,margin:Number.isFinite(latest)?due-latest:null,witness};
 });
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,prices:paid.prices,
   settings:{scanLag:paid.scanLag,labLag:paid.labLag,extra:paid.extra,duration:paid.duration,activation:paid.activation,returnDelay:paid.returnDelay,slotPrice:paid.slotPrice,limit:paid.limit,premiums:paid.premiums},
   selection:{offset,choice,order,scanLag,labLag},plan,scenarios,cases,scans,labs,pass:cases.every(c=>c.preserved&&!c.misses),
   scope:"Synthetic first releases in hospital weeks except gestationalDeadline. Added scanLag and labLag shift all results after processing without changing queues. Late counts partition missed start combinations into ultrasound alone, laboratory alone and both. Negative margins are weeks late. First arrays follow case order. Null means no release identified from work processed by the last review. Margin is deadline minus latest joint release in weeks. Each witness is one latest scenario. Pass requires ordinary access preservation and no misses."};
}

function reviewAccess(replay,{surge,pause}){
 const scan=replay.scans.find(s=>s.surge===surge),lab=replay.labs.find(l=>l.pause===pause);
 if(!scan||!lab)throw RangeError("Select tested interruption starts");
 return replay.cases.map(({name,due,gestationalDeadline},person)=>{
   const available=w=>Number.isInteger(w)&&w<=due;
   const mask=s=>s.releases[person].flat().map(available);
   const before=mask(replay.scans[0]),after=mask(scan);
   const difference=(a,b)=>a.flatMap((seen,i)=>seen&&!b[i]?[i]:[]);
   return {person,name,due,gestationalDeadline,ordinary:before.filter(Boolean).length,
     interrupted:after.filter(Boolean).length,lost:difference(before,after),gained:difference(after,before),
     bloodBefore:available(replay.labs[0].first[person]),bloodAfter:available(lab.first[person])};
 }).sort((a,b)=>b.lost.length-a.lost.length||a.person-b.person);
}

// Each row is an independent exchange, never a set of simultaneous moves.
function reviewSwaps(report,replay,scenario){
 const {person,surge}=scenario;
 const rows=reviewAccess(replay,scenario);
 const target=rows.find(r=>r.person===person);
 if(!target)throw RangeError("Unknown pregnancy");
 const releases=replay.scans.find(s=>s.surge===surge).releases;
 const lag=replay.selection.scanLag;
 return target.lost.map(index=>{
   const visit=Math.floor(index/3);
   const submitted=visit?report.people[person].review:report.people[person].start;
   const later=releases[person][visit][index%3];
   const options=[];
   for(const row of rows){
     if(row.person===person)continue;
     releases[row.person].flat().forEach((earlier,other)=>{
       if(earlier===null||earlier-lag<submitted||earlier>target.due)return;
       const losesReading=earlier<=row.due&&(later===null||later>row.due);
       const losesJoint=losesReading&&row.interrupted===1&&row.bloodAfter;
       options.push({person:row.person,name:row.name,other,earlier,later,due:row.due,losesReading,losesJoint});
     });
   }
   return {index,submitted,due:target.due,options};
 });
}

// Keep every requested ticket and preserve at least one reading wherever one existed.
function preserveAccess(report,replay,scenario,requests,limit=50000,rank=false,protectedMetrics=[],collect=null){
 if(!Array.isArray(protectedMetrics)||!Array.from(protectedMetrics).every(i=>Number.isInteger(i)&&i>=0&&i<3)||
    new Set(protectedMetrics).size!==protectedMetrics.length)throw RangeError("Expected distinct measurement indices from zero to two");
 protectedMetrics=protectedMetrics.slice().sort();
 if(!Number.isSafeInteger(limit)||limit<1)throw RangeError("Invalid search limit");
 const used=new Set(),spare=[];
 for(const r of reviewAccess(replay,scenario))spare[r.person]=Math.max(0,r.interrupted-1);
 const jobs=requests.map(({person,index,donor,other})=>{
   const target=reviewSwaps(report,replay,{...scenario,person}).find(s=>s.index===index);
   const key=6*person+index;
   if(!target||used.has(key))throw RangeError("Expected distinct lost readings");
   used.add(key);
   spare[person]++;
   const cost=o=>Number(o.losesReading)*2+Number(o.person!==donor||o.other!==other);
   return {person,index,donor,other,options:target.options.filter(o=>!o.losesReading||!protectedMetrics.includes(o.other%3)).sort((a,b)=>cost(a)-cost(b))};
 }).sort((a,b)=>a.options.length-b.options.length);
 const moves=[];
 let examined=0,feasible=0,first=null,best=null;
 const initial=reviewAccess(replay,scenario).map(r=>r.interrupted);
 const originalSpare=spare.slice();
 const total=initial.reduce((a,b)=>a+b,0);
 const gains=spare.map(()=>0);
 for(const j of jobs)gains[j.person]++;
 function record(){
   feasible++;
   if(collect)collect(moves.map(m=>({...m})));
   const losses=spare.map((n,i)=>originalSpare[i]-n);
   const readings=total+moves.length-losses.reduce((a,b)=>a+b,0);
   const worstLoss=Math.max(0,...losses.map((n,i)=>n-gains[i]));
   const changes=moves.filter((m,i)=>jobs[i].donor!==undefined&&
     (m.donor!==jobs[i].donor||m.other!==jobs[i].other)).length;
   if(!best||readings>best.readings||readings===best.readings&&
      (worstLoss<best.worstLoss||worstLoss===best.worstLoss&&changes<best.changes)){
     best={readings,worstLoss,changes,moves:moves.slice()};
     first??=best;
   }
 }
 function search(i){
   if(i===jobs.length){
     if(!rank)return "FOUND";
     record();
     return "CONTINUE";
   }
   const {person,index,options}=jobs[i];
   for(const o of options){
     if(examined===limit)return "UNKNOWN";
     examined++;
     const donor=o.person,other=o.other,key=6*donor+other;
     if(used.has(key)||(o.losesReading&&!spare[donor]))continue;
     used.add(key);
     spare[donor]-=Number(o.losesReading);
     moves.push({person,index,donor,other});
     const result=search(i+1);
     if(result==="FOUND"||result==="UNKNOWN")return result;
     moves.pop();
     spare[donor]+=Number(o.losesReading);
     used.delete(key);
   }
   return "INFEASIBLE";
 }
 const outcome=search(0);
 const status=best?"FOUND":outcome;
 const plan=status==="FOUND"?jointExchanges(report,replay,scenario,best?.moves??moves):null;
 if(plan&&protectedMetrics.length){
   const original=replay.scans.find(s=>s.surge===scenario.surge).releases;
   for(const {person,due} of plan.cases)for(const [j,row] of original[person].entries()){
     for(const k of protectedMetrics){
       const after=plan.releases[person][j][k];
       if(row[k]!==null&&row[k]<=due&&(after===null||after>due))throw Error("Lost protected reading");
     }
   }
 }
 if(rank){
   if(plan&&(plan.cases.some(c=>c.before&&!c.after)||
     plan.cases.reduce((sum,c)=>sum+c.after,0)!==best.readings||
     Math.max(0,...plan.cases.map(c=>c.before-c.after))!==best.worstLoss))
     throw Error("Search scores disagree with schedule replay");
   return {status,examined,limit,protectedMetrics,plan,feasible,first,best,exhausted:outcome!=="UNKNOWN"};
 }
 if(plan?.cases.some(c=>c.before>0&&!c.after))throw Error("Lost existing scan access");
 return {status,examined,limit,protectedMetrics,plan};
}

function jointExchanges(report,replay,{surge,pause},moves){
 const scenario={surge,pause};
 const before=reviewAccess(replay,scenario);
 const scan=replay.scans.find(s=>s.surge===surge);
 const releases=structuredClone(scan.releases);
 const used=new Set(),selected=[];
 for(const {person,index,donor,other} of moves){
   const target=reviewSwaps(report,replay,{...scenario,person}).find(t=>t.index===index);
   const option=target?.options.find(o=>o.person===donor&&o.other===other);
   if(!option)throw RangeError("Exchange unavailable in this scenario");
   for(const key of [person*6+index,donor*6+other]){
     if(used.has(key))throw RangeError("A reading cannot participate in two exchanges");
     used.add(key);
   }
   releases[person][Math.floor(index/3)][index%3]=option.earlier;
   releases[donor][Math.floor(other/3)][other%3]=option.later;
   selected.push({person,index,donor,other});
 }
 const trial={...replay,scans:replay.scans.map(s=>s===scan?{...s,releases}:s)};
 const after=reviewAccess(trial,scenario);
 const cases=before.map(row=>{
   const count=after.find(r=>r.person===row.person).interrupted;
   return {person:row.person,name:row.name,due:row.due,before:row.interrupted,after:count,
     jointBefore:row.bloodAfter&&row.interrupted>0,jointAfter:row.bloodAfter&&count>0};
 });
 return {scenario,moves:selected,releases,cases};
}

function forecastAtReview(report,replay,person,s,l,batch,block=0,includeGrowth=false){
 const run=typeof module==="undefined"?scannerStudy:require("./scanner_cohort").scannerStudy;
 const p=report.people[person],entry=replay.cases[person];
 if(!p||!entry||p.name!==entry.name)throw RangeError("Case mismatch");
 const source=report.schedules[0].results[person].study;
 const review=entry.gestationalDeadline;
   const reportWeeks=s.releases[person].map(row=>row.map(w=>
     w===null||w>entry.due?null:p.first+w-p.start));
   const study=run({...source.inputs,reportWeeks,block,batch:batch??source.inputs.batch});
   const revision=study.example.revisions.findLast(r=>r.week<=review);
   const visible=revision.visible.flat().filter(Number.isFinite).length;
   if(visible!==reportWeeks.flat().filter(Number.isInteger).length)throw Error("Release visibility mismatch");
   const blood=l.first[person]!==null&&l.first[person]<=entry.due;
   const metrics=revision.forecast.map(({metric,mean,low,high},i)=>({
     metric,mean,low,high,width:high-low,covered:revision.metrics[i].covered,absolute:revision.metrics[i].absolute,
     ...(includeGrowth?{intervalWidth:revision.metrics[i].width,pathCount:study.count,stress:revision.metrics[i].stress.map(({correlation,absolute,covered})=>({correlation,absolute,covered})),
       growth:revision.metrics[i].growth.map(({after,persistence,absolute,combined})=>({
       visit:source.weeks.indexOf(after)+1,persistence,absolute,
       stress:combined.map(({correlation,absolute,covered})=>({correlation,absolute,covered}))
     }))}:{})
   }));
   return {reportWeeks,visible,blood,both:blood&&visible>0,readings:revision.visible,metrics};
 }

function trialScorer(report,replay,scenario,roster,maxIncrease,rule,block){
 const original=replay.scans.find(s=>s.surge===scenario.surge);
 const lab=replay.labs.find(l=>l.pause===scenario.pause);
 const cache=new Map();
 function* score(plan,batches,shift=null){
   let worst=0,witness=null;
   const rows=[];
   for(const {person,name,due} of plan.cases){
     const dates=s=>s.releases[person].flat().map(w=>w===null||w>due?null:w);
     const base=dates(original),changed=dates(plan);
     if(JSON.stringify(base)===JSON.stringify(changed))continue;
     const pairs=[];
     for(const batch of batches){
       const errors=(s,dates)=>{
         const key=JSON.stringify([person,batch,dates]);
         if(!cache.has(key))cache.set(key,forecastAtReview(report,replay,person,s,lab,batch,block,true).metrics);
         const metrics=cache.get(key);
         if(!shift)return metrics;
         return metrics.map(m=>{
           const branch=shift.visit===undefined?m:m.growth.find(g=>g.visit===shift.visit&&g.persistence===shift.persistence);
           const result=shift.correlation===undefined?branch:branch?.stress.find(r=>r.correlation===shift.correlation);
           if(!Number.isFinite(result?.absolute))throw Error("Missing simulated growth branch");
           return {metric:m.metric,absolute:result.absolute,covered:result.covered,width:m.intervalWidth,paths:m.pathCount};
         });
       };
       const a=errors(original,base),b=errors(plan,changed);
       pairs.push({batch,metrics:a.map((m,i)=>({metric:m.metric,original:m.absolute,scheduled:b[i].absolute,
         ...(shift?.correlation!==undefined?{interval:{paths:m.paths,original:m.covered,scheduled:b[i].covered,
           originalWidth:m.width,scheduledWidth:b[i].width}}:{})}))});
       if(!shift)yield {batch,name};
     }
     const changes=pairs[0].metrics.map(({metric},i)=>{
       const increase=pairs.reduce((sum,p)=>sum+p.metrics[i].scheduled-p.metrics[i].original,0)/pairs.length;
       if(increase>worst){worst=increase;witness={person,name,metric};}
       return {metric,increase};
     });
     rows.push({person,name,pairs,changes});
   }
   return {worst,witness,rows};
 }
 function compareErrors(reference,evaluation){
   // A missing row has unchanged release dates and therefore the original error.
   const differences=[];
   for(const {person,name} of roster){
     const left=reference.rows.find(r=>r.person===person);
     const right=evaluation.rows.find(r=>r.person===person);
     if(!left&&!right)continue;
     const metrics=(left??right).changes.map(({metric},i)=>{
       const pairs=(left??right).pairs.map(({batch},j)=>{
         const a=left?.pairs[j].metrics[i],b=right?.pairs[j].metrics[i];
         if(a&&b&&a.original!==b.original)throw Error("Mismatched paired forecast baseline");
         return {batch,access:a?.scheduled??b.original,selected:b?.scheduled??a.original};
       });
       const mean=k=>pairs.reduce((sum,p)=>sum+p[k],0)/pairs.length;
       return {metric,pairs,access:mean("access"),selected:mean("selected"),
         change:mean("selected")-mean("access"),higher:pairs.filter(p=>p.selected>p.access).length};
     });
     differences.push({person,name,metrics});
   }
   const increases=differences.flatMap(c=>c.metrics.map(m=>({person:c.person,name:c.name,metric:m.metric,change:m.change})));
   const byBatch=differences.flatMap(c=>c.metrics.flatMap(m=>m.pairs.map(p=>({
     person:c.person,name:c.name,metric:m.metric,batch:p.batch,change:p.selected-p.access
   }))));
   const peak=rows=>rows.reduce((best,m)=>m.change>best.change?m:best,{change:0});
   const meanPeak=peak(increases),batchPeak=peak(byBatch);
   const largest=rule==="each"?batchPeak:meanPeak;
   const breaches=maxIncrease===null?[]:byBatch.filter(m=>m.change>maxIncrease);
   return {differences,largest,meanPeak,batchPeak,breaches,within:maxIncrease===null?null:largest.change<=maxIncrease};
 }
 return {score,compareErrors};
}

// Freeze the two sets of exchanges before drawing additional paths.
function* retestTrial(report,replay,trial,block=1){
 if(!Number.isInteger(block)||block<1||block>99)throw RangeError("Choose a new block from 1 through 99");
 const {scenario,selected,candidates,constraint:{maxIncrease,rule}}=trial;
 const access=jointExchanges(report,replay,scenario,candidates[0].moves);
 const chosen=jointExchanges(report,replay,scenario,candidates[selected].moves);
 const {score,compareErrors}=trialScorer(report,replay,scenario,access.cases,maxIncrease,rule,block);
 const batches=[1,2,3,4,5];
 const reference=yield* score(access,batches);
 const evaluation=selected===0?reference:yield* score(chosen,batches);
 const comparison=compareErrors(reference,evaluation);
 // Reuse the paired paths from the fixed schedule run. Only simulated growth changes.
 const sensitivity=[];
 for(const visit of [1,2])for(const persistence of [-.8,0,.8]){
   const shift={visit,persistence};
   const base=yield* score(access,batches,shift);
   const alternative=selected===0?base:yield* score(chosen,batches,shift);
   const check=compareErrors(base,alternative);
   sensitivity.push({...shift,reference:base,evaluation:alternative,comparison:check});
 }
 // Vary the simulated errors only, retaining the original forecast covariance.
 const scannerStress=[];
 for(const growth of [{},...sensitivity.map(({visit,persistence})=>({visit,persistence}))]){
   for(const correlation of [0,.25,.5,.75,1]){
     const shift={...growth,correlation};
     const base=yield* score(access,batches,shift);
     const alternative=selected===0?base:yield* score(chosen,batches,shift);
     const {within,largest,differences}=compareErrors(base,alternative);
     const cases=differences.map(({person,name,metrics})=>{
       const left=base.rows.find(r=>r.person===person),right=alternative.rows.find(r=>r.person===person);
       const source=left??right;
       function coverage(i){
         const values=source.pairs.map(({metrics},j)=>{
           const x=metrics[i].interval;
           const a=left?.pairs[j].metrics[i].interval,b=right?.pairs[j].metrics[i].interval;
           if(a&&b&&(a.paths!==b.paths||a.original!==b.original))throw Error("Inconsistent interval baseline");
           const counts=[x.original,a?.scheduled??x.original,b?.scheduled??x.original];
           const widths=[x.originalWidth,a?.scheduledWidth??x.originalWidth,b?.scheduledWidth??x.originalWidth];
           if(!Number.isInteger(x.paths)||x.paths<1||counts.some(n=>!Number.isInteger(n)||n<0||n>x.paths)||
              widths.some(w=>!Number.isFinite(w)||w<0))throw Error("Invalid scanner interval");
           return {paths:x.paths,counts,widths};
         });
         const paths=values.reduce((n,x)=>n+x.paths,0);
         const summarize=k=>({covered:values.reduce((n,x)=>n+x.counts[k],0),
           width:values.reduce((n,x)=>n+x.widths[k]*x.paths,0)/paths});
         return {paths,original:summarize(0),access:summarize(1),selected:summarize(2)};
       }
       const due=replay.cases[person].due;
       const visits=plan=>plan.releases[person].map(row=>row.filter(w=>w!==null&&w<=due).length);
       return {person,name,accessVisits:visits(access),selectedVisits:visits(chosen),
         metrics:metrics.map(({metric,access,selected},i)=>({metric,access,selected,interval:coverage(i),
           original:source.pairs.reduce((sum,p)=>sum+p.metrics[i].original,0)/source.pairs.length}))};
     });
     scannerStress.push({...shift,access:base.worst,selected:alternative.worst,within,largest,cases});
   }
 }
 // Keep the training eligibility set fixed. Retest scores never select a replacement.
 let gapAudit=null;
 if(trial.robust){
   const ordinary=trial.ordinarySelection;
   const rows=[{shift:null,scores:[]},...sensitivity.map(({visit,persistence})=>({shift:{visit,persistence},scores:[]}))];
   for(const [index,candidate] of candidates.entries()){
     if(!candidate.eligible&&index!==ordinary)continue;
     const plan=jointExchanges(report,replay,scenario,candidate.moves);
     for(const [j,row] of rows.entries()){
       const existing=j?sensitivity[j-1]:{reference,evaluation};
       const result=index===0?existing.reference:index===selected?existing.evaluation:yield* score(plan,batches,row.shift);
       row.scores.push({index,eligible:candidate.eligible,worst:result.worst});
     }
   }
   for(const row of rows){
     row.best=Math.min(...row.scores.filter(s=>s.eligible).map(s=>s.worst));
     for(const entry of row.scores)entry.gap=entry.eligible?entry.worst-row.best:null;
     row.ordinary=row.scores.find(s=>s.index===ordinary);
     row.selected=row.scores.find(s=>s.index===selected);
     row.difference=row.selected.worst-row.ordinary.worst;
   }
   gapAudit={ordinary,selected,rows,
     ordinaryGap:candidates[ordinary].eligible?Math.max(...rows.map(r=>r.ordinary.gap)):null,
     selectedGap:Math.max(...rows.map(r=>r.selected.gap)),
     scope:"All scores in millimetres. Best is the lowest score among training-eligible candidates on these draws. Difference is selected minus single-scenario score. Null gap means excluded during training. No reselection."};
 }
 return {block,selected,rule,maxIncrease,reference,evaluation,comparison,sensitivity,scannerStress,gapAudit,
   scope:"Fixed schedules on five paired synthetic batches. Block zero was used for selection and initial evaluation. Reusing a block repeats the same draws. Worst is relative to the interrupted queue. Comparison is relative to the access schedule in millimetres. Sensitivity changes simulated growth persistence after the given follow-up visit. Persistence is a dimensionless coefficient on the previous standardized growth deviation. Forecast assumptions remain fixed. Scanner stress varies the dimensionless correlation between errors for the same measurement at two visits. Access and selected are maximum increases in millimetres versus no exchanges. Largest compares selected with access. Interval counts pool outcomes inside their own middle 80% forecast intervals. Width is the mean interval width in millimetres."};
}

function intervalTradeoff(margins,width,extra){
 if(!margins.length||!Number.isFinite(width)||width<0||!Number.isFinite(extra)||extra<0)
   throw RangeError("Invalid interval sample or expansion");
 let covered=0,total=0;
 for(const miss of margins){
   if(!Number.isFinite(miss)||miss<0)throw RangeError("Invalid interval miss");
   if(miss<=extra)covered++;
   else total+=miss-extra;
 }
 const meanMiss=total/margins.length;
 const adjustedWidth=width+2*extra;
 return {covered,width:adjustedWidth,meanMiss,score:adjustedWidth+10*meanMiss};
}

function* calibrateIntervals(report,replay,trial,block,person,branch,fitPercent=82,blocks=1){
 if(!Number.isInteger(fitPercent)||fitPercent<80||fitPercent>99||!Number.isInteger(blocks)||blocks<1||blocks>98)
   throw RangeError("Choose an integer fitting percentage from 80 to 99 and 1 to 98 evaluation blocks");
 if(!Number.isInteger(block)||block<1||block>99||!Number.isInteger(person)||!report.people[person])
   throw RangeError("Choose a valid retest block and case");
 const run=typeof module==="undefined"?scannerMargins:require("./scanner_cohort").scannerMargins;
 const plan=jointExchanges(report,replay,trial.scenario,trial.candidates[trial.selected].moves);
 const p=report.people[person],entry=replay.cases[person],source=report.schedules[0].results[person].study;
 const reportWeeks=plan.releases[person].map(row=>row.map(w=>w===null||w>entry.due?null:p.first+w-p.start));
 const evaluationBlocks=Array.from({length:blocks},(_,j)=>(block+j)%99+1),evaluationBlock=evaluationBlocks[0];
 const grid=[0,.25,.5,.75,1];
 const metrics=source.example.revisions[0].forecast.map(m=>({metric:m.metric}));
 for(const draw of [block,...evaluationBlocks]){
   const samples=metrics.map(()=>grid.map(()=>[]));
   for(let batch=1;batch<=5;batch++){
     const result=run({...source.inputs,reportWeeks,block:draw,batch},branch);
     if(result.week>entry.gestationalDeadline)throw Error("Late forecast revision");
     metrics.forEach((m,i)=>{
       if(m.width===undefined)m.width=result.widths[i];
       if(Math.abs(m.width-result.widths[i])>1e-9)throw Error("Interval width changed across batches");
       samples[i].forEach((a,j)=>a.push(...result.margins[i][j]));
     });
     yield {block:draw,batch};
   }
   metrics.forEach((m,i)=>{
     if(draw===block){
       m.fit=samples[i].map((a,j)=>({correlation:grid[j],paths:a.length,
         extra:a.sort((x,y)=>x-y)[Math.ceil(.8*a.length)-1]}));
       m.extra=Math.max(...m.fit.map(r=>r.extra));
       m.adjustedWidth=m.width+2*m.extra;
       // Lock one adjustment before generating the evaluation block.
       const choices=[...new Set([0,...m.fit.map(r=>r.extra)])].sort((x,y)=>x-y);
       const candidates=choices.map(extra=>({extra,scores:samples[i].map(a=>intervalTradeoff(a,m.width,extra).score)}));
       const minima=grid.map((_,j)=>Math.min(...candidates.map(c=>c.scores[j])));
       for(const c of candidates)c.worstGap=Math.max(...c.scores.map((score,j)=>score-minima[j]));
       const best=candidates.reduce((a,b)=>b.worstGap<a.worstGap?b:a);
       m.unknown={extra:best.extra,worstGap:best.worstGap,candidates};
       m.buffered={extra:Math.max(...samples[i].map(a=>a[Math.ceil(fitPercent*a.length/100)-1])),blocks:[]};
     }else{
       m.buffered.blocks.push({block:draw,rows:samples[i].map((a,j)=>({
         correlation:grid[j],paths:a.length,shared:intervalTradeoff(a,m.width,m.extra),
         buffered:intervalTradeoff(a,m.width,m.buffered.extra)
       }))});
       if(draw!==evaluationBlock)return;
       m.evaluation=samples[i].map((a,j)=>{
         const initial=intervalTradeoff(a,m.width,0);
         const shared=intervalTradeoff(a,m.width,m.extra);
         const individual=m.fit.map(f=>({fitCorrelation:f.correlation,...intervalTradeoff(a,m.width,f.extra)}));
         return {correlation:grid[j],paths:a.length,original:initial.covered,adjusted:shared.covered,
           initial,shared,individual,unknown:intervalTradeoff(a,m.width,m.unknown.extra)};
       });
       m.comparison=["initial","shared","unknown"].map(method=>{
         const rows=m.evaluation;
         const gaps=rows.map(r=>r[method].score-Math.min(r.initial.score,...r.individual.map(v=>v.score)));
         return {method,width:rows[0][method].width,worstGap:Math.max(...gaps),
           lowestCoverage:Math.min(...rows.map(r=>r[method].covered/r.paths)),
           belowTarget:rows.filter(r=>5*r[method].covered<4*r.paths).map(r=>r.correlation)};
       });
     }
   });
 }
 return {block,evaluationBlock,evaluationBlocks,fitPercent,person,name:p.name,branch,reportWeeks,metrics,
   scope:"Selected synthetic schedule. Buffered repeats the shared fit at fitPercent and holds it fixed across evaluationBlocks. Detailed comparisons use the first evaluation block. For the shared fit each side expands by the largest empirical 80th percentile of nonnegative interval misses across the five scanner correlations. Widths and expansions are millimetres. Evaluation draws do not set the expansion. Each individual fit is tested at every evaluation correlation. Unknown uses one expansion chosen on fitting data by minimizing the largest interval score gap versus the best candidate at each correlation. Candidates are zero and the individual fits. Ties favor narrower intervals. Mean miss averages distance outside the interval over all paths, including zero inside. The 80% interval score in millimetres is width plus ten times mean miss. Lower is better."};
}

function* repeatGapAudit(report,replay,trial,start=1,count=5){
 if(!trial.robust||!trial.candidates[trial.ordinarySelection].eligible)
   throw RangeError("Both choices must qualify for the seven-scenario comparison");
 if(!Number.isInteger(start)||!Number.isInteger(count)||start<1||count<2||start+count>100)
   throw RangeError("Choose at least two consecutive blocks within 1 through 99");
 const rows=[];
 for(let block=start;block<start+count;block++){
   const steps=retestTrial(report,replay,trial,block);
   let step;
   while(!(step=steps.next()).done)yield {block,...step.value};
   const audit=step.value.gapAudit;
   const {ordinaryGap,selectedGap}=audit;
   if(![ordinaryGap,selectedGap].every(Number.isFinite))throw Error("Missing paired score");
   rows.push({block,ordinaryGap,selectedGap,difference:selectedGap-ordinaryGap,scenarios:audit.rows});
 }
 const changes=rows.map(r=>r.difference).sort((a,b)=>a-b);
 const mean=changes.reduce((a,b)=>a+b,0)/count;
 const median=(changes[Math.floor((count-1)/2)]+changes[Math.floor(count/2)])/2;
 const summary={mean,median,minimum:changes[0],maximum:changes[count-1],
   lower:changes.filter(d=>d<0).length,equal:changes.filter(d=>d===0).length,higher:changes.filter(d=>d>0).length};
 // Remove one scenario from evaluation only. Neither schedule is reselected.
 const influence=rows[0].scenarios.map(({shift},i)=>{
   const ordinaryMax=[],selectedMax=[],reversals=[],toTie=[],fromTie=[];
   const blocks=rows.map(row=>{
     const scenario=row.scenarios[i];
     const rest=row.scenarios.filter((_,j)=>j!==i);
     const without=Math.max(...rest.map(s=>s.selected.gap))-Math.max(...rest.map(s=>s.ordinary.gap));
     if(row.ordinaryGap>0&&scenario.ordinary.gap===row.ordinaryGap)ordinaryMax.push(row.block);
     if(row.selectedGap>0&&scenario.selected.gap===row.selectedGap)selectedMax.push(row.block);
     if(row.difference!==0&&without!==0&&Math.sign(row.difference)!==Math.sign(without))reversals.push(row.block);
     if(row.difference!==0&&without===0)toTie.push(row.block);
     if(row.difference===0&&without!==0)fromTie.push(row.block);
     return {block:row.block,direct:scenario.difference,without};
   });
   const average=key=>blocks.reduce((sum,b)=>sum+b[key],0)/count;
   return {shift,blocks,ordinaryMax,selectedMax,reversals,toTie,fromTie,
     meanDirect:average("direct"),meanWithout:average("without")};
 });
 return {start,count,rows,summary,influence,scope:"Each block compares the maximum gaps of two fixed choices over seven growth scenarios. Differences in millimetres are seven-scenario minus single-scenario. Negative favors seven. Counts use unrounded values. Descriptive range only."};
}

// Reserve batches four and five until the candidate is fixed.
function* forecastTrial(report,replay,scenario,requests,protectedMetrics=[],limit=50000,maxIncrease=null,rule="mean",robust=false){
 if(typeof robust!=="boolean")throw RangeError("Choose whether to compare growth scenarios");
 if(!["mean","each"].includes(rule))throw RangeError("Choose mean or each batch");
 if(maxIncrease!==null&&(!Number.isFinite(maxIncrease)||maxIncrease<0))
   throw RangeError("Choose a nonnegative increase in millimetres or leave the limit blank");
 const pool=[];
 const search=preserveAccess(report,replay,scenario,requests,limit,true,protectedMetrics,
   moves=>{if(pool.length<20)pool.push(moves);});
 if(!search.plan)throw RangeError("No schedule to evaluate");
 const plans=[search.plan];
 for(const moves of pool){
   if(JSON.stringify(moves)===JSON.stringify(search.plan.moves))continue;
   const plan=jointExchanges(report,replay,scenario,moves);
   if(plan.cases.reduce((sum,c)=>sum+c.after,0)===search.best.readings)plans.push(plan);
 }
 const {score,compareErrors}=trialScorer(report,replay,scenario,search.plan.cases,maxIncrease,rule,0);
 const candidates=[];
 let selected=0;
 for(const [i,plan] of plans.entries()){
   const training=yield* score(plan,[1,2,3]);
   const comparison=compareErrors(candidates[0]?.training??training,training);
   const eligible=comparison.within!==false;
   candidates.push({moves:plan.moves,training,eligible,largest:comparison.largest,meanPeak:comparison.meanPeak,batchPeak:comparison.batchPeak});
   if(eligible&&training.worst<candidates[selected].training.worst)selected=i;
 }
 const ordinarySelection=selected;
 const scenarios=[];
 if(robust){
   const shifts=[null,...[1,2].flatMap(visit=>[-.8,0,.8].map(persistence=>({visit,persistence})))];
   for(const shift of shifts){
     const values=[];
     let baseline;
     for(const [i,plan] of plans.entries()){
       const result=shift?yield* score(plan,[1,2,3],shift):candidates[i].training;
       baseline??=result;
       const check=compareErrors(baseline,result);
       if(check.within===false)candidates[i].eligible=false;
       values.push({worst:result.worst,within:check.within,largest:check.largest});
     }
     scenarios.push({shift,values});
   }
   for(const row of scenarios){
     row.best=Math.min(...row.values.filter((v,i)=>candidates[i].eligible).map(v=>v.worst));
   }
   selected=0;
   for(const [i,c] of candidates.entries()){
     c.regret=c.eligible?Math.max(...scenarios.map(s=>s.values[i].worst-s.best)):null;
     if(c.eligible&&c.regret<candidates[selected].regret)selected=i;
   }
 }
 const reference=yield* score(plans[0],[4,5]);
 const evaluation=selected===0?reference:yield* score(plans[selected],[4,5]);
 const {differences,largest,within,meanPeak,batchPeak,breaches}=compareErrors(reference,evaluation);
 const constraint={maxIncrease,rule,largest,meanPeak,batchPeak,breaches,within,eligible:candidates.filter(c=>c.eligible).length};
 return {scenario,requests,search,candidates,selected,reference,evaluation,differences,constraint,robust,ordinarySelection,scenarios,
   scope:"Synthetic schedules only. Candidate zero is the access search result. Compare it with equal-reading plans among the first 20 feasible matches. Minimize the largest positive increase in mean absolute error in millimetres across cases and measurements versus the interrupted schedule. Robust mode minimizes the largest gap from each scenario’s best eligible score. Eligibility then requires meeting the selected limit in all seven training scenarios. Evaluation here uses unchanged growth assumptions. Unchanged dates contribute zero. Batches 1 to 3 select, 4 and 5 evaluate. Ties retain the earlier candidate. Differences compare selected minus access search on batches 4 and 5 for cases with changed dates in either plan. Higher counts batches with greater error. The optional limit checks each measurement versus the access search, averaged over selection batches or separately per batch. Breaches lists individual evaluation batch exceedances under either rule. Within reports evaluation only. Null means no limit. No global optimality claim."};
}

function* searchEffects(report,replay,scenario,requests,limit=50000,protectedMetrics=[]){
 const search=preserveAccess(report,replay,scenario,requests,limit,true,protectedMetrics);
 if(!search.plan)throw RangeError("No feasible schedule to compare");
 const first=jointExchanges(report,replay,scenario,search.first.moves);
 const original=replay.scans.find(s=>s.surge===scenario.surge);
 const lab=replay.labs.find(l=>l.pause===scenario.pause);
 const plans=[original,first,search.plan];
 const cases=[];
 for(const {person,name,due} of search.plan.cases){
   const source=report.schedules[0].results[person].study;
   const dates=plans.map(p=>p.releases[person].flat().map(w=>w===null||w>due?null:w));
   const changes=dates[0].flatMap((w,i)=>w===dates[1][i]&&w===dates[2][i]?[]:[{
     visit:1+Math.floor(i/3),metric:source.example.revisions[0].forecast[i%3].metric,
     original:w,first:dates[1][i],selected:dates[2][i]}]);
   if(!changes.length)continue;
   const batches=[];
   for(let batch=1;batch<=5;batch++){
     const cache=new Map();
     const [base,initial,chosen]=plans.map((plan,i)=>{
       const key=JSON.stringify(dates[i]);
       if(!cache.has(key))cache.set(key,forecastAtReview(report,replay,person,plan,lab,batch).metrics);
       return cache.get(key);
     });
     batches.push({batch,metrics:base.map((m,i)=>({metric:m.metric,original:m.absolute,
       first:initial[i].absolute,selected:chosen[i].absolute}))});
     yield {name,batch};
   }
   const metrics=batches[0].metrics.map(({metric},i)=>{
     const rows=batches.map(b=>b.metrics[i]);
     const mean=k=>rows.reduce((sum,r)=>sum+r[k],0)/rows.length;
     const worse=k=>rows.filter(r=>r.selected>r[k]).length;
     return {metric,original:mean("original"),first:mean("first"),selected:mean("selected"),
       worseThanOriginal:worse("original"),worseThanFirst:worse("first")};
   });
   cases.push({person,name,due,pathsPerBatch:source.count,changes,batches,metrics});
 }
 return {scenario,requests,search,cases,scope:"Only cases with changed on-time release dates. Dates are hospital weeks, null means unavailable at review. Original is interrupted without exchanges. First and selected are the first feasible and highest ranked examined schedules. Mean absolute errors in millimetres use five paired synthetic batches. Worse counts batches with higher unrounded error. These counts do not measure clinical risk."};
}

function compareExchanges(report,replay,scenario,pinned,current){
 const left=jointExchanges(report,replay,scenario,pinned);
 const right=jointExchanges(report,replay,scenario,current);
 const lab=replay.labs.find(l=>l.pause===scenario.pause);
 const cases=left.cases.map(({person,name},i)=>{
   const source=report.schedules[0].results[person].study;
   const evaluate=plan=>{
     const forecast=forecastAtReview(report,replay,person,plan,lab);
     const row=plan.cases[i];
     if(row.person!==person||forecast.visible!==row.after||forecast.both!==row.jointAfter)
       throw Error("Schedule comparison disagrees with access");
     return forecast;
   };
   return {person,name,review:replay.cases[person].gestationalDeadline,target:source.weeks[2],
     paths:source.count,pinned:evaluate(left),current:evaluate(right)};
 });
 const summary=plan=>({
   joint:cases.filter(c=>c[plan].both).length,
   readings:cases.reduce((sum,c)=>sum+c[plan].visible,0),
   errors:cases[0].pinned.metrics.map(({metric},i)=>({metric,
     absolute:cases.reduce((sum,c)=>sum+c[plan].metrics[i].absolute,0)/cases.length}))
 });
 return {pinned:left,current:right,cases,summary:{pinned:summary("pinned"),current:summary("current")},
   scope:"Same synthetic roster and interruptions. Joint counts cases with scan and blood reports by review. Readings count available scan results. Absolute is mean absolute forecast error in millimetres, averaged equally across cases per measurement. Weeks in case forecasts are gestational. Schedule releases are hospital weeks."};
}

function exchangeForecasts(report,replay,scenario,moves){
 const plan=jointExchanges(report,replay,scenario,moves);
 const touched=new Set(plan.moves.flatMap(m=>[m.person,m.donor]));
 const scan=replay.scans.find(s=>s.surge===scenario.surge);
 const lab=replay.labs.find(l=>l.pause===scenario.pause);
 const forecasts=plan.cases.filter(c=>touched.has(c.person)).map(c=>{
   const person=c.person,source=report.schedules[0].results[person].study;
   const before=forecastAtReview(report,replay,person,scan,lab);
   const after=forecastAtReview(report,replay,person,plan,lab);
   if(before.visible!==c.before||after.visible!==c.after||before.both!==c.jointBefore||after.both!==c.jointAfter)
     throw Error("Forecast disagrees with combined access");
   return {person,name:c.name,review:replay.cases[person].gestationalDeadline,target:source.weeks[2],
     paths:source.count,before,after};
 });
 return {plan,forecasts,scope:"Synthetic interrupted schedule before and after all exchanges. Each participating case appears once. Forecast weeks are gestational. Null means unavailable at review. Means and intervals describe the first path in millimetres. Absolute is mean absolute error in millimetres across paths. Covered counts paths within their own middle 80% intervals."};
}

function deadlineForecast(report,replay,{person,surge,pause}){

 const p=report.people[person],entry=replay.cases[person];
 const scan=replay.scans.find(s=>s.surge===surge),lab=replay.labs.find(l=>l.pause===pause);
 if(!Number.isInteger(person)||!p||!entry||p.name!==entry.name||!scan||!lab)
   throw RangeError("Select a replay case and tested interruption starts");
 const source=report.schedules[0].results[person].study;
 const review=entry.gestationalDeadline;
 const forecast=(s,l)=>forecastAtReview(report,replay,person,s,l);
 const ordinary=forecast(replay.scans[0],replay.labs[0]);
 const interrupted=forecast(scan,lab);
 const timeline=ordinary.reportWeeks.flatMap((row,j)=>row.map((before,k)=>{
   const after=interrupted.reportWeeks[j][k];
   const change=before===null?(after===null?"Unavailable":"Gained"):(after===null?"Lost":"Retained");
   const item={visit:j+1,week:source.weeks[j],metric:ordinary.metrics[k].metric,before,after,change};
   if(change==="Lost"){
     // Isolate one release without changing the queue or other reports.
     const releases=scan.releases.slice();
     releases[person]=releases[person].map(r=>r.slice());
     releases[person][j][k]=replay.scans[0].releases[person][j][k];
     item.restored=forecast({releases},lab).metrics;
   }
   return item;
 }));
 return {version:replay.version,inputs:replay.inputs,expanded:replay.expanded,settings:replay.settings,
   prices:replay.prices,selection:replay.selection,scenario:{person,surge,pause},name:p.name,review,
   target:source.weeks[2],paths:source.count,ordinary,interrupted,timeline,
   scope:"Synthetic growth forecasts in millimetres at the selected gestational review for the third follow-up. Same reservation, delays and paths. Surge and pause starts are hospital weeks. Null starts mean no interruption. Report weeks are gestational and null means unavailable by review. Each restored result returns just one lost reading to its ordinary date while holding all other interrupted dates fixed. No queue is rescheduled. Readings and middle 80% ranges are for the first path. Covered counts paths inside their own ranges. Absolute is mean absolute error across paths. Maternal blood availability is displayed separately and never enters the growth model."};
}

function combinedDeadlines(rows,premiums){
 const reviews=rows[0].deadlines.map((_,offset)=>{
   const feasible=[],unknown=[],excluded={scan:0,laboratory:0,both:0,budget:0};
   for(const {backup,standbyCost,localPrices,deadlines} of rows){
     const deadline=deadlines[offset];
     const options=priceDeadlines(deadline,localPrices.credits,premiums);
     for(const [j,option] of options.entries()){
       if(option.status==="Over budget"){excluded.budget++;continue;}
       if(option.status==="Unmet"){
         const noLab=deadline.rows[j].laboratory===null;
         excluded[deadline.scan===null?(noLab?"both":"scan"):"laboratory"]++;
         continue;
       }
       const {laboratory,cost}=deadline.rows[j];
       const choice={backup,standbyCost,scan:deadline.scan,laboratory,cost,hold:option.hold,
         premium:option.premium,ceiling:option.ceiling,total:option.total===null?null:option.total+standbyCost};
       (option.total===null?unknown:feasible).push(choice);
     }
   }
   const minimum=feasible.length?Math.min(...feasible.map(c=>c.total)):null;
   return {offset,minimum,excluded,choices:feasible.filter(c=>c.total===minimum),unknown};
 });
 return {reviews,earliest:reviews.find(r=>r.choices.length)?.offset??null,
   possible:reviews.find(r=>r.choices.length||r.unknown.length)?.offset??null,
   scope:"Each deadline is a separate search. Total weekly credits include standby, local reservations and a fixed release premium. Unknown lists options where the premium is missing and ceiling gives the most that could fit. Orders are stored in rows[backup].deadlines[offset].orders."};
}

function* paidStandby(report,data,prices,{extra,duration,returnDelay=0,activation=0,limit,slotPrice,premiums={},scanLag=0,labLag=0}){
 if(!Number.isInteger(limit)||limit<0||limit>16||!Number.isInteger(slotPrice)||slotPrice<0||slotPrice>660)
   throw RangeError("Set a standby limit and a whole weekly price per standby slot");
 const budget=accessBudget(data,"all",prices);
 if(budget.selected<0)throw RangeError("Existing reservations exceed budget");
 const rows=[],winners=[];
 for(let backup=0;backup<=limit;backup++){
   const standbyCost=backup*slotPrice;
   const credits=prices.credits-standbyCost;
   if(credits<budget.floorCost)break;
   const localPrices={...budget.prices,credits};
   const result=stressAccess(report,data,localPrices,{extra,duration,returnDelay,activation,backup,scanLag,labLag,optimize:true});
   const {cost,ordinary,worst}=result.plans[0];
   const total=cost+standbyCost;
   const choices=result.plans.map(({name,scan,lab})=>({name,scan,lab}));
   const row={backup,standbyCost,localPrices,cost,total,ordinary,worst,choices,deadlines:result.deadlines};
   rows.push(row);
   const top=rows[winners[0]];
   const improvement=top?worst-top.worst||ordinary-top.ordinary||top.total-total:1;
   if(improvement>0)winners.length=0;
   if(improvement>=0)winners.push(backup);
   yield backup;
 }
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,prices:budget.prices,
   extra,duration,returnDelay,activation,limit,slotPrice,scanLag,labLag,rows,winners,premiums:{...premiums},combined:combinedDeadlines(rows,premiums),
   scope:"Fictional weekly credits. Pay for every standby slot each week even during activation or when unused. Each row optimizes local reservations with the remaining credits at the original release delay. Stop before existing local capacity becomes unaffordable. Maximize minimum covered case reviews, then ordinary coverage, then minimize total spending. Winners index rows from zero. Extra scanLag and labLag weeks apply only to the separate combined deadline search and its default replay."};
}

function stressAccess(report,data,prices,{extra,duration,optimize=false,premiums={},backup=0,returnDelay=0,activation=0,scanLag=0,labLag=0}){
 if(!Number.isInteger(activation)||activation<0||activation>4)throw RangeError("Expected 0 to 4 weeks to activate standby service");
 if(![scanLag,labLag].every(v=>Number.isInteger(v)&&v>=0&&v<=6))
   throw RangeError("Deadline reporting delays must be whole weeks from zero through six");
 if(!Number.isInteger(returnDelay)||returnDelay<0||returnDelay>6)throw RangeError("Expected 0 to 6 weeks of standby return delay");
 if(!Number.isInteger(backup)||backup<0||backup>16)throw RangeError("Expected 0 to 16 standby slots");
 if(!Number.isInteger(extra)||extra<1||extra>50||!Number.isInteger(duration)||duration<1||duration>4)
   throw RangeError("Expected 1 to 50 extra reports and a 1 to 4 week laboratory pause");
 const budget=accessBudget(data,"all",prices),best=budget.frontier[budget.selected];
 if(!best)throw RangeError("Existing reservations exceed budget");
 const {people,blood}=report,{step,hospital}=data.inputs;
 const read=typeof module==="undefined"?readMaternal:require("./maternal").readMaternal;
 const last=Math.max(...people.map(p=>p.review+step-1));
 const starts=first=>[null,...Array.from({length:last-first+1},(_,i)=>first+i)];
 const surges=starts(0),pauses=starts(-step);
 const scans=new Map(),labs=new Map(),returns=new Map();
 function scanService(scan){
   // A surge precedes all new scan tickets in its week. Previously queued
   // tickets keep their original ranks under every expanded order.
   if(!scans.has(scan))scans.set(scan,surges.map(start=>{
     let done=0;
     return scanCalendar(people,hospital,false,false,scan,start,extra).ledger.map(w=>done+=w.completed);
   }));
   return scans.get(scan);
 }
 function labService(lab){
   if(!returns.has(lab))returns.set(lab,[]);
   if(!labs.has(lab))labs.set(lab,pauses.map(start=>{
     const rows=[],weeks=[];
     returns.get(lab).push({pause:start,rows,weeks});
     const first=people.map(()=>Infinity);
     let index=0;
     for(let week=-step;week<=last;week++){
       const paused=start!==null&&week>=start&&week<start+duration;
       const activating=paused&&backup>0&&week-start<activation;
       const available=paused?(activating?0:Math.min(backup,lab)):lab;
       const before=index;
       for(let n=0;n<available&&index<blood.work.length&&blood.work[index].submitted<=week;n++){
         const job=blood.work[index++];
         const release=week+blood.settings.hold+(paused?returnDelay:0);
         const recorded=Number.isFinite(read(people[job.i].profile,job.week));
         rows.push({name:people[job.i].name,submitted:job.submitted,processed:week,standby:paused,release,recorded});
         if(recorded)first[job.i]=Math.min(first[job.i],release);
       }
       const waiting=blood.work.filter(job=>job.submitted<=week).length-index;
       weeks.push({week,service:!paused?"Local":activating?"Activating":available?"Standby":"Paused",
         available,processed:index-before,waiting});
     }
     return first;
   }));
   return labs.get(lab);
 }
 // The two queues operate independently. Every start combination must
 // satisfy both deadlines, so each queue can be checked separately.
 function deadlineSearch(offset){
   const deadlines=people.map(p=>p.review+offset);
   const ordinary=data.access.orders[0].cases.map((c,i)=>
     Math.min(deadlines[i],c.reviews.find(r=>r.category==="both")?.hospitalWeek??Infinity));
   const ranks=data.schedules.map(s=>({name:s.name,first:people.map((_,i)=>
     Math.min(...s.tickets.filter(t=>t.i===i).map(t=>t.rank)))}));
   let scan=null,orders=[];
   for(let slots=hospital.capacity;slots<=50;slots++){
     const service=scanService(slots);
     orders=ranks.filter(({first})=>service.every((done,j)=>people.every((p,i)=>{
       const added=j&&surges[j]<=p.start?extra:0;
       const cutoff=(j?deadlines[i]:ordinary[i])-scanLag;
       return cutoff>=0&&done[cutoff]>=first[i]+added;
     }))).map(r=>r.name);
     if(orders.length){scan=slots;break;}
   }
   const rows=[];
   for(let hold=blood.settings.hold;hold>=0;hold--){
     let laboratory=null,blocked=[];
     for(let slots=blood.settings.capacity;slots<=16;slots++){
       const service=labService(slots);
       blocked=[];
       for(const [i,p] of people.entries()){
         const k=service.findIndex((weeks,j)=>weeks[i]-blood.settings.hold+hold+labLag>(j?deadlines[i]:ordinary[i]));
         if(k>=0)blocked.push({name:p.name,pause:pauses[k]});
       }
       if(!blocked.length){laboratory=slots;break;}
     }
     const cost=scan===null||laboratory===null?null:scan*prices.scanPrice+laboratory*prices.labPrice;
     rows.push({hold,laboratory,blocked,cost,shortfall:cost===null?null:Math.max(0,cost-prices.credits)});
   }
   return {offset,scan,orders,rows,scope:"Offset counts weeks from each original review. Only deadline calculations apply scanLag and labLag after processing, including ordinary service and standby returns. Least weekly slots at or above existing reservations to retain ordinary grouped forward access and reach the specified review for every case under every tested interruption. Null means infeasible through 50 scan or 16 laboratory slots. Blocked lists laboratory failures at 16 slots with one pause example per case. Reservation costs exclude faster reporting. Pricing adds a separate fictional weekly premium per delay option. Null premium is unknown. Ceiling is the remaining weekly budget after reservations, or null when unavailable."};
 }
 function evaluate({name,scan,lab,reviews}){
   const tickets=data.schedules.find(s=>s.name===name).tickets;
   scanService(scan);
   labService(lab);
   const ranks=people.map((p,i)=>Math.min(...tickets.filter(t=>t.i===i).map(t=>t.rank)));
   let worst=Infinity,witness,minimumScanOnly=Infinity,minimumPauseOnly=Infinity;
   const individuals=people.map(p=>({name:p.name,firstReview:p.first+step,
     startsByOffset:Array(step+1).fill(0),example:null}));
   const counts=scans.get(scan).map((done,j)=>{
     const surge=surges[j];
     const scanWeeks=people.map((p,i)=>{
       const rank=ranks[i]+(surge!==null&&surge<=p.start?extra:0);
       const week=done.findIndex(n=>n>=rank);
       return week<0?Infinity:week;
     });
     return labs.get(lab).map((labWeeks,k)=>{
       const first=people.map((p,i)=>Math.min(step,Math.max(0,scanWeeks[i]-p.review,labWeeks[i]-p.review)));
       const count=first.reduce((sum,v)=>sum+step-v,0);
       for(let i=0;i<first.length;i++){
         const row=individuals[i],offset=first[i];
         row.startsByOffset[offset]++;
         if(!j&&!k)row.ordinaryOffset=offset;
         if(!row.example||offset>row.latestOffset){
           row.latestOffset=offset;
           row.example={surge,pause:pauses[k]};
         }
       }
       if(!k)minimumScanOnly=Math.min(minimumScanOnly,count);
       if(!j)minimumPauseOnly=Math.min(minimumPauseOnly,count);
       if(!j&&!k)for(const r of reviews)people.forEach((p,i)=>{
         if((first[i]<=r.offset)!==r.covered.includes(p.name))throw Error("Reservation replay mismatch");
       });
       if(count<worst){
         worst=count;
         witness={surge,pause:pauses[k],reviews:reviews.map(r=>({offset:r.offset,
           lost:r.covered.filter(n=>first[people.findIndex(p=>p.name===n)]>r.offset)}))};
       }
       return count;
     });
   });
   for(const row of individuals){
     const week=k=>k===step?null:row.firstReview+k;
     row.ordinaryWeek=week(row.ordinaryOffset);
     row.latestWeek=week(row.latestOffset);
     row.lostReviews=row.latestOffset-row.ordinaryOffset;
     row.delayedStarts=row.startsByOffset.slice(row.ordinaryOffset+1).reduce((a,b)=>a+b,0);
     row.unseenStarts=row.startsByOffset[step];
   }
   return {name,scan,lab,ordinary:counts[0][0],minimumScanOnly,minimumPauseOnly,worst,witness,counts,individuals};
 }
 const plans=[];
 let tested=0,eligible=0;
 if(!optimize){
   for(const c of best.choices)plans.push(evaluate(c));
   tested=eligible=plans.length;
 }else{
   // For "both", orders sharing every first scan rank have identical access.
   const groups=new Map();
   for(const schedule of data.schedules){
     const key=people.map((p,i)=>Math.min(...schedule.tickets.filter(t=>t.i===i).map(t=>t.rank))).join(",");
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(schedule.name);
   }
   const {credits,scanPrice,labPrice}=budget.prices;
   const baseline=data.access.orders[0].cases;
   for(const names of groups.values()){
     const cases=data.access.orders.find(o=>o.name===names[0]).cases;
     for(let scan=hospital.capacity;scan<=50;scan++)for(let lab=blood.settings.capacity;lab<=16;lab++){
       const cost=scan*scanPrice+lab*labPrice;
       if(cost>credits)break;
       tested+=names.length;
       const reviews=Array.from({length:step},(_,offset)=>({offset,covered:cases.filter(c=>{
         const n=c.minimumSlots[offset];
         return (n.scan??Infinity)<=scan&&(n.laboratory??Infinity)<=lab;
       }).map(c=>c.name)}));
       if(reviews.some(r=>baseline.some(c=>c.reviews[r.offset].category==="both"&&!r.covered.includes(c.name))))continue;
       eligible+=names.length;
       const candidate=evaluate({name:names[0],scan,lab,reviews});
       const top=plans[0];
       const improvement=top?candidate.worst-top.worst||candidate.ordinary-top.ordinary||top.cost-cost:1;
       if(improvement<0)continue;
       if(improvement>0)plans.length=0;
       for(const name of names)plans.push({...candidate,name,cost});
     }
   }
 }
 const deadlines=Array.from({length:step},(_,offset)=>deadlineSearch(offset));
 const deadline=deadlines.at(-1);
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,prices:budget.prices,extra,duration,backup,returnDelay,activation,scanLag,labLag,optimize,tested,eligible,surges,pauses,plans,deadline,
   laboratoryRuns:[...new Set(plans.map(p=>p.lab))].map(slots=>({slots,runs:returns.get(slots)})),
   premiums:{...premiums},pricing:priceDeadlines(deadline,prices.credits,premiums),deadlines,timing:priceReviewWindows(deadlines,prices.credits,premiums),
   scope:(optimize?"All affordable expansions preserving grouped forward access at every ordinary review. Maximize worst coverage, then ordinary coverage, then minimize weekly cost.":"Only lowest-cost ordinary winners for all reviews.")+" Counts are case reviews with both report types. Rows index surge start and columns index pause start in hospital weeks. Null means no event. Surge adds one week of reports before new tickets. During a pause, pre-existing standby slots replace local processing up to the normal laboratory reservation. During the first activation weeks of a pause no processing occurs. The queue and base release delay are unchanged. Standby adds returnDelay weeks after processing. Laboratory runs show processed reports in hospital weeks through the last review, including scheduled releases beyond it. Recorded indicates a synthetic value exists, visible only at release. Standby is outside the local budget. Witness lists lost access against the same undisturbed plan at each offset. Individual first access uses gestational weeks. Null means unseen by the final review. The last startsByOffset bin and offset equal to the review count denote unseen. Lost reviews are bounded by the window. Individual worst examples can differ. No probabilities or clinical interpretation."};
}

function accessBudget(data,offset,{credits,scanPrice,labPrice}){
 const all=offset==="all";
 if(!data.access||(!all&&(!Number.isInteger(offset)||offset<0||offset>=data.inputs.step))||
    !Number.isInteger(credits)||credits<0||credits>660||
    ![scanPrice,labPrice].every(v=>Number.isInteger(v)&&v>=1&&v<=10))
   throw RangeError("Invalid access comparison settings");
 const scanFloor=data.inputs.hospital.capacity,labFloor=data.inputs.blood.capacity;
 const offsets=all?Array.from({length:data.inputs.step},(_,i)=>i):[offset];
 const original=data.access.orders[0].cases;
 const entries=offsets.flatMap(k=>original.map((c,i)=>({
   i,k,label:all?c.name+" (week "+c.reviews[k].week+")":c.name,
   retained:c.reviews[k].category==="both"
 })));
 const baseline=entries.filter(e=>e.retained).map(e=>e.label);
 const floorCost=scanFloor*scanPrice+labFloor*labPrice;
 const best=new Map();
 for(const {name,cases} of data.access.orders){
   const needs=entries.map(e=>cases[e.i].minimumSlots[e.k]);
   // Positive prices make every intermediate capacity strictly more expensive
   // than the last threshold with the same eligible cases.
   const scans=new Set([scanFloor,...needs.map(n=>n.scan).filter(Number.isInteger)]);
   const labs=new Set([labFloor,...needs.map(n=>n.laboratory).filter(Number.isInteger)]);
   for(const scan of scans)for(const lab of labs){
     const cost=scan*scanPrice+lab*labPrice;
     const available=needs.map(n=>n.scan!==null&&n.scan<=scan&&n.laboratory!==null&&n.laboratory<=lab);
     if(entries.some((e,j)=>e.retained&&!available[j]))continue;
     const count=available.filter(Boolean).length;
     if(!best.has(count)||cost<best.get(count).cost)best.set(count,{cost,count,choices:[]});
     if(cost!==best.get(count).cost)continue;
     const choice={name,scan,lab,
       gained:entries.filter((e,j)=>available[j]&&!e.retained).map(e=>e.label),
       unmet:entries.filter((e,j)=>!available[j]).map(e=>e.label)};
     if(all)choice.reviews=offsets.map(k=>({
       offset:k,baseline:entries.filter(e=>e.k===k&&e.retained).length,
       covered:entries.filter((e,j)=>e.k===k&&available[j]).map(e=>original[e.i].name)
     }));
     best.get(count).choices.push(choice);
   }
 }
 const frontier=[];
 for(const v of [...best.values()].sort((a,b)=>a.cost-b.cost||b.count-a.count))
   if(!frontier.length||v.count>frontier.at(-1).count)frontier.push(v);
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,offset,prices:{credits,scanPrice,labPrice},
   baseline,floorCost,frontier,selected:frontier.findLastIndex(v=>v.cost<=credits),
   scope:"Fictional weekly credits for all local reservations. Retain current capacity and grouped forward access at each included review. Fixed partner and laboratory delay. Maximize "+(all?"case and review combinations under one order and reservation":"cases at the selected review")+" with both report types, then minimize cost. Selected indexes the frontier from zero. Minus one means unaffordable."};
}

function rosterAccess(report,plans){
 // Every fixed order consumes the same ranked service slots. Vary capacity
 // while preserving the selected ticket assignment and partner limits.
 const {hospital,step,blood}=report.inputs;
 const completions=[];
 for(let slots=hospital.capacity;slots<=50;slots++){
   let done=0;
   const byWeek=scanCalendar(report.people,hospital,false,false,slots).ledger.map(w=>done+=w.completed);
   completions.push({slots,byWeek});
 }
 const simulateLab=typeof module==="undefined"?sharedBlood:require("./shared_blood").sharedBlood;
 function thresholds(hold){
   const limits=report.people.map(()=>Array(step).fill(null));
   for(let capacity=blood.capacity;capacity<=16;capacity++){
     const run=simulateLab(report.people,step,{capacity,hold});
     run.histories.forEach((h,i)=>h.snapshots.forEach((s,k)=>{
       if(limits[i][k]===null&&s.rows.some(r=>r.status==="Available"&&Number.isFinite(r.observed)))
         limits[i][k]=capacity;
     }));
   }
   return limits;
 }
 const fixed=thresholds(blood.hold),immediate=blood.hold?thresholds(0):fixed;
 const lab=report.availability.orders[0].reviews;
 const orders=plans.map(plan=>{
   const cases=plan.cases.map((c,i)=>{
     const reviews=c.reviews.map(({week,visible},offset)=>{
       const row=lab[offset].cases[i];
       if(row.name!==c.name||row.week!==week)throw Error("Mismatched laboratory review");
       const {samples,values,pending,missing,hospitalWeek}=row;
       const category=visible?(values?"both":"scanOnly"):(values?"bloodOnly":"neither");
       const complete=visible===6&&samples>0&&values===samples;
       return {name:c.name,week,hospitalWeek,scan:visible,samples,values,pending,missing,category,complete};
     });
     const firstRank=Math.min(...plan.tickets.filter(t=>t.i===i).map(t=>t.rank));
     const minimumSlots=reviews.map((r,k)=>{
       const scan=completions.find(v=>v.byWeek[r.hospitalWeek]>=firstRank)?.slots??null;
       const laboratory=fixed[i][k],withoutHold=immediate[i][k];
       if((scan===hospital.capacity)!==(r.scan>0)||(laboratory===blood.capacity)!==(r.values>0))
         throw Error("Capacity replay disagrees with observed access");
       return {scan,laboratory,withoutHold};
     });
     return {name:c.name,minimumSlots,firstBoth:reviews.find(r=>r.category==="both")?.week??null,
       firstComplete:reviews.find(r=>r.complete)?.week??null,reviews};
   });
   return {name:plan.name,cases};
 });
 return {orders,scope:report.availability.scope+
   " First weeks are the earliest observed gestational review weeks meeting each condition. Null means unseen during the review window. Later samples can change completeness. minimumSlots gives smallest tested weekly capacities at or above current for one scan reading and one recorded maternal value. Scan limit 50, laboratory limit 16. withoutHold removes laboratory delay only. Null means unmet within tested capacities."};
}

function jointAvailability(people,schedules,blood,step){
 const histories=new Map(blood.histories.map(h=>[h.name,h]));
 if(histories.size!==people.length||blood.histories.length!==people.length||
    new Set(people.map(p=>p.name)).size!==people.length)throw Error("Case roster mismatch");
 const orders=schedules.map(s=>{
   const casesByName=new Map(s.results.map(r=>[r.name,r.study]));
   if(casesByName.size!==people.length||s.results.length!==people.length)throw Error("Scan roster mismatch");
   const reviews=Array.from({length:step},(_,offset)=>{
     const counts={both:0,scanOnly:0,bloodOnly:0,neither:0,complete:0,noSample:0};
     const cases=people.map(p=>{
       const week=p.first+step+offset,h=histories.get(p.name),study=casesByName.get(p.name);
       const snapshot=h?.snapshots[offset];
       if(!snapshot||h.profile!==p.profile||snapshot.week!==week||study?.weeks[1]!==p.first+step||
          study.inputs.noiseStream!==p.noiseStream||study.inputs.seed!==p.seed)
         throw Error("Observation identity or review mismatch");
       const visible=study.example.revisions.findLast(r=>r.week<=week)?.visible;
       if(!visible||visible.length!==2||visible.some(row=>row.length!==3))throw Error("Missing scan history");
       const scan=visible.flat().filter(Number.isFinite).length;
       const samples=snapshot.rows.length;
       let values=0,pending=0,missing=0;
       for(const row of snapshot.rows){
         if(row.sample>week)throw Error("Future sample at review");
         if(row.status==="Pending"&&row.release===null&&row.observed===null)pending++;
         else if(!Number.isInteger(row.release)||row.release<row.sample||row.release>week)
           throw Error("Invalid blood release");
         else if(row.status==="No recorded value"&&row.observed===null)missing++;
         else if(row.status==="Available"&&Number.isFinite(row.observed))values++;
         else throw Error("Inconsistent blood history");
       }
       const category=scan?(values?"both":"scanOnly"):(values?"bloodOnly":"neither");
       const complete=scan===6&&samples>0&&values===samples;
       counts[category]++;
       if(complete)counts.complete++;
       if(!samples)counts.noSample++;
       return {name:p.name,week,hospitalWeek:p.review+offset,scan,samples,values,pending,missing,category,complete};
     });
     return {offset,counts,cases};
   });
   return {interleave:s.interleave,reverse:s.reverse,reviews};
 });
 return {orders,scope:"Each offset counts weeks after each case's own original review. Both requires at least one follow-up ultrasound measurement and one recorded maternal blood value available by review. Complete requires all six scan measurements and values for every blood sample collected so far, with at least one sample. No sample is counted separately and can overlap scan only or neither. Counts describe availability only."};
}
if(typeof module!=="undefined")module.exports={priceReservations,replayReservations,intervalTradeoff,calibrateIntervals,repeatGapAudit,retestTrial,forecastTrial,searchEffects,preserveAccess,compareExchanges,exchangeForecasts,jointExchanges,reviewSwaps,reviewAccess,deadlineForecast,replayDeadline,paidStandby,priceDeadlines,stressAccess,accessBudget,repeatRoster,rosterImpact,rosterSweep,pairedRoster,rosterFrontier,compareRoster,slotChoices,exchangeSlots,replayExchange,sharedPregnancies,jointAvailability,withCapacityPrices,withCapacityStress};

// Vary only the two queues. The growth paths do not determine release dates.
function capacityComparison(people,step,blood,availability,capacity,releaseCalendar){
 const lab=typeof module==="undefined"?sharedBlood:require("./shared_blood").sharedBlood;
 const laboratories=Array.from({length:17},(_,slots)=>{
   const b=slots===blood.settings.capacity?blood:lab(people,step,{...blood.settings,capacity:slots});
   return b.histories.map(h=>h.snapshots.map(s=>{
     const values=s.rows.filter(r=>r.status==="Available"&&Number.isFinite(r.observed)).length;
     return {any:values>0,all:values>0&&values===s.rows.length};
   }));
 });
 const orders=availability.orders.map(({interleave,reverse,reviews})=>{
   const scans=Array.from({length:51},(_,slots)=>{
     const counts=people.map(()=>Array(step).fill(0));
     for(const {i,released} of releaseCalendar(interleave,reverse,slots).tickets){
       if(released===null)continue;
       for(let k=Math.max(0,released-people[i].review);k<step;k++)counts[i][k]++;
     }
     return counts;
   });
   return {interleave,reverse,reviews:reviews.map(({offset,counts})=>{
     const result={offset};
     for(const key of ["both","complete"]){
       const grid=scans.map(row=>laboratories.map(histories=>row.reduce((sum,person,i)=>{
         const value=histories[i][offset],n=person[offset];
         return sum+Number(key==="both"?n>0&&value.any:n===6&&value.all);
       },0)));
       if(grid[capacity][blood.settings.capacity]!==counts[key])throw Error("Capacity comparison disagrees with case review");
       const maximum=Math.max(...grid.flat());
       const minimumPairs=[];
       let bestLab=17;
       if(maximum>0)grid.forEach((row,scan)=>{
         const lab=row.indexOf(maximum);
         if(lab!==-1&&lab<bestLab){
           minimumPairs.push({scan,lab});
           bestLab=lab;
         }
       });
       result[key]={grid,maximum,minimumPairs};
     }
     return result;
   })};
 });
 return {orders,scope:"Case counts at each review offset. Grid rows index local ultrasound reporting slots per week from 0 to 50. Columns index laboratory slots per week from 0 to 16. Minimum pairs attain the positive maximum with no other maximum using fewer slots of one kind and no more of the other. Other settings stay fixed. No cost or clinical utility assumed."};
}

// Reprice the already computed releases. Charge for recurring booked
// capacity, even if some slots go unused. A partner is held fixed.
function withCapacityPrices(report,prices){
 if(report.stress){
   const {stress,inputs,...base}=report;
   const {stress:previous,...settings}=inputs;
   report={...base,inputs:settings};
 }
 const {credits,scanPrice,labPrice}=prices??{};
 if(!report.capacityGrid||!Number.isInteger(credits)||credits<0||credits>660||
   ![scanPrice,labPrice].every(v=>Number.isInteger(v)&&v>=1&&v<=10))
   throw RangeError("Combined capacity requires both queues, 0–660 weekly credits and 1–10 credits per slot");
 function optimize({grid}){
   const bestByCount=new Map();
   let affordable=0;
   grid.forEach((row,scan)=>row.forEach((count,lab)=>{
     const cost=scan*scanPrice+lab*labPrice;
     if(cost<=credits)affordable++;
     const best=bestByCount.get(count);
     if(!best||cost<best.cost)bestByCount.set(count,{count,cost,pairs:[{scan,lab}]});
     else if(cost===best.cost)best.pairs.push({scan,lab});
   }));
   const frontier=[];
   for(const point of [...bestByCount.values()].sort((a,b)=>a.cost-b.cost||b.count-a.count)){
     if(!frontier.length||point.count>frontier.at(-1).count)frontier.push(point);
   }
   const selected=frontier.findLast(p=>p.cost<=credits);
   const next=frontier.find(p=>p.cost>credits)??null;
   return {affordable,selected,unspent:credits-selected.cost,next,frontier};
 }
 const orders=report.capacityGrid.orders.map(({interleave,reverse,reviews})=>({
   interleave,reverse,reviews:reviews.map(({offset,both,complete})=>({
     offset,both:optimize(both),complete:optimize(complete)
   }))
 }));
 return {...report,inputs:{...report.inputs,capacityPrices:{credits,scanPrice,labPrice}},
   spending:{orders,scope:"Fictional credits per week for all reserved local ultrasound and laboratory slots. Partner capacity is fixed and outside this budget. The selected point maximizes case count within budget, then minimizes cost and retains all tied pairs. Frontier lists each increase in achievable count, including the zero-credit baseline. Next is null at the maximum."}};
}

function withCapacityStress(report,settings){
 const {order,offset,measure,extra,duration,lead=0,fee=0}=settings??{};
 if(!Number.isInteger(lead)||lead<0||lead>3||!Number.isInteger(fee)||fee<0||fee>10)
   throw RangeError("Invalid booking delay or switching fee");
 const {hospital,step,capacityPrices:prices}=report.inputs;
 if(!prices||!report.spending||!Number.isInteger(order)||order<0||order>=4||
    !Number.isInteger(offset)||offset<0||offset>=step||!["both","complete"].includes(measure)||
    !Number.isInteger(extra)||extra<1||extra>50||!Number.isInteger(duration)||duration<1||duration>4)
   throw RangeError("Select prices, queue order, review, measure, extra demand and pause duration");
 const {people,blood}=report;
 const {credits,scanPrice,labPrice}=prices;
 const {interleave,reverse,reviews}=report.capacityGrid.orders[order];
 const grid=reviews[offset][measure].grid;
 const deadlines=people.map(p=>p.review+offset),last=Math.max(...deadlines);
 const starts=first=>[null,...Array.from({length:last-first+1},(_,i)=>first+i)];
 const surges=starts(0),pauses=starts(-step);
 const {readMaternal:read}=typeof module==="undefined"?{readMaternal}:require("./maternal");
 const mask=flags=>flags.reduce((bits,flag,i)=>flag?bits|(1<<i):bits,0);
 const names=bits=>people.filter((p,i)=>bits&(1<<i)).map(p=>p.name);
 const size=bits=>{let n=0;for(;bits;bits&=bits-1)n++;return n;};
 // Process only reports eligible by each review. A pause stops processing,
 // not the release of earlier work already in its post-processing hold.
 const labs=Array.from({length:Math.min(16,Math.floor(credits/labPrice))+1},(_,lab)=>pauses.map(start=>{
   const values=people.map(()=>0),due=people.map(()=>0);
   let week=-step,remaining=lab;
   for(const job of blood.work){
     const i=job.i;
     if(job.submitted>deadlines[i])continue;
     due[i]++;
   }
   if(!lab)return 0;
   for(const job of blood.work){
     if(job.submitted>last)break;
     if(job.submitted>week){week=job.submitted;remaining=lab;}
     if(!remaining){week++;remaining=lab;}
     if(start!==null&&week>=start&&week<start+duration){week=start+duration;remaining=lab;}
     remaining--;
     if(week+blood.settings.hold<=deadlines[job.i]&&Number.isFinite(read(people[job.i].profile,job.week)))
       values[job.i]++;
   }
   return mask(values.map((n,i)=>n>0&&(measure==="both"||n===due[i])));
 }));
 const plans=[],scenarios=surges.length*pauses.length;
 for(let scan=0;scan<=50&&scan*scanPrice<=credits;scan++){
   const scans=surges.map(start=>{
     const n=people.map(()=>0);
     for(const job of scanCalendar(people,hospital,interleave,reverse,scan,start,extra).tickets)
       if(job.released!==null&&job.released<=deadlines[job.i])n[job.i]++;
     return mask(n.map(x=>measure==="both"?x>0:x===6));
   });
   for(let lab=0;lab<labs.length;lab++){
     const cost=scan*scanPrice+lab*labPrice;
     if(cost>credits)break;
     const baseline=scans[0]&labs[lab][0];
     if(size(baseline)!==grid[scan][lab])throw Error("Undisrupted case count disagrees with capacity grid");
     let common=baseline,worst=people.length+1,total=0,witness=null,unchanged=0;
     for(const [i,a] of scans.entries())for(const [j,b] of labs[lab].entries()){
       const bits=a&b,count=size(bits);
       common&=bits;
       total+=count;
       if(bits===baseline)unchanged++;
       if(count<worst){
         worst=count;
         witness={surge:surges[i],pause:pauses[j],cases:names(bits)};
       }
     }
     plans.push({scan,lab,cost,baseline:size(baseline),worst,total,unchanged,always:names(common),witness});
   }
 }
 const sorted=plans.slice().sort((a,b)=>b.worst-a.worst||b.total-a.total||a.cost-b.cost);
 const best=sorted[0];
 const winners=sorted.filter(p=>p.worst===best.worst&&p.total===best.total&&p.cost===best.cost);
 const original=report.spending.orders[order].reviews[offset][measure].selected.pairs;
 const baselinePlans=plans.filter(p=>original.some(q=>q.scan===p.scan&&q.lab===p.lab));
 const stress={surges,pauses,scenarios,plans,winners,baselinePlans,
   scope:"Each fixed affordable reservation faces every start combination, including no event (null). One week of additional local scan demand and a laboratory processing pause. Hold continues. Worst counts cases meeting the selected definition. Always lists cases meeting it in every combination. Unchanged counts identical case sets to baseline. Rank by worst count, then total count across equally weighted schedules, then lowest cost. Witness shows the first worst combination in hospital weeks. No event probabilities assumed."};
 const simulateBookings=(typeof module==="undefined"?adaptiveReporting:require("./adaptive_reporting").adaptiveReporting);
 stress.adaptive=simulateBookings(report,settings,stress);
 if(lead)stress.calendar=simulateBookings(report,settings,stress,{lead,fee,calendar:true});
 if(lead||fee)stress.committed=simulateBookings(report,settings,stress,{lead,fee});
 return {...report,inputs:{...report.inputs,stress:{order,offset,measure,extra,duration,...(lead||fee?{lead,fee}:{})}},stress};
}

function drawCapacityGrid(host,report,index,k){
 const key=host.querySelector("#gridMeasure").value;
 const {grid,maximum,minimumPairs}=report.capacityGrid.orders[index].reviews[k][key];
 const scan=Number(host.querySelector("#gridScan").value),lab=Number(host.querySelector("#gridLab").value);
 const baseScan=report.inputs.hospital.capacity,baseLab=report.blood.settings.capacity;
 const n=report.people.length;
 const prices=report.inputs.capacityPrices;
 const cost=(x,y)=>prices?x*prices.scanPrice+y*prices.labPrice:0;
 const budgetView=host.querySelector("#gridSpend");
 if(prices){
   const {credits}=prices;
   const {selected,affordable,unspent,next}=report.spending.orders[index].reviews[k][key];
   const pairs=selected.pairs.map(({scan,lab})=>'('+scan+', '+lab+')').join(", ");
   budgetView.innerHTML='<p>'+affordable+' of 867 combinations within budget. The highlighted selection costs '+cost(scan,lab)+
     ' credits per week'+(cost(scan,lab)>credits?' and exceeds the budget.':'.')+'</p>'+
     '<p><b>Best within budget · '+selected.count+' of '+n+'</b> at '+selected.cost+' credits per week · '+unspent+' unspent. Lowest-cost pairs (ultrasound, laboratory) · '+pairs+'.</p>'+
     '<p>'+(next?'Next increase · '+next.count+' cases at '+next.cost+' credits per week, '+(next.cost-credits)+' more than the budget.':'No higher count in this grid.')+'</p>'+
     '<p>Dimmed cells exceed the budget. The comparison below includes all capacities.</p>';
 }else budgetView.replaceChildren();
 const color=count=>'hsl('+(214-count*55/n)+' 58% '+(16+count*49/n)+'%)';
 const cells=grid.map((row,x)=>row.map((value,y)=>
   '<rect x="'+(33+6*x)+'" y="'+(10+7*(16-y))+'" width="6" height="7" fill="'+color(value)+'" opacity="'+(prices&&cost(x,y)>prices.credits?0.22:1)+'"/>').join("")).join("");
 const next=(x,y)=>grid[x]?.[y]===undefined?"outside grid":grid[x][y]+' of '+n;
 host.querySelector("#gridView").innerHTML='<p>Original settings · '+next(baseScan,baseLab)+'. Selected combination · <b>'+next(scan,lab)+'</b>.</p>'+
   '<p>With one more weekly slot than selected · ultrasound only '+next(scan+1,lab)+' · laboratory only '+next(scan,lab+1)+'.</p>'+
   '<svg role="img" aria-label="Combined reporting capacity, '+key+' case count" viewBox="0 0 350 174" style="max-width:600px">'+
   '<g shape-rendering="crispEdges">'+cells+'</g>'+
   '<rect x="'+(33+6*scan)+'" y="'+(10+7*(16-lab))+'" width="6" height="7" fill="none" stroke="#ffcf77" stroke-width="2"/>'+
   '<g fill="#dbe9f5" font-size="12">'+[0,8,16].map(y=>'<text x="25" y="'+(18+7*(16-y))+'" text-anchor="end">'+y+'</text>').join("")+
   [0,10,20,30,40,50].map(x=>'<text x="'+(36+6*x)+'" y="144" text-anchor="middle">'+x+'</text>').join("")+
   '<text x="185" y="166" text-anchor="middle">Local ultrasound slots per week</text></g></svg>'+
   '<p>Vertical axis · laboratory slots per week. Dark blue means zero cases. Brighter cells indicate more cases. Gold marks the selection.</p>'+
   '<p>Most cases meeting this definition · '+maximum+' of '+n+'. '+(maximum?
     'Smallest combinations reaching that count (ultrasound, laboratory) · '+minimumPairs.map(p=>'('+p.scan+', '+p.lab+')').join(", ")+'.':
     'No tested combination reaches even one case.')+'</p>';
}

function mountAvailability(host,report,onExport){
 const orders=report.availability.orders;
 const label=o=>(o.interleave?"Alternating":"Grouped")+" · "+(o.reverse?"reverse":"forward");
 host.innerHTML='<h4>Ultrasound and blood at the same review</h4>'+
   '<p>Both means at least one follow-up ultrasound measurement and one recorded maternal blood value. Complete means all six ultrasound measurements and every blood value collected so far, with at least one sample. Availability alone does not establish clinical sufficiency.</p>'+
   '<label>Weeks after each case’s original review <select id="availabilityOffset">'+orders[0].reviews.map(r=>'<option>'+r.offset+'</option>').join("")+'</select></label>'+
   '<div id="availabilityTotals"></div>'+
   '<label>Queue order <select id="availabilityOrder">'+orders.map((o,i)=>'<option value="'+i+'">'+label(o)+'</option>').join("")+'</select></label>'+
   '<details><summary>Inspect individual cases</summary><div id="availabilityCases"></div></details>'+
   '<details id="gridPanel"><summary>Compare combined capacity</summary>'+
   '<p>Explore 867 combinations with the selected review offset and queue order. This comparison leaves the original forecasts and case details unchanged.</p>'+
   '<label>Count <select id="gridMeasure"><option value="both">Both types</option><option value="complete">Complete</option></select></label> '+
   '<label>Ultrasound slots per week <select id="gridScan">'+Array.from({length:51},(_,j)=>'<option'+(report.inputs.hospital.capacity===j?' selected':'')+'>'+j+'</option>').join("")+'</select></label> '+
   '<label>Laboratory slots per week <select id="gridLab">'+Array.from({length:17},(_,j)=>'<option'+(report.blood.settings.capacity===j?' selected':'')+'>'+j+'</option>').join("")+'</select></label>'+
   '<p><label><input id="gridPriceEnabled" type="checkbox"> Compare weekly spending limits</label></p>'+
   '<div id="gridCosts" hidden><p>Fictional credits cover every reserved local slot per week, including unused slots. Partner support stays fixed outside this budget.</p>'+
   '<label>Weekly credits <input id="gridCredits" type="number" min="0" max="660" step="1" required value="12"></label> '+
   [['gridScanPrice','Credits per ultrasound slot',2],['gridLabPrice','Credits per laboratory slot',1]].map(([id,title,start])=>
     '<label>'+title+' <select id="'+id+'">'+Array.from({length:10},(_,i)=>'<option'+(i+1===start?' selected':'')+'>'+(i+1)+'</option>').join("")+'</select></label> ').join("")+
   '<p><label><input type="checkbox" id="gridStress"> Stress-test fixed reservations</label></p>'+
   '<div id="stressControls" hidden><label>Extra local ultrasound reports for one week <select id="stressExtra">'+
   Array.from({length:50},(_,i)=>'<option'+(i===4?' selected':'')+'>'+(i+1)+'</option>').join("")+'</select></label> '+
   '<label>Laboratory processing pause in weeks <select id="stressDuration"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label>'+
   '<label>Advance booking in weeks <select id="bookingLead"><option>0</option><option>1</option><option>2</option><option>3</option></select></label>'+
   '<label>Credits per booking change <select id="switchFee">'+Array.from({length:11},(_,i)=>'<option>'+i+'</option>').join("")+'</select></label></div>'+
   '</div><div id="gridSpend"></div><div id="stressResults"></div><div id="gridView"></div></details>';
 const offset=host.querySelector("#availabilityOffset"),order=host.querySelector("#availabilityOrder");
 const enabled=host.querySelector("#gridPriceEnabled"),credits=host.querySelector("#gridCredits");
 let priced=report;
 function reprice(){
   host.querySelector("#gridCosts").hidden=!enabled.checked;
   priced=report;
   if(enabled.checked&&credits.validity.valid){
     priced=withCapacityPrices(report,{credits:credits.valueAsNumber,
       scanPrice:Number(host.querySelector("#gridScanPrice").value),labPrice:Number(host.querySelector("#gridLabPrice").value)});
   }

   draw();
 }
 function draw(){
   const k=Number(offset.value);
   const stress=host.querySelector("#gridStress").checked;
   const output=host.querySelector("#stressResults");
   output.replaceChildren();
   host.querySelector("#stressControls").hidden=!stress;
   onExport(null);
   let exported=priced;
   if(priced.spending&&stress){
     exported=withCapacityStress(priced,{order:Number(order.value),offset:k,measure:host.querySelector("#gridMeasure").value,
       lead:Number(host.querySelector("#bookingLead").value),fee:Number(host.querySelector("#switchFee").value),
       extra:Number(host.querySelector("#stressExtra").value),duration:Number(host.querySelector("#stressDuration").value)});
     const {plans,scenarios,winners,baselinePlans}=exported.stress;
     const show=p=>'<p><b>'+p.scan+' ultrasound + '+p.lab+' laboratory slots</b> · '+p.cost+' credits per week<br>Baseline '+p.baseline+
       ' · worst '+p.worst+' · average '+(p.total/scenarios).toFixed(2)+' cases.<br>Same case set as baseline in '+p.unchanged+' of '+scenarios+
       ' schedules. Covered throughout · '+(p.always.join(", ")||"none")+'.</p>'+
       '<p>First worst schedule in hospital weeks · surge '+(p.witness.surge??"absent")+' · pause '+(p.witness.pause??"absent")+'.</p>';
     output.innerHTML='<h4>Fixed reservations under disruption</h4><p>'+plans.length+' affordable '+(plans.length===1?'plan':'plans')+' tested against '+scenarios+
       ' start combinations each. Each event can also be absent. The laboratory hold continues during a pause. Negative hospital weeks precede the first scan follow-up.</p>'+
       '<p>Ranked by highest worst-case count, then highest average count and finally lowest cost. Equal weights describe this experiment only.</p>'+
       '<h5>Highest ranked under disruption</h5>'+winners.map(show).join("")+
       '<h5>Lowest cost for the best baseline count</h5>'+baselinePlans.map(show).join("");
     showAdaptiveReporting(output,exported.stress);
   }
   onExport(enabled.checked&&!credits.validity.valid?null:exported);
   drawCapacityGrid(host,priced,Number(order.value),k);
   if(enabled.checked&&!credits.validity.valid)host.querySelector("#gridSpend").textContent="Enter a whole weekly budget from 0 through 660 to enable export.";
   host.querySelector("#availabilityTotals").innerHTML=orders.map(o=>{
     const c=o.reviews[k].counts;
     return '<p><b>'+label(o)+'</b><br>Both '+c.both+' of '+report.people.length+' · complete '+c.complete+
       '<br>Ultrasound only '+c.scanOnly+' · blood only '+c.bloodOnly+' · neither '+c.neither+'</p>';
   }).join("")+'<p>Cases without a blood sample yet · '+orders[0].reviews[k].counts.noSample+'. These are included in ultrasound only or neither.</p>';
   host.querySelector("#availabilityCases").innerHTML=orders[Number(order.value)].reviews[k].cases.map(c=>
     '<p><b>'+c.name+'</b> · gestational week '+c.week+' · hospital week '+c.hospitalWeek+
     '<br>Ultrasound '+c.scan+' of 6 · '+(c.samples?'blood '+c.values+' of '+c.samples+' · pending '+c.pending+' · missing values '+c.missing:'no blood sample yet')+'</p>').join("");
 }
 offset.onchange=order.onchange=draw;
 for(const field of host.querySelectorAll("#gridPanel select"))field.onchange=draw;
 host.querySelector("#gridStress").onchange=draw;
 enabled.onchange=credits.oninput=reprice;
 for(const field of host.querySelectorAll("#gridCosts select"))field.onchange=reprice;
 draw();
}

function pairedRoster(report,data,options){
 const {order,person,offset,metric,visit,persistence,correlation}=options;
 const replay=typeof module==="undefined"?earlierReports:require("./scanner_cohort").earlierReports;
 const source=report.schedules[0].results[person].study;
 const batch=options.batch===undefined?source.inputs.batch:options.batch;
 const selected=data.schedules[order],c=selected.cases[person],base=data.schedules[0].cases[person];
 const review=c.reviews[offset].week,after=source.weeks[visit];
 function simulate(item){
   if(item.name!==c.name||item.reviews[offset].week!==review)throw Error("Case or review mismatch");
   return replay({study:{...source.inputs,batch,reportWeeks:item.dates},review,metric,after,persistence,correlation,advance:"all"}).paths;
 }
 const left=simulate(base),right=simulate(c);
 if(left.length!==c.count||right.length!==c.count)throw Error("Path count mismatch");
 const summary={baseline:0,selected:0,lost:0,gained:0,closer:0,farther:0,tied:0};
 const paths=left.map(({number,outcome,original:baseline},i)=>{
   const other=right[i],trial=other.original;
   if(other.number!==number||other.outcome!==outcome)throw Error("Unpaired simulated outcomes");
   summary.baseline+=Number(baseline.inside);
   summary.selected+=Number(trial.inside);
   summary.lost+=Number(baseline.inside&&!trial.inside);
   summary.gained+=Number(!baseline.inside&&trial.inside);
   const change=trial.error-baseline.error;
   summary[Math.abs(change)<1e-9?"tied":change<0?"closer":"farther"]++;
   return {number,outcome,baseline,trial};
 });
 // Score the same targets under both reporting schedules, after forecasting.
 function interval(field){
   let width=0,penalty=0;
   for(const path of paths){
     const {low,high}=path[field];
     if(![low,high,path.outcome].every(Number.isFinite)||low>high)throw RangeError("Invalid paired interval");
     width+=high-low;
     penalty+=10*Math.max(0,low-path.outcome,path.outcome-high);
   }
   return {width:width/paths.length,penalty:penalty/paths.length,score:(width+penalty)/paths.length};
 }
 summary.intervals={baseline:interval("baseline"),selected:interval("trial")};
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,options:{...options,batch},name:c.name,
   schedule:selected.name,measurement:c.reviews[offset].metrics[metric].metric,review,after,
   baselineDates:base.dates,selectedDates:c.dates,summary,paths,
   scope:"Synthetic grouped forward versus selected schedule. Both use original release dates. Gestational weeks, sizes and errors in millimetres, unitless persistence and correlation. Zero-based option indices. Lost and gained compare inclusion in the middle 80% interval. Interval summaries average width, penalty (ten times distance outside), and score (width plus penalty), all in millimetres. Error differences below 0.000000001 millimetre count as ties. No clinical validation."};
}

function* repeatRoster(report,data,settings){
 const {batch:ignored,...options}=settings;
 const rows=[];
 let sample;
 for(let batch=1;batch<=5;batch++){
   const pair=pairedRoster(report,data,{...options,batch});
   const {baseline,selected}=pair.summary.intervals;
   const difference=selected.score-baseline.score;
   if(!Number.isFinite(difference))throw Error("Invalid batch score");
   rows.push({batch,difference,summary:pair.summary});
   sample=pair;
   yield batch;
 }
 const values=rows.map(r=>r.difference);
 const directions=values.map(d=>Math.sign(Number(d.toFixed(3))));
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,options,rows,
   name:sample.name,schedule:sample.schedule,measurement:sample.measurement,review:sample.review,
   pathsPerBatch:sample.paths.length,mean:values.reduce((a,b)=>a+b,0)/values.length,
   minimum:Math.min(...values),maximum:Math.max(...values),
   reversal:directions.includes(-1)&&directions.includes(1),
   scope:sample.scope+" Each batch changes the growth and reading error draws for both schedules. Differences are selected minus grouped forward interval scores. Reversal requires both signs after rounding to 0.001 millimetre. The observed range is not a confidence interval."};
}

function* rosterImpact(report,data,{order,offset,metric,visit,persistence,correlation}){
 const options={order,offset,metric,visit,persistence,correlation};
 const plan=data.schedules[order],rows=[],counts={lower:0,higher:0,tied:0};
 let total=0,sample;
 for(const [person,c] of plan.cases.entries()){
   const pair=pairedRoster(report,data,{...options,person});
   const {baseline,selected}=pair.summary.intervals;
   const difference=selected.score-baseline.score;
   if(!Number.isFinite(difference))throw Error("Invalid interval score difference");
   const rounded=Number(difference.toFixed(3));
   counts[rounded===0?"tied":rounded<0?"lower":"higher"]++;
   total+=difference;
   const original=data.schedules[0].cases[person];
   rows.push({person,name:c.name,review:pair.review,after:pair.after,paths:pair.paths.length,
     waitChange:c.wait-original.wait,baselinePending:original.pending,selectedPending:c.pending,
     difference,summary:pair.summary});
   sample=pair;
   yield rows.length;
 }
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,options,rows,counts,
   schedule:plan.name,measurement:sample.measurement,meanDifference:total/rows.length,
   scope:sample.scope+" Changes are selected minus grouped forward. Wait is accumulated report-weeks through the hospital cutoff. Pending counts unfinished reports. Score differences use millimetres. Mean weights cases equally before rounding. Counts use differences rounded to 0.001 millimetre."};
}

function* rosterSweep(report,data,{order,person,offset,metric}){
 const options={order,person,offset,metric},rows=[];
 const counts={lower:0,higher:0,tied:0};
 let sample;
 for(const visit of [0,1])for(const persistence of [-.8,0,.8])for(const correlation of [0,.25,.5,.75,1]){
   const pair=pairedRoster(report,data,{...options,visit,persistence,correlation});
   const {baseline,selected}=pair.summary.intervals;
   const difference=selected.score-baseline.score;
   if(!Number.isFinite(difference))throw Error("Invalid interval score difference");
   const rounded=Number(difference.toFixed(3));
   counts[rounded===0?"tied":rounded<0?"lower":"higher"]++;
   rows.push({visit,after:pair.after,persistence,correlation,difference,summary:pair.summary});
   sample=pair;
   yield rows.length;
 }
 return {version:data.version,inputs:data.inputs,expanded:data.expanded,options,rows,counts,
   name:sample.name,schedule:sample.schedule,measurement:sample.measurement,review:sample.review,
   pathsPerSetting:sample.paths.length,scope:sample.scope+
     " Difference is selected minus grouped forward interval score in millimetres. Counts compare differences rounded to 0.001 millimetre. Settings reuse random draws and have no probability weights."};
}

function mountRosterComparison(out,report){
 out.insertAdjacentHTML("beforeend",'<section id="rosterCompare"><h4>Who waits longest?</h4>'+
   '<p>Compare the four queue orders with a mirrored schedule. It starts with alternating forward, reverses the roster for the abdominal measurement on visit one, then for head and femur on visit two. Only identical reports submitted together exchange places.</p>'+
   '<button id="runRoster">Compare five schedules</button><div id="rosterPanel"></div></section>');
 const button=out.querySelector("#runRoster"),panel=out.querySelector("#rosterPanel");
 button.onclick=()=>show(false,0,0);
 function show(expanded,offset,measurement,data=compareRoster(report,expanded),noiseIndex=0,prior=[0,0,1],prices,period="single"){
   const plans=data.schedules,res=data.resources;
   const max=Math.max(1,...plans.map(s=>s.maximum));
   const first=plans[0].cases[0];
   button.hidden=true;
   panel.innerHTML=(expanded?'<p>Tested 64 direction patterns. F means forward and R means reverse, in head, abdomen and femur order. The slash separates visits. The list retains the five originals and adds only new queue assignments.</p>':'<button id="expandRoster">Search 64 direction patterns</button>')+'<p>Through hospital week '+data.ledger.at(-1).week+' · local slots used '+res.localUsed+' of '+res.localOffered+
     ' · partner slots used '+res.partnerUsed+' · still queued '+res.waitingAtEnd+'. These totals include background work.</p>'+
     '<p>Each report still waiting at the end of a week adds one report-week. All '+plans.length+' listed orders have '+plans[0].totalWait+
     ' report-weeks across the roster. Gap is the difference between the longest and shortest case totals.</p>'+
     '<label>Review <select id="rosterReview">'+first.reviews.map((_,i)=>'<option>'+(i?'Original + '+i+' weeks':'Original')+'</option>').join("")+'</select></label> '+
     '<label>Measurement <select id="rosterMetric">'+first.reviews[0].metrics.map(r=>'<option>'+r.metric+'</option>').join("")+'</select></label>'+
     '<p>Width is the middle 80% range. Error is mean absolute error over '+first.count+' simulated paths per case. Both use millimetres and the original forecast assumptions. The first table averages each across cases.</p>'+
     '<div id="rosterSummary"></div><label>Inspect schedule <select id="rosterPlan">'+plans.map(s=>'<option>'+s.name+'</option>').join("")+'</select></label>'+
     '<div id="rosterAccess" aria-live="polite"></div><div id="accessBudget"></div><div id="rosterTradeoffs" aria-live="polite"></div><h5>Do the forecast ranges hold up?</h5><label>Simulated correlation between visits for reading errors <select id="rosterNoise">'+
     first.reviews[0].metrics[0].stress.map(v=>'<option>'+v.correlation+'</option>').join("")+'</select></label>'+
     '<div id="rosterCoverage" aria-live="polite"></div>'+
     '<h5>Replay one pregnancy under two schedules</h5><p>Use the selected error correlation in both schedules. Change how strongly growth rate deviations persist from one '+data.inputs.step+'-week model interval to the next. Negative values favor reversal. Zero removes persistence. The forecast assumptions stay fixed.</p>'+
     '<label>Case <select id="pairPerson">'+plans[0].cases.map(c=>'<option>'+c.name+'</option>').join("")+'</select></label>'+
     '<label>Change after <select id="pairVisit"><option>First visit</option><option>Second visit</option></select></label>'+
     '<label>Growth persistence (unitless) <select id="pairRate"><option>-0.8</option><option>0</option><option>0.8</option></select></label>'+
     '<button id="runRosterReplay">Replay paired paths</button><div id="pairResult" aria-live="polite"></div><div id="rosterHistory" aria-live="polite"></div><div id="rosterCases" aria-live="polite"></div><button id="saveRoster">Export five schedules</button>';
   const review=panel.querySelector("#rosterReview"),metric=panel.querySelector("#rosterMetric"),plan=panel.querySelector("#rosterPlan");
   const noise=panel.querySelector("#rosterNoise");
   const controls=["pairPerson","pairVisit","pairRate"].map(id=>panel.querySelector("#"+id));
   const result=panel.querySelector("#pairResult");
   controls.forEach((v,i)=>{v.selectedIndex=prior[i];v.onchange=()=>result.replaceChildren();});
   panel.querySelector("#runRosterReplay").onclick=()=>{
     const pair=pairedRoster(report,data,{order:plan.selectedIndex,person:controls[0].selectedIndex,
       offset:review.selectedIndex,metric:metric.selectedIndex,visit:controls[1].selectedIndex,
       persistence:Number(controls[2].value),correlation:Number(noise.value)});
     const x=pair.summary;
     result.innerHTML='<p>'+pair.name+' · '+pair.measurement+' · change after week '+pair.after+' · review week '+pair.review+
       '. Inside the middle 80% range across '+pair.paths.length+' identical simulated outcomes, grouped forward '+x.baseline+
       ', '+pair.schedule+' '+x.selected+'. Moved outside '+x.lost+', moved inside '+x.gained+
       '. Absolute error decreased on '+x.closer+' paths, increased on '+x.farther+' and tied on '+x.tied+'.</p>'+
       '<p>Mean interval score in millimetres equals width plus ten times the distance outside the range. Outcomes inside add zero penalty. Lower scores are better.</p>'+
       '<div style="overflow-x:auto"><table id="pairScores"><thead><tr><th>Order</th><th>Width</th><th>Penalty</th><th>Score</th></tr></thead><tbody>'+
       [x.intervals.baseline,x.intervals.selected].map((r,i)=>'<tr><th scope="row">'+(i?pair.schedule:"Grouped forward")+'</th><td>'+
         r.width.toFixed(3)+'</td><td>'+r.penalty.toFixed(3)+'</td><td>'+r.score.toFixed(3)+'</td></tr>').join("")+
       '</tbody></table></div><button>Export paired paths</button> <button id="repeatRoster">Check five batches</button><div id="batchComparison" aria-live="polite"></div><button id="runRosterImpact">Compare all cases</button><div id="impactOutput" aria-live="polite"></div><button id="runRosterSweep">Compare 30 settings</button><div id="sweepOutput" aria-live="polite"></div>';
     result.querySelector("button").onclick=()=>download(pair,"paired-paths.json");
     const repeat=result.querySelector("#repeatRoster"),batches=result.querySelector("#batchComparison");
     repeat.onclick=async()=>{
       repeat.disabled=true;
       try{
         const steps=repeatRoster(report,data,pair.options);
         while(repeat.isConnected){
           const step=steps.next();
           if(step.done){
             const check=step.value;
             repeat.hidden=true;
             batches.innerHTML='<p>Original batch '+pair.options.batch+'. Each batch uses new growth and reading error draws shared between schedules. Score change in millimetres is selected minus grouped forward. Mean '+check.mean.toFixed(3)+
               '. '+(check.reversal?'Both signs occurred':'No sign reversal observed')+' after rounding to 0.001 millimetre. These five runs do not establish clinical reliability.</p>'+
               '<div style="overflow-x:auto"><table><thead><tr><th>Batch</th><th>Grouped forward</th><th>Selected</th><th>Change</th></tr></thead><tbody>'+
               check.rows.map(r=>'<tr><td><button data-batch="'+r.batch+'" aria-label="Export paths for batch '+r.batch+'">'+r.batch+'</button></td><td>'+
                 r.summary.intervals.baseline.score.toFixed(3)+'</td><td>'+r.summary.intervals.selected.score.toFixed(3)+'</td><td>'+
                 Number(r.difference.toFixed(3)).toFixed(3)+'</td></tr>').join("")+
               '</tbody></table></div><p>Select a batch number to export its paired paths.</p><button id="saveRepeats">Export batch comparison</button>';
             batches.querySelector("#saveRepeats").onclick=()=>download(check,"batch-comparison.json");
             for(const b of batches.querySelectorAll("[data-batch]"))b.onclick=()=>{
               const batch=Number(b.dataset.batch);
               download(pairedRoster(report,data,{...check.options,batch}),"paired-batch-"+batch+".json");
             };
             return;
           }
           repeat.textContent="Checked "+step.value+" of 5 batches";
           await new Promise(resolve=>setTimeout(resolve,8));
         }
       }catch(error){
         repeat.disabled=false;
         repeat.textContent="Retry five batches";
         batches.textContent="Comparison interrupted.";
         console.error(error);
       }
     };
     const impact=result.querySelector("#runRosterImpact"),table=result.querySelector("#impactOutput");
     impact.onclick=async()=>{
       const steps=rosterImpact(report,data,pair.options),restart=impact.onclick;
       let cancelled=false;
       impact.onclick=()=>{
         cancelled=true;
         steps.return();
         impact.textContent="Compare all cases";
         impact.onclick=restart;
         table.replaceChildren();
       };
       try{
         while(impact.isConnected&&!cancelled){
           const step=steps.next();
           if(step.done){
             const comparison=step.value,{lower,higher,tied}=comparison.counts;
             impact.hidden=true;
             table.innerHTML='<h5>How do interval scores change across cases?</h5>'+
               '<p>Interval score change from grouped forward, in millimetres. Lower for '+lower+' cases, higher for '+higher+
               ', tied for '+tied+' after rounding to 0.001. Equal-weight mean change '+comparison.meanDifference.toFixed(3)+
               '. Each case uses the same review offset and growth switch visit. Select a case to replay it.</p>'+
               '<p>Wait change counts accumulated report-weeks through the hospital cutoff. An asterisk marks unfinished reports in either schedule.</p>'+
               '<div style="overflow-x:auto"><table><thead><tr><th>Case</th><th>Review week</th><th>Wait change</th><th>Score change</th></tr></thead><tbody>'+
               comparison.rows.map(r=>'<tr><td><button data-person="'+r.person+'">'+r.name+'</button></td><td>'+r.review+'</td><td>'+
                 r.waitChange+(r.baselinePending||r.selectedPending?'*':'')+'</td><td>'+Number(r.difference.toFixed(3)).toFixed(3)+'</td></tr>').join("")+
               '</tbody></table></div><button id="saveRosterImpact">Export case comparison</button>';
             table.querySelector("#saveRosterImpact").onclick=()=>download(comparison,"case-comparison.json");
             for(const b of table.querySelectorAll("[data-person]"))b.onclick=()=>{
               controls[0].selectedIndex=Number(b.dataset.person);
               panel.querySelector("#runRosterReplay").click();
             };
             return;
           }
           impact.textContent="Cancel case comparison ("+step.value+" of "+plans[0].cases.length+")";
           await new Promise(resolve=>setTimeout(resolve,8));
         }
       }catch(error){
         impact.onclick();
         table.textContent="Case comparison interrupted.";
         console.error(error);
       }
     };
     const run=result.querySelector("#runRosterSweep"),output=result.querySelector("#sweepOutput");
     run.onclick=async()=>{
       const steps=rosterSweep(report,data,pair.options),restart=run.onclick;
       let cancelled=false;
       run.onclick=()=>{
         cancelled=true;
         steps.return();
         run.textContent="Compare 30 settings";
         run.onclick=restart;
         output.replaceChildren();
       };
       try{
         while(run.isConnected&&!cancelled){
           const step=steps.next();
           if(step.done){
             const sweep=step.value,{lower,higher,tied}=sweep.counts;
             run.hidden=true;
             output.innerHTML='<p>Selected minus grouped forward interval score in millimetres. Lower in '+lower+' settings, higher in '+higher+', tied in '+tied+
               ' after rounding to 0.001 millimetre. Settings share random draws and have no probability weights. Select a difference to replay it.</p>'+
               '<div style="overflow-x:auto"><table><caption>Columns show reading error correlation. Both controls are unitless.</caption>'+
               '<thead><tr><th>After week</th><th>Persistence</th>'+sweep.rows.slice(0,5).map(r=>'<th>'+r.correlation+'</th>').join("")+'</tr></thead><tbody>'+
               sweep.rows.filter((_,i)=>i%5===0).map((r,j)=>'<tr><th>'+r.after+'</th><th>'+r.persistence+'</th>'+
                 sweep.rows.slice(j*5,j*5+5).map((v,k)=>'<td><button data-setting="'+(j*5+k)+'">'+Number(v.difference.toFixed(3)).toFixed(3)+'</button></td>').join("")+'</tr>').join("")+
               '</tbody></table></div><button id="saveRosterSweep">Export 30 settings</button>';
             output.querySelector("#saveRosterSweep").onclick=()=>download(sweep,"paired-settings.json");
             for(const b of output.querySelectorAll("[data-setting]"))b.onclick=()=>{
               const v=sweep.rows[Number(b.dataset.setting)];
               controls[1].selectedIndex=v.visit;
               controls[2].value=String(v.persistence);
               noise.value=String(v.correlation);
               draw();
               panel.querySelector("#runRosterReplay").click();
             };
             return;
           }
           run.textContent="Cancel comparison ("+step.value+" of 30)";
           await new Promise(resolve=>setTimeout(resolve,8));
         }
       }catch(error){
         run.onclick();
         output.textContent="Comparison interrupted. No sweep results exported.";
         console.error(error);
       }
     };
   };
   noise.selectedIndex=noiseIndex;
   review.selectedIndex=offset;
   metric.selectedIndex=measurement;
   plan.selectedIndex=expanded?data.frontiers[offset][measurement].findIndex(r=>!r.dominatedBy.length):4;
   if(expanded){
     panel.querySelector("#saveRoster").textContent="Export expanded comparison";
     panel.querySelector("#rosterSummary").style.cssText="max-height:300px;overflow:auto";
   }else panel.querySelector("#expandRoster").onclick=async e=>{
     const b=e.currentTarget;
     const steps=rosterSteps(report,true);
     const status=document.createElement("span");
     status.setAttribute("role","status");
     b.after(status);
     const restart=b.onclick,label=b.textContent;
     let cancelled=false;
     b.textContent="Cancel search";
     b.onclick=()=>{
       cancelled=true;
       steps.return();
       status.remove();
       b.textContent=label;
       b.onclick=restart;
     };
     try{
       while(!cancelled&&b.isConnected){
         const deadline=performance.now()+12;
         let step;
         do{
           step=steps.next();
           if(step.done){
             show(true,review.selectedIndex,metric.selectedIndex,step.value,noise.selectedIndex,controls.map(v=>v.selectedIndex),readPrices(),budget.querySelector("select")?.value);
             return;
           }
         }while(performance.now()<deadline);
         status.textContent=" Comparing schedule "+(step.value.index+1)+" of "+step.value.total;
         await new Promise(resolve=>setTimeout(resolve,8));
       }
     }catch(error){
       b.onclick();
       b.after(" Search interrupted. Five schedules retained.");
       console.error(error);
     }
   };
   function draw(){
     result.replaceChildren();
     const row=c=>c.reviews[review.selectedIndex],score=c=>row(c).metrics[metric.selectedIndex];
     const mean=(s,key)=>(s.cases.reduce((n,c)=>n+score(c)[key],0)/s.cases.length).toFixed(3);
     panel.querySelector("#rosterSummary").innerHTML='<table><thead><tr><th>Order</th><th>Max wait</th><th>Gap</th><th>Width</th><th>Error</th></tr></thead><tbody>'+
       plans.map(s=>'<tr><td>'+s.name+'</td><td>'+s.maximum+'</td><td>'+s.waitGap+'</td><td>'+mean(s,"width")+'</td><td>'+mean(s,"absolute")+'</td></tr>').join("")+'</tbody></table>'+
       (plans[0].finalGap===null?'<p>Some reports are pending. Waits are lower bounds. The final gap is unknown.</p>':'');
     const selected=plans[plan.selectedIndex];
     if(data.access){
       const cases=data.access.orders[plan.selectedIndex].cases;
       const current=cases.map(c=>c.reviews[review.selectedIndex]);
       const names={both:"Both",scanOnly:"Scan only",bloodOnly:"Blood only",neither:"Neither"};
       panel.querySelector("#rosterAccess").innerHTML='<h5>When are both reports available?</h5><p>'+
         current.filter(r=>r.category==="both").length+' of '+cases.length+' cases have at least one follow-up ultrasound measurement and one recorded maternal blood value at this review. '+
         current.filter(r=>r.complete).length+' have all six scan readings and a value for every sample taken so far, with at least one sample.</p>'+
         '<p>First both and first complete show the earliest qualifying gestational week in the review window. A dash means unseen. Later samples may change completeness. Blood values do not enter the growth forecast.</p>'+
         '<div style="overflow-x:auto"><table><thead><tr><th>Case</th><th>Week</th><th>Available</th><th>Scan readings</th><th>Blood values</th><th>Pending samples</th><th>Missing values</th><th>First both</th><th>First complete</th></tr></thead><tbody>'+
         current.map((r,i)=>'<tr><th>'+r.name+'</th><td>'+r.week+'</td><td>'+names[r.category]+'</td><td>'+r.scan+'</td><td>'+r.values+' of '+r.samples+
           '</td><td>'+r.pending+'</td><td>'+r.missing+'</td><td>'+(cases[i].firstBoth??"—")+'</td><td>'+(cases[i].firstComplete??"—")+'</td></tr>').join("")+'</tbody></table></div>';
       const showSlots=v=>v===null?"Unmet":String(v);
       panel.querySelector("#rosterAccess").insertAdjacentHTML("beforeend",
         '<h5>What capacity would make both available by this review?</h5>'+
         '<p>Smallest tested weekly slot totals starting from '+data.inputs.hospital.capacity+' ultrasound and '+data.inputs.blood.capacity+
         ' laboratory slots. Each row needs both columns. The last column replaces the laboratory requirement if the '+data.inputs.blood.hold+
         '-week delay after processing is removed. Unmet means no tested capacity through 50 ultrasound or 16 laboratory slots sufficed.</p>'+
         '<div style="overflow-x:auto"><table id="accessLimits"><thead><tr><th>Case</th><th>Ultrasound</th><th>Laboratory</th><th>Laboratory without delay</th></tr></thead><tbody>'+
         cases.map(c=>{
           const v=c.minimumSlots[review.selectedIndex];
           return '<tr><th>'+c.name+'</th><td>'+showSlots(v.scan)+'</td><td>'+showSlots(v.laboratory)+'</td><td>'+showSlots(v.withoutHold)+'</td></tr>';
         }).join("")+'</tbody></table></div>');
     }
     const rows=data.frontiers[review.selectedIndex][metric.selectedIndex],active=rows[plan.selectedIndex];
     panel.querySelector("#rosterTradeoffs").innerHTML='<h5>Which orders remain competitive?</h5>'+
       '<p>At fixed capacity, minimize maximum observed wait, the observed wait gap, average width and widest range. Widths are compared to the nearest 0.001 millimetre. Simulated outcomes are excluded.</p>'+
       '<p>No other tested order improves one measure without worsening another for these orders · '+rows.filter(r=>!r.dominatedBy.length).map(r=>r.name).join(", ")+'.</p>';
     panel.querySelector("#rosterTradeoffs").insertAdjacentHTML("beforeend",
       '<p>'+active.name+' · widest range '+(active.objectives[3]/1000).toFixed(3)+' millimetres. Better on at least one measure and no worse on the rest · '+(active.dominatedBy.join(", ")||"none")+'.</p>'+
       '<p>Change from grouped forward by case. Positive wait means more report-weeks. Positive width means a wider range in millimetres. Negative visible means fewer readings.</p>'+
       '<table><thead><tr><th>Case</th><th>Wait</th><th>Width</th><th>Visible</th></tr></thead><tbody>'+
       active.changes.map(c=>'<tr><td>'+c.name+'</td><td>'+c.wait+'</td><td>'+c.width.toFixed(3)+'</td><td>'+c.visible+'</td></tr>').join("")+'</tbody></table>');
     const coverage=selected.cases.map(c=>{
       const matched=score(c),trial=matched.stress[noise.selectedIndex];
       const percent=n=>(100*n/c.count).toFixed(2)+"%";
       return '<tr><th scope="row">'+c.name+'</th><td>'+percent(matched.covered)+'</td><td>'+percent(trial.covered)+
         '</td><td>'+trial.lost+'</td><td>'+trial.gained+'</td></tr>';
     });
     panel.querySelector("#rosterCoverage").innerHTML='<p>Share of '+first.count+' synthetic paths inside the middle 80% range for '+metric.value+
       ' at the selected review. Matched uses the forecast assumptions. Trial changes only the simulated error correlation (unitless). Out and In count paths leaving and entering the range. Schedule rankings exclude these outcomes.</p>'+
       '<div style="overflow-x:auto"><table><thead><tr><th>Case</th><th>Matched</th><th>Trial</th><th>Out</th><th>In</th></tr></thead><tbody>'+coverage.join("")+'</tbody></table></div>';
     const history=selected.cases.map((c,i)=>c.reviews.map((v,j)=>{
       const original=plans[0].cases[i].reviews[j];
       const delta=v.metrics[metric.selectedIndex].width-original.metrics[metric.selectedIndex].width;
       return Number(delta.toFixed(3));
     }));
     const wider=history.map(values=>values.filter(d=>d>0).length);
     const heading=j=>j===review.selectedIndex?' aria-current="true" style="text-decoration:underline"':'';
     panel.querySelector("#rosterHistory").innerHTML='<h5>Whose forecast range widens across reviews?</h5>'+
       '<p>'+metric.value+' · '+selected.name+' compared with grouped forward. '+
       wider.filter(n=>n>0).length+' of '+history.length+' cases have a wider range at least once. '+
       'Cases with repeated widening relative to baseline · '+wider.filter(n=>n>1).length+'.</p>'+
       '<p>Change in millimetres rounded to 0.001. Positive means wider. Columns count weeks after each original review. The selected review is underlined.</p>'+
       '<div style="overflow-x:auto" tabindex="0" role="region" aria-label="Weekly width changes"><table style="white-space:nowrap"><thead><tr><th>Case</th>'+
       first.reviews.map((_,j)=>'<th scope="col"'+heading(j)+'>'+(j?'+'+j:'Start')+'</th>').join("")+'</tr></thead><tbody>'+
       history.map((values,i)=>'<tr><th scope="row">'+selected.cases[i].name+'</th>'+
         values.map(d=>'<td>'+(d>0?'<strong>+'+d.toFixed(3)+'</strong>':d.toFixed(3))+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
     panel.querySelector("#rosterCases").innerHTML='<p>Observed report-weeks by case. The vertical mark shows grouped forward for the same case.</p>'+
       selected.cases.map((c,i)=>'<div class="waitBar"><span>'+c.name+'</span><span class="waitTrack"><span style="width:'+100*c.wait/max+'%"></span>'+
         '<i style="left:'+100*plans[0].cases[i].wait/max+'%"></i></span><span>'+c.wait+'</span></div>').join("")+
       '<p>Visible counts all six follow-up readings released by each pregnancy’s review week. Pending counts reports still queued at the hospital cutoff.</p>'+
       '<table><thead><tr><th>Case</th><th>Week</th><th>Visible</th><th>Pending</th><th>Width</th><th>Error</th></tr></thead><tbody>'+
       selected.cases.map(c=>'<tr><td>'+c.name+'</td><td>'+row(c).week+'</td><td>'+row(c).visible+'</td><td>'+c.pending+'</td><td>'+
         score(c).width.toFixed(3)+'</td><td>'+score(c).absolute.toFixed(3)+'</td></tr>').join("")+'</tbody></table>';
   }
   const budget=panel.querySelector("#accessBudget");
   const readPrices=()=>data.access?Object.fromEntries([...budget.querySelectorAll("input[name]")].map(v=>[v.name,v.valueAsNumber])):undefined;
   function priceAccess(){
     if(!data.access)return;
     const view=budget.querySelector("#budgetResult");
     if([...budget.querySelectorAll("input[name]")].some(v=>!v.validity.valid)){
       view.textContent="Use whole credits from 0 to 660 and slot prices from 1 to 10.";
       return;
     }
     const all=budget.querySelector("#budgetPeriod").value==="all";
     const unit=all?"case reviews":"cases";
     const comparison=accessBudget(data,all?"all":review.selectedIndex,readPrices());
     const {frontier,selected,baseline,floorCost}=comparison;
     const best=frontier[selected],next=frontier[selected+1];
     view.innerHTML='<p>Grouped forward currently covers '+baseline.length+' '+unit+'. Current reservations cost '+floorCost+' credits per week.</p>'+
       (best?'<p>Best within budget · '+best.count+' '+unit+' at '+best.cost+' credits per week. '+best.choices.length+' tied choices.</p>'+
         '<label>Inspect choice <select id="budgetChoice">'+best.choices.map(c=>'<option>'+c.name+' · '+c.scan+' / '+c.lab+'</option>').join("")+'</select></label><p id="budgetCases"></p><div id="budgetHistory"></div>':
         '<p>Budget below current reservations.</p>')+
       (next?'<p>Next attainable total · '+next.count+' '+unit+' at '+next.cost+' credits per week.</p>':'<p>No higher count in this search.</p>')+
       '<button id="saveBudget">Export access comparison</button>';
     if(best){
       const choice=view.querySelector("#budgetChoice");
       choice.onchange=()=>{
         const c=best.choices[choice.selectedIndex];
         view.querySelector("#budgetCases").textContent="Additional "+unit+" · "+(c.gained.join(", ")||"none")+". Still without both · "+(c.unmet.join(", ")||"none")+".";
         if(all)view.querySelector("#budgetHistory").innerHTML='<table><thead><tr><th>Weeks after first review</th><th>Baseline</th><th>Fixed plan</th></tr></thead><tbody>'+
           c.reviews.map(r=>'<tr><td>'+r.offset+'</td><td>'+r.baseline+'</td><td>'+r.covered.length+'</td></tr>').join("")+'</tbody></table>';
       };
       choice.onchange();
     }
     if(all&&best){
       view.insertAdjacentHTML("beforeend",'<h5>Can these reservations withstand interruptions?</h5>'+
         '<label>Extra ultrasound reports for one week <input id="accessExtra" type="number" required min="1" max="50" value="4"></label>'+
         '<label>Laboratory pause in weeks <input id="accessPause" type="number" required min="1" max="4" value="2"></label>'+
         '<label>Standby laboratory slots per paused week <input id="accessBackup" type="number" required min="0" max="16" value="0"></label>'+
         '<label>Weeks to activate standby <input id="accessActivation" type="number" required min="0" max="4" value="0"></label>'+
         '<p>Reports wait during activation. If activation takes the entire pause, local service resumes before standby can process any reports. Paid reservations still incur their full charge.</p>'+
         '<label>Additional weeks for standby results to return <input id="accessReturn" type="number" required min="0" max="6" value="0"></label>'+
         '<p>Standby service replaces paused processing up to the normal laboratory reservation. It uses the same queue and adds return time to the usual release delay. This assumes separate, already reserved capacity. Its cost is outside this budget.</p>'+
         '<button id="runAccessStress">Test tied choices</button> <button id="optimizeAccessStress">Search all affordable reservations</button><div id="accessStress" aria-live="polite"></div>');
       view.insertAdjacentHTML("beforeend",'<h5>Should standby slots share the weekly budget?</h5>'+
         '<p>This separate search tests zero through the standby slots entered above. It charges every reserved standby slot each week, even when unused. It uses the original release delay and the extra return time above.</p>'+
         '<label>Weekly credits per standby slot <input id="standbyPrice" type="number" required min="0" max="660" placeholder="Unknown"></label>'+
         '<p>For the deadline search only, allow extra weeks after processing. The coverage comparison above the deadline results keeps the original timing.</p>'+
         [["planScanLag","Ultrasound"],["planLabLag","Laboratory"]].map(([id,title])=>'<label>'+title+' delay allowance in weeks <select id="'+id+'">'+
           Array.from({length:7},(_,i)=>'<option>'+i+'</option>').join("")+'</select></label>').join(" ")+
         '<button id="runPaidStandby">Compare paid reservations</button><div id="paidResults" aria-live="polite"></div>');
       const extra=view.querySelector("#accessExtra"),pause=view.querySelector("#accessPause"),output=view.querySelector("#accessStress");
       const backup=view.querySelector("#accessBackup"),charges=new Map();
       const transit=view.querySelector("#accessReturn"),activation=view.querySelector("#accessActivation");
       const fee=view.querySelector("#standbyPrice"),paid=view.querySelector("#paidResults"),runPaid=view.querySelector("#runPaidStandby");
       let generation=0;
       function resetPaid(){
         generation++;
         runPaid.dataset.running="no";
         paid.replaceChildren();
         runPaid.textContent="Compare paid reservations";
       }
       const planScan=view.querySelector("#planScanLag"),planLab=view.querySelector("#planLabLag"),savedFees=new Map();
       planScan.onchange=planLab.onchange=fee.oninput=resetPaid;
       extra.oninput=pause.oninput=backup.oninput=activation.oninput=transit.oninput=()=>{output.replaceChildren();resetPaid();};
       runPaid.onclick=async()=>{
         if(runPaid.dataset.running==="yes"){resetPaid();return;}
         if(![extra,pause,backup,activation,transit,fee].every(v=>v.reportValidity()))return;
         const token=++generation;
         const steps=paidStandby(report,data,comparison.prices,{extra:extra.valueAsNumber,duration:pause.valueAsNumber,
           activation:activation.valueAsNumber,returnDelay:transit.valueAsNumber,limit:backup.valueAsNumber,slotPrice:fee.valueAsNumber,scanLag:Number(planScan.value),labLag:Number(planLab.value)});
         runPaid.dataset.running="yes";
         runPaid.textContent="Cancel paid comparison";
         try{
           while(token===generation&&runPaid.isConnected){
             const step=steps.next();
             if(!step.done){
               paid.textContent="Checked through "+step.value+" standby slots";
               await new Promise(resolve=>setTimeout(resolve,12));
               continue;
             }
             const result=step.value;
             paid.innerHTML='<p>Best standby slot counts · '+result.winners.join(", ")+
               '. Maximize minimum coverage, then ordinary coverage, then minimize total cost. Higher counts beyond the table exceed the limit or leave too little for existing local reservations.</p>'+
               '<div style="overflow-x:auto"><table><thead><tr><th>Standby slots</th><th>Local cost</th><th>Standby cost</th><th>Total</th><th>Ordinary</th><th>Minimum</th></tr></thead><tbody>'+
               result.rows.map(r=>'<tr><td>'+r.backup+'</td><td>'+r.cost+'</td><td>'+r.standbyCost+'</td><td>'+r.total+'</td><td>'+r.ordinary+'</td><td>'+r.worst+'</td></tr>').join("")+
               '</tbody></table></div><label>Inspect standby count <select>'+result.rows.map(r=>'<option>'+r.backup+'</option>').join("")+'</select></label><details><summary>Local choices</summary><p></p></details><button>Export paid comparison</button>';
             const pick=paid.querySelector("select");
             pick.selectedIndex=result.winners[0];
             pick.onchange=()=>paid.querySelector("details p").textContent=result.rows[pick.selectedIndex].choices.map(c=>c.name+" · "+c.scan+" ultrasound, "+c.lab+" laboratory").join(" | ");
             pick.onchange();
             const savePaid=paid.querySelector("button");
             paid.insertAdjacentHTML("beforeend",'<h5>When could every case have both reports within this budget?</h5>'+
               '<p>This separate deadline calculation shares the same budget across local slots, standby slots and faster reporting. Enter weekly charges for this comparison only. Blank means unknown. Zero means no extra charge.</p>'+
               '<div id="combinedFees">'+result.rows[0].deadlines[0].rows.slice(1).map(r=>'<label>Weekly credits for '+r.hold+' weeks of delay <input type="number" min="0" step="1" data-delay="'+r.hold+'"></label>').join(" ")+'</div>'+
               '<div id="combinedTiming" aria-live="polite"></div>');
             const fees=paid.querySelector("#combinedFees"),timing=paid.querySelector("#combinedTiming");
             function showTiming(){
               savePaid.disabled=true;
               const premiums={};
               for(const field of fees.querySelectorAll("input")){
                 if(!field.validity.valid||field.value!==""&&(!Number.isSafeInteger(field.valueAsNumber)||field.valueAsNumber>Number.MAX_SAFE_INTEGER-660)){
                   timing.textContent="Use nonnegative whole credits or leave blank.";
                   return;
                 }
                 if(field.value!=="")premiums[field.dataset.delay]=field.valueAsNumber;
               }
               const combined=combinedDeadlines(result.rows,premiums);
               const label=k=>k===null?"none":k===0?"first review":"week +"+k;
               timing.innerHTML='<p>Planned extra weeks · ultrasound '+result.scanLag+', laboratory '+result.labLag+'. Earliest with supplied prices · '+label(combined.earliest)+'. Including unpriced possibilities · '+label(combined.possible)+
                 '. Weeks count from each first review. Each deadline uses its own fixed plan.</p>'+
                 combined.reviews.map(r=>'<details><summary>'+label(r.offset)+' · '+(r.minimum===null?"no confirmed option":r.minimum+" weekly credits")+
                 ' · '+r.unknown.length+' unpriced possibilities</summary><p>Excluded standby and delay combinations · ultrasound limit '+r.excluded.scan+
                 ', laboratory limit '+r.excluded.laboratory+', both limits '+r.excluded.both+', over budget '+r.excluded.budget+'.</p><ul>'+
                 [...r.choices,...r.unknown].map(c=>'<li>'+c.scan+' ultrasound, '+c.laboratory+' laboratory, '+c.backup+' standby slots. Delay '+c.hold+
                   ' weeks. Local '+c.cost+', standby '+c.standbyCost+', '+(c.premium===null?'unknown charge with ceiling '+c.ceiling:'release charge '+c.premium+', total '+c.total)+
                   ' credits. '+result.rows[c.backup].deadlines[r.offset].orders.length+' qualifying orders.</li>').join("")+'</ul></details>').join("");
               const selections=combined.reviews.flatMap(r=>r.choices.map((c,choice)=>({offset:r.offset,choice,c})));
               if(selections.length){
                 timing.insertAdjacentHTML("beforeend",'<h5>Replay a priced deadline</h5><label>Reservation <select id="deadlinePlan">'+
                   selections.map(({offset,c})=>'<option>'+label(offset)+' · '+c.backup+' standby · '+c.hold+' weeks delay</option>').join("")+
                   '</select></label><label>Queue order <select id="deadlineOrder"></select></label>'+
                   '<p>Replay starts with the planned delays. Changing them here replaces those allowances for this replay only. They apply to every result, including standby returns. The reservation and price stay fixed.</p>'+
                   [["scanLag","Extra ultrasound weeks"],["labLag","Extra laboratory weeks"]].map(([id,label])=>'<label>'+label+' <select id="'+id+'">'+
                     Array.from({length:7},(_,k)=>'<option>'+k+'</option>').join("")+'</select></label>').join(" ")+
                   '<div id="deadlineReplay"></div>');
                 const select=timing.querySelector("#deadlinePlan"),order=timing.querySelector("#deadlineOrder"),trace=timing.querySelector("#deadlineReplay");
                 const scanLag=timing.querySelector("#scanLag"),labLag=timing.querySelector("#labLag");
                 scanLag.value=String(result.scanLag);
                 labLag.value=String(result.labLag);
                 scanLag.onchange=labLag.onchange=order.onchange=()=>{
                   const {offset,choice}=selections[select.selectedIndex];
                   const replay=replayDeadline(report,data,{...result,premiums,combined},{offset,choice,order:order.value,scanLag:Number(scanLag.value),labLag:Number(labLag.value)});
                   trace.innerHTML='<p>'+ (replay.pass?"All deadlines met and ordinary access preserved":"Deadline or ordinary access requirement missed")+
                     ' across '+replay.scenarios+' interruption combinations. Hospital weeks below. Margin counts weeks remaining at the latest joint release. Negative margins mean weeks late. A dash means no release found. The last three columns split missed combinations by late service. Counts have no probability weights.</p>'+
                     '<div style="overflow-x:auto"><table><thead><tr><th>Case</th><th>Due</th><th>Latest</th><th>Margin</th><th>Misses</th><th>Ordinary access preserved</th><th>Scan margin</th><th>Lab margin</th><th>Scan only</th><th>Lab only</th><th>Both late</th></tr></thead><tbody>'+
                     replay.cases.map(c=>'<tr><th>'+c.name+'</th><td>'+c.due+'</td><td>'+(c.latest??"—")+'</td><td>'+(c.margin??"—")+'</td><td>'+c.misses+'</td><td>'+(c.preserved?"Yes":"No")+
                       '</td><td>'+(c.scanMargin??"—")+'</td><td>'+(c.labMargin??"—")+'</td><td>'+c.late.scanOnly+'</td><td>'+c.late.labOnly+'</td><td>'+c.late.both+'</td></tr>').join("")+
                     '</tbody></table></div><button>Export deadline replay</button>';
                   trace.querySelector("button").onclick=()=>download(replay,"deadline-replay.json");
                   trace.insertAdjacentHTML("beforeend",'<h5>How does a disruption change the forecast?</h5>'+
                     '<p>Compare the same synthetic pregnancy with and without interruptions at this review. Both runs keep the selected reporting delays. Blood availability is shown separately.</p>'+
                     '<label>Case <select id="forecastPerson">'+replay.cases.map(c=>'<option>'+c.name+'</option>').join("")+'</select></label>'+
                     '<label>Surge starts <select id="forecastSurge">'+replay.scans.map(s=>'<option>'+(s.surge??"None")+'</option>').join("")+'</select></label>'+
                     '<label>Pause starts <select id="forecastPause">'+replay.labs.map(l=>'<option>'+(l.pause??"None")+'</option>').join("")+'</select></label>'+
                     '<button id="runDeadlineForecast">Compare growth forecasts</button><div id="forecastDetail" aria-live="polite"></div>');
                   const person=trace.querySelector("#forecastPerson"),surge=trace.querySelector("#forecastSurge"),pause=trace.querySelector("#forecastPause"),detail=trace.querySelector("#forecastDetail");
                   surge.selectedIndex=1;
                   pause.value="0";
                   detail.insertAdjacentHTML("beforebegin",'<section id="reviewAccess" style="overflow-x:auto"></section>');
                   const access=trace.querySelector("#reviewAccess");
                   function refreshAccess(){
                     detail.replaceChildren();
                     const rows=reviewAccess(replay,{surge:replay.scans[surge.selectedIndex].surge,pause:replay.labs[pause.selectedIndex].pause});
                     access.innerHTML='<p>Readings available at each review, ordinary → interrupted. Sorted by readings lost. Select a case to compare its forecast.</p>'+
                       '<table><thead><tr><th>Case</th><th>Pregnancy week</th><th>Readings</th><th>Lost</th><th>Gained</th><th>Blood report</th></tr></thead><tbody>'+
                       rows.map(r=>'<tr><td><button data-review="'+r.person+'">'+r.name+'</button></td><td>'+r.gestationalDeadline+'</td><td>'+r.ordinary+' → '+r.interrupted+'</td><td>'+r.lost.length+'</td><td>'+r.gained.length+'</td><td>'+(r.bloodBefore?"yes":"no")+' → '+(r.bloodAfter?"yes":"no")+'</td></tr>').join("")+'</tbody></table>';
                     for(const button of access.querySelectorAll("button"))button.onclick=()=>{
                       person.selectedIndex=Number(button.dataset.review);
                       trace.querySelector("#runDeadlineForecast").click();
                     };
                   }
                   const joint=document.createElement("section");
                   joint.id="jointExchanges";
                   access.after(joint);
                   function refreshJoint(){
                     const scenario={surge:replay.scans[surge.selectedIndex].surge,pause:replay.labs[pause.selectedIndex].pause};
                     const choices=[];
                     for(const [person,c] of replay.cases.entries()){
                       const names=report.schedules[0].results[person].study.example.revisions[0].forecast;
                       const label=i=>"visit "+(1+Math.floor(i/3))+" · "+names[i%3].metric;
                       for(const t of reviewSwaps(report,replay,{...scenario,person})){
                         if(!t.options.length)continue;
                         choices.push({person,index:t.index,title:c.name+" · "+label(t.index),options:t.options.map(o=>({
                           donor:o.person,other:o.other,text:o.name+" · "+label(o.other)+" · week "+o.earlier+" → "+(o.later??"pending")
                         }))});
                       }
                     }
                     joint.replaceChildren();
                     if(!choices.length)return;
                     joint.innerHTML='<details><summary>Combine exchanges across pregnancies</summary><p>Choose which report gives up its slot for each lost reading. Dates are hospital weeks. The table compares access before and after all selected exchanges. Individual forecasts below keep the original schedule.</p>'+
                       choices.map(c=>'<label>'+c.title+'<select><option>Keep schedule</option>'+c.options.map(o=>'<option>'+o.text+'</option>').join("")+'</select></label>').join("")+
                       '<div aria-live="polite"></div><button>Export combined schedule</button></details>';
                     const controls=[...joint.querySelectorAll("select")],out=joint.querySelector("div"),save=joint.querySelector("button");
                     save.insertAdjacentHTML("afterend",'<section><button id="findAccess">Find slots preserving scan access</button><div id="accessSearch" aria-live="polite"></div></section>');
                     const find=joint.querySelector("#findAccess"),searchOutput=joint.querySelector("#accessSearch");
                     const metricNames=report.schedules[0].results[0].study.example.revisions[0].forecast.map(m=>m.metric);
                     find.insertAdjacentHTML("beforebegin",'<fieldset id="keepReadings"><legend>Keep on-time readings in the slot search</legend><p>Applies to each visit across all cases. A report can move if it still arrives by that case’s review. Manual schedules remain editable.</p>'+
                       metricNames.map((name,i)=>'<label><input type="checkbox" value="'+i+'"> '+name+'</label>').join("")+'</fieldset>');
                     const protections=[...joint.querySelectorAll("#keepReadings input")];
                     for(const box of protections)box.onchange=()=>searchOutput.replaceChildren();
                     let pinned=null;
                     function update(){
                       const moves=controls.flatMap((el,i)=>{
                         const {person,index,options}=choices[i],o=options[el.selectedIndex-1];
                         return o?[{person,index,donor:o.donor,other:o.other}]:[];
                       });
                       searchOutput.replaceChildren();
                       find.disabled=!moves.length;
                       find.onclick=()=>{
                         const protectedMetrics=protections.filter(box=>box.checked).map(box=>Number(box.value));
                         const result=preserveAccess(report,replay,scenario,moves,50000,true,protectedMetrics);
                         searchOutput.textContent=result.examined+" slot options checked. ";
                         searchOutput.append("Protected measurements · "+(protectedMetrics.map(i=>metricNames[i]).join(", ")||"none")+". ");
                         searchOutput.insertAdjacentHTML("beforeend",'<button id="saveAccessSearch">Export search</button>');
                         searchOutput.querySelector("#saveAccessSearch").onclick=()=>download({replay,scenario,requests:moves,result},"access-search.json");
                         if(!result.plan){
                           searchOutput.append(result.status==="UNKNOWN"?"Search limit reached. Feasibility unknown.":"No disjoint exchanges satisfy these requests and access constraints.");
                           return;
                         }
                         const plan=result.plan;
                         searchOutput.insertAdjacentHTML("beforeend",'<p>All requested readings arrive by review. Every case with scan access keeps at least one reading. '+result.feasible+' feasible arrangements checked. '+(result.exhausted?'All eligible arrangements checked.':'Search limit reached. Better arrangements may exist.')+'</p><p>Prefer more on-time readings, then smaller maximum loss per case, then fewer changes to selected slots. First match → best examined.</p><ul><li>Readings '+result.first.readings+' → '+result.best.readings+'</li><li>Largest individual drop '+result.first.worstLoss+' → '+result.best.worstLoss+'</li><li>Changed slots '+result.first.changes+' → '+result.best.changes+'</li></ul><p>Proposed exchanges</p><ul>'+
                           plan.moves.map(m=>{
                             const choice=choices.find(c=>c.person===m.person&&c.index===m.index);
                             const option=choice.options.find(o=>o.donor===m.donor&&o.other===m.other);
                             return '<li>'+choice.title+' takes the slot of '+option.text+'</li>';
                           }).join("")+'</ul><button id="applyAccess">Use these slots</button>');
                         searchOutput.insertAdjacentHTML("beforeend",'<button id="checkEffects">Check forecast effects across five batches</button><section id="effectsOutput" aria-live="polite"></section>');
                         const check=searchOutput.querySelector("#checkEffects"),effects=searchOutput.querySelector("#effectsOutput");
                         check.onclick=async()=>{
                           check.disabled=true;
                           try{
                             const steps=searchEffects(report,replay,scenario,moves,result.limit,protectedMetrics);
                             let step;
                             while(!(step=steps.next()).done){
                               effects.textContent=step.value.name+" · batch "+step.value.batch+" of 5";
                               await new Promise(resolve=>setTimeout(resolve,0));
                               if(!effects.isConnected)return;
                             }
                             const audit=step.value;
                             const triple=r=>[r.original,r.first,r.selected].map(x=>x===null?"—":x).join(" → ");
                             effects.innerHTML='<p>Interrupted without exchanges → first feasible → selected. Release weeks use hospital time. A dash means unavailable at review. Only changed cases appear. Errors are mean absolute errors in millimetres across five batches. Higher counts use unrounded values.</p>'+
                               (audit.cases.map(c=>'<article><h6>'+c.name+' · review week '+c.due+'</h6><ul>'+
                                 c.changes.map(r=>'<li>Visit '+r.visit+' · '+r.metric+' · '+triple(r)+'</li>').join("")+'</ul><div style="overflow-x:auto"><table><thead><tr><th>Measurement</th><th>Error</th><th>Higher than original</th><th>Higher than first</th></tr></thead><tbody>'+
                                 c.metrics.map(m=>'<tr><th>'+m.metric+'</th><td>'+[m.original,m.first,m.selected].map(x=>x.toFixed(4)).join(" → ")+'</td><td>'+m.worseThanOriginal+' / 5</td><td>'+m.worseThanFirst+' / 5</td></tr>').join("")+'</tbody></table></div></article>').join("")||'<p>No on-time dates changed.</p>')+
                               '<button id="saveEffects">Export forecast effects</button>';
                             effects.querySelector("button").onclick=()=>download({replay,audit},"search-effects.json");
                           }catch(error){effects.textContent=error.message;check.disabled=false;}
                         };
                         searchOutput.insertAdjacentHTML("beforeend",'<label>Maximum individual error increase versus access search in millimetres (blank for no limit)<input type="number" id="errorLimit" min="0" step="any"></label><label><input type="checkbox" id="eachBatch"> Require the limit in every batch instead of the average</label><label><input type="checkbox" id="robustTrial"> Minimize the largest gap from the best eligible schedule across seven growth scenarios</label><button id="testSchedules">Test alternatives on separate batches</button><section id="trialResult" aria-live="polite"></section>');
                         const test=searchOutput.querySelector("#testSchedules"),trialOut=searchOutput.querySelector("#trialResult");
                         const cap=searchOutput.querySelector("#errorLimit"),each=searchOutput.querySelector("#eachBatch");
                         const robust=searchOutput.querySelector("#robustTrial");
                         robust.onchange=each.onchange=cap.oninput=()=>{trialOut.replaceChildren();test.disabled=!cap.validity.valid;};
                         test.onclick=async()=>{
                           if(!cap.reportValidity())return;
                           robust.disabled=each.disabled=cap.disabled=true;
                           test.disabled=true;
                           try{
                             const steps=forecastTrial(report,replay,scenario,moves,protectedMetrics,result.limit,cap.value===""?null:cap.valueAsNumber,each.checked?"each":"mean",robust.checked);
                             let item;
                             while(!(item=steps.next()).done){
                               trialOut.textContent=item.value.name+" · batch "+item.value.batch;
                               await new Promise(resolve=>setTimeout(resolve,0));
                               if(!trialOut.isConnected)return;
                             }
                             const trial=item.value;
                             const cell=s=>'<td>'+s.worst.toFixed(4)+(s.witness?' · '+s.witness.name+' · '+s.witness.metric:'')+'</td>';
                             trialOut.innerHTML='<p>'+trial.candidates.length+' schedules tested. The search result and equal-count alternatives from the first 20 feasible matches. Largest increase in mean absolute error versus no exchanges, in millimetres. Zero means no increase. Batches 4 and 5 did not select the schedule.</p>'+
                               '<table><thead><tr><th>Schedule</th><th>Selection · 1–3</th><th>Evaluation · 4–5</th></tr></thead><tbody><tr><th>Access search</th>'+cell(trial.candidates[0].training)+cell(trial.reference)+'</tr><tr><th>'+(trial.selected?'Forecast alternative':'Same schedule')+'</th>'+cell(trial.candidates[trial.selected].training)+cell(trial.evaluation)+'</tr></tbody></table><button id="saveTrial">Export schedule trial</button>';
                             const higher=trial.differences.filter(c=>c.metrics.some(m=>m.change>0));
                             trialOut.querySelector("#saveTrial").insertAdjacentHTML("beforebegin",
                               '<p>'+higher.length+' cases have higher average error for at least one measurement than under the access search. Cases with unchanged release dates under both schedules are omitted.</p>'+
                               '<div style="overflow-x:auto"><table id="trialDifferences"><thead><tr><th>Case</th><th>Measurement</th><th>Access search → selected in millimetres</th><th>Higher error in batches 4 and 5</th></tr></thead><tbody>'+
                               trial.differences.map(c=>c.metrics.map(m=>'<tr><th>'+c.name+'</th><td>'+m.metric+'</td><td>'+m.access.toFixed(4)+' → '+m.selected.toFixed(4)+'</td><td>'+m.higher+' of 2</td></tr>').join("")).join("")+'</tbody></table></div>');
                             const {maxIncrease,within,eligible,rule,breaches,meanPeak,batchPeak}=trial.constraint;
                             const outcome=within===null?"No limit set":within?"Within limit":"Limit exceeded";
                             const describe=m=>m.change.toFixed(5)+' millimetres'+(m.name?' · '+m.name+' · '+m.metric:'')+(m.batch?' · batch '+m.batch:'');
                             trialOut.insertAdjacentHTML("afterbegin",'<p id="limitResult">'+eligible+' of '+trial.candidates.length+' schedules eligible on batches 1–3. '+outcome+' on batches 4–5 using '+(rule==="each"?"each batch":"the batch average")+'. Largest increases versus access search in millimetres</p>'+
                               '<ul><li>Batch average · '+describe(meanPeak)+'</li><li>Single batch · '+describe(batchPeak)+'</li></ul>'+
                               (breaches.length?'<details id="batchBreaches"><summary>'+breaches.length+' individual batch increases exceeded '+maxIncrease+' millimetres</summary><ul>'+breaches.map(m=>'<li>'+describe(m)+'</li>').join("")+'</ul></details>':''));
                             trialOut.insertAdjacentHTML("beforeend",'<h6>Retest fixed schedules</h6><p>Each block supplies five paired batches of growth and measurement noise. Repeating a block repeats its draws. The schedule stays fixed.</p><label>Draw block <input id="drawBlock" type="number" min="1" max="99" step="1" required value="1"></label><button id="retestTrial">Retest on five batches</button><section id="freshResult" aria-live="polite"></section>');
                             const block=trialOut.querySelector("#drawBlock"),again=trialOut.querySelector("#retestTrial"),fresh=trialOut.querySelector("#freshResult");
                             block.oninput=()=>{fresh.replaceChildren();again.disabled=!block.validity.valid;};
                             again.onclick=async()=>{
                               if(!block.reportValidity())return;
                               block.disabled=again.disabled=true;
                               try{
                                 const steps=retestTrial(report,replay,trial,block.valueAsNumber);
                                 let next;
                                 while(!(next=steps.next()).done){
                                   fresh.textContent=next.value.name+" · batch "+next.value.batch+" of 5";
                                   await new Promise(resolve=>setTimeout(resolve,0));
                                   if(!fresh.isConnected)return;
                                 }
                                 const retest=next.value,c=retest.comparison;
                                 fresh.innerHTML='<p>Block '+retest.block+' · '+(c.within===null?'No limit set':c.within?'Within limit':'Limit exceeded')+'. Largest increase versus access search · '+describe(c.largest)+'</p><p>Maximum increase versus no exchanges in millimetres, access search → selected · '+retest.reference.worst.toFixed(5)+' → '+retest.evaluation.worst.toFixed(5)+'</p><button id="saveRetest">Export fixed schedule retest</button>';
                                 fresh.querySelector("#saveRetest").insertAdjacentHTML("beforebegin",'<h6>What if growth changes?</h6><p>After the indicated follow-up, the simulator changes how strongly each growth deviation carries into the next interval. Negative values reverse its direction on average. Zero removes carryover. Forecast assumptions and schedules stay fixed.</p><p>Largest error increases in millimetres versus no exchanges. The limit compares selected with access search.</p><div style="overflow-x:auto"><table id="growthShifts"><thead><tr><th>After visit</th><th>Persistence</th><th>Access search</th><th>Selected</th><th>Limit</th></tr></thead><tbody>'+
                                   retest.sensitivity.map(s=>'<tr><td>'+s.visit+'</td><td>'+s.persistence+'</td><td>'+s.reference.worst.toFixed(5)+'</td><td>'+s.evaluation.worst.toFixed(5)+'</td><td>'+(s.comparison.within===null?'Unset':s.comparison.within?'Within':'Exceeded')+'</td></tr>').join("")+'</tbody></table></div>');
                                 const stress=retest.scannerStress;
                                 const directions=stress.filter(s=>s.selected>s.access).length;
                                 const ties=stress.filter(s=>s.selected===s.access).length;
                                 fresh.querySelector("#saveRetest").insertAdjacentHTML("beforebegin",'<details><summary>Scanner error and growth · 35 scenarios</summary><p>Correlation describes how strongly simulated measurement errors repeat across visits. Zero removes the shared error. One repeats it exactly. The forecast keeps its original assumptions.</p><p>Maximum error increase in millimetres versus no exchanges. The selected schedule was higher in '+directions+' scenarios, tied in '+ties+' and lower in '+(35-directions-ties)+'. These counts are not probabilities.</p><div style="overflow-x:auto"><table id="scannerShifts"><thead><tr><th>Visit / persistence</th><th>Correlation</th><th>Access search</th><th>Selected</th><th>Limit</th></tr></thead><tbody>'+
                                   stress.map(s=>'<tr><th>'+(s.visit?s.visit+' / '+s.persistence:'Original')+'</th><td>'+s.correlation+'</td><td>'+s.access.toFixed(5)+'</td><td>'+s.selected.toFixed(5)+'</td><td>'+(s.within===null?'Unset':s.within?'Within':'Exceeded')+'</td></tr>').join("")+'</tbody></table></div></details>');
                                 if(stress[0].cases.length){
                                   const host=fresh.querySelector("#scannerShifts").closest("details");
                                   host.insertAdjacentHTML("beforeend",'<h6>Individual scanner sensitivity</h6><label>Changed case <select id="stressCase">'+stress[0].cases.map(c=>'<option>'+c.name+'</option>').join("")+'</select></label><label>Growth assumption <select id="stressGrowth">'+stress.filter(s=>s.correlation===0).map(s=>'<option>'+(s.visit?'After visit '+s.visit+' · persistence '+s.persistence:'Original')+'</option>').join("")+'</select></label><section id="stressReadings"></section>');
                                   const person=host.querySelector("#stressCase"),growth=host.querySelector("#stressGrowth");
                                   function showReadings(){
                                     const rows=stress.slice(5*growth.selectedIndex,5*growth.selectedIndex+5);
                                     const sample=rows[0].cases[person.selectedIndex];
                                     host.querySelector("#stressReadings").innerHTML='<p>Readings by visit · access search '+sample.accessVisits.join(" / ")+' · selected '+sample.selectedVisits.join(" / ")+'. Mean absolute errors in millimetres across five batches, no exchanges → access search → selected.</p><div style="overflow-x:auto"><table><thead><tr><th>Correlation</th>'+sample.metrics.map(m=>'<th>'+m.metric+'</th>').join("")+'</tr></thead><tbody>'+
                                       rows.map(s=>'<tr><th>'+s.correlation+'</th>'+s.cases[person.selectedIndex].metrics.map(m=>'<td>'+[m.original,m.access,m.selected].map(v=>v.toFixed(4)).join(" → ")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
                                     const order=["original","access","selected"];
                                     host.querySelector("#stressReadings").insertAdjacentHTML("beforeend",'<h6>How often did the forecast range contain the outcome?</h6><p>Each path has a middle 80% forecast interval. Cells show observed coverage across '+sample.metrics[0].interval.paths+' simulated outcomes and mean width in millimetres. Compare coverage with 80% alongside width. The schedule order is unchanged.</p><div style="overflow-x:auto"><table id="stressCoverage"><thead><tr><th>Correlation</th>'+sample.metrics.map(m=>'<th>'+m.metric+'</th>').join("")+'</tr></thead><tbody>'+
                                       rows.map(s=>'<tr><th>'+s.correlation+'</th>'+s.cases[person.selectedIndex].metrics.map(({interval:x})=>'<td>'+order.map(k=>(100*x[k].covered/x.paths).toFixed(2)+'%').join(" → ")+'<br>'+order.map(k=>x[k].width.toFixed(2)).join(" → ")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>');
                                   }
                                   host.insertAdjacentHTML("beforeend",'<label>Buffered fit (%) <input id="fitPercent" type="number" min="80" max="99" value="82"></label><label>Evaluation blocks <input id="fitBlocks" type="number" min="1" max="98" value="1"></label><button id="fitWidths">Test wider intervals</button><section id="fitResult" aria-live="polite"></section>');
                                   const fit=host.querySelector("#fitWidths"),fitOut=host.querySelector("#fitResult");
                                   const percent=host.querySelector("#fitPercent"),count=host.querySelector("#fitBlocks");
                                   percent.oninput=count.oninput=()=>fitOut.replaceChildren();
                                   fit.onclick=async()=>{
                                     percent.disabled=count.disabled=fit.disabled=person.disabled=growth.disabled=true;
                                     try{
                                       const steps=calibrateIntervals(report,replay,trial,retest.block,stress[0].cases[person.selectedIndex].person,growth.selectedIndex,percent.valueAsNumber,count.valueAsNumber);
                                       let next;
                                       while(!(next=steps.next()).done){
                                         fitOut.textContent="Block "+next.value.block+" · batch "+next.value.batch;
                                         await new Promise(resolve=>setTimeout(resolve,0));
                                         if(!fitOut.isConnected)return;
                                       }
                                       const calibration=next.value;
                                       fitOut.innerHTML='<p>Selected schedule · fitted on block '+calibration.block+', evaluated on block '+calibration.evaluationBlock+'. Detailed tables show original → shared → individual → balanced. Shared uses the largest expansion across all scanner settings.</p>'+
                                         '<h6>Unknown scanner correlation</h6><p>One width per measurement, chosen before evaluation. The balanced fit minimizes the largest interval score gap across the five fitting settings. Candidates are the original width and the five individual fits. The shared fit uses the widest candidate.</p><p>Evaluation results below show the largest score gap from the best candidate at each setting, and which correlations fell below 80% coverage. Width and gap are in millimetres.</p><div style="overflow-x:auto"><table id="unknownScanner"><thead><tr><th>Measurement</th><th>Fit</th><th>Width</th><th>Largest gap</th><th>Lowest coverage</th><th>Below target</th></tr></thead><tbody>'+
                                         calibration.metrics.map(m=>m.comparison.map((v,j)=>'<tr><th>'+m.metric+'</th><td>'+["Original","Shared","Balanced"][j]+'</td><td>'+v.width.toFixed(3)+'</td><td>'+v.worstGap.toFixed(3)+'</td><td>'+(100*v.lowestCoverage).toFixed(2)+'%</td><td>'+(v.belowTarget.join(", ")||"None")+'</td></tr>').join("")).join("")+'</tbody></table></div>'+
                                         '<label>Scanner correlation used to fit the individual expansion <select id="fitCorrelation"><option>Match each simulated setting</option>'+calibration.metrics[0].fit.map(f=>'<option>'+f.correlation+'</option>').join("")+'</select></label>'+
                                         '<p>Matching assumes the simulated correlation is known. Select one value to test a mismatch. The 80% interval score is width plus ten times mean distance outside the interval, counting zero for outcomes inside. Lower is better. All distances are in millimetres.</p>'+
                                         '<section id="fitTables"></section><button id="saveCalibration">Export interval experiment</button>';
                                       const paired=(rows,format)=>["shared","buffered"].map(k=>format(rows.map(r=>r[k]))).join(" → ");
                                       fitOut.insertAdjacentHTML("afterbegin",'<h6>Fixed widths across synthetic blocks</h6><p>Shared 80% → buffered '+calibration.fitPercent+'% fit on block '+calibration.block+'. Coverage target stays at 80%. Each row summarizes five scanner settings. Detailed comparisons below use only the first evaluation block.</p><div style="overflow-x:auto"><table id="bufferedCoverage"><thead><tr><th>Measurement</th><th>Block</th><th>Width (millimetres)</th><th>Lowest coverage</th><th>Settings below 80%</th></tr></thead><tbody>'+
                                         calibration.metrics.map(m=>m.buffered.blocks.map(({block,rows})=>
                                           '<tr><td>'+m.metric+'</td><td>'+block+'</td><td>'+paired(rows,a=>a[0].width.toFixed(3))+'</td><td>'+
                                           paired(rows,a=>(100*Math.min(...a.map((v,i)=>v.covered/rows[i].paths))).toFixed(2)+"%")+'</td><td>'+
                                           paired(rows,a=>a.filter((v,i)=>5*v.covered<4*rows[i].paths).length)+'</td></tr>').join("")).join("")+'</tbody></table></div>');
                                       const choice=fitOut.querySelector("#fitCorrelation");
                                       choice.onchange=()=>{
                                         fitOut.querySelector("#fitTables").innerHTML=calibration.metrics.map(m=>'<h6>'+m.metric+'</h6><div style="overflow-x:auto"><table><thead><tr><th>Simulated correlation</th><th>Coverage</th><th>Width</th><th>Mean miss</th><th>Interval score</th></tr></thead><tbody>'+
                                           m.evaluation.map((r,i)=>{
                                             const fits=[r.initial,r.shared,r.individual[choice.selectedIndex?choice.selectedIndex-1:i],r.unknown];
                                             const cell=fn=>'<td>'+fits.map(fn).join(" → ")+'</td>';
                                             return '<tr><td>'+r.correlation+'</td>'+cell(x=>(100*x.covered/r.paths).toFixed(2)+'%')+cell(x=>x.width.toFixed(3))+cell(x=>x.meanMiss.toFixed(3))+cell(x=>x.score.toFixed(3))+'</tr>';
                                           }).join("")+'</tbody></table></div>').join("");
                                       };
                                       choice.onchange();
                                       fitOut.querySelector("#saveCalibration").onclick=()=>download({replay,trial,calibration,fitCorrelation:choice.selectedIndex?Number(choice.value):null},"interval-experiment.json");
                                     }catch(error){fitOut.textContent=error.message;}
                                     finally{percent.disabled=count.disabled=fit.disabled=person.disabled=growth.disabled=false;}
                                   };
                                   person.onchange=growth.onchange=()=>{fitOut.replaceChildren();showReadings();};
                                   showReadings();
                                 }
                                 if(retest.gapAudit){
                                   const audit=retest.gapAudit;
                                   const format=x=>x===null?"Ineligible":x.toFixed(5);
                                   fresh.querySelector("#saveRetest").insertAdjacentHTML("beforebegin",'<h6>Did the largest gap shrink on new draws?</h6><p>Single-scenario → seven-scenario choice · '+format(audit.ordinaryGap)+' → '+format(audit.selectedGap)+' millimetres. The comparison keeps the original eligible schedules fixed. Negative differences favor the seven-scenario choice.</p><div style="overflow-x:auto"><table id="retestGaps"><thead><tr><th>Visit / persistence</th><th>Best score</th><th>Single gap</th><th>Seven gap</th><th>Score difference</th></tr></thead><tbody>'+
                                     audit.rows.map(r=>'<tr><th>'+(r.shift?r.shift.visit+' / '+r.shift.persistence:'Original')+'</th><td>'+format(r.best)+'</td><td>'+format(r.ordinary.gap)+'</td><td>'+format(r.selected.gap)+'</td><td>'+format(r.difference)+'</td></tr>').join("")+'</tbody></table></div>');
                                 }
                                 fresh.querySelector("#saveRetest").onclick=()=>download({replay,trial,retest},"schedule-retest.json");
                               }catch(error){fresh.textContent=error.message;}
                               finally{block.disabled=again.disabled=false;}
                             };
                             if(trial.robust&&trial.candidates[trial.ordinarySelection].eligible){
                               trialOut.insertAdjacentHTML("beforeend",'<h6>Repeat the comparison</h6><label>First block <input id="gapStart" type="number" min="1" max="98" required value="1"></label><label>Number of blocks <input id="gapCount" type="number" min="2" max="99" required value="5"></label><button id="repeatGaps">Run paired comparison</button><section id="gapSeries" aria-live="polite"></section>');
                               const start=trialOut.querySelector("#gapStart"),count=trialOut.querySelector("#gapCount"),run=trialOut.querySelector("#repeatGaps"),series=trialOut.querySelector("#gapSeries");
                               let running=false;
                               start.oninput=count.oninput=()=>{
                                 series.replaceChildren();
                                 count.max=String(100-start.valueAsNumber);
                                 run.disabled=!start.validity.valid||!count.validity.valid;
                                 if(run.disabled)series.textContent="Choose at least two blocks ending at or before 99.";
                               };
                               run.onclick=async()=>{
                                 if(running){running=false;return;}
                                 running=true;
                                 run.textContent="Stop comparison";
                                 start.disabled=count.disabled=true;
                                 try{
                                   const steps=repeatGapAudit(report,replay,trial,start.valueAsNumber,count.valueAsNumber);
                                   let step;
                                   while(!(step=steps.next()).done){
                                     series.textContent="Block "+step.value.block+" · "+step.value.name+" · batch "+step.value.batch;
                                     await new Promise(resolve=>setTimeout(resolve,0));
                                     if(!series.isConnected||!running){series.textContent="Comparison stopped.";return;}
                                   }
                                   const repeat=step.value,s=repeat.summary;
                                   series.innerHTML='<p>Largest gap in millimetres. Negative differences favor seven scenarios. Across '+repeat.count+' blocks the seven-scenario gap was lower in '+s.lower+', equal in '+s.equal+' and higher in '+s.higher+'.</p><p>Mean difference '+s.mean.toFixed(5)+' · median '+s.median.toFixed(5)+' · observed range '+s.minimum.toFixed(5)+' to '+s.maximum.toFixed(5)+'</p><table><thead><tr><th>Block</th><th>Single</th><th>Seven</th><th>Difference</th></tr></thead><tbody>'+
                                     repeat.rows.map(r=>'<tr><th>'+r.block+'</th><td>'+r.ordinaryGap.toFixed(5)+'</td><td>'+r.selectedGap.toFixed(5)+'</td><td>'+r.difference.toFixed(5)+'</td></tr>').join("")+'</tbody></table><button id="saveSeries">Export paired comparison</button>';
                                   const list=values=>values.length?values.join(", "):"—";
                                   series.querySelector("#saveSeries").insertAdjacentHTML("beforebegin",'<h6>Which growth assumptions change the result?</h6><p>Each row leaves one scenario out of evaluation. The schedules stay fixed. Direct is the mean score difference for that scenario alone. Without is the mean difference between the largest gaps across the other six. Both use millimetres. Negative favors the seven-scenario choice.</p><p>Peak columns list block numbers where the scenario reached a positive maximum gap, including shared maxima. Reversals exclude ties.</p><div style="overflow-x:auto"><table id="scenarioInfluence"><thead><tr><th>Visit / persistence</th><th>Direct</th><th>Without</th><th>Single peak</th><th>Seven peak</th><th>Reversed blocks</th><th>Became tied</th><th>Left tie</th></tr></thead><tbody>'+
                                     repeat.influence.map(r=>'<tr><th>'+(r.shift?r.shift.visit+' / '+r.shift.persistence:'Original')+'</th><td>'+r.meanDirect.toFixed(5)+'</td><td>'+r.meanWithout.toFixed(5)+'</td><td>'+list(r.ordinaryMax)+'</td><td>'+list(r.selectedMax)+'</td><td>'+list(r.reversals)+'</td><td>'+list(r.toTie)+'</td><td>'+list(r.fromTie)+'</td></tr>').join("")+'</tbody></table></div>');
                                   series.querySelector("button").onclick=()=>download({replay,trial,repeat},"paired-blocks.json");
                                 }catch(error){series.textContent=error.message;}
                                 finally{running=false;start.disabled=count.disabled=false;run.textContent="Run paired comparison";}
                               };
                             }else if(trial.robust){
                               trialOut.insertAdjacentHTML("beforeend","<p>Paired gaps unavailable because the single-scenario choice failed a seven-scenario constraint.</p>");
                             }
                             if(trial.robust){
                               trialOut.querySelector("#saveTrial").insertAdjacentHTML("beforebegin",'<h6>Growth scenarios used for selection</h6><p>Largest gap from a scenario’s best eligible schedule · '+trial.candidates[trial.selected].regret.toFixed(5)+' millimetres. '+(trial.ordinarySelection===trial.selected?'Same choice as the single scenario.':'Choice changed from the single scenario.')+' The limit applies across all seven selection scenarios. Evaluation above uses the original growth assumptions.</p><div style="overflow-x:auto"><table id="regretTable"><thead><tr><th>After visit</th><th>Persistence</th><th>Best eligible</th><th>Selected</th><th>Gap in millimetres</th></tr></thead><tbody>'+
                                 trial.scenarios.map(s=>'<tr><td>'+(s.shift?.visit??"Original")+'</td><td>'+(s.shift?.persistence??"Unchanged")+'</td><td>'+s.best.toFixed(5)+'</td><td>'+s.values[trial.selected].worst.toFixed(5)+'</td><td>'+(s.values[trial.selected].worst-s.best).toFixed(5)+'</td></tr>').join("")+'</tbody></table></div>');
                             }
                             trialOut.querySelector("#saveTrial").onclick=()=>download({replay,trial},"schedule-trial.json");
                             if(trial.selected){
                               trialOut.insertAdjacentHTML("beforeend",'<button id="useTrial">Preview forecast alternative</button>');
                               trialOut.querySelector("#useTrial").onclick=()=>apply(trial.candidates[trial.selected]);
                             }
                           }catch(error){trialOut.textContent=error.message;test.disabled=false;}finally{robust.disabled=each.disabled=cap.disabled=false;}
                         };
                         searchOutput.querySelector("#applyAccess").onclick=()=>apply(plan);
                         function apply(plan){
                           choices.forEach((c,i)=>{
                             const m=plan.moves.find(t=>t.person===c.person&&t.index===c.index);
                             controls[i].selectedIndex=m?1+c.options.findIndex(o=>o.donor===m.donor&&o.other===m.other):0;
                           });
                           update();
                         };
                       };
                       save.disabled=true;
                       save.onclick=null;
                       let plan;
                       try{plan=jointExchanges(report,replay,scenario,moves);}
                       catch(e){out.textContent=e.message;return;}
                       out.innerHTML='<p>'+moves.length+' exchanges · '+plan.cases.filter(c=>c.jointBefore&&!c.jointAfter).length+' cases lose joint access</p><table><thead><tr><th>Case</th><th>Readings</th><th>Scan and blood report</th></tr></thead><tbody>'+
                         plan.cases.map(c=>'<tr><th>'+c.name+'</th><td>'+c.before+' → '+c.after+'</td><td>'+(c.jointBefore?"yes":"no")+' → '+(c.jointAfter?"yes":"no")+'</td></tr>').join("")+'</tbody></table>';
                       save.disabled=!moves.length;
                       save.onclick=()=>download({replay,plan},"combined-exchanges.json");
                       out.insertAdjacentHTML("beforeend",'<button id="pinPlan">Pin this schedule</button><span id="pinStatus"></span><button id="comparePlans">Compare schedules</button><div id="planResults" aria-live="polite"></div>');
                       const pin=out.querySelector("#pinPlan"),comparePlans=out.querySelector("#comparePlans"),panel=out.querySelector("#planResults");
                       function showPin(){
                         panel.replaceChildren();
                         comparePlans.disabled=pinned===null;
                         out.querySelector("#pinStatus").textContent=pinned===null?" Pin a schedule, then change the selections. ":" Pinned schedule · "+pinned.length+" exchanges ";
                       }
                       pin.onclick=()=>{pinned=plan.moves;showPin();};
                       showPin();
                       comparePlans.onclick=()=>{
                         const comparison=compareExchanges(report,replay,scenario,pinned,moves);
                         const {summary:{pinned:l,current:r},cases}=comparison;
                         const pair=(x,y)=>x+" → "+y;
                         const errors=(x,y)=>x.map((m,i)=>'<td>'+pair(m.absolute.toFixed(4),y[i].absolute.toFixed(4))+'</td>').join("");
                         panel.innerHTML='<p>Pinned → current across all '+cases.length+' pregnancies. Mean absolute error in millimetres. Each pregnancy has equal weight.</p><div style="overflow-x:auto"><table><thead><tr><th>Case</th><th>Readings</th><th>Joint access</th>'+
                           l.errors.map(m=>'<th>'+m.metric+'</th>').join("")+'</tr></thead><tbody>'+
                           cases.map(({name,pinned:a,current:b})=>'<tr><th>'+name+'</th><td>'+pair(a.visible,b.visible)+'</td><td>'+pair(a.both?"yes":"no",b.both?"yes":"no")+'</td>'+errors(a.metrics,b.metrics)+'</tr>').join("")+
                           '</tbody><tfoot><tr><th>All cases</th><td>'+pair(l.readings,r.readings)+'</td><td>'+pair(l.joint,r.joint)+'</td>'+errors(l.errors,r.errors)+'</tr></tfoot></table></div><button id="saveComparison">Export comparison</button>';
                         panel.querySelector("button").onclick=()=>download({replay,comparison},"schedule-comparison.json");
                       };
                       if(!moves.length)return;
                       out.insertAdjacentHTML("beforeend",'<button id="compareJoint">Compare affected growth forecasts</button><section aria-live="polite"></section>');
                       const compare=out.querySelector("#compareJoint"),results=out.querySelector("section");
                       compare.onclick=()=>{
                         const study=exchangeForecasts(report,replay,scenario,moves);
                         results.innerHTML='<p>Interrupted schedule before → after all exchanges. Mean absolute error across simulated paths in millimetres. Coverage counts paths inside their own middle 80% interval.</p>'+
                           study.forecasts.map(c=>'<article><h6>'+c.name+' · pregnancy week '+c.review+' to '+c.target+' · '+c.paths+' paths</h6><table><thead><tr><th>Measurement</th><th>Mean absolute error</th><th>Coverage</th></tr></thead><tbody>'+
                             c.before.metrics.map((m,i)=>'<tr><th>'+m.metric+'</th><td>'+m.absolute.toFixed(4)+' → '+c.after.metrics[i].absolute.toFixed(4)+'</td><td>'+m.covered+' → '+c.after.metrics[i].covered+'</td></tr>').join("")+'</tbody></table></article>').join("")+
                           '<button id="exportJointForecasts">Export affected forecasts</button>';
                         results.querySelector("button").onclick=()=>download({replay,study},"combined-growth.json");
                       };
                     }
                     for(const el of controls)el.onchange=update;
                     update();
                   }
                   person.onchange=()=>detail.replaceChildren();
                   surge.onchange=pause.onchange=()=>{refreshAccess();refreshJoint();};
                   surge.onchange();
                   trace.querySelector("#runDeadlineForecast").onclick=()=>{
                     const f=deadlineForecast(report,replay,{person:person.selectedIndex,surge:replay.scans[surge.selectedIndex].surge,pause:replay.labs[pause.selectedIndex].pause});
                     const a=f.ordinary,b=f.interrupted;
                     detail.innerHTML='<p>'+f.name+' · review week '+f.review+' · target week '+f.target+'. Available scan readings '+a.visible+' → '+b.visible+' of six. Maternal blood value available · '+(a.blood?"yes":"no")+' → '+(b.blood?"yes":"no")+'.</p>'+
                       '<p>Middle 80% range in millimetres for the first path. Coverage counts across '+f.paths+' simulated paths, ordinary → interrupted.</p>'+
                       '<div style="overflow-x:auto"><table id="forecastComparison"><thead><tr><th>Measurement</th><th>Ordinary</th><th>Interrupted</th><th>Inside</th></tr></thead><tbody>'+
                       a.metrics.map((m,i)=>'<tr><th>'+m.metric+'</th><td>'+m.low.toFixed(2)+' – '+m.high.toFixed(2)+'</td><td>'+b.metrics[i].low.toFixed(2)+' – '+b.metrics[i].high.toFixed(2)+'</td><td>'+m.covered+' → '+b.metrics[i].covered+'</td></tr>').join("")+
                       '</tbody></table></div><button>Export growth comparison</button>';
                     const lost=f.timeline.filter(t=>t.restored);
                     const dates='<h6>Reports by pregnancy week</h6><p>A dash means unavailable at review.</p><div style="overflow-x:auto"><table id="readingDates"><thead><tr><th>Scan week</th><th>Measurement</th><th>Ordinary release</th><th>Interrupted release</th><th>Access</th></tr></thead><tbody>'+
                       f.timeline.map(t=>'<tr><td>'+t.week+'</td><th>'+t.metric+'</th><td>'+(t.before??"—")+'</td><td>'+(t.after??"—")+'</td><td>'+t.change+'</td></tr>').join("")+'</tbody></table></div>';
                     const effects=lost.length?'<h6>What if one report came back on time?</h6><p>Each experiment restores one reading to its ordinary release week. Other reports stay fixed. Mean absolute error in millimetres across simulated paths, interrupted → restored. This assumes no competing demand for the restored slot.</p><div style="overflow-x:auto"><table id="restoreEffects"><thead><tr><th>Reading restored</th>'+
                       b.metrics.map(m=>'<th>'+m.metric+'</th>').join("")+'</tr></thead><tbody>'+
                       lost.map(t=>'<tr><th>Week '+t.week+' · '+t.metric+'</th>'+t.restored.map((m,i)=>'<td>'+b.metrics[i].absolute.toFixed(4)+' → '+m.absolute.toFixed(4)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>':"";
                     detail.querySelector("button").insertAdjacentHTML("beforebegin",dates+effects);
                     detail.querySelector("button").onclick=()=>download(f,"deadline-growth.json");
                     const swaps=reviewSwaps(report,replay,f.scenario);
                     if(swaps.length){
                       const label=i=>"Visit "+(1+Math.floor(i/3))+" · "+a.metrics[i%3].metric;
                       detail.insertAdjacentHTML("beforeend",'<h6>Exchange an occupied reporting slot</h6><p>Each row swaps two cases independently, keeping weekly workload fixed. Dates are hospital release weeks. Pending means no replacement slot was observed within the replay. Joint access requires a scan reading and a blood report by the other case’s review.</p>'+
                         swaps.map(s=>'<details class="slotExchange"><summary>'+label(s.index)+' · '+s.options.length+' possible exchanges</summary>'+
                         (s.options.length?'<div style="overflow-x:auto"><table><thead><tr><th>Other case</th><th>Displaced reading</th><th>Release before → after</th><th>Review</th><th>Effect at review</th></tr></thead><tbody>'+
                         s.options.map(o=>'<tr><th>'+o.name+'</th><td>'+label(o.other)+'</td><td>'+o.earlier+' → '+(o.later??"Pending")+'</td><td>'+o.due+'</td><td>'+(o.losesJoint?"Loses joint access":o.losesReading?"Loses one reading":"Count unchanged")+'</td></tr>').join("")+'</tbody></table></div>':'<p>No other case has a slot after submission that meets this deadline.</p>')+'</details>').join("")+
                         '<button id="saveSwaps">Export exchanges</button>');
                       detail.querySelector("#saveSwaps").onclick=()=>download({forecast:f,swaps,scope:"Independent exchanges in hospital weeks. Reading indices 0 through 5 follow forecast.timeline. Null replacement means pending at replay end. No simultaneous allocation."},"report-exchanges.json");
                     }
                   };
                 };
                 select.onchange=()=>{
                   const {offset,c}=selections[select.selectedIndex];
                   order.innerHTML=result.rows[c.backup].deadlines[offset].orders.map(name=>'<option>'+name+'</option>').join("");
                   order.onchange();
                 };
                 select.onchange();
               }
               savePaid.onclick=()=>download({...result,premiums,combined},"paid-standby.json");
               savePaid.disabled=false;
             }
             for(const field of fees.querySelectorAll("input"))field.value=savedFees.get(field.dataset.delay)??"";
             fees.oninput=e=>{
               savedFees.set(e.target.dataset.delay,e.target.value);
               showTiming();
             };
             showTiming();
             return;
           }
         }catch(error){
           paid.textContent="Paid comparison interrupted.";
           console.error(error);
         }finally{
           steps.return();
           if(token===generation){runPaid.dataset.running="no";runPaid.textContent="Compare paid reservations";}
         }
       };
       view.querySelector("#runAccessStress").onclick=()=>compareDisruptions(false);
       view.querySelector("#optimizeAccessStress").onclick=()=>compareDisruptions(true);
       function compareDisruptions(optimize){
         if(!extra.reportValidity()||!pause.reportValidity()||!backup.reportValidity()||!activation.reportValidity()||!transit.reportValidity())return;
         const test=stressAccess(report,data,comparison.prices,{extra:extra.valueAsNumber,duration:pause.valueAsNumber,backup:backup.valueAsNumber,activation:activation.valueAsNumber,returnDelay:transit.valueAsNumber,optimize});
         const highest=Math.max(...test.plans.map(p=>p.worst));
         output.innerHTML=(optimize?'<p>'+test.eligible+' of '+test.tested+' affordable choices preserve ordinary access. Maximize the worst total, then the ordinary total, then minimize cost. '+test.plans.length+' winners at '+test.plans[0].cost+' weekly credits. Coverage during interruptions can still fall.</p>':'')+
           '<p>Standby slots after activation · '+test.backup+'. Activation weeks · '+test.activation+'. Showing '+test.plans.length+' tied choices across '+test.surges.length*test.pauses.length+
           ' start combinations each, including no disruption. Worst totals range from '+Math.min(...test.plans.map(p=>p.worst))+' to '+highest+
           ' covered case reviews.</p><label>Inspect interruption <select>'+test.plans.map(p=>'<option>'+p.name+' · '+p.scan+' / '+p.lab+'</option>').join("")+
           '</select></label><div></div><button id="saveAccessStress">Export interruption results</button>';
         const pick=output.querySelector("select");
         pick.selectedIndex=test.plans.findIndex(p=>p.worst===highest);
         pick.onchange=()=>{
           const p=test.plans[pick.selectedIndex],w=p.witness;
           output.querySelector("div").innerHTML='<p>Ordinary '+p.ordinary+'. Minimum with extra reports alone '+p.minimumScanOnly+
             ', pause alone '+p.minimumPauseOnly+', either or both '+p.worst+'. One worst example in hospital weeks · extra reports '+(w.surge??"none")+
             ', pause starts '+(w.pause??"none")+'. Lost access relative to the same plan by review offset</p><ul>'+
             w.reviews.map(r=>'<li>Week +'+r.offset+' · '+(r.lost.join(", ")||"none")+'</li>').join("")+'</ul>';
           output.querySelector("div").insertAdjacentHTML("beforeend",
             '<h5>How late can each case receive both report types?</h5>'+
             '<p>First access in gestational weeks. Unseen means no joint access by the last review. Lost counts missed reviews within that window. Delayed and unseen count start combinations, without probability weights. Each row can have a different worst interruption.</p>'+
             '<div style="overflow-x:auto"><table id="individualStress"><thead><tr><th>Case</th><th>Ordinary</th><th>Latest</th><th>Lost</th><th>Delayed</th><th>Unseen</th><th>Surge week</th><th>Pause week</th></tr></thead><tbody>'+
             p.individuals.map(r=>'<tr><th>'+r.name+'</th><td>'+(r.ordinaryWeek??"Unseen")+'</td><td>'+(r.latestWeek??"Unseen")+
               '</td><td>'+r.lostReviews+'</td><td>'+r.delayedStarts+'</td><td>'+r.unseenStarts+'</td><td>'+(r.example.surge??"none")+
               '</td><td>'+(r.example.pause??"none")+'</td></tr>').join("")+'</tbody></table></div>');
           const runs=test.laboratoryRuns.find(v=>v.slots===p.lab).runs;
           const details=document.createElement("details");
           details.innerHTML='<summary>Trace laboratory returns</summary><p>Hospital weeks for reports processed through the last review. Scheduled releases can fall outside that window. A missing value cannot supply access. The earliest released recorded value counts, regardless of processing order.</p>'+
             '<label>Pause starts <select id="tracePause">'+runs.map(r=>'<option>'+(r.pause??"None")+'</option>').join("")+'</select></label><div style="overflow-x:auto"></div>';
           output.querySelector("div").append(details);
           const start=details.querySelector("select");
           start.selectedIndex=test.pauses.indexOf(w.pause);
           start.onchange=()=>{
             const run=runs[start.selectedIndex];
             details.querySelector("div").innerHTML='<table id="serviceWeeks"><thead><tr><th>Hospital week</th><th>Service</th><th>Slots</th><th>Processed</th><th>Waiting</th></tr></thead><tbody>'+
               run.weeks.map(v=>'<tr><th>'+v.week+'</th><td>'+v.service+'</td><td>'+v.available+'</td><td>'+v.processed+'</td><td>'+v.waiting+'</td></tr>').join("")+'</tbody></table>'+
               '<table id="returnTrace"><thead><tr><th>Case</th><th>Submitted</th><th>Processed</th><th>Service</th><th>Release</th><th>Value</th></tr></thead><tbody>'+
               run.rows.map(r=>'<tr><th>'+r.name+'</th><td>'+r.submitted+'</td><td>'+r.processed+'</td><td>'+(r.standby?"Standby":"Local")+'</td><td>'+r.release+'</td><td>'+(r.recorded?"Recorded":"Missing")+'</td></tr>').join("")+'</tbody></table>';
           };
           start.onchange();
         };
         pick.onchange();
         const deadline=test.deadline;
         output.insertAdjacentHTML("beforeend",'<h5>Can every case receive both reports by its last review?</h5>'+
           '<p>Keep ordinary grouped forward access and test every interruption. Minimum weekly ultrasound slots · '+(deadline.scan??"unmet through 50")+
           '. Qualifying orders at that capacity · '+deadline.orders.length+'. Weekly credits cover reservations only. The cost of reducing the release delay is unknown.</p>'+
           '<div style="overflow-x:auto"><table id="accessDeadline"><thead><tr><th>Delay in weeks</th><th>Lab slots</th><th>Credits</th><th>Budget gap</th><th>Still missing at 16 lab slots</th></tr></thead><tbody>'+
           deadline.rows.map(r=>'<tr><td>'+r.hold+'</td><td>'+(r.laboratory??"Unmet")+'</td><td>'+(r.cost??"—")+'</td><td>'+(r.shortfall??"—")+
             '</td><td>'+(r.blocked.map(b=>b.name).join(", ")||"None")+'</td></tr>').join("")+'</tbody></table></div>'+
           '<details><summary>Inspect qualifying ultrasound orders</summary><p>'+(deadline.orders.join(", ")||"None")+'</p></details>');
         output.insertAdjacentHTML("beforeend",'<h5>What could faster reporting cost?</h5>'+
           '<p>Enter a separate fictional weekly charge for each shorter delay. Leave blank for unknown. Zero assumes no extra charge. The ceiling is the most left after reserving slots. These prices apply to all review deadlines.</p>'+
           '<div id="releasePrices">'+deadline.rows.slice(1).map(r=>'<label>Weekly charge for '+r.hold+' weeks of delay <input type="number" min="0" step="1" data-hold="'+r.hold+'"></label>').join(" ")+'</div>'+
           '<div id="releaseTotals" aria-live="polite"></div>');
         const fields=output.querySelector("#releasePrices"),totals=output.querySelector("#releaseTotals"),save=output.querySelector("#saveAccessStress");
         function reprice(){
           const premiums={};
           save.disabled=true;
           for(const input of fields.querySelectorAll("input")){
             if(!input.validity.valid||input.value!==""&&(!Number.isSafeInteger(input.valueAsNumber)||input.valueAsNumber>Number.MAX_SAFE_INTEGER-660)){
               totals.textContent="Enter nonnegative whole credits or leave blank.";
               return;
             }
             if(input.value!=="")premiums[input.dataset.hold]=input.valueAsNumber;
           }
           const pricing=priceDeadlines(deadline,test.prices.credits,premiums);
           totals.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Delay in weeks</th><th>Charge ceiling</th><th>Total weekly credits</th><th>Budget gap</th><th>Status</th></tr></thead><tbody>'+
             pricing.map(r=>'<tr><td>'+r.hold+'</td><td>'+(r.ceiling??"—")+'</td><td>'+(r.total??"—")+'</td><td>'+(r.shortfall??"—")+'</td><td>'+r.status+'</td></tr>').join("")+'</tbody></table></div>';
           const timing=priceReviewWindows(test.deadlines,test.prices.credits,premiums);
           const label=k=>k===null?"none":k===0?"first review":"week +"+k;
           totals.insertAdjacentHTML("beforeend",'<h5>How early could every case have both reports?</h5>'+
             '<p>Earliest with known prices · '+label(timing.earliest)+'. Including unpriced options that could fit · '+label(timing.possible)+
             '. Each row tests a separate fixed reservation across all interruptions. Weeks count from each case’s first review. Unknown charges never count as free.</p>'+
             '<div style="overflow-x:auto"><table id="reviewDeadlines"><thead><tr><th>Review</th><th>Scan slots</th><th>Lowest known weekly cost within budget</th><th>Delay / lab slots at that cost</th><th>Unpriced delays that could fit</th></tr></thead><tbody>'+
             timing.reviews.map((r,k)=>'<tr><td>'+label(k)+'</td><td>'+(test.deadlines[k].scan??"Unmet")+'</td><td>'+(r.minimum??"—")+'</td><td>'+
               (r.holds.map(h=>h+" / "+test.deadlines[k].rows.find(v=>v.hold===h).laboratory).join(", ")||"—")+'</td><td>'+(r.unknown.join(", ")||"—")+'</td></tr>').join("")+'</tbody></table></div><p>Delays are in weeks. A dash means no matching option.</p>');
           save.onclick=()=>download({...test,premiums,pricing,timing},"access-interruptions.json");
           save.disabled=false;
         }
         for(const input of fields.querySelectorAll("input"))input.value=charges.get(input.dataset.hold)??"";
         fields.oninput=e=>{
           charges.set(e.target.dataset.hold,e.target.value);
           reprice();
         };
         reprice();
       };
     }
     view.querySelector("#saveBudget").onclick=()=>download(comparison,"access-budget.json");
   }
   if(data.access){
     const defaults=prices??report.inputs.capacityPrices??{credits:2*data.inputs.hospital.capacity+data.inputs.blood.capacity,scanPrice:2,labPrice:1};
     budget.innerHTML='<h5>Which cases can gain access within budget?</h5><p>Keep existing capacity and preserve both report types for each case that has them under grouped forward at each included review. Across all reviews, one order and one reservation apply throughout. Each case counts once per review with both reports. Prices cover all local slots, including unused ones. Partner support and laboratory delay stay fixed. Choices list weekly ultrasound / laboratory slots. This experiment leaves forecasts unchanged.</p><label>Planning window <select id="budgetPeriod"><option value="single">Selected review</option><option value="all">All reviews</option></select></label> '+
       [["credits","Fictional weekly credits"],["scanPrice","Credits per ultrasound slot"],["labPrice","Credits per laboratory slot"]].map(([key,label])=>
         '<label>'+label+' <input type="number" required step="1" name="'+key+'" min="'+(key==="credits"?0:1)+'" max="'+(key==="credits"?660:10)+'" value="'+defaults[key]+'"></label>').join(" ")+
       '<div id="budgetResult" aria-live="polite"></div>';
     budget.querySelector("#budgetPeriod").value=period;
     budget.querySelector("#budgetPeriod").onchange=priceAccess;
     budget.oninput=e=>{if(e.target.matches("input[name]"))priceAccess();};
     priceAccess();
   }
   noise.onchange=metric.onchange=plan.onchange=draw;
   review.onchange=()=>{draw();priceAccess();};

   panel.querySelector("#saveRoster").onclick=()=>download(data,"roster-comparison.json");
   function download(data,name){
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
     link.download=name;
     link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),1000);
   };
   draw();
 };
}

function renderSharedHistory(host,report){
 const choice=host.querySelector("#historyCase"),panel=host.querySelector("#historyDetail");
 const fmt=x=>x===null?"—":x.toFixed(1);
 const metric=host.querySelector("#historyMetric"),plot=host.querySelector("#historyPlot");
 const review=host.querySelector("#historyReview");
 function snapshot(study){
   return study.example.revisions.findLast(r=>r.week<=Number(review.value));
 }
 const labels=["Grouped · forward","Grouped · reverse","Alternating · forward","Alternating · reverse"];
 const generated=host.querySelector("#historyCorrelation");
 const combine=host.querySelector("#combineScanner");
 const switchVisit=host.querySelector("#growthSwitchVisit"),later=host.querySelector("#growthLater");
 function offerReplay(studies,after){
   const panel=host.querySelector("#earlierPanel");
   panel.replaceChildren();
   if(!combine.checked)return;
   panel.innerHTML='<details><summary>Trace one path with earlier reports</summary>'+
     '<p>Move dated delays to the selected review. Missing reports stay missing. This experiment assumes earlier availability without changing staffing or other queues.</p>'+
     '<label>Queue <select id="replayOrder">'+labels.map(label=>'<option>'+label+'</option>').join("")+'</select></label> '+
     '<div id="exchangePanel"></div><h5>Earlier reporting without a capacity limit</h5>'+
     '<label>Move to review <select id="replayAdvance"></select></label>'+
     '<div id="replayResults"></div></details>';
   const queue=panel.querySelector("#replayOrder"),advance=panel.querySelector("#replayAdvance");
   queue.selectedIndex=order.selectedIndex;
   const cutoff=Number(review.value),m=metric.selectedIndex;
   function offerExchange(){
     const box=panel.querySelector("#exchangePanel");
     const setup={queue:queue.selectedIndex,selected:Number(choice.value),review:cutoff,
       metric:m,visit:Number(switchVisit.value),persistence:Number(later.value),correlation:Number(generated.value)};
     const available=slotChoices(report,setup);
     const study=studies[setup.queue];
     box.innerHTML='<h5>Exchange two existing reporting slots</h5>'+
       '<p>Only reports for the same measurement and visit submitted in the same hospital week can trade places. Both releases must be dated through pregnancy week 40. Other tickets stay in place.</p>'+
       (available.length?'<label>Move ahead of <select id="exchangeChoice"><option value="">Choose a report</option>'+
       available.map((v,i)=>'<option value="'+i+'">'+report.people[v.peer].name+' · visit '+(1+Math.floor(v.ticket/3))+' · '+
         study.example.forecast[v.ticket%3].metric+' · hospital week '+v.from+' → '+v.to+'</option>').join("")+
       '</select></label><div id="exchangeResults" aria-live="polite"></div>':'<p>No eligible exchange at this review.</p>');
     if(!available.length)return;
     const select=box.querySelector("#exchangeChoice"),output=box.querySelector("#exchangeResults");
     select.onchange=()=>{
       output.replaceChildren();
       if(select.value==="")return;
       const pick=available[Number(select.value)],data=exchangeSlots(report,{...setup,...pick});
       output.innerHTML='<p>Hospital review week '+data.cutoff+' · '+data.cases[0].name+' moves from week '+pick.from+' to '+pick.to+
         '. '+data.cases[1].name+' moves from week '+pick.to+' to '+pick.from+'. Weekly capacity and backlog stay unchanged.</p>'+
         '<p>Forecast · '+study.example.forecast[m].metric+'. Each case compares its own 2,000 paths before and after the exchange. Case dates below use pregnancy weeks.</p>'+
         data.cases.map(c=>'<div class="exchangeCase"><h6>'+c.name+' · review '+c.review+' · target '+c.target+'</h6>'+
           '<p>Report week '+c.before+' → '+c.after+'. Inside the middle 80% range · '+c.original.covered+' → '+c.exchanged.covered+
           '. Moved inside · '+c.recovered+' · moved outside · '+c.lost+'.</p>'+
           '<p>Mean absolute error in millimetres · '+c.original.absolute.toFixed(3)+' → '+c.exchanged.absolute.toFixed(3)+'</p></div>').join("")+
         '<button id="saveExchange">Export exchange and both case histories</button>';
       output.querySelector("#saveExchange").onclick=()=>{
         const link=document.createElement("a");
         link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
         link.download="slot-exchange.json";
         link.click();
         setTimeout(()=>URL.revokeObjectURL(link.href),1000);
       };
     };
   }
   function options(){
     offerExchange();
     const study=studies[queue.selectedIndex];
     advance.innerHTML='<option value="all">All dated delays</option>'+
       study.inputs.reportWeeks.flat().map((w,v)=>w!==null&&w>cutoff?
         '<option value="'+v+'">Week '+study.weeks[Math.floor(v/3)]+' · '+study.example.forecast[v%3].metric+' · released '+w+'</option>':'').join("");
     run();
   }
   function run(){
     const study=studies[queue.selectedIndex],results=panel.querySelector("#replayResults");
     const previous=results.querySelector("#replayNumber")?.value;
     const priorFilter=results.querySelector("#replayFilter")?.selectedIndex;
     results.replaceChildren();
     const data=earlierReports({study:study.inputs,review:cutoff,metric:m,after,
       persistence:Number(later.value),correlation:Number(generated.value),
       advance:advance.value==="all"?"all":Number(advance.value)});
     const {summary:t,paths}=data;
     const filters=[
       ["Lower disagreement and missed",p=>p.original.group==="within"&&!p.original.inside],
       ["Moved inside",p=>!p.original.inside&&p.earlier.inside],
       ["Moved outside",p=>p.original.inside&&!p.earlier.inside],
       ["Missed both times",p=>!p.original.inside&&!p.earlier.inside],
       ["All paths",()=>true]
     ];
     results.innerHTML='<p>'+data.metrics[m]+' · review week '+cutoff+' · target week '+data.weeks[2]+'</p>'+
       (advance.options.length===1?'<p>No dated delays remain at this review.</p>':'')+
       '<p>Inside the middle 80% range · '+t.original+' → '+t.earlier+' of '+paths.length+
       '. Moved inside · '+t.recovered+' · moved outside · '+t.lost+'.</p>'+
       '<p>Mean forecast closer · '+t.closer+' · farther · '+t.farther+' · tied · '+t.tied+'.</p>'+
       '<label>Show <select id="replayFilter">'+filters.map(([label,match])=>'<option>'+label+' ('+paths.filter(match).length+')</option>').join("")+
       '</select></label> <label>Path <select id="replayNumber"></select></label><div id="pathTrace"></div><button id="exportReplay">Export paired paths</button>';
     const filter=results.querySelector("#replayFilter"),number=results.querySelector("#replayNumber");
     function show(){
       const p=paths[Number(number.value)-1],trace=results.querySelector("#pathTrace");
       if(!p){trace.textContent="No paths in this group.";return;}
       const line=(title,f)=>'<p>'+title+' · mean '+fmt(f.mean)+' · range '+fmt(f.low)+' to '+fmt(f.high)+
         ' · '+(f.inside?'inside':'outside')+' · absolute error '+fmt(f.error)+' · '+(f.group==="within"?'lower':'higher')+' disagreement</p>';
       trace.innerHTML='<p>Path '+p.number+' · simulated target '+fmt(p.outcome)+'. All sizes and errors in millimetres.</p>'+
         line("Original",p.original)+line("Earlier",p.earlier)+
         '<table><thead><tr><th>Scan</th><th>Release week</th><th>Original</th><th>Earlier</th></tr></thead><tbody>'+
         p.readings.map((row,j)=>row.map((v,k)=>{
           const w=study.inputs.reportWeeks[j][k],date=data.dates[j][k];
           return '<tr><td>Week '+data.weeks[j]+' · '+data.metrics[k]+'</td><td>'+
             (w===null?'Undated':w===date?w:w+' → '+date)+'</td><td>'+fmt(w!==null&&w<=cutoff?v:null)+'</td><td>'+fmt(v)+'</td></tr>';
         }).join("")).join("")+'</tbody></table><p>A dash means unavailable by review.</p>';
     }
     function list(keep){
       number.innerHTML=paths.filter(filters[filter.selectedIndex][1]).map(p=>'<option>'+p.number+'</option>').join("");
       number.disabled=!number.options.length;
       if(keep)number.value=keep;
       show();
     }
     results.querySelector("#exportReplay").onclick=()=>{
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
       link.download="earlier-reports.json";
       link.click();
       setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
     if(previous)filter.selectedIndex=filters[priorFilter][1](paths[Number(previous)-1])?priorFilter:filters.length-1;
     filter.onchange=()=>list();
     number.onchange=show;
     list(previous);
   }
   queue.onchange=options;
   advance.onchange=run;
   const details=panel.querySelector("details");
   details.ontoggle=()=>{if(details.open&&!advance.options.length)options();};
 }
 function drawGrowth(){
   const index=Number(choice.value),m=metric.selectedIndex;
   const studies=report.schedules.map(s=>s.results[index].study);
   const {weeks,inputs,count}=studies[0],after=weeks[Number(switchVisit.value)];
   const rows=studies.map(study=>{
     const stat=snapshot(study).metrics[m];
     const row=stat.growth.find(v=>v.after===after&&v.persistence===Number(later.value));
     if(!combine.checked)return {stat,row};
     const pair=row.combined.find(v=>v.correlation===Number(generated.value));
     return {stat,row:{...pair,example:{...row.example,mean:pair.exampleMean}},growth:row};
   });
   offerReplay(studies,after);
   const {stat,row}=rows[0],sizes=row.example.sizes;
   const values=[inputs.anchor.sizes[m],...sizes];
   const forecasts=rows.map(({row})=>row.example.mean);
   const lo=Math.floor(Math.min(...values,...forecasts))-1,hi=Math.ceil(Math.max(...values,...forecasts))+1;
   const y=v=>15+105*(hi-v)/(hi-lo);
   const dates=[inputs.anchor.week,...weeks];
   host.querySelector("#historyGrowth").innerHTML='<p>'+stat.metric+' · review week '+review.value+' · target week '+weeks[2]+
     '. Simulated persistence changes after week '+after+'. The forecast keeps '+inputs.persistence+(combine.checked?'. Simulated scanner error correlation · '+generated.value:'. Scanner errors stay at the original setting.')+'</p>'+
     '<p>One synthetic path in millimetres. The line joins the starting measurement and simulated sizes. The four circles show the target forecasts by queue order, spread horizontally for visibility.</p>'+
     '<svg style="max-width:490px" role="img" aria-label="Simulated sizes '+values.map(fmt).join(", ")+' and target forecasts '+forecasts.map(fmt).join(", ")+'" viewBox="0 0 320 160">'+
     '<path d="M'+(25+82*(Number(switchVisit.value)+1))+' 10 v120" stroke="#ffc289" stroke-dasharray="4 3"/>'+
     '<polyline points="'+values.map((v,i)=>(25+i*82)+','+y(v)).join(" ")+'" fill="none" stroke="#85caff" stroke-width="3"/>'+
     values.map((v,i)=>'<text x="'+(25+i*82)+'" y="'+(y(v)-6)+'" text-anchor="middle" fill="#dbe9f5" font-size="11">'+fmt(v)+'</text>'+
       '<text x="'+(25+i*82)+'" y="148" text-anchor="middle" fill="#dbe9f5" font-size="11">Week '+dates[i]+'</text>').join("")+
     forecasts.map((v,i)=>'<circle cx="'+(282+10*i)+'" cy="'+y(v)+'" r="3.5" fill="#9debc8"><title>'+labels[i]+' · '+fmt(v)+'</title></circle>').join("")+'</svg>'+
     '<p>Inside compares the original and '+(combine.checked?'combined':'growth-only')+' simulations across '+count+' paths using the middle 80% range. Errors in millimetres use the changed paths. Signed error is forecast minus outcome.</p>'+
     '<table><thead><tr><th>Order</th><th>Inside</th><th>Mean absolute error</th><th>Mean signed error</th></tr></thead><tbody>'+
     rows.map(({stat,row},k)=>'<tr><td>'+labels[k]+'</td><td>'+stat.covered+' → '+row.covered+'</td><td>'+row.absolute.toFixed(3)+'</td><td>'+row.signed.toFixed(3)+'</td></tr>').join("")+'</tbody></table>';
   if(combine.checked){
     host.querySelector("#historyGrowth").insertAdjacentHTML("beforeend",
       '<div id="combinedCrossings"><h5>What changed when scanner errors changed?</h5>'+
       '<p>Keep the new growth pattern. Out counts outcomes that left their forecast range. In counts those that entered. Only visible second-visit readings can move the forecast.</p>'+
       '<table><thead><tr><th>Order</th><th>Growth only</th><th>Out</th><th>In</th><th>Both</th></tr></thead><tbody>'+
       rows.map(({growth,row},k)=>'<tr><td>'+labels[k]+'</td><td>'+growth.covered+'</td><td>'+row.lost+'</td><td>'+row.gained+'</td><td>'+row.covered+'</td></tr>').join("")+'</tbody></table></div>');
     function groupRow(label,b){
       const missed=b.count-b.covered;
       return '<tr><td>'+label+'</td><td>'+missed+' / '+b.count+'</td><td>'+
         (b.count?(100*missed/b.count).toFixed(1)+'%':'—')+'</td><td>'+
         (b.count?b.absolute.toFixed(3):'—')+'</td></tr>';
     }
     host.querySelector("#historyGrowth").insertAdjacentHTML("beforeend",
       '<div id="combinedGroups"><h5>When did forecasts agree and still miss?</h5>'+
       '<p>Each path uses the selected growth and scanner changes. Higher disagreement means the seven forecast means span more than half the original model’s middle 80% range. Lower includes equality.</p>'+
       '<p>Misses count outcomes outside that range. Each percentage uses the paths in its own group. Error is mean absolute error in millimetres. A dash means the group is empty.</p>'+
       rows.map(({row},k)=>{
         const {within,beyond}=row.groups;
         return '<h6>'+labels[k]+'</h6><table><thead><tr><th>Group</th><th>Misses / paths</th><th>Miss rate</th><th>Error</th></tr></thead><tbody>'+
           groupRow("Lower",within)+groupRow("Higher",beyond)+'</tbody></table>';
       }).join("")+'</div>');
   }
 }
 combine.onchange=switchVisit.onchange=later.onchange=drawGrowth;
 function drawStress(){
   const index=Number(choice.value),m=metric.selectedIndex;
   const studies=report.schedules.map(s=>s.results[index].study);
   const assumed=studies[0].worlds[0].correlation;
   host.querySelector("#historyStress").innerHTML=
     '<p>'+studies[0].count+' paired paths · '+snapshot(studies[0]).metrics[m].metric+' · review week '+review.value+
     '. The forecast assumes '+Number(assumed.toFixed(6))+'. Only the simulated errors change. The chart above stays at the assumed correlation.</p>'+
     (studies.every(s=>snapshot(s).visible[1].every(v=>v===null))?
       '<p>No second-visit readings are visible yet. Changing their errors has no effect at this review.</p>':'')+
     '<p>Inside compares counts in the middle 80% range at the assumed and selected correlations. Out and in count paths crossing the limits. Error is the selected mean absolute error in millimetres.</p>'+
     '<table><thead><tr><th>Order</th><th>Inside</th><th>Out</th><th>In</th><th>Error</th></tr></thead><tbody>'+
     studies.map((study,k)=>{
       const stat=snapshot(study).metrics[m],row=stat.stress.find(r=>r.correlation===Number(generated.value));
       return '<tr><td>'+labels[k]+'</td><td>'+stat.covered+' → '+row.covered+'</td><td>'+row.lost+'</td><td>'+row.gained+'</td><td>'+row.absolute.toFixed(3)+'</td></tr>';
     }).join("")+'</tbody></table>';
 }
 generated.onchange=()=>{drawStress();if(combine.checked)drawGrowth();};
 const order=host.querySelector("#sensitivityOrder");
 function drawSensitivity(){
   const study=report.schedules[order.selectedIndex].results[Number(choice.value)].study;
   const r=snapshot(study),m=metric.selectedIndex,stat=r.metrics[m],s=stat.sensitivity;
   const score=(name,b)=>'<tr><td>'+name+'</td><td>'+b.count+'</td><td>'+b.covered+'</td><td>'+
     (b.absolute===null?'—':b.absolute.toFixed(3))+'</td></tr>';
   host.querySelector("#sensitivityResult").innerHTML=
     '<p>'+stat.metric+' · review week '+review.value+' · target week '+study.weeks[2]+' · '+s.visible+' of 6 follow-up readings available.</p>'+
     '<p>Original mean '+r.forecast[m].mean.toFixed(3)+' millimetres. The seven means span '+s.span.toFixed(3)+
     ' millimetres. Half the original middle 80% range is '+(stat.width/2).toFixed(3)+' millimetres.</p>'+
     (s.visible===0?'<p>No follow-up evidence yet. Agreement here comes from the shared starting point.</p>':'')+
     '<p>Each row uses the same visible readings. Persistence is the unitless correlation of successive growth rate deviations. The columns assume independent or configured scanner errors. Means are in millimetres.</p>'+
     '<table><thead><tr><th>Persistence</th><th>Independent</th><th>Configured</th></tr></thead><tbody>'+
     [-.8,0,.8].map((p,j)=>'<tr><td>'+p+'</td><td>'+s.means[2*j].toFixed(3)+'</td><td>'+s.means[2*j+1].toFixed(3)+'</td></tr>').join("")+
     '</tbody></table><details><summary>Check disagreement against simulated outcomes</summary>'+
     '<p>Paths are grouped before scoring. Higher means the span exceeds half the original range. Lower includes equality. Inside counts outcomes in the original model’s middle 80% range. Error is mean absolute error in millimetres.</p>'+
     '<p>Matched uses the forecast assumptions. Changed switches persistence to −0.8 after the first follow-up and uses independent scanner errors. These two checks stay fixed as you adjust the experiments below. Disagreement alone cannot establish reliability.</p>'+
     '<table><thead><tr><th>Group</th><th>Paths</th><th>Inside</th><th>Error</th></tr></thead><tbody>'+
     score("Matched · lower",s.matched.within)+score("Matched · higher",s.matched.beyond)+
     score("Changed · lower",s.changed.within)+score("Changed · higher",s.changed.beyond)+'</tbody></table></details>';
 }
 order.onchange=drawSensitivity;
 function drawPlot(){
   const i=Number(choice.value),m=metric.selectedIndex;
   const studies=report.schedules.map(s=>s.results[i].study);
   const rows=studies.map(s=>snapshot(s).forecast[m]);
   const ranges=studies.flatMap(s=>s.example.revisions.map(r=>r.forecast[m]));
   const study=report.schedules[0].results[i].study;
   const truth=study.example.outcome[m];
   const lo=Math.floor(Math.min(truth,...ranges.map(r=>r.low)))-1;
   const hi=Math.ceil(Math.max(truth,...ranges.map(r=>r.high)))+1;
   const x=v=>12+296*(v-lo)/(hi-lo);
   drawSensitivity();
   drawStress();
   drawGrowth();
   plot.innerHTML='<p>Week '+study.weeks[2]+' · millimetres. Each bar spans the middle 80% forecast range. Dots mark means. The dashed line marks the simulated outcome of '+fmt(truth)+'.</p>'+
     '<svg style="max-width:510px" role="img" aria-label="'+rows[0].metric+' forecasts and simulated outcome" viewBox="0 0 320 204">'+
     rows.map((r,k)=>{
       const y=31+43*k;
       return '<text x="10" y="'+(y-14)+'" fill="#dbe9f5" font-size="13">'+labels[k]+'</text>'+
         '<text x="310" text-anchor="end" y="'+(y-14)+'" fill="#9debc8" font-size="13">'+fmt(r.mean)+'</text>'+
         '<path d="M12 '+y+' H308" stroke="#496077"/>'+
         '<path d="M'+x(r.low)+' '+y+' H'+x(r.high)+'" stroke="#85caff" stroke-width="6" stroke-linecap="round"/>'+
         '<circle cx="'+x(r.mean)+'" cy="'+y+'" r="5" fill="#9debc8" stroke="#122230" stroke-width="2"/>';
     }).join("")+
     '<path d="'+rows.map((r,k)=>'M'+x(truth)+' '+(20+43*k)+' v22').join(" ")+'" stroke="#ffc289" stroke-width="2.5" stroke-dasharray="4 2"/>'+
     '<text x="10" y="190" fill="#dbe9f5" font-size="13">'+lo+'</text><text x="310" y="190" text-anchor="end" fill="#dbe9f5" font-size="13">'+hi+'</text></svg>';
 }
 metric.onchange=draw;
 function draw(){
   drawPlot();
   const i=Number(choice.value),person=report.people[i];
   host.querySelector("#historyBlood").innerHTML=report.blood?bloodAtReview(report.blood,i,Number(review.value)):"";
   panel.innerHTML='<p>Starting week '+person.anchor.week+' · '+(person.percentile===null?"fictional fixture":"reference percentile "+person.percentile)+' · '+person.anchor.sizes.map(fmt).join(" / ")+'</p>'+
     '<p>One simulated path, held fixed across orders. Head, abdomen and femur in millimetres. A dash means unavailable by review. The final simulated sizes are held out of the forecast.</p>'+
     report.schedules.map(s=>{
       const study=s.results[i].study,{visible,forecast,metrics,week}=snapshot(study);
       const m=metric.selectedIndex,stat=metrics[m],first=study.example.revisions[0];
       const error=f=>Math.abs(f[m].mean-study.example.outcome[m]);
       return '<h5>'+(s.interleave?'Alternating':'Grouped')+' · '+(s.reverse?'reverse':'forward')+'</h5>'+
         '<p>Latest forecast week '+week+' · '+stat.metric+' · original mean '+fmt(first.forecast[m].mean)+
         ' · selected mean '+fmt(forecast[m].mean)+'. Absolute error on this path changed from '+fmt(error(first.forecast))+' to '+fmt(error(forecast))+'.</p>'+
         '<p>Across '+study.count.toLocaleString("en-US")+' paths, mean absolute error changed from '+first.metrics[m].absolute.toFixed(3)+' to '+stat.absolute.toFixed(3)+
         ' millimetres. Closer · '+stat.closer+' · farther · '+stat.farther+' · tied · '+stat.tied+'.</p>'+
         '<div class="reviewWidth"><p>Middle 80% range width in millimetres · original '+first.metrics[m].width.toFixed(3)+' → selected '+stat.width.toFixed(3)+
         ' · immediate reporting '+stat.immediateWidth.toFixed(3)+'. Simulated outcomes inside the selected range · '+stat.covered+' of '+study.count+'.</p>'+
         (stat.omissions.length?'<details><summary>Withhold one visible reading at a time</summary>'+
           '<p>Each row keeps all other visible readings. Change is the width without that reading minus the selected width, in millimetres. The effects overlap and cannot be added.</p>'+
           '<table><thead><tr><th>Reading</th><th>Width</th><th>Change</th></tr></thead><tbody>'+
           stat.omissions.map(o=>'<tr><td>Week '+o.week+' · '+o.metric+'</td><td>'+o.width.toFixed(3)+'</td><td>'+(o.width-stat.width).toFixed(3)+'</td></tr>').join("")+
           '</tbody></table></details>':'<p>No follow-up readings available to withhold.</p>')+'</div>'+
         visible.map((row,j)=>'<p>Week '+study.weeks[j]+' readings · '+row.map(fmt).join(" / ")+'</p>').join("")+
         '<p>Week '+study.weeks[2]+' forecast at week '+review.value+' review · mean and middle 80% range</p>'+
         forecast.map(x=>'<p>'+x.metric+' · '+fmt(x.mean)+' ('+fmt(x.low)+' to '+fmt(x.high)+')</p>').join("");
     }).join("")+'<p>Simulated outcome · '+report.schedules[0].results[i].study.example.outcome.map(fmt).join(" / ")+'</p>';
 }
 function resetReview(){
   const {weeks}=report.schedules[0].results[Number(choice.value)].study;
   review.innerHTML=Array.from({length:weeks[2]-weeks[1]},(_,i)=>'<option value="'+(weeks[1]+i)+'">Week '+(weeks[1]+i)+(i===0?' · original':'')+'</option>').join("");
   draw();
 }
 choice.onchange=resetReview;
 review.onchange=draw;
 resetReview();
}

function mountSharedPregnancies(host,setup,batch){
 host.innerHTML='<h3>Pregnancies sharing one queue</h3>'+
   '<p>The original fixtures start at weeks 20 and 18. Varied profiles cycle through weeks 16 to 22 and reference percentiles 10, 50 and 90. These stress cases do not represent population frequencies. Each contributes six reports. Background demand is additional. The hospital uses baseline capacity and partner support, excluding surges, outages and recovery. Cases use distinct random seeds. Every case uses the same growth controls and scanner choices.</p>'+
   '<label>Starting profiles <select id="pairProfiles"><option value="fixtures">Original fixtures</option><option value="varied">Varied reference sizes</option></select></label> '+
   '<label><input type="checkbox" id="pairLab"> Include fictional maternal blood reports</label>'+
   '<div id="labControls" hidden><p>Each case reuses its named maternal fixture from its starting week through the week before the forecast target. One laboratory slot processes one report. Older samples go first, then roster order. The delay starts after processing.</p>'+
   '<label>Laboratory slots per week <select id="labSlots">'+Array.from({length:17},(_,i)=>'<option'+(i===1?' selected':'')+'>'+i+'</option>').join("")+'</select></label> '+
   '<label>Reporting delay in weeks <select id="labHold">'+Array.from({length:7},(_,i)=>'<option>'+i+'</option>').join("")+'</select></label></div>'+
   '<label>Pregnancies <select id="pairCount">'+Array.from({length:8},(_,n)=>'<option value="'+(2*n+2)+'">'+(2*n+2)+'</option>').join("")+'</select></label> '+
   '<label>Weeks between pairs <select id="pairInterval" disabled><option>0</option><option>1</option><option>2</option></select></label> '+
   '<label>Clover’s first follow-up relative to Aster <select id="pairOffset">'+
   Array.from({length:2*setup.step+1},(_,j)=>j-setup.step).map(n=>'<option value="'+n+'"'+(n===0?' selected':'')+'>'+(n===0?'Same week':Math.abs(n)+(Math.abs(n)===1?' week':' weeks')+(n<0?' earlier':' later'))+'</option>').join("")+
   '</select></label> <button id="runPair">Compare queue orders</button> <button id="savePair" disabled>Export shared queue</button><div id="pairResults" aria-live="polite"></div>';
 const offset=host.querySelector("#pairOffset"),out=host.querySelector("#pairResults"),save=host.querySelector("#savePair");
 const clear=()=>{out.replaceChildren();save.disabled=true;save.onclick=null;};
 const count=host.querySelector("#pairCount"),interval=host.querySelector("#pairInterval");
 count.onchange=()=>{clear();interval.disabled=count.value==="2";};
 const lab=host.querySelector("#pairLab"),slots=host.querySelector("#labSlots"),hold=host.querySelector("#labHold");
 lab.onchange=()=>{clear();host.querySelector("#labControls").hidden=!lab.checked;};
 slots.onchange=hold.onchange=clear;
 const profiles=host.querySelector("#pairProfiles");
 profiles.onchange=interval.onchange=offset.onchange=clear;
 batch.addEventListener("change",clear);
 host.querySelector("#runPair").onclick=()=>{
   clear();
   try{
     const {capacity,other,closed,backlog,partner}=setup.hospital;
     const report=sharedPregnancies({...setup,profiles:profiles.value,batch:Number(batch.value),offset:Number(offset.value),pairs:Number(count.value)/2,interval:interval.disabled?0:Number(interval.value),
       blood:lab.checked?{capacity:Number(slots.value),hold:Number(hold.value)}:undefined,
       hospital:{capacity,other,closed,backlog,...(partner?{partner}:{})}});
     out.innerHTML=(report.blood?'<section id="availabilityPanel"></section>'+bloodSummary(report.blood):'')+'<p>Older work goes first, then background arrivals. When visits coincide, grouped order keeps each case together. Alternating order switches cases after each measurement. Each first report must precede review and each second report must arrive by review. Forward order uses the roster shown in the first table. Reverse order reads it backwards. Gap is the highest minus the lowest timely count.</p>'+
       '<p>Head error is mean absolute error in millimetres at the third follow-up across 2,000 paths per case, assuming the selected scanner correlation holds. Synthetic results only.</p>'+
       report.schedules.map(s=>'<h4>'+(s.interleave?'Alternating':'Grouped')+' · '+(s.reverse?'reverse':'forward')+'</h4><p>'+s.total+' of '+(6*report.people.length)+' timely · gap '+s.gap+'</p>'+
       '<p>All six timely · '+s.distribution[6]+' cases. None timely · '+s.distribution[0]+' cases.</p>'+
       '<table><thead><tr><th>Case</th><th>Timely</th><th>Head error</th></tr></thead><tbody>'+
       s.results.map(r=>'<tr><td>'+r.name+'</td><td>'+r.timely+' of 6</td><td>'+r.study.worlds[0].targets[1].metrics[0].scanner.absolute.toFixed(3)+'</td></tr>').join("")+
       '</tbody></table><details><summary>Report weeks by case</summary><p>Head, abdomen and femur in gestational weeks. A dash means unavailable through week 40.</p>'+
       s.results.map(r=>'<p>'+r.name+' · review week '+r.study.weeks[1]+' · forecast week '+r.study.weeks[2]+'</p>'+
       r.study.inputs.reportWeeks.map((row,j)=>'<p>Week '+r.study.weeks[j]+' releases · '+row.map(w=>w??"—").join(", ")+'</p>').join("")).join("")+'</details>').join("");
     out.insertAdjacentHTML("afterbegin",'<details id="sharedHistory"><summary>Follow one simulated pregnancy</summary>'+
       '<label>Case <select id="historyCase">'+report.people.map((p,i)=>'<option value="'+i+'">'+p.name+'</option>').join("")+
       '</select></label> <label>Review <select id="historyReview"></select></label> <label>Chart <select id="historyMetric"><option>Head circumference</option><option>Abdominal circumference</option><option>Femur length</option></select></label>'+
       '<h5>How much do forecasts disagree before the outcome?</h5>'+
       '<label>Queue order <select id="sensitivityOrder"><option>Grouped · forward</option><option>Grouped · reverse</option><option>Alternating · forward</option><option>Alternating · reverse</option></select></label>'+
       '<div id="sensitivityResult" aria-live="polite"></div><div id="historyPlot"></div>'+
       '<h5>What if scanner errors repeat differently?</h5>'+
       '<label>Simulated error correlation between visits <select id="historyCorrelation">'+
       report.schedules[0].results[0].study.example.revisions[0].metrics[0].stress.map(r=>'<option value="'+r.correlation+'">'+r.correlation+
         (r.correlation===0?' · independent':r.correlation===1?' · identical':'')+'</option>').join("")+
       '</select></label><div id="historyStress" aria-live="polite"></div>'+
       '<h5>What if the growth pattern changes?</h5><p>Persistence is the unitless correlation between consecutive deviations from the average growth rate. Select the checkbox to apply the scanner error setting above to these same growth paths.</p>'+
       '<label>Change after <select id="growthSwitchVisit"><option value="0">First follow-up</option><option value="1">Second follow-up</option></select></label> '+
       '<label>Simulated persistence <select id="growthLater"><option value="-0.8">−0.8 · tends to reverse</option><option value="0">0 · independent</option><option value="0.8">0.8 · tends to continue</option></select></label>'+
       '<label><input type="checkbox" id="combineScanner"> Combine growth and scanner changes</label>'+
       '<div id="historyGrowth" aria-live="polite"></div><div id="earlierPanel"></div><div id="historyBlood"></div><div id="historyDetail"></div></details>');
     let exportReport=report;
     if(report.availability)mountAvailability(out.querySelector("#availabilityPanel"),report,value=>{
       exportReport=value;
       save.disabled=!value;
     });
     renderSharedHistory(out,report);
     mountRosterComparison(out,report);
     save.disabled=false;
     save.onclick=()=>{
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(exportReport,null,2)],{type:"application/json"}));
       link.download="shared-pregnancies.json";
       link.click();
       setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
   }catch(error){out.textContent=error.message;}
 };
}
