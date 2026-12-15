"use strict";

// Only this week's observable demand and available service enter the decision.
// First preserve service possible under the reference reservation, then use
// spare credits for the most additional reports, breaking ties by lower spend.
function weeklyBookings(reference,prices,{scanNeed,labNeed}){
 const {credits,scanPrice,labPrice}=prices;
 const minScan=Math.min(reference.scan,scanNeed),minLab=Math.min(reference.lab,labNeed);
 let best;
 for(let lab=minLab;lab<=Math.min(16,labNeed);lab++){
   const scan=Math.min(50,scanNeed,Math.floor((credits-lab*labPrice)/scanPrice));
   if(scan<minScan)break;
   const cost=scan*scanPrice+lab*labPrice;
   if(!best||scan+lab>best.scan+best.lab||scan+lab===best.scan+best.lab&&cost<best.cost)
     best={scan,lab,cost};
 }
 if(!best)throw RangeError("Reference reservation exceeds the weekly budget");
 return best;
}

// Assume today's observable workload persists until the service week.
function reserve(reference,prices,needs,previous,fee){
 const {scanNeed,labNeed}=needs,{scanPrice,labPrice,credits}=prices;
 let best;
 function consider(scan,lab){
   const charge=scan===previous.scan&&lab===previous.lab?0:fee;
   const cost=scan*scanPrice+lab*labPrice+charge;
   const retained=Math.min(scanNeed,scan,reference.scan)+Math.min(labNeed,lab,reference.lab);
   const served=Math.min(scanNeed,scan)+Math.min(labNeed,lab);
   if(cost>credits)return;
   if(!best||retained>best.retained||retained===best.retained&&
      (served>best.served||served===best.served&&(cost<best.cost||cost===best.cost&&lab<best.lab)))
     best={scan,lab,cost,charge,retained,served};
 }
 // Carrying idle slots can cost less than changing the reservation.
 consider(previous.scan,previous.lab);
 for(let lab=0;lab<=Math.min(16,labNeed);lab++){
   const scan=Math.min(50,scanNeed,Math.floor((credits-fee-lab*labPrice)/scanPrice));
   if(scan<0)break;
   consider(scan,lab);
 }
 const {scan,lab,cost,charge}=best;
 return {scan,lab,cost,charge};
}

// Minimum total spend for one common schedule. A flat change fee makes
// staying and switching from the cheapest prefix the only contenders.
function protectSlots(reference,prices,floors,lead,fee){
 const key=(scan,lab)=>17*scan+lab;
 const start=key(reference.scan,reference.lab);
 const better=(a,b)=>!b||a.total<b.total||a.total===b.total&&a.changes<b.changes;
 let cheapest={id:start,total:0,changes:0},states=new Map([[start,cheapest]]);
 for(const [j,floor] of floors.entries()){
   const next=new Map();
   let best;
   for(let scan=floor.scan;scan<=reference.scan;scan++){
     for(let lab=floor.lab;lab<=reference.lab;lab++){
       const id=key(scan,lab);
       if(j<lead&&id!==start)continue;
       const base=scan*prices.scanPrice+lab*prices.labPrice;
       for(const prev of [states.get(id),cheapest]){
         if(!prev)continue;
         const changed=prev.id!==id,charge=changed?fee:0,cost=base+charge;
         if(cost>prices.credits)continue;
         const node={id,prev,total:prev.total+cost,changes:prev.changes+Number(changed),
           booking:{week:floor.week,scan,lab,cost,charge}};
         if(better(node,next.get(id)))next.set(id,node);
         if(better(node,best))best=node;
       }
     }
   }
   if(!best)throw Error("No affordable protected reservation");
   states=next;
   cheapest=best;
 }
 const weekly=[];
 for(let n=cheapest;n.prev;n=n.prev)weekly.push(n.booking);
 return {lead,fee,floors,weekly:weekly.reverse(),total:cheapest.total,changes:cheapest.changes,
   saved:reference.cost*floors.length-cheapest.total};
}

