"use strict";
// Commit the original dispatch, including late transfers, before valuing local spare work.
function recoveryResources(study,site,grant){
 const {network:{current},config,throughput,slots}=study;
 const {plan,spare}=current;
 if(!plan||!Number.isInteger(site)||site<1||site>4)throw RangeError("Missing recovery site or plan");
 return {site,throughput,price:site===1?config.cost:1,
   staff:spare[site-1],credits:config.credits-plan.spent,
   networkSlots:slots-plan.scans,siteSlots:(site===1?config.limit:500)-plan.counts[site-1],
   grant:{...grant}};
}
function recoveryAccount(resources,site){
 const {grant,price,staff,throughput,credits,networkSlots,siteSlots}=resources;
 const valid=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
 if(resources.site!==site||!valid(price,5)||!price||!valid(throughput,200)||!throughput||
    !valid(staff,40000)||!valid(credits,4000)||!valid(networkSlots,2000)||!valid(siteSlots,500)||
    !valid(grant?.credits,20000)||!valid(grant?.shifts,3000)||!valid(grant?.slots,3000))
   throw RangeError("Invalid recovery resources");
 const remaining={credits:grant.credits,shifts:grant.shifts,slots:grant.slots};
 const regularSlots=Math.min(networkSlots,siteSlots);
 return {get remaining(){return {...remaining};},book(requested){
   if(!valid(requested,500))throw RangeError("Invalid requested scan count");
   const limits={staff:staff+throughput*remaining.shifts,credits:Math.floor((credits+remaining.credits)/price),
     slots:regularSlots+remaining.slots};
   const served=Math.min(requested,...Object.values(limits));
   const spent=served*price;
   const used={credits:Math.max(0,spent-credits),shifts:Math.ceil(Math.max(0,served-staff)/throughput),
     slots:Math.max(0,served-regularSlots)};
   for(const k of Object.keys(remaining))remaining[k]-=used[k];
   const binding=Object.keys(limits).filter(k=>served<requested&&limits[k]===served);
   return {requested,served,limits,binding,spent,used,remaining:{...remaining}};
 }};
}

// Preserve each original booking. Later appointments supersede stale requests for the same path.
function* recoveryQueue(seed,site,limit,weeks,slots,reserve){
 const allocate=typeof module==="undefined"?scanAllocation:require("./joint_models").scanAllocation;
 const integer=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
 if(!integer(seed,4294967295)||!integer(site-1,3)||!integer(limit,500)||!integer(reserve,500)||
    !Array.isArray(weeks)||weeks.length<3||Array.from(weeks).some((w,j)=>!integer(w,40)||w<14||(j&&w<=weeks[j-1]))||
    !Array.isArray(slots)||slots.length!==weeks.length-1||Array.from(slots).some(n=>!integer(n,limit)))
   throw RangeError("Invalid recovery schedule");
 const order=allocate(Array(2000).fill(0),2000,seed).lottery.filter(id=>(id-1)%4===site-1);
 const masks=Object.fromEntries(order.map(id=>[id,Array(slots.length).fill(false)]));
 const pending=new Map(),rows=[];
 for(const [j,n] of slots.entries()){
   const week=weeks[j],starting=pending.size;
   const due=Array.from({length:limit},(_,k)=>order[(j*limit+k)%500]);
   const superseded=[];
   for(const id of due)if(pending.has(id)){
     superseded.push({id,due:pending.get(id)});
     pending.delete(id);
   }
   for(const id of due.slice(0,n))masks[id][j]=true;
   const recovered=[];
   const requested=n===limit?Math.min(reserve,pending.size):0;
   const budget=yield {requested,due:Array.from(pending.values()).slice(0,requested)};
   const allowed=budget?.served??requested;
   for(const [id,missed] of pending){
     if(recovered.length===allowed)break;
     recovered.push({id,due:missed,delay:week-missed});
     masks[id][j]=true;
     pending.delete(id);
   }
   const missed=due.slice(n);
   for(const id of missed)pending.set(id,week);
   rows.push({week,starting,regular:n,missed,superseded,recovered,waiting:pending.size,...(budget?{budget}:{})});
 }
 return {site,limit,reserve,rows,masks,pending:Array.from(pending,([id,due])=>({id,due}))};
}

function recoveryPlan(seed,site,limit,weeks,slots,reserve,resources=null){
 const queue=recoveryQueue(seed,site,limit,weeks,slots,reserve);
 const account=resources===null?null:recoveryAccount(resources,site);
 let step=queue.next();
 while(!step.done)step=queue.next(account?.book(step.value.requested));
 if(account)step.value.remaining=account.remaining;
 return step.value;
}

