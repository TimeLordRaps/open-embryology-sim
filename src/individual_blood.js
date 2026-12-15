"use strict";
const bloodFixture=typeof module==="undefined"?readMaternal:require("./maternal").readMaternal;

// Join on the original encounter number, never on the sorted pack queue index.
// Only the supply-adjusted release can reveal the current measurement.
function individualBlood(replay,supply,reader=bloodFixture){
 const {choice,arrival,selected}=replay;
 const job=selected.snapshot.services.find(s=>s.name==="Blood count");
 const row=supply?.rows.find(r=>r.caseNumber===choice.number);
 if(!job){
   if(row||selected.site)throw Error("Inconsistent blood count assignment.");
   return {status:"Unassigned",observed:null,release:null};
 }
 if(!row||row.site!==job.site||row.planned!==job.start+arrival||
    (row.start===null)!==(row.source===null)||
    (row.start!==null&&(!Number.isInteger(row.start)||row.start<row.planned)))
   throw Error("Pack replay does not match this blood count.");
 const start=row.start===null?null:row.start-arrival;
 const release=start===null?null:start+(job.finish-job.start);
 const observed=release!==null&&choice.hour>=release?reader(choice.name,selected.snapshot.week)??null:null;
 if(observed!==null&&(!Number.isFinite(observed)||observed<0))throw Error("Invalid fictional concentration.");
 const status=start===null?"No pack":choice.hour<job.eligible?"Referral":
   choice.hour<job.start?"Queued":choice.hour<start?"Delayed":choice.hour<release?"Reporting":
   observed===null?"No recorded value":"Available";
 return {site:job.site,source:row.source,plannedRelease:job.finish,start,release,status,
   observed,measurement:"Maternal hemoglobin",unit:"grams per litre"};
}
if(typeof module!=="undefined")module.exports={individualBlood};

// Encounter-relative hours, including the endpoint. Count schedules, never impute a reading.
function diagnosticReadiness(replay,blood,deadline,maxHours){
 const {choice,selected}=replay;
 if(![choice.hour,deadline,maxHours].every(h=>Number.isSafeInteger(h)&&h>=0)||maxHours>168)
   throw RangeError("Invalid diagnostic timing");
 const scan=selected.release,lab=blood.release;
 if([scan,lab].some(h=>h!==null&&(!Number.isSafeInteger(h)||h<0)))throw Error("Invalid report release");
 function at(hour,bloodHour){
   const counts={both:0,scanOnly:0,bloodOnly:0,neither:0};
   for(let hold=0;hold<=maxHours;hold++){
     const s=scan!==null&&scan+hold<=hour,b=bloodHour!==null&&bloodHour<=hour;
     counts[s?(b?"both":"scanOnly"):(b?"bloodOnly":"neither")]++;
   }
   return counts;
 }
 const planned=at(deadline,blood.plannedRelease??null);
 const constrained=at(deadline,lab);
 return {review:choice.hour,deadline,maxHours,total:maxHours+1,
   scanStatus:selected.snapshot.scanStatus,bloodStatus:blood.status,
   current:at(choice.hour,lab),planned,constrained,
   lost:planned.both-constrained.both,
   earliestBoth:scan===null||lab===null?null:Math.max(scan,lab)};
}
if(typeof module!=="undefined")module.exports.diagnosticReadiness=diagnosticReadiness;