function adaptiveReporting(report,settings,stress,limits){
 const read=typeof module==="undefined"?readMaternal:require("./maternal").readMaternal;
 const {people,blood,inputs:{step,hospital:h,capacityPrices:prices}}=report;
 const {order,measure,offset,extra,duration}=settings;
 const {reverse,interleave}=report.schedules[order];
 const reference=stress.winners[0];
 const deadlines=people.map(p=>p.review+offset);
 const last=Math.max(...deadlines);
 const indices=people.map((_,i)=>i);
 if(reverse)indices.reverse();
 const sequence=interleave?[...indices,...indices,...indices]:indices.flatMap(i=>[i,i,i]);
 // Calendar counts contain no measurement results or disruption dates.
 const calendar=new Map();
 for(let w=-step;w<=last;w++){
   const visits=people.filter(p=>p.start===w||p.review===w).length;
   calendar.set(w,{scan:w<0?0:3*visits+h.other+(w===0?h.backlog:0),
     lab:blood.work.filter(job=>job.submitted===w).length});
 }
 function project(week,target,scan,lab,help,remote,reopens,schedule){
   for(let w=week;w<=target;w++){
     if(w>week){
       scan+=calendar.get(w).scan;
       lab+=calendar.get(w).lab;
       help=0;
       if(w>=0&&h.partner){
         const p=h.partner;
         remote+=p.other;
         help=Math.min(scan,p.limit,Math.max(0,p.capacity-remote));
         remote=Math.max(0,remote-p.capacity);
       }
     }
     scan-=help;
     if(w===target)return {scanNeed:w<h.closed?0:scan,labNeed:w<reopens?0:lab};
     const booked=schedule.get(w)??reference;
     if(w>=h.closed)scan=Math.max(0,scan-booked.scan);
     if(w>=reopens)lab=Math.max(0,lab-booked.lab);
   }
 }
 const floors=Array.from({length:last+step+1},(_,j)=>({week:j-step,scan:0,lab:0}));
 function run(surge,pause,adaptive,protectedWeeks,trial){
   const schedule=new Map();
   let previous=reference;
   let remote=h.partner?.backlog??0;
   const scans=[],labs=[],weekly=[];
   const cases=people.map(()=>({scan:0,due:0,values:0,firstScan:null,firstLab:null}));
   for(let week=-step;week<=last;week++){
     if(trial?.labBurst&&week===-step)labs.push(...Array(trial.labBurst).fill(null));
     for(const job of blood.work)if(job.submitted===week){
       labs.push(job);
       if(week<=deadlines[job.i])cases[job.i].due++;
     }
     let help=0;
     if(week>=0){
       if(!week)scans.push(...Array(h.backlog).fill(null));
       scans.push(...Array(h.other+(week===surge||trial?.repeat&&week<2?extra:0)).fill(null));
       for(const i of sequence){
         const start=trial?.index===i?(trial.attendance==="missed"?null:people[i].start+1):people[i].start;
         if(start===week)scans.push(i);
         if(people[i].review===week)scans.push(i);
       }
       if(h.partner){
         remote+=h.partner.other;
         const own=Math.min(h.partner.capacity,remote);
         remote-=own;
         help=Math.min(h.partner.limit,h.partner.capacity-own,scans.length);
       }
     }
     const paused=pause!==null&&week>=pause&&week<pause+duration;
     const scanNeed=week<h.closed?0:scans.length-help,labNeed=paused?0:labs.length;
     let booking=reference;
     if(protectedWeeks)booking=protectedWeeks[week+step];
     else if(!adaptive&&!limits){
       const floor=floors[week+step];
       floor.scan=Math.max(floor.scan,Math.min(reference.scan,scanNeed));
       floor.lab=Math.max(floor.lab,Math.min(reference.lab,labNeed));
     }else if(adaptive&&limits){
       const target=week+limits.lead;
       if(target<=last){
         const forecast=limits.calendar
           ?project(week,target,scans.length,labs.length,help,remote,paused?pause+duration:week,schedule)
           :{scanNeed,labNeed};
         previous=reserve(reference,prices,forecast,previous,limits.fee);
         schedule.set(target,{...previous,bookedAt:week,...(limits.calendar?{forecast}:{})});
       }
       booking=schedule.get(week)??{scan:reference.scan,lab:reference.lab,cost:reference.cost,charge:0,bookedAt:null};
     }else if(adaptive)booking=weeklyBookings(reference,prices,{scanNeed,labNeed});
     const done=scans.splice(0,help+(week>=h.closed?booking.scan:0));
     for(const i of done)if(i!==null&&week<=deadlines[i]){
       cases[i].scan++;
       cases[i].firstScan??=week;
     }
     const processed=labs.splice(0,paused?0:booking.lab);
     for(const job of processed)if(job&&week+blood.settings.hold<=deadlines[job.i]&&
       Number.isFinite(read(people[job.i].profile,job.week))){
       cases[job.i].values++;
       cases[job.i].firstLab??=week+blood.settings.hold;
     }
     if(adaptive)weekly.push({week,paused,help,scanNeed,labNeed,...booking,
       scanRemaining:scans.length,labRemaining:labs.length});
   }
   const covered=cases.flatMap((c,i)=>c.scan&&c.values&&
     (measure==="both"||c.scan===6&&c.values===c.due)?[people[i].name]:[]);
   if(trial)return {covered,firstBoth:cases.map(c=>c.firstScan===null||c.firstLab===null?null:Math.max(c.firstScan,c.firstLab))};
   return {covered,weekly};
 }
 const rows=[];
 let total=0,spent=0,afterStart=0,improved=0,worse=0;
 for(const surge of stress.surges)for(const pause of stress.pauses){
   const fixed=run(surge,pause,false).covered;
   const {covered,weekly}=run(surge,pause,true);
   const cost=weekly.reduce((n,w)=>n+w.cost,0);
   spent+=cost;
   afterStart+=weekly.reduce((n,w)=>n+(w.week>=0?w.cost:0),0);
   total+=covered.length;
   improved+=Number(covered.length>fixed.length);
   worse+=Number(covered.length<fixed.length);
   rows.push({surge,pause,fixed,covered,cost,weekly});
 }
 if(rows.reduce((n,row)=>n+row.fixed.length,0)!==reference.total||
    Math.min(...rows.map(row=>row.fixed.length))!==reference.worst)
   throw Error("Fixed-plan replay mismatch");
 let protectedPlan;
 if(!limits&&(settings.lead||settings.fee)){
   protectedPlan=protectSlots(reference,prices,floors,settings.lead??0,settings.fee??0);
   protectedPlan.rows=rows.map(({surge,pause,fixed})=>{
     const {covered}=run(surge,pause,false,protectedPlan.weekly);
     if(covered.length!==fixed.length||covered.some((name,i)=>fixed[i]!==name))
       throw Error("Protected reservation changed the covered roster");
     return {surge,pause,covered};
   });
   // Freeze both schedules before changing any arrivals. Passing explicit
   // weeks also keeps the planning floors out of the evaluation path.
   const fixedWeeks=floors.map(()=>reference);
   const trials=[];
   const names=people.map(p=>p.name);
   const attendance=[{index:null,attendance:"on time"},...names.flatMap((_,index)=>
     ["late","missed"].map(attendance=>({index,attendance})))];
   for(const labBurst of [0,extra,extra+1])for(const repeat of [false,true])for(const event of attendance){
     const trial={...event,labBurst,repeat};
     const fixed=run(null,null,false,fixedWeeks,trial);
     const planned=run(null,null,false,protectedPlan.weekly,trial);
     const lost=fixed.covered.filter(n=>!planned.covered.includes(n));
     const gained=planned.covered.filter(n=>!fixed.covered.includes(n));
     const delayed=names.filter((_,i)=>fixed.firstBoth[i]!==null&&planned.firstBoth[i]!==null&&
       planned.firstBoth[i]>fixed.firstBoth[i]);
     trials.push({...trial,fixed,planned,lost,gained,delayed});
   }
   const [control,...unseen]=trials;
   if(control.lost.length||control.gained.length||control.delayed.length)
     throw Error("Frozen control diverged from fixed service");
   protectedPlan.holdout={names,extra,control,unseen,
     lossCount:unseen.filter(r=>r.lost.length).length,
     delayCount:unseen.filter(r=>r.delayed.length).length,
     scope:"One first scan visit delayed a week or omitted. Reviews, deadlines and blood submissions stay scheduled. Repeat adds extra scan jobs in weeks zero and one. Laboratory burst is the number of jobs ahead of first intake. No pauses. First paired report week is null if either report misses review. Trial counts are unweighted."};
   protectedPlan.holdout.recovery=recoveryOptions(protectedPlan,reference,prices,h.closed,blood,{h,people,sequence,extra,deadlines,measure,read},
     (weeks,event)=>run(null,null,false,weeks,event));
   protectedPlan.scope="One preplanned schedule minimizes total credits, then changes, between the maximum local service used by the fixed plan in each week and the fixed slot counts. Initial notice weeks stay fixed. Exact covered rosters checked on this scenario grid only.";
 }
 const weeks=last+step+1;
 return {...(protectedPlan?{protectedPlan}:{}),reference:{scan:reference.scan,lab:reference.lab,cost:reference.cost},weeks,rows,total,improved,worse,
   worst:Math.min(...rows.map(r=>r.covered.length)),meanWeeklyCost:spent/(weeks*rows.length),
   meanBeforeScan:(spent-afterStart)/(step*rows.length),meanFromScan:afterStart/((last+1)*rows.length),
   always:people.filter(p=>rows.every(r=>r.covered.includes(p.name))).map(p=>p.name),
   ...(limits?{...limits,fees:rows.reduce((n,r)=>n+r.weekly.reduce((m,w)=>m+w.charge,0),0)}:{}),
   scope:limits?.calendar?"Project serviceable queues using scheduled visits and submissions, routine demand, existing reservations, known reopening dates and partner capacity. Assume no unseen disruption. Use the same switching fee and reference priority as the persistence rule.":limits?"Initial weeks use the fixed winner. Bookings assume current serviceable demand persists until the target week. Maximize retained reference jobs, then jobs served, then minimize inclusive cost and laboratory slots. Charge once per changed pair in the service week.": "The first highest-ranked fixed pair is selected once across the scenario set, breaking ties by fewer ultrasound slots. Weekly purchasing sees current arrivals, waiting work, closures and available partner help. It preserves feasible reference service, then maximizes processed jobs, breaking ties by lower cost and fewer lab slots. Credits reset each week. Immediate reassignment is hypothetical. Weekly costs include all modeled weeks from laboratory intake through last review."};
}
if(typeof module!=="undefined")module.exports={protectSlots,reserve,weeklyBookings,adaptiveReporting};