// For a proposed minimum, target only active requests. Each supplemental slot
// covers both ceilings, so the regular contribution is limited by both.
function recoveryFloor(requests,resources,remaining,minimum){
 if(!Number.isInteger(minimum)||minimum<0||minimum>500)throw RangeError("Invalid recovery minimum");
 function requirements(level){
   const targets=requests.map(n=>Math.min(n,level));
   let credits=0,shifts=0,localSlots=0,total=0;
   targets.forEach((n,i)=>{
     const f=resources[i];
     total+=n;
     credits+=n*f.price;
     shifts+=Math.ceil(Math.max(0,n-f.staff)/f.throughput);
     localSlots+=Math.min(f.siteSlots,n);
   });
   const slots=total-Math.min(resources[0].networkSlots,localSlots);
   const shortage={credits:Math.max(0,credits-resources[0].credits-remaining.credits),
     shifts:Math.max(0,shifts-remaining.shifts),slots:Math.max(0,slots-remaining.slots)};
   return {targets,shortage,feasible:!Object.values(shortage).some(Boolean)};
 }
 let low=0,high=Math.max(...requests);
 while(low<high){
   const mid=Math.ceil((low+high)/2);
   if(requirements(mid).feasible)low=mid;
   else high=mid-1;
 }
 return {minimum,maximum:low,...requirements(minimum)};
}

// Only the current queue and balances enter this decision. Release the smallest
// supplement that lifts every eligible site to the attainable minimum.
function releaseDecision(resources,available,locked,requests,minimum,scheduled){
 const before=recoveryFloor(requests,resources,available,minimum);
 const total=Object.fromEntries(Object.keys(locked).map(k=>[k,locked[k]+available[k]]));
 const attainable=recoveryFloor(requests,resources,total,minimum);
 const target=Math.min(minimum,attainable.maximum);
 const amount=scheduled?{...locked}:recoveryFloor(requests,resources,available,target).shortage;
 return {before:before.maximum,attainable:attainable.maximum,target,amount,
   reason:scheduled?"scheduled":Object.values(amount).some(Boolean)?"minimum":"retain"};
}