// Group by origin so that referrals and unassigned encounters retain a denominator.
function networkReadiness(input,out,supply,maxHours){
 if(!Number.isInteger(maxHours)||maxHours<0||maxHours>168)throw RangeError("Invalid scan delay");
 const entries=out.selected?.encounters??[],stock=supply?.rows??[];
 const byNumber=rows=>new Map(rows.map(r=>[r.caseNumber,r]));
 const jobs=byNumber(entries),packs=byNumber(stock),missing=new Set(out.unavailable);
 if(jobs.size!==entries.length||packs.size!==stock.length||jobs.size!==packs.size||
    missing.size!==out.unavailable.length||jobs.size+missing.size!==input.cases.length)
   throw Error("Unmatched network assignments");
 const origins=new Map();
 const rows=input.cases.map(({origin,arrival,deadline},i)=>{
   const number=i+1,c=jobs.get(number),pack=packs.get(number);
   if(!origins.has(origin))origins.set(origin,{origin,encounters:0,unassigned:0,referred:0,noPack:0,planned:0,both:0,scanOnly:0,bloodOnly:0,neither:0,lost:0});
   const group=origins.get(origin);
   group.encounters++;
   if(!c){
     if(!missing.has(number)||pack)throw Error("Missing encounter");
     group.unassigned++;
     return {number,origin,assigned:false};
   }
   const scan=c.items.find(j=>j.name==="Ultrasound"),lab=c.items.find(j=>j.name==="Blood count");
   if(!scan||!lab||missing.has(number)||c.arrival!==arrival||c.due!==arrival+deadline||
      !pack||pack.site!==lab.site||pack.planned!==lab.start||pack.due!==c.due||
      (pack.start===null)!==(pack.source===null)||pack.start!==null&&(!Number.isSafeInteger(pack.start)||pack.start<lab.start))
     throw Error("Mismatched network report");
   const blood=pack.start===null?null:pack.start+lab.finish-lab.start;
   const scans=Math.min(maxHours+1,Math.max(0,c.due-scan.finish+1));
   const labs=blood!==null&&blood<=c.due?maxHours+1:0;
   const both=Math.min(scans,labs),planned=lab.finish<=c.due?scans:0;
   const counts={planned,both,scanOnly:scans-both,bloodOnly:labs-both,neither:maxHours+1-Math.max(scans,labs),lost:planned-both};
   for(const k of Object.keys(counts))group[k]+=counts[k];
   if(scan.site!==origin||lab.site!==origin)group.referred++;
   if(blood===null)group.noPack++;
   return {number,origin,assigned:true,scanSite:scan.site,bloodSite:lab.site,due:c.due,scan:scan.finish,blood,counts};
 });
 return {maxHours,origins:[...origins.values()],rows};
}
if(typeof module!=="undefined")module.exports.networkReadiness=networkReadiness;

// Counterfactual placement before opening. Depot, roads and visit assignments stay fixed.
function compareOpeningStock(input,out,settings,maxHours,limit=8,ranked=false){
 if(!out.selected||!Number.isInteger(limit)||limit<0||limit>8)throw RangeError("Invalid placement study");
 const replay=typeof module==="undefined"?supplyReplay:require("./supply_replay").supplyReplay;
 const supply=replay(out.selected,input.lanes,settings);
 const base=networkReadiness(input,out,supply,maxHours);
 const [a,b,c]=supply.ledger.map(s=>s.opening),total=a+b+c;
 const candidates=[];
 for(let h=Math.max(0,a-limit);h<=Math.min(1000,a+limit);h++){
   for(let v=Math.max(0,b-limit);v<=Math.min(1000,b+limit);v++){
     const r=total-h-v;
     const moved=Math.max(Math.abs(h-a),Math.abs(v-b),Math.abs(r-c));
     if(r<0||r>1000||moved>limit)continue;
     const opening={Harbor:h,Valley:v,Ridge:r};
     const next=networkReadiness(input,out,replay(out.selected,input.lanes,{...settings,opening}),maxHours);
     let both=0,gained=0,lost=0,bloodLost=0;
     const changes=[];
     for(const [i,row] of next.rows.entries()){
       if(!row.assigned)continue;
       const old=base.rows[i],delta=row.counts.both-old.counts.both;
       const before=old.blood!==null&&old.blood<=old.due,after=row.blood!==null&&row.blood<=row.due;
       both+=row.counts.both;
       gained+=Math.max(0,delta);lost+=Math.max(0,-delta);
       if(before&&!after)bloodLost++;
       if(before!==after)changes.push({number:row.number,origin:row.origin,bloodSite:row.bloodSite,before,after,delta});
     }
     candidates.push({opening,moved,both,gained,lost,bloodLost,changes});
   }
 }
 candidates.sort((x,y)=>y.both-x.both||x.bloodLost-y.bloodLost||x.lost-y.lost||x.moved-y.moved);
 if(ranked)return candidates;
 const current=candidates.find(x=>!x.moved),protectedPlan=candidates.find(x=>!x.bloodLost);
 return {total,limit,maxHours,current,best:candidates[0],protectedPlan,tested:candidates.length,
   exhaustive:limit>=Math.max(...[a,b,c].map(n=>Math.max(n-Math.max(0,total-2000),Math.min(total,1000)-n)))};
}
if(typeof module!=="undefined")module.exports.compareOpeningStock=compareOpeningStock;