// Choose reservations before attendance is known. Rebooking offers one
// ordinary queue entry next week. No priority or extra slots at arrival.
function recoveryOptions(plan,reference,prices,closed,blood,context,replay){
 const lastProcessing=plan.weekly.at(-1).week-blood.settings.hold;
 const {names,unseen}=plan.holdout;
 const missed=unseen.filter(r=>r.attendance==="missed");
 const options=[];
 for(const releaseLate of [false,true])for(const restoreLab of [false,true])for(let extraScan=0;extraScan<=3;extraScan++){
   if(releaseLate&&extraScan)continue;
   let previous=reference;
   const weekly=plan.weekly.map((b,j)=>{
     const release=releaseLate&&j>=plan.lead&&b.week>lastProcessing;
     const scan=release&&b.week>=closed?Math.min(50,Math.max(b.scan,Math.floor((prices.credits-plan.fee)/prices.scanPrice))):
       b.scan+(j>=plan.lead&&b.week>=closed?extraScan:0);
     const lab=release?0:restoreLab?reference.lab:b.lab;
     const charge=previous.scan===scan&&previous.lab===lab?0:plan.fee;
     const cost=scan*prices.scanPrice+lab*prices.labPrice+charge;
     previous={scan,lab};
     return {week:b.week,scan,lab,charge,cost};
   });
   if(weekly.some(w=>w.scan>50)||options.some(o=>o.weekly.every((w,j)=>
     w.scan===weekly[j].scan&&w.lab===weekly[j].lab)))continue;
   options.push({extraScan,restoreLab,releaseLate,...evaluate(weekly)});
 }
 function evaluate(weekly){
   const total=weekly.reduce((n,w)=>n+w.cost,0);
   const peak=Math.max(...weekly.map(w=>w.cost));
   const rows=missed.map(event=>{
     const {index,labBurst,repeat}=event;
     const name=names[index];
     const absent=replay(weekly,event);
     const retry=replay(weekly,{index,labBurst,repeat,attendance:"late"});
     const gained=retry.covered.filter(n=>!absent.covered.includes(n));
     const displaced=absent.covered.filter(n=>!retry.covered.includes(n));
     const later=names.filter((n,i)=>i!==index&&absent.firstBoth[i]!==null&&retry.firstBoth[i]!==null&&
       retry.firstBoth[i]>absent.firstBoth[i]);
     const lostPair=names.filter((n,i)=>i!==index&&absent.firstBoth[i]!==null&&retry.firstBoth[i]===null);
     const recovered=gained.includes(name);
     return {index,labBurst,repeat,absent,retry,recovered,displaced,later,lostPair};
   });
   const covered=rows.filter(r=>r.retry.covered.includes(names[r.index])).length;
   const recovered=rows.filter(r=>r.recovered).length;
   const harm=rows.filter(r=>r.displaced.length||r.later.length||r.lostPair.length).length;
   return {weekly,total,peak,overBy:Math.max(0,peak-prices.credits),
     covered,recovered,affected:harm,rows};
 }
 const audit=(weekly,burst)=>laboratoryTail(weekly,burst,reference,prices,plan.fee,blood);
 const search=timedReservations(plan,reference,prices,closed,replay,audit);
 const guarded=search.guarded?evaluate(search.guarded):null;
 const timed=evaluate(search.weekly);
 const tests=[plan.holdout.control,...unseen].map(event=>{
   const actual=replay(timed.weekly,event);
   const {index,labBurst,repeat,attendance,planned}=event;
   return {index,labBurst,repeat,attendance,actual,...compareTiming(names,planned,actual)};
 });
 const selection=tests.filter(t=>!t.repeat&&!t.labBurst);
 const challenge=tests.filter(t=>t.repeat||t.labBurst);
 if(timed.overBy||selection.some(t=>t.lost.length))throw Error("Timed reservation constraint failed");
 timed.search={...search.summary,selection,challenge,
   scope:"Choose a single prebooked window using ordinary demand only. Preserve each protected roster as a subset across all attendance patterns. Maximize return cases covered, then minimize later or missing pairs, then credits. Evaluate additional workloads after selection."};
 const followup=[0,plan.holdout.extra,plan.holdout.extra+1].map(burst=>{
   const baseline=audit(plan.weekly,burst);
   function compare(weekly){
     const tail=audit(weekly,burst);
     const delayed=tail.jobs.flatMap((job,i)=>{
       const before=baseline.jobs[i].release;
       return before!==null&&(job.release===null||job.release>before)?[i]:[];
     });
     return {...tail,delayed};
   }
   return {burst,baseline,timed:compare(timed.weekly),guarded:guarded?compare(guarded.weekly):null};
 });
 const workload={...context,prices,reference,fee:plan.fee,lead:plan.lead};
 const joint=jointSearch(plan,search.pool,workload,followup,audit,evaluate);
 const scanTrials=[plan.holdout.control,...unseen].filter(e=>!e.labBurst).map(event=>{
   const {attendance,index,repeat}=event;
   const base=scanDrain(plan.weekly,event,workload,followup[0].baseline);
   function compare(weekly,lab){
     const {dates,...row}=scanDrain(weekly,event,workload,lab);
     const later=dates.filter((w,i)=>base.dates[i]!==null&&(w===null||w>base.dates[i])).length;
     return {...row,later};
   }
   const {dates,...baseline}=base;
   return {attendance,index,repeat,baseline,timed:compare(timed.weekly,followup[0].timed),
     guarded:guarded?compare(guarded.weekly,followup[0].guarded):null,
     joint:joint.choice?compare(joint.choice.weekly,joint.labs[0]):null};
 });
 if(joint.choice&&scanTrials.some(r=>r.joint.unresolved||r.joint.later))
   throw Error("Joint schedule failed scan replay");
 const testArrivals=typeof module==="undefined"?continuingArrivals:require("./continuing_arrivals").continuingArrivals;
 const arrivals=testArrivals(workload,blood,plan.weekly,joint.choice?.weekly);
 return {arrivals,joint,scanTrials,options,timed,guarded,followup,credits:prices.credits,lastProcessing,
   scope:"Compare missed and next-week attendance under identical prebooked slots. Extra scan slots apply every open week after locked bookings. Restore laboratory slots to the fixed reservation. Late release drops unlocked lab bookings after the final processing cutoff and converts available credits after a switching fee to scans, keeping at least the original scans. Over-budget schedules are hypothetical. Affected counts trials with another case losing coverage or a first pair, or receiving a later first pair."};
}