// One shared balance per week. A shift, once opened, stays with that hospital.
function sharedRecoveryPlan(seed,report,reserve,resources,policy="rotate",minimum=0,hold=null){
 if(!["rotate","oldest","cheapest","floor","hold","adaptive"].includes(policy))throw RangeError("Unknown allocation policy");
 const {counts,weeks,calendar}=report;
 if(!Array.isArray(resources)||resources.length!==4||counts.length!==4||
    calendar.some(row=>row.length!==4))throw RangeError("Expected four hospitals");
 const common=resources[0];
 const remaining={...common.grant};
 const queues=Array.from({length:4},(_,i)=>{
   const f=resources[i];
   recoveryAccount(f,i+1);
   if(f.credits!==common.credits||f.networkSlots!==common.networkSlots||
      ["slots","credits","shifts"].some(k=>f.grant[k]!==common.grant[k]))
     throw RangeError("Conflicting shared balances");
   return recoveryQueue(seed,i+1,counts[i],weeks,calendar.map(row=>row[i]),reserve);
 });
 const keys=["credits","shifts","slots"];
 const adaptive=policy==="adaptive";
 if(policy==="hold"||adaptive){
   if(!hold||!weeks.slice(1,-1).includes(hold.week)||keys.some(k=>
     !Number.isInteger(hold[k])||hold[k]<0||hold[k]>remaining[k]))
     throw RangeError("Invalid held resources or release week");
   for(const k of keys)remaining[k]-=hold[k];
 }else if(hold!==null)throw RangeError("Reservation requires the hold policy");
 const useFloor=policy==="floor"||policy==="hold"||adaptive;
 const locked=Object.fromEntries(keys.map(k=>[k,hold?.[k]??0]));
 let steps=queues.map(q=>q.next());
 const rows=[];
 for(const [j,week] of weeks.slice(0,-1).entries()){
   const decision=adaptive?releaseDecision(resources,remaining,locked,steps.map(s=>s.value.requested),minimum,week===hold.week):null;
   if(hold)for(const k of keys){
     const amount=decision?decision.amount[k]:week===hold.week?locked[k]:0;
     if(amount<0||amount>locked[k])throw Error("Release exceeds held resources");
     locked[k]-=amount;
     remaining[k]+=amount;
   }
   const held={...locked};
   const opening={...remaining};
   let credits=common.credits,slots=common.networkSlots;
   const sites=steps.map(({value:{requested}},i)=>({site:i+1,requested,served:0,spent:0,
     used:{credits:0,slots:0,shifts:0},binding:[]}));
   const first=j%4;
   const floor=recoveryFloor(sites.map(a=>a.requested),resources,remaining,minimum);
   if(hold&&week<hold.week){
     const unlocked=Object.fromEntries(keys.map(k=>[k,remaining[k]+held[k]]));
     floor.ifReleased=recoveryFloor(sites.map(a=>a.requested),resources,unlocked,minimum);
   }
   const protectedCount=useFloor?Math.min(minimum,floor.maximum):0;
   // Reconsider the eligible heads after every booking. Ties rotate by service count.
   const rank=i=>policy==="oldest"?steps[i].value.due[sites[i].served]:
     sites[i].served<protectedCount?0:
     policy==="cheapest"||useFloor?resources[i].price:0;
   let advanced;
   do{
     advanced=false;
     const order=[0,1,2,3].filter(i=>sites[i].served<sites[i].requested);
     order.sort((i,k)=>rank(i)-rank(k)||sites[i].served-sites[k].served||
       (i+4-first)%4-(k+4-first)%4);
     for(const i of order){
       const a=sites[i],f=resources[i];
       const shift=Number(a.served>=f.staff+a.used.shifts*f.throughput);
       const extra=Number(!slots||a.served>=f.siteSlots);
       const charge=Math.max(0,f.price-credits);
       if(shift>remaining.shifts||extra>remaining.slots||charge>remaining.credits)continue;
       remaining.shifts-=shift;
       remaining.slots-=extra;
       remaining.credits-=charge;
       credits-=f.price-charge;
       slots-=1-extra;
       a.used.shifts+=shift;
       a.used.slots+=extra;
       a.used.credits+=charge;
       a.spent+=f.price;
       a.served++;
       advanced=true;
       break;
     }
   }while(advanced);
   for(const [i,a] of sites.entries()){
     if(a.served===a.requested)continue;
     const f=resources[i];
     if(f.price>credits+remaining.credits)a.binding.push("credits");
     if(!remaining.slots&&(!slots||a.served>=f.siteSlots))a.binding.push("slots");
     if(!remaining.shifts&&a.served>=f.staff+a.used.shifts*f.throughput)a.binding.push("staff");
   }
   floor.gaps=sites.map((a,i)=>Math.max(0,floor.targets[i]-a.served));
   if(sites.some(a=>a.served<Math.min(protectedCount,a.requested)))
     throw Error("Feasible recovery minimum was not delivered");
   steps=queues.map((q,i)=>q.next(sites[i]));
   const sum=key=>sites.reduce((n,a)=>n+a[key],0);
   rows.push({week,first:first+1,budget:{floor,sites,requested:sum("requested"),served:sum("served"),
     spent:sum("spent"),binding:[...new Set(sites.flatMap(a=>a.binding))],remaining:{...remaining},
     regularLeft:{credits,slots},...(hold?{opening,held,released:decision?Object.values(decision.amount).some(Boolean):week===hold.week,
       ...(decision?{decision}:{}),
       totalLeft:Object.fromEntries(keys.map(k=>[k,remaining[k]+held[k]]))}:{})}});
 }
 const plans=steps.map(s=>s.value);
 for(const [j,row] of rows.entries()){
   const parts=plans.map(p=>p.rows[j]);
   for(const k of ["missed","superseded","recovered"])row[k]=parts.flatMap(r=>r[k]);
   for(const k of ["waiting","regular","starting"])row[k]=parts.reduce((n,r)=>n+r[k],0);
   row.sites=parts.map(({budget,...rest})=>rest);
 }
 return {site:0,policy,reserve,rows,remaining,masks:Object.assign({},...plans.map(p=>p.masks)),pending:plans.flatMap(p=>p.pending)};
}

function queueOutcomes(plan,weeks){
 const recovered=plan.rows.flatMap(r=>r.recovered);
 const missed=plan.rows.reduce((n,r)=>n+r.missed.length,0);
 const replaced=plan.rows.reduce((n,r)=>n+r.superseded.length,0);
 const waiting=plan.pending.length;
 // Integrate outstanding appointments to the held-out forecast, including unresolved waits.
 const waitWeeks=plan.rows.reduce((n,r,j)=>n+r.waiting*(weeks[j+1]-r.week),0);
 const completedWeeks=recovered.reduce((n,r)=>n+r.delay,0);
 const openWeeks=plan.pending.reduce((n,r)=>n+weeks.at(-1)-r.due,0);
 const replacedWeeks=plan.rows.reduce((n,r)=>n+r.superseded.reduce((s,x)=>s+r.week-x.due,0),0);
 if(waitWeeks!==completedWeeks+openWeeks+replacedWeeks||missed!==waiting+replaced+recovered.length)
   throw Error("Appointment ledger mismatch");
 return {missed,recovered:recovered.length,distinct:new Set(recovered.map(r=>r.id)).size,replaced,waiting,
   waitWeeks,openWeeks,replacedWeeks,meanDelay:recovered.length?completedWeeks/recovered.length:null,
   spent:plan.rows.every(r=>r.budget)?plan.rows.reduce((n,r)=>n+r.budget.spent,0):null};
}