// Freeze each placement's scheduled shipment before exposing it to a demand trial.
function stressOpeningStock(input,out,settings,placement,extra,burstHour){
 const tools=typeof module==="undefined"?{requestTrials,packStarts,supplyReplay}:
   {...require("./demand"),...require("./supply_replay")};
 const trials=tools.requestTrials(out.selected,input.lanes,extra,burstHour,true);
 const jobs=new Map(out.selected.encounters.map(c=>[c.caseNumber,{
   due:c.due,scan:c.items.find(j=>j.name==="Ultrasound").finish,
   duration:c.items.find(j=>j.name==="Blood count").hours
 }]));
 const plans=["current","best","protectedPlan"].map(key=>{
   const {opening}=placement[key];
   const {ledger}=tools.supplyReplay(out.selected,input.lanes,{...settings,opening});
   return {key,ledger};
 });
 function score(trial,{key,ledger},baseline){
     const timely=[],lost=[],gained=[],bySite=[],delayLosses=[];
     let both=0,extraFilled=0,extraTotal=0,unfilled=0;
     for(const route of ledger){
       const site=route.site;
       const local={site,shippedOriginal:0,shippedExtra:0,extraFilled:0,extraTotal:0,unfilled:0,timely:0,both:0};
       bySite.push(local);
       const starts=tools.packStarts(trial.starts[site],input.lanes[site],route);
       for(const [i,q] of trial.requests[site].entries()){
         if(q.burstNumber!==undefined){
           extraTotal++;local.extraTotal++;
           if(i<starts.length){extraFilled++;local.extraFilled++;if(i>=route.opening)local.shippedExtra++;}
           continue;
         }
         const job=jobs.get(q.caseNumber);
         if(i>=starts.length){unfilled++;local.unfilled++;continue;}
         if(i>=route.opening)local.shippedOriginal++;
         if(starts[i]+job.duration>job.due)continue;
         timely.push(q.caseNumber);local.timely++;
         const n=Math.max(0,Math.min(placement.maxHours+1,job.due-job.scan+1));
         both+=n;local.both+=n;
         // Delayed arrival propagates one hour per full group of lanes.
         if(i>=route.opening){
           const firstHour=job.due-job.duration-route.arrival-Math.floor((i-route.opening)/input.lanes[site])+1;
           if(firstHour<1)throw Error("Inconsistent depot deadline");
           delayLosses.push({caseNumber:q.caseNumber,site,firstHour,both:n});
         }
       }
     }
     const now=new Set(timely);
     if(!baseline)baseline=now;
     for(const n of baseline)if(!now.has(n))lost.push(n);
     for(const n of now)if(!baseline.has(n))gained.push(n);
     if(key!=="resilient"&&trial.label==="Scheduled"&&(both!==placement[key].both||lost.length!==placement[key].bloodLost))
       throw Error("Scheduled placement did not reproduce");
     delayLosses.sort((a,b)=>a.firstHour-b.firstHour||a.caseNumber-b.caseNumber);
     return {key,both,timely,lost,gained,unfilled,extraFilled,extraTotal,bySite,delayLosses};
 }
 const baseline=trials.map(t=>new Set(score(t,plans[0]).timely));
 const rows=trials.map((t,i)=>({label:t.label,results:plans.map(p=>score(t,p,baseline[i]))}));
 // Every on-time set is a prefix of the whole-hour delay range.
 const end=p=>new Map(p.delayLosses.map(x=>[x.caseNumber,x.firstHour-1]));
 function windows(current,p){
   const baseEnd=end(current),timely=new Set(p.timely),last=end(p);
   return current.timely.flatMap(caseNumber=>{
     const from=timely.has(caseNumber)?(last.get(caseNumber)??168)+1:0;
     const through=Math.min(168,baseEnd.get(caseNumber)??168);
     return from<=through?[{caseNumber,from,through}]:[];
   });
 }
 for(const row of rows)for(const result of row.results)
   result.displacementWindows=windows(row.results[0],result);
 let resilient=null,delayProtected=null;
 const candidates=compareOpeningStock(input,out,settings,placement.maxHours,placement.limit,true);
 for(const candidate of candidates){
   if(candidate.bloodLost)continue;
   const {ledger}=tools.supplyReplay(out.selected,input.lanes,{...settings,opening:candidate.opening});
   const plan={key:"resilient",ledger};
   const results=trials.map((t,i)=>score(t,plan,baseline[i]));
   if(results.some((p,i)=>p.lost.length||p.bySite.some(s=>s.extraFilled<rows[i].results[0].bySite.find(b=>b.site===s.site).extraFilled)))continue;
   results.forEach((p,i)=>{p.displacementWindows=windows(rows[i].results[0],p);});
   if(!resilient){
     resilient=candidate;
     plans.push(plan);
     rows.forEach((row,i)=>row.results.push(results[i]));
   }
   if(results.some(p=>p.displacementWindows.length))continue;
   if(!delayProtected){
     delayProtected=candidate;
     plans.push({key:"delayProtected",ledger});
     rows.forEach((row,i)=>row.results.push({...results[i],key:"delayProtected"}));
   }
   // Fixed site queues are independent. All routes cancelled checks the
   // remaining local-only obligations for every subset of cancelled routes.
   if(results.some((p,i)=>{
     const base=rows[i].results[0];
     const depot=new Set(base.delayLosses.map(x=>x.caseNumber));
     return p.delayLosses.some(x=>baseline[i].has(x.caseNumber)&&!depot.has(x.caseNumber))||
       p.bySite.some(s=>{
         const old=base.bySite.find(b=>b.site===s.site);
         return s.extraFilled-s.shippedExtra<old.extraFilled-old.shippedExtra;
       });
   }))continue;
   plans.push({key:"routeProtected",ledger});
   rows.forEach((row,i)=>row.results.push({...results[i],key:"routeProtected"}));
   return {extra,burstHour,plans,rows,resilient,delayProtected,routeProtected:candidate};
 }
 throw Error("Current placement must remain feasible");

}
if(typeof module!=="undefined")module.exports.stressOpeningStock=stressOpeningStock;