function compareTiming(names,baseline,actual){
 return {lost:baseline.covered.filter(n=>!actual.covered.includes(n)),
   gained:actual.covered.filter(n=>!baseline.covered.includes(n)),
   delayed:names.filter((_,i)=>baseline.firstBoth[i]!==null&&
     (actual.firstBoth[i]===null||actual.firstBoth[i]>baseline.firstBoth[i]))};
}

// Queue times are hospital weeks, including the reporting hold. This
// measures processing and release, independent of measured value availability.
function laboratoryTail(weekly,burst,reference,prices,fee,blood){
 const last=weekly.at(-1);
 const charge=last.scan===reference.scan&&last.lab===reference.lab?0:fee;
 const restore=reference.cost+charge<=prices.credits;
 const {scan,lab}=restore?reference:last;
 const recurring=scan*prices.scanPrice+lab*prices.labPrice;
 const jobs=Array.from({length:burst},()=>({index:null,submitted:weekly[0].week}));
 for(const j of blood.work)jobs.push({index:j.i,submitted:j.submitted});
 let cursor=0;
 const hold=blood.settings.hold;
 function processWeek(week,slots){
   for(let k=0;k<slots&&cursor<jobs.length&&jobs[cursor].submitted<=week;k++){
     jobs[cursor].processed=week;
     jobs[cursor++].release=week+hold;
   }
 }
 for(const b of weekly)processWeek(b.week,b.lab);
 const queued=jobs.filter(j=>j.submitted<=last.week&&j.processed===undefined).length;
 const pending=jobs.filter(j=>j.release>last.week).length;
 const future=jobs.filter(j=>j.submitted>last.week).length;
 let week=last.week;
 if(lab)while(cursor<jobs.length)processWeek(++week,lab);
 for(const j of jobs.slice(cursor)){j.processed=null;j.release=null;}
 const unresolved=jobs.length-cursor;
 const tailWeeks=week-last.week;
 const tailCost=unresolved?null:tailWeeks*recurring+(tailWeeks&&restore?charge:0);
 const finalRelease=unresolved?null:jobs.at(-1)?.release??null;
 return {review:last.week,hold,queued,pending,future,restore,scan,lab,unresolved,finalRelease,tailCost,jobs};
}

// Close both intake streams after review, except known later blood work.
// Partner backlog drains before partner slots can serve local requests.
function scanDrain(weekly,event,{h,people,sequence,extra,prices,reference,fee},tail){
 const queue=[],dates=[],byCase=people.map(()=>[]);
 const end=weekly.at(-1).week;
 let remote=h.partner?.backlog??0,cursor=0,week=0;
 function serve(scan){
   let slots=week<h.closed?0:scan;
   if(h.partner){
     const p=h.partner;
     if(week<=end)remote+=p.other;
     const own=Math.min(p.capacity,remote);
     remote-=own;
     slots+=Math.min(p.limit,p.capacity-own);
   }
   while(cursor<queue.length&&slots-->0){
     const i=queue[cursor++];
     dates.push(week);
     if(i!==null)byCase[i].push(week);
   }
 }
 for(const b of weekly){
   week=b.week;
   if(week<0)continue;
   const background=(week===0?h.backlog:0)+h.other+(event.repeat&&week<2?extra:0);
   queue.push(...Array(background).fill(null));
   for(const i of sequence){
     const start=event.index!==i?people[i].start:event.attendance==="late"?people[i].start+1:null;
     if(start===week)queue.push(i);
     if(people[i].review===week)queue.push(i);
   }
   serve(b.scan);
 }
 const queued=queue.length-cursor;
 const canDrain=tail.scan>0||h.partner?.limit>0&&h.partner.capacity>0;
 while(cursor<queue.length&&canDrain){week++;serve(tail.scan);}
 const unresolved=queue.length-cursor;
 for(const i of queue.slice(cursor)){
   dates.push(null);
   if(i!==null)byCase[i].push(null);
 }
 const finalScan=unresolved?null:dates.at(-1)??null;
 const finish=unresolved||tail.unresolved?null:Math.max(end,finalScan,tail.jobs.at(-1)?.processed??end);
 const change=tail.restore&&(weekly.at(-1).scan!==reference.scan||weekly.at(-1).lab!==reference.lab);
 const tailCost=finish===null?null:(finish-end)*(tail.scan*prices.scanPrice+tail.lab*prices.labPrice)+
   (finish>end&&change?fee:0);
 return {queued,unresolved,finalScan,finish,tailCost,dates,byCase};
}