// Pair by original due week as a path can miss more than one appointment.
function reservationChanges(floor,held){
 const index=plan=>new Map(plan.rows.flatMap(row=>row.recovered.map(({id,due})=>
   [id+"-"+due,{id,due,week:row.week}])));
 const immediate=index(floor),later=index(held);
 const counts={gained:0,lost:0,earlier:0,delayed:0,unchanged:0},changes=[];
 for(const key of new Set([...immediate.keys(),...later.keys()])){
   const a=immediate.get(key),b=later.get(key);
   const kind=!a?"gained":!b?"lost":a.week<b.week?"delayed":a.week>b.week?"earlier":"unchanged";
   counts[kind]++;
   if(kind!=="unchanged")changes.push({id:(a??b).id,due:(a??b).due,kind,
     floorWeek:a?.week??null,heldWeek:b?.week??null});
 }
 return {counts,changes};
}

function* recoveryStudy(inputs,report,site,reserve,resources=null,minimum=0,hold=null){
 const cohort=typeof module==="undefined"?{jointCohortData,jointBatch}:require("./joint_cohort");
 const trace=typeof module==="undefined"?visitTrace:require("./visit_access").visitTrace;
 const {weeks,counts,calendar}=report;
 const shared=site===0;
 if(shared)hold??={week:weeks.at(-2),credits:0,shifts:0,slots:0};
 const slots=shared?calendar:calendar.map(row=>row[site-1]);
 const root=(inputs.seed-cohort.jointBatch(0,inputs.batch).seed)>>>0;
 const batches=[];
 let selected;
 for(let batch=1;batch<=5;batch++){
   yield batch;
   const seeds=cohort.jointBatch(root,batch);
   const settings={...inputs,...seeds};
   const {model,reading}=cohort.jointCohortData(settings);
   if(model.linked.length!==weeks.length||model.linked.some((v,j)=>v.week!==weeks[j]))
     throw Error("Recovery calendar mismatch");
   // Consume every draw in the same order as the main cohort, including the other sites.
   const visits=weeks.map((week,j)=>model.paths.map(path=>({week,sizes:path[j].map(reading)})));
   const plan=shared?sharedRecoveryPlan(seeds.seed,report,reserve,resources,"rotate",minimum):
     recoveryPlan(seeds.seed,site,counts[site-1],weeks,slots,reserve,resources);
   const base=shared?sharedRecoveryPlan(seeds.seed,report,0,resources):
     recoveryPlan(seeds.seed,site,counts[site-1],weeks,slots,0);
   const plans=shared?[plan,...["oldest","cheapest","floor"].map(key=>sharedRecoveryPlan(seeds.seed,report,reserve,resources,key,minimum))]:[plan];
   if(shared)for(const key of ["hold","adaptive"])plans.push(sharedRecoveryPlan(seeds.seed,report,reserve,resources,key,minimum,hold));
   if(batch===inputs.batch)selected={plan,baseline:base,...(shared?{oldest:plans[1],cheapest:plans[2],floor:plans[3],hold:plans[4],adaptive:plans[5],earlyRelease:reservationChanges(plans[4],plans[5]),reservation:reservationChanges(plans[3],plans[4])}:{})};
   const empty=()=>[0,1,2].map(()=>({before:0,after:0,widthBefore:0,widthAfter:0,insideBefore:0,insideAfter:0}));
   const scores=plans.map(candidate=>({changed:0,metrics:empty(),policy:candidate.policy,
     outcomes:queueOutcomes(candidate,weeks),
     sites:Array.from({length:shared?4:1},(_,i)=>({site:shared?i+1:site,changed:0,metrics:empty()}))}));
   for(let i=shared?0:site-1;i<2000;i+=shared?1:4){
     if((shared?i%200:(i-site+1)%400)===0)yield batch;
     const sample={visits:visits.map(column=>column[i])};
     const original=base.masks[i+1];
     const before=trace(settings,sample,original).at(-1).forecast;
     const cache=new Map([[original.join(),before]]);
     plans.forEach((candidate,k)=>{
       const mask=candidate.masks[i+1],key=mask.join();
       const local=scores[k].sites[shared?i%4:0];
       if(key!==original.join()){scores[k].changed++;local.changed++;}
       if(!cache.has(key))cache.set(key,trace(settings,sample,mask).at(-1).forecast);
       const after=cache.get(key);
       local.metrics.forEach((a,m)=>{
         const truth=model.paths[i].at(-1)[m],b=before[m],f=after[m];
         a.before+=Math.abs(b.mean-truth)/500;
         a.after+=Math.abs(f.mean-truth)/500;
         a.widthBefore+=(b.high-b.low)/500;
         a.widthAfter+=(f.high-f.low)/500;
         a.insideBefore+=Number(b.low<=truth&&truth<=b.high);
         a.insideAfter+=Number(f.low<=truth&&truth<=f.high);
       });
     });
   }
   for(const {metrics,sites} of scores)for(const local of sites)metrics.forEach((m,k)=>{
     for(const key of Object.keys(m))m[key]+=local.metrics[k][key]/(key.startsWith("inside")?1:sites.length);
   });
   const {changed,metrics,sites,outcomes}=scores[0];
   batches.push({...seeds,changed,metrics,outcomes,...(shared?{sites,alternatives:scores.slice(1)}:{})});
 }
 return {site,reserve,slots,selected,batches,resources,...(shared?{minimum,hold}:{}),
   units:"Wait weeks sum appointment time through recovery, replacement or final forecast. Fixed rotating bookings. Before uses zero extra slots. After uses up to the requested reserve per restored visit. When resources are provided, original spare capacity renews per visit and supplemental credits, whole shifts and slots are finite across visits. Weeks, absolute error and interval width in millimetres, inside counts for nominal 80% intervals out of 500 per site or 2000 across all four hospitals (site 0)."};
}
if(typeof module!=="undefined")module.exports={reservationChanges,queueOutcomes,sharedRecoveryPlan,recoveryPlan,recoveryStudy,recoveryResources,recoveryAccount};