function sharedDepotDelay(stress,hours){
 if(!Number.isInteger(hours)||hours<0||hours>168)throw RangeError("Invalid shared depot delay");
 const rows=stress.rows.map(t=>{
   const results=t.results.map(p=>{
     const losses=p.delayLosses.filter(x=>x.firstHour<=hours);
     const lost=new Set(losses.map(x=>x.caseNumber));
     return {key:p.key,firstHour:p.delayLosses[0]?.firstHour??null,
       both:p.both-losses.reduce((n,x)=>n+x.both,0),timely:p.timely.filter(n=>!lost.has(n)),
       lost:[...lost]};
   });
   for(const r of results){
     const kept=new Set(r.timely);
     r.displaced=results[0].timely.filter(n=>!kept.has(n));
   }
   return {label:t.label,results};
 });
 return {hours,rows};
}
if(typeof module!=="undefined")module.exports.sharedDepotDelay=sharedDepotDelay;


// null means the original shipment never arrives. No reallocation after dispatch.
function independentDepotRoutes(stress,routes){
 const sites=["Harbor","Valley","Ridge"];
 if(!routes||Object.keys(routes).length!==3||sites.some(s=>!Object.hasOwn(routes,s)||
    routes[s]!==null&&(!Number.isInteger(routes[s])||routes[s]<0||routes[s]>168)))
   throw RangeError("Expected three route delays or cancellations");
 const rows=stress.rows.map(t=>{
   const results=t.results.map(p=>{
     const losses=p.delayLosses.filter(x=>routes[x.site]===null||routes[x.site]>=x.firstHour);
     const lost=new Set(losses.map(x=>x.caseNumber));
     const bySite=p.bySite.map(s=>{
       const failed=routes[s.site]===null;
       return {site:s.site,unfilled:s.unfilled+(failed?s.shippedOriginal:0),
         extraFilled:s.extraFilled-(failed?s.shippedExtra:0),extraTotal:s.extraTotal};
     });
     return {key:p.key,bySite,timely:p.timely.filter(n=>!lost.has(n)),lost:[...lost],
       both:p.both-losses.reduce((sum,x)=>sum+x.both,0)};
   });
   for(const r of results){
     const kept=new Set(r.timely);
     r.displaced=results[0].timely.filter(n=>!kept.has(n));
   }
   return {label:t.label,results};
 });
 return {routes:{...routes},rows};
}
if(typeof module!=="undefined")module.exports.independentDepotRoutes=independentDepotRoutes;