function jointSearch(plan,pool,ctx,followup,audit,evaluate){
 const {prices,reference,fee,h}=ctx;
 const floors=plan.weekly.map(w=>Math.max(...followup.map(f=>f.baseline.jobs.filter(j=>j.processed===w.week).length)));
 // Also try varying spare capacity without sacrificing laboratory service.
 for(let cap=1;cap<=3;cap++){
   const weekly=[];
   let prev=reference;
   for(const [i,w] of plan.weekly.entries()){
     let slot;
     const add=i>=plan.lead&&w.week>=h.closed?cap:0;
     for(let scan=Math.min(50,w.scan+add);scan>=w.scan&&!slot;scan--){
       for(let lab=w.lab;lab>=(add?floors[i]:w.lab);lab--){
         const charge=scan===prev.scan&&lab===prev.lab?0:fee;
         const cost=scan*prices.scanPrice+lab*prices.labPrice+charge;
         if(cost<=prices.credits){slot={week:w.week,scan,lab,charge,cost};break;}
       }
     }
     if(!slot)break;
     weekly.push(slot);
     prev=slot;
   }
   if(weekly.length===plan.weekly.length&&!pool.some(p=>p.every((w,i)=>w.scan===weekly[i].scan&&w.lab===weekly[i].lab)))pool.push(weekly);
 }
 let choice=null,labs=null,eligible=0;
 for(const weekly of pool){
   const tails=followup.map(f=>audit(weekly,f.burst));
   if(tails.some((t,k)=>t.unresolved||t.scan<followup[k].baseline.scan||
      t.jobs.some((j,i)=>j.release>(followup[k].baseline.jobs[i].release??Infinity))))continue;
   // Laboratory completion is independent of scan attendance. Pair the
   // slowest laboratory workload with every distinct scan arrival pattern.
   const slowest=tails.reduce((a,b)=>a.tailCost>=b.tailCost?a:b);
   const costs=[plan.holdout.control,...plan.holdout.unseen].filter(e=>!e.labBurst)
     .map(e=>scanDrain(weekly,e,ctx,slowest).tailCost);
   if(costs.includes(null))continue;
   const candidate=evaluate(weekly);
   candidate.worstCost=candidate.total+Math.max(...costs);
   eligible++;
   if(!choice||candidate.covered>choice.covered||candidate.covered===choice.covered&&
     (candidate.affected<choice.affected||candidate.affected===choice.affected&&(candidate.worstCost<choice.worstCost||candidate.worstCost===choice.worstCost&&candidate.total<choice.total))){
     choice=candidate;
     labs=tails;
   }
 }
 return {tested:pool.length,eligible,choice,labs,
   scope:"All modeled bursts and returns participate in this search. Require no later laboratory releases and at least protected scan capacity through clearance. Rank by returning cases covered, then fewer trials affecting others, then lower worst spending through both queues and finally lower spending through review."};
}

function timedReservations(plan,reference,prices,closed,replay,audit){
 const {control,unseen,names}=plan.holdout;
 const training=[control,...unseen.filter(e=>!e.repeat&&!e.labBurst)];
 const candidates=[],pool=[];
 const baseline=audit(plan.weekly,0);
 let best,guard;
 function score(weekly,window){
   pool.push(weekly);
   const total=weekly.reduce((n,w)=>n+w.cost,0);
   let covered=0,delays=0,losses=0;
   for(const e of training){
     const actual=replay(weekly,e);
     const delta=compareTiming(names,e.planned,actual);
     if(e.attendance==="late"&&actual.covered.includes(names[e.index]))covered++;
     delays+=delta.delayed.length;
     losses+=delta.lost.length;
   }
   const row={window,total,covered,delays,losses};
   candidates.push(row);
   if(losses)return;
   const better=other=>!other||covered>other.covered||covered===other.covered&&
     (delays<other.delays||delays===other.delays&&total<other.total);
   if(better(best))best={...row,weekly};
   const tail=audit(weekly,0);
   if(!tail.unresolved&&tail.jobs.every((j,i)=>j.release<=(baseline.jobs[i].release??Infinity))&&better(guard))
     guard={...row,weekly};
 }
 score(plan.weekly,null);
 const last=plan.weekly.at(-1).week;
 for(const [j,b] of plan.weekly.entries()){
   if(j<plan.lead||b.week<closed)continue;
   const start=b.week;
   for(const end of new Set([start,start+1,start+2,start+3,last])){
     if(end>last)continue;
     for(let add=1;add<=3;add++){
       let prev=reference;
       const weekly=[];
       for(const base of plan.weekly){
         const {week}=base;
         const inside=week>=start&&week<=end;
         const scan=base.scan+(inside?add:0);
         let lab=base.lab;
         if(inside){
           // Retain as many of the prebooked laboratory slots as possible.
           while(lab>=0&&scan*prices.scanPrice+lab*prices.labPrice+
             (scan===prev.scan&&lab===prev.lab?0:plan.fee)>prices.credits)lab--;
         }
         const charge=scan===prev.scan&&lab===prev.lab?0:plan.fee;
         const cost=scan*prices.scanPrice+lab*prices.labPrice+charge;
         if(lab<0||scan>50||cost>prices.credits)break;
         weekly.push({week,scan,lab,cost,charge});
         prev={scan,lab};
       }
       if(weekly.length===plan.weekly.length)score(weekly,{start,end,add});
     }
   }
 }
 const {weekly,...winner}=best;
 return {pool,weekly,guarded:guard?.weekly,summary:{candidates,winner,guardedWindow:guard?.window??null}};
}