function recoveryControls(){
 return '<h3>Recover missed appointments</h3>'+
   '<p>This experiment keeps the original rotating appointments on the calendar. Missed bookings wait in order. A new booking for the same path replaces its older request. Once regular capacity returns, extra local slots can serve the queue. Delayed scans use the new week’s reading. No recovery occurs during the held-out week.</p>'+
   '<label>Hospital <select id="recoverySite"><option>1</option><option>2</option><option>3</option><option>4</option><option value="0">All four · shared pool</option></select></label> '+
   '<label>Maximum catch-up scans per hospital per restored visit <input type="number" required min="0" max="500" step="1" value="50" id="reserveSlots"></label>'+
   '<div id="recoveryFloorControl" hidden><label>Minimum catch-up scans per eligible hospital <input type="number" id="recoveryFloor" required min="0" max="500" value="25"></label>'+
   '<p>The minimum is capped by each hospital’s eligible requests and the visit maximum. The Floor rule secures the largest feasible share up to this minimum, then favors lower prices. Funding renews only as described below.</p></div>'+
   '<p>Original commitments include late transfers. Remaining local staff, credits and regular slots renew each visit. Add a one-time pool for the whole replay. Each supplemental slot extends both hospital and network limits by one scan. An extra shift expires at the end of the visit when first used.</p>'+
   '<label>Extra credits <input id="recoverCredits" type="number" required min="0" max="20000" value="0"></label> '+
   '<label>Extra shifts <input id="recoverShifts" type="number" required min="0" max="3000" value="0"></label> '+
   '<label>Extra slots <input id="recoverSlots" type="number" required min="0" max="3000" value="0"></label>'+
   '<div id="holdPanel" hidden><h3>Reserve for a later visit</h3>'+
   '<p>Hold uses the same minimum rule as Floor. Set aside part of the extra pool until the start of the chosen week. Adaptive starts with the same reservation. It releases only what is needed to raise the current minimum toward its target, then unlocks any balance on the scheduled date. Regular resources remain available.</p>'+
   '<label>Release week <select id="holdWeek"></select></label> '+
   '<label>Credits held <input type="number" id="holdCredits" required min="0" value="0"></label> '+
   '<label>Shifts held <input type="number" id="holdShifts" required min="0" value="0"></label> '+
   '<label>Slots held <input type="number" id="holdSlots" required min="0" value="0"></label></div>'+
   '<p id="recoverLimits"></p>'+
   '<button id="recoverRun">Replay five batches</button><div id="recoverOutput" aria-live="polite"></div>'+outageControls();
}
let recoveryRevision=0;
function clearRecovery(){
 clearOutages();
 recoveryRevision++;
 el("recoverRun").disabled=true;
 el("recoverRun").onclick=el("recoverySite").onchange=el("reserveSlots").oninput=null;
 for(const id of ["recoverCredits","recoverShifts","recoverSlots"])el(id).oninput=null;
 el("recoveryFloor").oninput=null;
 el("holdPanel").hidden=true;
 el("holdWeek").onchange=null;
 for(const id of ["holdCredits","holdShifts","holdSlots"])el(id).oninput=null;
 el("recoveryFloorControl").hidden=true;
 el("recoverLimits").replaceChildren();
 el("recoverOutput").replaceChildren();
}
function bindRecovery(report,inputs,table,samples,study){
 const credits=el("recoverCredits"),shifts=el("recoverShifts"),slots=el("recoverSlots");
 const minimum=el("recoveryFloor");
 const release=el("holdWeek"),held=[el("holdCredits"),el("holdShifts"),el("holdSlots")];
 release.replaceChildren(...report.weeks.slice(1,-1).map(w=>new Option(w,w)));
 release.value=String(report.weeks.at(-2));
 const reservation=()=>({week:Number(release.value),credits:held[0].valueAsNumber,
   shifts:held[1].valueAsNumber,slots:held[2].valueAsNumber});
 const funding=()=>{
   const grant={credits:credits.valueAsNumber,shifts:shifts.valueAsNumber,slots:slots.valueAsNumber};
   return site.value==="0"?[1,2,3,4].map(i=>recoveryResources(study,i,grant)):recoveryResources(study,Number(site.value),grant);
 };
 const run=el("recoverRun"),site=el("recoverySite"),reserve=el("reserveSlots"),out=el("recoverOutput");
 function reset(){
   recoveryRevision++;
   clearOutages();
   report.recovery=null;
   minimum.disabled=el("recoveryFloorControl").hidden=site.value!=="0";
   el("holdPanel").hidden=minimum.disabled;
   held.forEach((x,i)=>{x.disabled=minimum.disabled;x.max=[credits,shifts,slots][i].value;});
   run.disabled=[reserve,credits,shifts,slots,minimum,...held].some(x=>!x.disabled&&!x.validity.valid);
   const f=funding();
   if(Array.isArray(f)){
     el("recoverLimits").innerHTML="<p>All four hospitals share "+f[0].credits+" unspent credits and "+f[0].networkSlots+" regular network slots per visit, plus one supplemental pool. Compare rotating turns, oldest missed appointment first and lowest scan price first. Ties favor hospitals with fewer bookings this visit, then rotating order. A started shift stays at its hospital.</p>"+
       table(["Site","Staff scans","Slots","Price"],f.map(r=>[r.site,r.staff,r.siteSlots,r.price]));
   }else el("recoverLimits").textContent="Per visit before extras · "+f.staff+" scans of spare local staff time · "+f.credits+" unspent credits · "+f.networkSlots+" network slots · "+f.siteSlots+" hospital slots. Each scan costs "+f.price+" credits. Each shift covers "+f.throughput+" scans.";
   out.textContent=run.disabled?"Use whole numbers within the input limits. Held amounts cannot exceed the extra pool.":"";
 }
 reset();
 release.onchange=reset;
 held.forEach(x=>x.oninput=reset);
 site.onchange=reserve.oninput=minimum.oninput=credits.oninput=shifts.oninput=slots.oninput=reset;
 function draw(){
   const result=report.recovery;
   if(!result)return;
   const m=el("visitMetric").selectedIndex;
   const shared=result.site===0;
   const choice=result.view??"rotate";
   const {baseline}=result.selected;
   const plan=choice==="rotate"?result.selected.plan:result.selected[choice];
   const batchRows=result.batches.map(b=>choice==="rotate"?b:{...b,...b.alternatives.find(a=>a.policy===choice)});
   const total=plan.rows.flatMap(r=>r.recovered.map(x=>({...x,week:r.week})));
   const replaced=plan.rows.reduce((n,r)=>n+r.superseded.length,0);
   const waiting=plan.pending.length;
   const fmt=x=>x.toFixed(3);
   const names=["Turns","Oldest","Price","Floor","Hold","Adaptive"];
   const batch=result.batches[inputs.batch-1];
   const policies=shared?[batch,...batch.alternatives]:[];
   const comparison=shared?'<h3>Matched recovery policies</h3>'+
     '<p>Batch '+inputs.batch+' · same resources and synthetic paths. Served counts recovered appointments. Wait sums weeks across all missed appointments until recovery, replacement or the final forecast.</p>'+
     table(["Rule","Served","Pending","Wait"],policies.map(({outcomes:a},i)=>[names[i],a.recovered,a.waiting,a.waitWeeks]))+
     '<p>Access counts distinct paths with a recovered appointment. Delay averages weeks for recovered appointments only. Spending is in credits.</p>'+
     table(["Rule","Access","Delay","Spent"],policies.map(({outcomes:a},i)=>[names[i],a.distinct,a.meanDelay===null?"—":fmt(a.meanDelay),a.spent]))+
     '<p>'+el("visitMetric").selectedOptions[0].textContent+' · mean absolute error and mean interval width in millimetres across five batches. Inside counts simulated sizes inside the nominal 80% interval out of 10,000.</p>'+
     table(["Rule","Error","Width","Inside"],names.map((name,i)=>{
       const values=result.batches.map(b=>(i?b.alternatives[i-1]:b).metrics[m]);
       const sum=key=>values.reduce((n,a)=>n+a[key],0);
       return [name,fmt(sum("after")/5),fmt(sum("widthAfter")/5),sum("insideAfter")];
     }))+
     '<label>Inspect rule <select id="recoveryPolicy"><option value="rotate">Rotating turns</option><option value="oldest">Oldest request</option><option value="cheapest">Lowest price</option><option value="floor">Minimum then price</option><option value="hold">Reserve for later</option><option value="adaptive">Adaptive release</option></select></label>':"";
   const delta=result.selected.reservation?.counts;
   const comparisonText=choice==="hold"?'<p>Compared with Floor · '+delta.gained+' recovered only with Hold · '+delta.lost+' recovered only with Floor · '+delta.delayed+' delayed · '+delta.earlier+' earlier · '+delta.unchanged+' unchanged. Each appointment is matched by path and due week.</p>'+
     '<p>Held until week '+result.hold.week+' · '+result.hold.credits+' credits · '+result.hold.shifts+' shifts · '+result.hold.slots+' slots. Opening balances below exclude held resources until release.</p>'+
     table(["Week","Credits","Shifts","Slots"],plan.rows.map(r=>[r.week,r.budget.opening.credits,r.budget.opening.shifts,r.budget.opening.slots])):"";
   const early=result.selected.earlyRelease?.counts;
   const releaseLog=choice==="adaptive"?'<p>Compared with fixed release · '+early.gained+' recovered only with Adaptive · '+early.lost+' only with Hold · '+early.earlier+' earlier · '+early.delayed+' delayed · '+early.unchanged+' unchanged.</p>'+
     '<p>Resources unlocked each visit. The scheduled release is week '+result.hold.week+'.</p>'+
     table(["Week","Credits","Shifts","Slots"],plan.rows.map(r=>{
       const a=r.budget.decision.amount;
       return [r.week,a.credits,a.shifts,a.slots];
     }))+
     '<p>Highest common catch-up count before and after release, capped by eligible demand.</p>'+
     table(["Week","Before","After","Reason"],plan.rows.map(r=>{
       const d=r.budget.decision;
       return [r.week,d.before,r.budget.floor.maximum,d.reason];
     })):"";
   const eligible=shared?plan.rows.filter(r=>r.budget.requested):[];
   const access=eligible.length?'<p>Minimum target · '+result.minimum+' per eligible hospital per visit. Max is the highest common target supported at the start of that visit, capped by demand. Gap counts missing scans across sites under the inspected rule.</p>'+
     table(["Week","Max","Gap","Feasible"],eligible.map(r=>{
       const f=r.budget.floor;
       return [r.week,f.maximum,f.gaps.reduce((n,x)=>n+x,0),f.feasible?"Yes":"No"];
     }))+
     eligible.map(r=>{
       const f=r.budget.floor,s=f.shortage;
       const unlocked=f.ifReleased;
       const note=unlocked&&!f.feasible?"<br>Releasing all held resources now would allow a maximum of "+unlocked.maximum+
         ". Remaining shortfall · "+unlocked.shortage.credits+" credits · "+unlocked.shortage.shifts+" shifts · "+unlocked.shortage.slots+" slots.":"";
       return '<p>Week '+r.week+' · target gaps at hospitals 1–4 · '+f.gaps.join(" / ")+
         (f.feasible?".":"<br>Extra resources needed at this visit · "+s.credits+" credits · "+s.shifts+" "+(s.shifts===1?"shift":"shifts")+" · "+s.slots+" slots.")+note+'</p>';
     }).join(""):"";
   const overview=shared?'<p>Selected batch · recovery across four hospitals. Waiting counts unresolved bookings at the final forecast.</p>'+
     table(["Site","Recovered","Waiting","Spent"],batchRows[inputs.batch-1].sites.map(({site},i)=>[
       site,plan.rows.reduce((n,r)=>n+r.budget.sites[i].served,0),plan.rows.at(-1).sites[i].waiting,
       plan.rows.reduce((n,r)=>n+r.budget.sites[i].spent,0)]))+
     table(["Site","Without","With"],batchRows[inputs.batch-1].sites.map(({site,metrics})=>[site,fmt(metrics[m].before),fmt(metrics[m].after)]))+
     '<p>Site errors show final mean absolute error in millimetres for 500 paths per hospital.</p>':"";
   out.innerHTML=comparison+comparisonText+releaseLog+access+'<p>'+total.length+' recovered · '+replaced+' replaced · '+waiting+' still waiting. Without extra slots, '+baseline.pending.length+' still waiting. '+
     (total.length?'Mean delay among recovered appointments · '+(total.reduce((n,r)=>n+r.delay,0)/total.length).toFixed(1)+' weeks.':'')+'</p>'+
     table(["Week","Missed","Recovered","Waiting"],plan.rows.map(r=>[r.week,r.missed.length,r.recovered.length,r.waiting]))+
     '<p>Recovery spending · '+plan.rows.reduce((n,r)=>n+r.budget.spent,0)+' credits. Extra pool left · '+plan.remaining.credits+' credits · '+plan.remaining.shifts+' shifts · '+plan.remaining.slots+' slots.</p>'+
     table(["Week","Requested","Spent","Limit"],plan.rows.map(r=>[r.week,r.budget.requested,r.budget.spent,r.budget.binding.join(", ")||"—"]))+
     '<p>Spent counts all recovery credits. Limit identifies resources that reduced the requested scans.</p>'+
     overview+'<p>'+el("visitMetric").selectedOptions[0].textContent+' · final mean absolute error in millimetres across '+(shared?2000:500)+' paths per batch. Width shows mean 80% interval width without → with extra slots.</p>'+
     table(["Batch","Without","With","Width"],batchRows.map(b=>{
       const a=b.metrics[m];
       return [b.batch,fmt(a.before),fmt(a.after),fmt(a.widthBefore)+' → '+fmt(a.widthAfter)];
     }));
   if(shared){
     const select=el("recoveryPolicy");
     select.value=choice;
     select.onchange=()=>{result.view=select.value;delete result.example;draw();};
   }
   if(!total.length)return;
   const label=document.createElement("label"),pick=document.createElement("select"),details=document.createElement("div");
   pick.id="recoveredPath";
   label.append("Recovered appointment ",pick);
   for(const [index,x] of total.entries())pick.add(new Option("Path "+x.id+" · "+x.due+" → "+x.week,index));
   out.append(label,details);
   pick.selectedIndex=result.example?.index??0;
   function show(){
     const index=pick.selectedIndex,appointment=total[index],id=appointment.id,sample=samples[id-1];
     const before=visitTrace(inputs,sample,baseline.masks[id]),after=visitTrace(inputs,sample,plan.masks[id]);
     result.example={index,appointment,before,after,truth:sample.truth,...(shared?{policy:choice}:{})};
     const cell=t=>fmt(t.forecast[m].mean)+"<br><small>"+(t.observed?"Scan":"No scan")+"</small>";
     details.innerHTML="<p>Batch "+inputs.batch+" · forecast before each visit in millimetres. Truth is the hidden simulated size.</p>"+
       table(["Week","Without","With","Truth"],before.map((t,j)=>[t.week,cell(t),cell(after[j]),fmt(sample.truth[j][m])]));
   }
   pick.onchange=show;
   show();
 }
 run.onclick=async()=>{
   const revision=recoveryRevision;
   run.disabled=true;
   const g=recoveryStudy(inputs,report,Number(site.value),reserve.valueAsNumber,funding(),minimum.disabled?0:minimum.valueAsNumber,minimum.disabled?null:reservation());
   let r=g.next();
   while(!r.done){
     out.textContent="Replaying batch "+r.value+" of 5";
     await new Promise(resolve=>setTimeout(resolve,0));
     if(revision!==recoveryRevision)return;
     r=g.next();
   }
   report.recovery=r.value;
   if(r.value.site===0)redrawOutages=bindOutages(inputs,report,samples,table);
   draw();
 };
 let redrawOutages=null;
 return ()=>{draw();if(report.recovery?.site===0)redrawOutages?.();};
}