// One recovery dispatch for the current placement. Original shipments remain committed.
function backupDispatch(input,out,settings,placement,capacity,wait,slack=0){
 if(!Number.isInteger(slack)||slack<0||slack>24)throw RangeError("Invalid extra departure hours");
 const span=Math.min(slack,168-wait);
 if(!Number.isInteger(capacity)||capacity<0||capacity>24||!Number.isInteger(wait)||wait<0||wait>168)
   throw RangeError("Invalid backup capacity or departure delay");
 const tools=typeof module==="undefined"?{requestTrials,packStarts,supplyReplay}:
   {...require("./demand"),...require("./supply_replay")};
 const {stress,routeStudy}=placement;
 const {remaining,ledger}=tools.supplyReplay(out.selected,input.lanes,settings);
 const trials=tools.requestTrials(out.selected,input.lanes,stress.extra,stress.burstHour,true);
 const jobs=new Map(out.selected.encounters.map(c=>[c.caseNumber,c]));
 const limit=Math.min(remaining,capacity);
 const local=ledger.map(route=>{
   const {site}=route,failed=routeStudy.routes[site]===null;
   const max=failed?Math.min(24,remaining,route.ship):0;
   return Array.from({length:max+1},(_,packs)=>trials.map(t=>{
     const shipment={...route,ship:failed?packs:route.ship,arrival:route.arrival+(failed?wait:routeStudy.routes[site])};
     const starts=tools.packStarts(t.starts[site],input.lanes[site],shipment);
     const timely=[],losses=[];
     let both=0,extra=0,filled=0;
     starts.forEach((start,i)=>{
       const q=t.requests[site][i];
       if(q.burstNumber){extra++;return;}
       filled++;
       const c=jobs.get(q.caseNumber);
       if(start+c.items.find(j=>j.name==="Blood count").hours>c.due)return;
       timely.push(q.caseNumber);
       const scan=c.items.find(j=>j.name==="Ultrasound").finish;
       const points=Math.max(0,Math.min(placement.maxHours+1,c.due-scan+1));
       both+=points;
       // Each prior replacement in this lane moves the earliest possible start one hour.
       if(failed&&i>=route.opening&&points){
         const prior=Math.floor((i-route.opening)/input.lanes[site]);
         const last=c.due-c.items.find(j=>j.name==="Blood count").hours-route.arrival-prior;
         if(last<wait+span)losses.push([last-wait+1,points,q.caseNumber]);
       }
     });
     return {both,timely,extra,filled,losses};
   }));
 });
 const size=Math.min(limit,local.reduce((sum,a)=>sum+a.length-1,0));
 const totals=local.map(a=>a.map(rows=>rows.reduce((s,r)=>[s[0]+r.both,s[1]+r.timely.length,s[2]+r.filled+r.extra],[0,0,0])));
 const splits=[];
 for(let a=0;a<local[0].length;a++)for(let b=0;b<local[1].length;b++){
   const c=size-a-b;
   if(c<0||c>=local[2].length)continue;
   const allocation=[a,b,c];
   const [both,timely,filled]=[0,1,2].map(k=>allocation.reduce((n,q,j)=>n+totals[j][q][k],0));
   splits.push({allocation,both,timely,filled});
 }
 splits.sort((a,b)=>b.both-a.both||b.timely-a.timely||b.filled-a.filled);
 const curves=local.map((a,j)=>a.map((rows,q)=>{
   const scores=Array(span+1).fill(0);
   scores[0]=totals[j][q][0];
   for(const row of rows)for(const [hour,points] of row.losses)scores[hour]-=points;
   for(let h=1;h<=span;h++)scores[h]+=scores[h-1];
   return scores;
 }));
 const hours=Array.from({length:span+1},(_,h)=>h);
 const paths=splits.map(({allocation})=>hours.map(h=>allocation.reduce((s,q,j)=>s+curves[j][q][h],0)));
 const best=hours.map(h=>Math.max(...paths.map(p=>p[h])));
 const gaps=paths.map(p=>Math.max(...p.map((v,h)=>best[h]-v)));
 const winner=gaps.indexOf(Math.min(...gaps));
 const uncertainty={slack,allocation:splits[winner].allocation,nominalGap:gaps[0],worstGap:gaps[winner],
   tied:gaps.filter(g=>g===gaps[winner]).length,
   hours:hours.map(h=>({wait:wait+h,nominal:paths[0][h],fixed:paths[winner][h],best:best[h]}))};
 const chosen=splits[0].allocation;
 // With fixed queues, packs only extend the served prefix. Equal site scores at
 // the earliest hour preserve each timely combination through all later hours.
 const floors=chosen.map((q,j)=>curves[j].findIndex(v=>v[0]===curves[j][q][0]));
 const ceiling=Math.min(24,remaining,local.reduce((sum,a)=>sum+a.length-1,0));
 let sameGap=Infinity,minimum=null;
 for(let n=size;n<=ceiling&&!minimum;n++){
   for(let a=floors[0];a<local[0].length&&a<=n;a++){
     for(let b=floors[1];b<local[1].length&&a+b<=n;b++){
       const c=n-a-b;
       if(c<floors[2]||c>=local[2].length)continue;
       const scores=hours.map(h=>curves[0][a][h]+curves[1][b][h]+curves[2][c][h]);
       const gap=Math.max(0,...scores.map((v,h)=>best[h]-v));
       if(n===size)sameGap=Math.min(sameGap,gap);
       if(gap<=gaps[winner]&&(!minimum||gap<minimum.gap))
         minimum={sent:n,extra:n-size,allocation:[a,b,c],gap,scores};
     }
   }
 }
 uncertainty.preservation={floors,ceiling,sameGap,minimum};
 // Attribute the two fixed plans to the same encounters across the entire window.
 const impact=new Map([...jobs].map(([caseNumber,c])=>[caseNumber,{
   caseNumber,nominal:0,fixed:0,
   scanSlots:Math.max(0,Math.min(placement.maxHours+1,c.due-c.items.find(j=>j.name==="Ultrasound").finish+1))
 }]));
 for(const [key,allocation] of [["nominal",chosen],["fixed",uncertainty.allocation]]){
   allocation.forEach((q,j)=>{
     for(const row of local[j][q]){
       for(const id of row.timely)impact.get(id)[key]+=impact.get(id).scanSlots*hours.length;
       for(const [first,points,id] of row.losses)impact.get(id)[key]-=points*(hours.length-first);
     }
   });
 }
 uncertainty.scenariosPerEncounter=trials.length*hours.length*(placement.maxHours+1);
 uncertainty.encounters=[...impact.values()].map(r=>({...r,change:r.fixed-r.nominal}));
 for(const key of ["nominal","fixed"]){
   if(uncertainty.encounters.reduce((n,r)=>n+r[key],0)!==uncertainty.hours.reduce((n,h)=>n+h[key],0))
     throw Error("Encounter totals differ from hourly backup scores");
 }
 const shipments=ledger.map((r,j)=>({site:r.site,committed:r.ship,cancelled:routeStudy.routes[r.site]===null,
   replacement:chosen[j],arrival:chosen[j]?r.arrival+wait:null}));
 const rows=trials.map((t,i)=>{
   const before=routeStudy.rows[i].results[0];
   const select=q=>local.map((a,j)=>a[q[j]][i]);
   const zero=select([0,0,0]),after=select(chosen);
   const sum=(rows,key)=>rows.reduce((s,r)=>s+r[key],0);
   const initial=new Set(before.timely);
   if(sum(zero,"both")!==before.both||zero.flatMap(r=>r.timely).length!==initial.size||
      zero.some(r=>r.timely.some(n=>!initial.has(n))))throw Error("Backup baseline mismatch");
   const restored=after.flatMap(r=>r.timely).filter(n=>!initial.has(n));
   return {label:t.label,before:before.both,after:sum(after,"both"),restored,
     filledGain:sum(after,"filled")-sum(zero,"filled"),extraGain:sum(after,"extra")-sum(zero,"extra")};
 });
 return {capacity,wait,remaining,sent:size,left:remaining-size,tested:splits.length,
   tied:splits.filter(s=>s.both===splits[0].both&&s.timely===splits[0].timely&&s.filled===splits[0].filled).length,
   splits,shipments,rows,uncertainty};
}
if(typeof module!=="undefined")module.exports.backupDispatch=backupDispatch;