function showRecovery(anchor,{names,recovery}){
 const {timed,credits,lastProcessing}=recovery;
 const options=[...recovery.options,timed,...(recovery.joint.choice?[recovery.joint.choice]:[]),...(recovery.guarded?[recovery.guarded]:[])];
 const {candidates,winner,challenge}=timed.search;
 const window=winner.window;
 const lost=challenge.filter(r=>r.lost.length);
 const witness=lost[0];
 const timing='<div id="timedSummary"><h4>Time the reserve within budget</h4>'+
   '<p>'+candidates.length+' affordable schedules tested under routine demand. '+
   (window?'Add '+window.add+' scan slots per week from week '+window.start+' through '+window.end+', reducing laboratory slots when needed.':'Keep protected reservations.')+
   ' Peak '+timed.peak+' credits · total '+timed.total+'.</p>'+
   '<p>Returning cases covered under routine demand · '+candidates[0].covered+' → '+winner.covered+' of '+names.length+
   '. Selection preserves covered cases across routine attendance trials, then favors more covered returns, fewer delayed or missing pairs and lower spending.</p>'+
   '<p><strong>Additional workloads excluded from selection</strong><br>Compared with protected bookings across '+challenge.length+
   ' trials, cases lost in '+lost.length+', gained in '+challenge.filter(r=>r.gained.length).length+
   ', first pairs later or missing in '+challenge.filter(r=>r.delayed.length).length+'. Counts can overlap.</p>'+
   (witness?'<p>First loss · '+witness.lost.join(", ")+' · '+(witness.index===null?'on time':names[witness.index]+' '+witness.attendance)+
   ' · '+(witness.repeat?'double':'usual')+' scan load · '+witness.labBurst+' extra laboratory jobs.</p>':'')+
   '<p>Choose Timed reserve below for weekly bookings and individual returns.</p></div>';
 const label=o=>o===recovery.joint.choice?"Both queues / within limit":o===recovery.guarded?"Guard laboratory dates / within limit":o===timed?"Timed reserve / within limit":(o.releaseLate?"Late conversion":"+"+o.extraScan+" scans")+
   (o.restoreLab?" / fixed lab":" / protected lab")+(o.overBy?" / over by "+o.overBy:" / within limit");
 anchor.insertAdjacentHTML("afterend",'<section id="recoveryPanel"><h4>Can a missed visit be recovered?</h4>'+
   '<p>Compare a missed first scan with a return one week later in the ordinary queue. Each comparison uses the same reservations on both sides. One trial changes one appointment. Review dates stay fixed.</p>'+
   '<p>Reserve scans in each open week after locked bookings. Fixed lab restores laboratory slots. Late conversion releases unlocked laboratory slots after week '+lastProcessing+', when new work would report after the last review, and reserves scans with available credits after a change fee. The coverage score ends at review. Laboratory follow-up below tracks later work.</p>'+
   timing+'<label>Prebooked capacity<select id="reserveChoice" style="width:100%;min-width:0">'+options.map((o,i)=>'<option value="'+i+'">'+label(o)+'</option>').join("")+'</select></label>'+
   '<div id="reserveSummary"></div><label>Missed case / scan load / extra laboratory jobs<select id="retryChoice" style="width:100%;min-width:0">'+
   options[0].rows.map((r,i)=>'<option value="'+i+'">'+names[r.index]+' / '+(r.repeat?"double":"usual")+' / '+r.labBurst+'</option>').join("")+
   '</select></label><div id="retryDetail"></div></section>');
 const panel=anchor.nextElementSibling;
 const {joint,scanTrials}=recovery;
 const selected=joint.choice;
 panel.querySelector("#timedSummary").insertAdjacentHTML("afterend",'<section id="jointDrain"><h4>Clear both queues</h4>'+
   '<p>'+joint.eligible+' of '+joint.tested+' schedules clear the modeled queues with protected scan capacity and no later laboratory releases. All workloads here participate in selection.</p>'+
   (selected?'<p>Both queues · returning cases covered in '+selected.covered+' of '+selected.rows.length+' trials. Worst total through processing · '+selected.worstCost+' credits. Select Both queues below for bookings.</p>':'<p>No qualifying schedule. Unknown clearance stays unresolved.</p>')+
   '<p>After review, new scan requests stop. The partner clears its own backlog before offering spare slots. Scheduled laboratory submissions continue. Joint costs count both services once through the last processing week, excluding the reporting hold.</p>'+
   '<label>First visit / scan load<select id="scanDrainChoice" style="width:100%;min-width:0">'+scanTrials.map((e,i)=>'<option value="'+i+'">'+
     (e.index===null?'On time':names[e.index]+' '+e.attendance)+' / '+(e.repeat?'double':'usual')+'</option>').join("")+'</select></label>'+
   '<div id="scanDrainResult"></div></section>');
 const scanChoice=panel.querySelector("#scanDrainChoice");
 function drawScan(){
   const r=scanTrials[scanChoice.selectedIndex];
   const block=(title,t)=>!t?"":'<p><strong>'+title+'</strong> · '+t.queued+' scans waiting at review · final scan week '+(t.finalScan??'unknown')+
     '<br>Extra credits for both queues with routine laboratory intake · '+(t.tailCost??'unknown')+
     (t.unresolved?' · '+t.unresolved+' scans unresolved':'')+(t.later===undefined?'':' · '+t.later+' later or missing scans')+'</p>';
   const dates=a=>a.map(w=>w??'unknown').join(', ');
   panel.querySelector("#scanDrainResult").innerHTML=block('Protected',r.baseline)+block('Timed',r.timed)+block('Guarded',r.guarded)+block('Both queues',r.joint)+
     '<details><summary>Inspect individual scan weeks</summary>'+names.map((n,i)=>'<p>'+n+'<br>Protected · '+dates(r.baseline.byCase[i])+'<br>Timed · '+dates(r.timed.byCase[i])+
       (r.guarded?'<br>Guarded · '+dates(r.guarded.byCase[i]):'')+(r.joint?'<br>Both queues · '+dates(r.joint.byCase[i]):'')+'</p>').join("")+'</details>';
 }
 showContinuingArrivals(panel.querySelector("#jointDrain"),recovery.arrivals);
 scanChoice.onchange=drawScan;
 drawScan();
 const {followup,guarded}=recovery;
 const guardCount=guarded?.rows.filter(r=>!r.repeat&&!r.labBurst&&r.retry.covered.includes(names[r.index])).length;
 panel.querySelector("#timedSummary").insertAdjacentHTML("afterend",'<section id="labTail"><h4>After final review</h4>'+
   '<p>Guard laboratory dates repeats the search requiring every scheduled laboratory job to finish with no later release under routine demand. '+
   (guarded?'Returning cases covered · '+guardCount+' of '+names.length+'.':'No tested schedule clears all routine jobs under this rule.')+'</p>'+
   '<p>Bookings return to the fixed pair after review if affordable, otherwise the last pair continues. Costs below cover both services through the last processing week. Only scheduled intake and the chosen burst are included.</p>'+
   '<label>Extra laboratory jobs<select id="tailBurst">'+followup.map((f,i)=>'<option value="'+i+'">'+f.burst+'</option>').join("")+'</select></label>'+
   '<div id="tailResults"></div></section>');
 const burst=panel.querySelector("#tailBurst");
 function drawTail(){
   const f=followup[burst.selectedIndex];
   const format=x=>x??"Unknown";
   const summary=(title,t)=>'<p><strong>'+title+'</strong> · '+t.queued+' waiting at review · '+t.pending+' processing complete but unreleased · '+t.future+' submitted later.'+
     (t.delayed?' Later or missing releases · '+t.delayed.length+'.':'')+'<br>Final release week · '+format(t.finalRelease)+' · extra credits · '+format(t.tailCost)+
     (t.unresolved?' · '+t.unresolved+' unresolved':'')+'</p>';
   panel.querySelector("#tailResults").innerHTML=summary("Protected",f.baseline)+summary("Timed",f.timed)+(f.guarded?summary("Guarded",f.guarded):"")+
     '<details><summary>Inspect release weeks</summary><p>Each line gives the case, submission week and release weeks under each schedule. Release timing does not establish that a measurement was usable.</p>'+
     f.baseline.jobs.map((j,i)=>'<p>'+(j.index===null?'Other work':names[j.index])+' · submitted '+j.submitted+'<br>Protected '+format(j.release)+' · timed '+format(f.timed.jobs[i].release)+
       (f.guarded?' · guarded '+format(f.guarded.jobs[i].release):'')+'</p>').join("")+'</details>';
 }
 burst.onchange=drawTail;
 drawTail();
 const choice=panel.querySelector("#reserveChoice"),trial=panel.querySelector("#retryChoice");
 function draw(){
   const o=options[choice.selectedIndex],r=o.rows[trial.selectedIndex];
   panel.querySelector("#reserveSummary").innerHTML='<p><strong>'+(o.overBy?'Over weekly limit by '+o.overBy+' credits · hypothetical':'Within weekly limit')+
     '</strong><br>Peak '+o.peak+' / '+credits+' credits · total '+o.total+' including fees.</p>'+
     '<p>Missed case covered after return in '+o.covered+' of '+o.rows.length+' trials. Rebooking newly covered that case in '+o.recovered+'. Another case lost coverage or had a later or missing first pair in '+o.affected+'.</p>'+
     '<details><summary>Weekly reservations</summary>'+o.weekly.map(w=>'<p>Week '+w.week+' · '+w.scan+' scan / '+w.lab+' lab · '+w.cost+' credits including '+w.charge+' fee</p>').join("")+'</details>';
   const list=a=>a.join(", ")||"none";
   panel.querySelector("#retryDetail").innerHTML='<p>'+names[r.index]+' · '+(r.recovered?'recovered':r.retry.covered.includes(names[r.index])?'already covered':'uncovered after return')+
     '<br>Coverage lost · '+list(r.displaced)+'<br>Other first pairs lost · '+list(r.lostPair)+'<br>Other first pairs delayed · '+list(r.later)+'</p>'+
     '<p>First paired report week by review. A dash means unavailable.</p><table><thead><tr><th>Case</th><th>Missed</th><th>Return</th></tr></thead><tbody>'+
     names.map((n,i)=>'<tr><td>'+n+'</td><td>'+(r.absent.firstBoth[i]??"—")+'</td><td>'+(r.retry.firstBoth[i]??"—")+'</td></tr>').join("")+'</tbody></table>';
 }
 choice.onchange=trial.onchange=draw;
 draw();
}

function showHoldout(anchor,h){
 const {names,unseen,control}=h;
 const trials=[control,...unseen];
 const label=r=>(r.index===null?"On time":names[r.index]+" "+r.attendance)+" / "+(r.repeat?"double":"usual")+" / "+r.labBurst;
 anchor.insertAdjacentHTML("afterend",'<section id="holdoutSummary"><h4>What if appointments change?</h4>'+
   '<p>Both schedules stay frozen. Across '+unseen.length+' additional trials, the protected plan lost at least one case relative to fixed bookings in <strong>'+h.lossCount+'</strong>. First paired reports arrived later for at least one case in <strong>'+h.delayCount+'</strong>. These counts can overlap. Trials have no probability weights.</p>'+
   '<p>One first scan visit moves back one week or is missed. Review dates and blood submissions stay fixed. Double adds '+h.extra+' scan jobs in each of weeks zero and one. Extra laboratory jobs enter ahead of the first intake. No laboratory pause.</p>'+
   '<label>First scan / scan load / extra laboratory jobs<select style="width:100%;min-width:0" id="holdoutChoice">'+
   trials.map((r,i)=>'<option value="'+i+'">'+(i?'':'Control · ')+label(r)+'</option>').join("")+'</select></label><div id="holdoutDetail"></div></section>');
 const select=anchor.parentElement.querySelector("#holdoutChoice");
 const witness=trials.findIndex(r=>r.lost.length);
 select.selectedIndex=witness>0?witness:Math.max(0,trials.findIndex(r=>r.delayed.length));
 function draw(){
   const r=trials[select.selectedIndex];
   const missed=names.filter(n=>control.fixed.covered.includes(n)&&!r.fixed.covered.includes(n));
   const list=items=>items.join(", ")||"none";
   anchor.parentElement.querySelector("#holdoutDetail").innerHTML=
     '<p>Fixed cases lost compared with control · '+list(missed)+'<br>Only fixed in this trial · '+list(r.lost)+'<br>Only protected · '+list(r.gained)+'<br>Later with protected slots · '+list(r.delayed)+'</p>'+
     '<p>First week with both reports available by review. A dash means the pair was unavailable by that deadline. The complete-report target can require additional reports.</p>'+
     '<table><thead><tr><th>Case</th><th>Fixed</th><th>Protected</th></tr></thead><tbody>'+
     names.map((n,i)=>'<tr><td>'+n+'</td><td>'+(r.fixed.firstBoth[i]??"—")+'</td><td>'+(r.planned.firstBoth[i]??"—")+'</td></tr>').join("")+'</tbody></table>';
 }
 select.onchange=draw;
 draw();
}

function showAdaptiveReporting(host,stress){
 const a=stress.adaptive,f=stress.winners[0];
 const options=a.rows.map((r,i)=>'<option value="'+i+'">'+(r.surge??"none")+' / '+(r.pause??"none")+'</option>').join("");
 host.insertAdjacentHTML("beforeend",'<section id="adaptivePlan"><h4>Reassign unused credits weekly</h4>'+
   '<p>Start with '+f.scan+' ultrasound and '+f.lab+' laboratory slots. Each week, cover the work those slots could serve, then spend spare credits on the most additional reports. This assumes immediate reassignment after arrivals and closures are known. Credits expire each week.</p>'+
   '<p>Worst count · fixed '+f.worst+' · adaptive '+a.worst+'. Average weekly credits · fixed '+f.cost+' · adaptive '+a.meanWeeklyCost.toFixed(2)+'.</p>'+
   '<p>Fixed bookings cost the same every week, including the '+(a.rows[0].weekly.filter(w=>w.week<0).length)+' weeks before the first ultrasound follow-up. Adaptive weekly spending averages '+a.meanBeforeScan.toFixed(2)+' credits before that visit and '+a.meanFromScan.toFixed(2)+' from that week onward.</p>'+
   '<p>More cases in '+a.improved+' schedules · fewer in '+a.worse+' · same count in '+(a.rows.length-a.improved-a.worse)+'. Cases covered throughout · '+(a.always.join(", ")||"none")+'.</p>'+
   '<details><summary>Inspect weekly decisions</summary><label>Surge / pause start weeks <select id="adaptiveScenario">'+options+'</select></label><div id="adaptiveTrace"></div></details></section>');
 const c=stress.committed;
 const choice=host.querySelector("#adaptiveScenario");
 if(c)choice.closest("details").insertAdjacentHTML("beforebegin",'<div id="committedSummary"><h4>Advance reservations</h4><p>Advance notice · '+c.lead+' week'+(c.lead===1?'':'s')+'. Book assuming current demand persists. Start with fixed slots. Each change costs '+c.fee+' credits in the service week, even if work pauses.</p><p>Worst count · '+c.worst+' · average weekly credits '+c.meanWeeklyCost.toFixed(2)+' including '+(c.fees/c.rows.length/c.weeks).toFixed(2)+' in fees. Compared with fixed bookings, more cases in '+c.improved+' schedules and fewer in '+c.worse+'.</p>'+(c.worst<f.worst?'<p><strong>Lower minimum coverage than fixed bookings.</strong> The advance rule can leave slots idle while other work waits.</p>':'')+'</div>');
 const plan=stress.calendar;
 if(plan){
   const gains=plan.rows.filter((r,i)=>r.covered.length>c.rows[i].covered.length).length;
   const losses=plan.rows.filter((r,i)=>r.covered.length<c.rows[i].covered.length).length;
   choice.closest("details").insertAdjacentHTML("beforebegin",'<div id="calendarSummary"><h4>Book from the appointment calendar</h4>'+
     '<p>Project waiting work through existing reservations. Include scheduled visits, laboratory submissions, routine arrivals and partner help. Assume no new interruptions or surges. An active pause has a known end.</p>'+
     '<p>Worst count · '+plan.worst+' · average weekly credits '+plan.meanWeeklyCost.toFixed(2)+'. Compared with carrying current demand forward, more cases in '+gains+' schedules and fewer in '+losses+'.</p>'+
     '<p>Compared with fixed bookings, more cases in '+plan.improved+' schedules and fewer in '+plan.worse+'.</p></div>');
 }
 const protectedPlan=a.protectedPlan;
 if(protectedPlan){
   const p=protectedPlan;
   choice.closest("details").insertAdjacentHTML("beforebegin",'<div id="protectedSummary"><h4>Protect fixed coverage</h4>'+
     '<p>One schedule preserves the same cases as fixed bookings in all '+p.rows.length+' modeled schedules. Minimum covered · '+f.worst+'.</p>'+
     '<p>'+p.total+' credits over '+a.weeks+' weeks · '+p.saved+' saved · '+p.changes+' changes. Includes '+p.changes*p.fee+' credits in fees.</p>'+
     '<details><summary>Inspect protected reservations</summary><p>Each pair lists scan slots first and laboratory slots second. The floor is the most local work the fixed plan served for each service across the scenarios. Extra slots can avoid a later switching fee.</p>'+
     p.weekly.map((w,i)=>'<p>Week '+w.week+' · floor '+p.floors[i].scan+' / '+p.floors[i].lab+' · booked '+w.scan+' / '+w.lab+' · '+w.cost+' credits including '+w.charge+' fee</p>').join("")+'</details></div>');
   showHoldout(host.querySelector("#protectedSummary"),p.holdout);
   showRecovery(host.querySelector("#holdoutSummary"),p.holdout);
 }
 function draw(){
   const r=a.rows[Number(choice.value)];
   host.querySelector("#adaptiveTrace").innerHTML='<p>Fixed · '+(r.fixed.join(", ")||"none")+'<br>Adaptive · '+(r.covered.join(", ")||"none")+'</p>'+
     '<p>Local bookings in hospital weeks. Paused weeks have no laboratory service. Partner help is separate.</p>'+
     '<table><thead><tr><th>Week</th><th>Scan</th><th>Lab</th><th>Credits</th></tr></thead><tbody>'+
     r.weekly.map(w=>'<tr><td>'+w.week+'</td><td>'+w.scan+'</td><td>'+(w.paused?'Paused':w.lab)+'</td><td>'+w.cost+'</td></tr>').join("")+'</tbody></table>';
   if(protectedPlan){
     const kept=protectedPlan.rows[Number(choice.value)].covered;
     const alternative=(plan??c).rows[Number(choice.value)].covered;
     const missing=kept.filter(name=>!alternative.includes(name));
     const additional=alternative.filter(name=>!kept.includes(name));
     host.querySelector("#adaptiveTrace").insertAdjacentHTML("beforeend",'<p id="protectedCases">Protected · '+(kept.join(", ")||"none")+
       '<br>Only protected · '+(missing.join(", ")||"none")+'<br>Only '+(plan?'calendar':'persistence')+' · '+(additional.join(", ")||"none")+'</p>');
   }
   if(c){
     const row=c.rows[Number(choice.value)];
     host.querySelector("#adaptiveTrace").insertAdjacentHTML("beforeend",'<p>Advance reservations · '+(row.covered.join(", ")||"none")+'. Each line gives the service week, booking week, reserved slots and total cost.</p><ol>'+
       row.weekly.map(w=>'<li>Week '+w.week+' · '+(w.bookedAt===null?'initial':'booked in '+w.bookedAt)+' · '+w.scan+' scan / '+w.lab+' lab'+(w.paused?' (paused)':'')+' · '+w.cost+' credits including '+w.charge+' fee</li>').join("")+'</ol>');
   }
   if(plan){
     const row=plan.rows[Number(choice.value)];
     host.querySelector("#adaptiveTrace").insertAdjacentHTML("beforeend",'<div id="calendarTrace"><h4>Calendar bookings</h4><p>Cases covered · '+(row.covered.join(", ")||"none")+'</p>'+
       '<p>Each pair lists scan jobs first and laboratory jobs second. Demand excludes work unavailable for local service.</p>'+
       row.weekly.map(w=>'<p><strong>Week '+w.week+'</strong> · '+(w.forecast?'forecast in week '+w.bookedAt+' for '+w.forecast.scanNeed+' / '+w.forecast.labNeed:'initial booking')+
         '<br>Actual demand '+w.scanNeed+' / '+w.labNeed+' · booked '+w.scan+' / '+w.lab+'<br>'+w.cost+' credits including '+w.charge+' fee</p>').join("")+'</div>');
   }
 }
 choice.onchange=draw;
 draw();
}
