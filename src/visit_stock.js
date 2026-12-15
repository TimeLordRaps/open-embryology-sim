"use strict";
const stockTools=typeof module==="undefined"?{scheduledVisit,readMaternal,cases}:
 {...require("./continuity"),...require("./maternal"),...require("./trajectory")};

// Simulate scheduled use alone, with carried lots consumed in expiration
// order. Today's delivery expires last because each wave has the same life.
function dispatchWindow(lots,hours,start,life,forecast=null){
 const freshUntil=start+life;
 const active=lots.filter(l=>l.left>0&&l.expires>start)
   .map(l=>({...l})).sort((a,b)=>a.expires-b.expires);
 const usable=active.reduce((n,l)=>n+l.left,0);
 let expired=0,matched=0,late=0,expected=0;
 function consume(hour,count){
   while(active.length&&active[0].expires<=hour)expired+=active.shift().left;
   if(hour>=freshUntil){late+=count;return;}
   while(count&&active.length){
     const n=Math.min(count,active[0].left);
     count-=n;matched+=n;active[0].left-=n;
     if(!active[0].left)active.shift();
   }
 }
 // Round the cumulative expected count within this delivery window.
 // Scheduled jobs at a tick precede competing requests at that tick.
 let tick=forecast?.first;
 function otherThrough(end){
   if(!forecast)return;
   const {first,interval,base,extra,chance}=forecast;
   while(tick<=end&&tick<freshUntil){
     const n=(tick-first)/interval+1;
     const denominator=100*(forecast.weight??1);
     const cumulative=n*base+Math.floor((n*extra*chance+denominator/2)/denominator);
     if(cumulative>expected)consume(tick,cumulative-expected);
     expected=cumulative;
     tick+=interval;
   }
 }
 for(const hour of hours){
   otherThrough(hour-1);
   consume(hour,1);
 }
 if(forecast)otherThrough(forecast.through);
 return {freshUntil,matched,expired,late,effective:usable-expired,reachable:hours.length-late+expected,
   ...(forecast?{expected}:{})};
}

// A local delivery at the start of each visit wave. Missed starts do not
// join later waves. Every scheduled encounter competes for the same site stock.
function stockEngine(replay,out,settings,reader){
 const {packs,life,interval=168,background={Harbor:0,Valley:0,Ridge:0}}=settings;
 const sites=["Harbor","Valley","Ridge"];
 if(!Number.isInteger(interval)||interval<1||interval>1680||!background||Array.isArray(background)||
    Object.keys(background).length!==sites.length||sites.some(s=>!Object.hasOwn(background,s)||
      !Number.isInteger(background[s])||background[s]<0||background[s]>1000))
   throw RangeError("Use 1 to 1,680 whole hours between requests and 0 to 1,000 packs per site.");
 if(!Number.isInteger(packs)||packs<0||packs>1000||!Number.isInteger(life)||life<1||life>10000)
   throw RangeError("Use 0 to 1,000 packs and a lifetime of 1 to 10,000 whole hours.");
 const {choice,absoluteHour,arrival}=replay;
 const person=stockTools.cases.find(p=>p.name===choice.name);
 const waves=person.visits.slice(0,choice.visit+1).map(([week],i)=>{
   const current=i===choice.visit,plan=choice.priorPlans[i];
   const start=week*168-(current?arrival:0);
   const group=current?out.selected?.encounters??[]:stockTools.scheduledVisit(plan).groups[plan.mode];
   const number=current?choice.number:plan.count;
   const jobs=group.map(c=>{
     const job=c.items.find(j=>j.name==="Blood count");
     return {site:job.site,hour:start+job.start,eligible:job.eligible,number:c.caseNumber,
       release:start+job.finish+(current?0:plan.bloodHold)};
   }).sort((a,b)=>a.hour-b.hour||a.eligible-b.eligible||a.number-b.number);
   return {week,start,number,jobs};
 });
 // A larger equal delivery cannot reduce availability. Each demand event
 // removes the oldest packs first. Extra stock only spares newer packs.
 function run(keep,delivery,probe=false,extra=null,adjust=false){
   const bins=Object.fromEntries(sites.map(s=>[s,[]]));
   const recent=adjust?.window?Object.fromEntries(sites.map(s=>[s,{values:new Uint8Array(adjust.window),index:0}])):null;
   const evidence=adjust?.learn?Object.fromEntries(sites.map(s=>[s,{intervals:0,events:0}])):null;
   return waves.map(({week,start,number,jobs},i)=>{
     const through=i===waves.length-1?absoluteHour:waves[i+1].start-1;
     if(through<start)throw Error("Visit waves overlap.");
     // Decide before the first start or competing draw of this wave.
     let decision=null;
     if(adjust){
       const usable={},scheduled={},windows={},effective={},reachable={};
       for(const k of sites){
         usable[k]=keep?bins[k].reduce((n,l)=>n+(l.expires>start?l.left:0),0):0;
         const hours=jobs.filter(j=>j.site===k&&j.hour<=through).map(j=>j.hour);
         scheduled[k]=hours.length;
         if(adjust==="expiration"||adjust.chance!==undefined){
           const first=waves[0].start+Math.max(1,Math.ceil((start-waves[0].start)/interval))*interval;
           const forecast=adjust==="expiration"?null:{...adjust,first,through,interval,base:background[k]};
           // Freeze each site's estimate before processing any request in this wave.
           if(evidence){
             const {intervals,events}=evidence[k];
             forecast.weight=adjust.prior+intervals||1;
             forecast.chance=adjust.prior+intervals?adjust.prior*adjust.chance+100*events:adjust.chance;
           }
           const w=dispatchWindow(keep?bins[k]:[],hours,start,life,forecast);
           if(evidence)w.history={...evidence[k],percent:forecast.chance/forecast.weight};
           windows[k]=w;effective[k]=w.effective;reachable[k]=w.reachable;
         }
       }
       decision=adjust!==true?
         {week,start,usable,scheduled,windows,packs:redirectPacks(delivery,effective,reachable)}:
         {week,start,usable,scheduled,packs:redirectPacks(delivery,usable,scheduled)};
     }
     let target={site:null,status:"Unassigned",release:null,observed:null};
     const ledger=sites.map(site=>{
       const packs=adjust?decision.packs[site]:typeof delivery==='number'?delivery:delivery[site];
       const lots=bins[site];
       const total=()=>lots.reduce((n,l)=>n+l.left,0);
       const opening=total();
       let expired=0,used=0,missed=0;
       function expire(hour){
         while(lots.length&&lots[0].expires<=hour)expired+=lots.shift().left;
       }
       expire(start);
       const discarded=keep?0:total();
       if(!keep)lots.length=0;
       lots.push({expires:start+life,left:packs});
       let otherUsed=0,otherMissed=0,actual=0;
       const origin=waves[0].start;
       let tick=origin+Math.max(1,Math.ceil((start-origin)/interval))*interval;
       function take(quantity){
         let left=quantity;
         while(left&&lots.length){
           const n=Math.min(lots[0].left,left);
           left-=n;lots[0].left-=n;
           if(!lots[0].left)lots.shift();
         }
         return quantity-left;
       }
       // At a tie, local deliveries precede scheduled starts, then other use.
       function otherThrough(end){
         if(!background[site]&&!extra)return;
         while(tick<=end){
           expire(tick);
           const requested=background[site]+(extra?extra(site,(tick-origin)/interval):0);
           // Requests are observable even when inventory is exhausted.
           if(evidence&&adjust.extra>0){
             const occurred=Number(requested>background[site]),h=evidence[site];
             if(recent){
               const ring=recent[site];
               h.events-=ring.values[ring.index];
               ring.values[ring.index]=occurred;
               ring.index=(ring.index+1)%adjust.window;
               h.intervals=Math.min(adjust.window,h.intervals+1);
             }else h.intervals++;
             h.events+=occurred;
           }
           if(tick<start+life)actual+=requested;
           const supplied=take(requested);
           otherUsed+=supplied;
           otherMissed+=requested-supplied;
           tick+=interval;
         }
       }
       for(const job of jobs){
         if(job.site!==site)continue;
         const tracked=job.number===number;
         if(job.hour>through){
           if(tracked)target={site,status:"Waiting",release:null,observed:null};
           continue;
         }
         otherThrough(job.hour-1);
         expire(job.hour);
         if(!take(1)){
           missed++;
           if(tracked)target={site,status:"No pack",release:null,observed:null};
           continue;
         }
         used++;
         if(tracked&&!probe){
           const release=job.release;
           const observed=release<=absoluteHour?reader(person.name,week)??null:null;
           if(observed!==null&&(!Number.isFinite(observed)||observed<0))throw Error("Invalid fictional concentration.");
           target={site,release,observed,status:release>absoluteHour?"Pending":observed===null?"No recorded value":"Available"};
         }
       }
       otherThrough(through);
       expire(through);
       if(adjust&&adjust.chance!==undefined)decision.windows[site].actual=actual;
       const closing=total();
       if(opening+packs!==expired+discarded+used+otherUsed+closing)throw Error("Visit stock failed reconciliation.");
       return {site,opening,received:packs,used,missed,otherUsed,otherMissed,expired,discarded,closing};
     });
     return {week,start,through,target,ledger,...(decision?{decision}:{})};
   });
 }
 // No transfers between sites. Probe the three monotone thresholds together.
 function bySite(keep,extra=null){
   const low=[0,0,0],high=[1001,1001,1001];
   while(low.some((n,j)=>n<high[j])){
     const mid=low.map((n,j)=>Math.min(1000,Math.floor((n+high[j])/2)));
     const amounts=Object.fromEntries(sites.map((site,j)=>[site,mid[j]]));
     const rows=run(keep,amounts,true,extra);
     for(let j=0;j<sites.length;j++){
       if(low[j]===high[j])continue;
       if(rows.some(w=>w.ledger[j].missed||w.ledger[j].otherMissed))low[j]=mid[j]+1;
       else high[j]=mid[j];
     }
   }
   return Object.fromEntries(sites.map((site,j)=>[site,low[j]===1001?null:low[j]]));
 }
 function minimum(keep){return equalLevel(bySite(keep));}
 return {run,minimum,bySite};
}
function visitStock(replay,out,settings,reader=stockTools.readMaternal){
 const {run,minimum}=stockEngine(replay,out,settings,reader);
 const {packs}=settings;
 return {settings,absoluteHour:replay.absoluteHour,independent:run(false,packs),carried:run(true,packs),
   minimum:{independent:minimum(false),carried:minimum(true)}};
}
if(typeof module!=="undefined")module.exports={visitStock};

// Key each draw by trial, interval and site, so changing a policy or the
// review cutoff cannot change earlier demand. The shared option uses one draw.
function extraDemand(options,trial,site,tick){
 const lane=options.shared?0:{Harbor:0,Valley:1,Ridge:2}[site];
 let x=options.seed+Math.imul(0x9e3779b9,1+lane+3*(trial+128*tick));
 x=Math.imul(x^(x>>>16),0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 const u=((x^(x>>>16))>>>0)/4294967296;
 return u<options.chance/100?options.extra:0;
}
function validateDemandOptions(options){
 const {seed,chance,extra,shared}=options;
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(chance)||chance<0||chance>100||
    !Number.isInteger(extra)||extra<0||extra>1000||typeof shared!=="boolean")
   throw RangeError("Use whole values for seed (0–4294967295), chance (0–100 percent) and extra packs (0–1000).");
}
function stockEnsemble(replay,out,settings,options){
 validateDemandOptions(options);
 const {run}=stockEngine(replay,out,settings,stockTools.readMaternal);
 const trials=[];
 for(let trial=0;trial<128;trial++){
   const draw=(site,tick)=>extraDemand(options,trial,site,tick);
   function policy(keep){
     const rows=run(keep,settings.packs,false,draw);
     let missed=0,short=0,demand=0;
     for(const r of rows)for(const s of r.ledger){
       missed+=s.missed;short+=s.otherMissed;demand+=s.otherUsed+s.otherMissed;
     }
     return {missed,short,demand,status:rows.at(-1).target.status};
   }
   const independent=policy(false),carried=policy(true);
   if(independent.demand!==carried.demand)throw Error("Paired demand mismatch.");
   trials.push({trial,independent,carried});
 }
 function summarize(key){
   const runs=trials.map(t=>t[key]);
   const count=fn=>runs.filter(fn).length;
   const quantiles=field=>{
     const values=runs.map(r=>r[field]).sort((a,b)=>a-b);
     return [0.1,0.5,0.9].map(q=>values[Math.ceil(q*values.length)-1]);
   };
   const statuses={};
   for(const r of runs)statuses[r.status]=(statuses[r.status]??0)+1;
   return {statuses,covered:count(r=>!r.missed&&!r.short),missed:quantiles("missed"),short:quantiles("short")};
 }
 const gains=trials.filter(t=>t.independent.status!=="Available"&&t.carried.status==="Available").length;
 const losses=trials.filter(t=>t.independent.status==="Available"&&t.carried.status!=="Available").length;
 return {options,trials,gains,losses,independent:summarize("independent"),carried:summarize("carried")};
}
if(typeof module!=="undefined")Object.assign(module.exports,{extraDemand,stockEnsemble});

function equalLevel(levels){
 const values=Object.values(levels);
 return values.includes(null)?null:Math.max(...values);
}

// Only observed thresholds can improve coverage. Once Harbor and Valley
// are fixed, the target-ranked Ridge threshold is the cheapest feasible one.
const coverageSites=["Harbor","Valley","Ridge"];
function validateFloors(floors,count){
 if(!floors||Array.isArray(floors)||Object.keys(floors).length!==3||
   coverageSites.some(k=>!Object.hasOwn(floors,k)||!Number.isInteger(floors[k])||floors[k]<0||floors[k]>count))
   throw RangeError("Choose whole coverage targets from 0 to "+count+" for all three sites.");
}
function siteAllocation(levels,target,floors={Harbor:0,Valley:0,Ridge:0}){
 validateFloors(floors,levels.length);
 // A locally feasible history counts even when another site cannot cover it.
 const lower={};
 for(const k of coverageSites){
   const local=levels.map(t=>t[k]).filter(n=>n!==null).sort((a,b)=>a-b);
   if(local.length<floors[k])return null;
   lower[k]=floors[k]?local[floors[k]-1]:0;
 }
 if(!Number.isInteger(target)||target<1||target>levels.length)throw RangeError("Invalid history target.");
 const feasible=levels.filter(t=>equalLevel(t)!==null);
 if(feasible.length<target)return null;
 const choices=key=>[...new Set(feasible.map(t=>Math.max(lower[key],t[key])))].sort((a,b)=>a-b);
 const valleys=choices("Valley");
 const sorted=feasible.slice().sort((a,b)=>a.Ridge-b.Ridge);
 let best=null;
 for(const Harbor of choices("Harbor"))for(const Valley of valleys){
   if(best&&Harbor+Valley>best.total)break;
   const eligible=sorted.filter(t=>t.Harbor<=Harbor&&t.Valley<=Valley);
   if(eligible.length<target)continue;
   const Ridge=Math.max(lower.Ridge,eligible[target-1].Ridge),total=Harbor+Valley+Ridge;
   const covered=eligible.filter(t=>t.Ridge<=Ridge).length;
   if(!best||total<best.total||(total===best.total&&covered>best.covered))
     best={packs:{Harbor,Valley,Ridge},total,covered};
 }
 return best;
}

// Hard cap on the combined delivery. When targets cannot all be met,
// minimize the largest coverage deficit, measured in histories.
function cappedAllocation(levels,target,floors,cap){
 if(!Number.isInteger(cap)||cap<0||cap>3000)throw RangeError("Use a combined delivery limit of 0 to 3,000 whole packs.");
 const minimum=siteAllocation(levels,target,floors);
 const gap=minimum?Math.max(0,minimum.total-cap):null;
 function assess(packs){
   const local=Object.fromEntries(coverageSites.map(k=>[k,levels.filter(t=>t[k]!==null&&t[k]<=packs[k]).length]));
   const covered=levels.filter(t=>coverageSites.every(k=>t[k]!==null&&t[k]<=packs[k])).length;
   const deficit=Math.max(0,target-covered,...coverageSites.map(k=>floors[k]-local[k]));
   const total=packs.Harbor+packs.Valley+packs.Ridge;
   return {packs,total,covered,local,deficit,gap};
 }
 if(gap===0)return {...assess(minimum.packs),reserve:cap-minimum.total,distributed:0};
 // For fixed Harbor and Valley, increasing Ridge never reduces coverage.
 // Test only the smallest quantity attaining its best affordable coverage.
 function choices(k){
   return [...new Set([0,...levels.map(t=>t[k]).filter(x=>x!==null&&x<=cap)])].sort((a,b)=>a-b);
 }
 const valley=choices("Valley"),ridge=choices("Ridge");
 let best=null;
 for(const Harbor of choices("Harbor"))for(const Valley of valley){
   if(Harbor+Valley>cap)break;
   const Ridge=ridge.findLast(n=>n<=cap-Harbor-Valley);
   const plan=assess({Harbor,Valley,Ridge});
   const sum=p=>p.local.Harbor+p.local.Valley+p.local.Ridge;
   if(!best||plan.deficit<best.deficit||plan.deficit===best.deficit&&(
     plan.covered>best.covered||plan.covered===best.covered&&(
       sum(plan)>sum(best)||sum(plan)===sum(best)&&plan.total<best.total)))best=plan;
 }
 // Full-coverage counts cannot distinguish partial service. Use remaining
 // packs for sites below their targets, lowest coverage then lowest stock.
 const packs={...best.packs};
 let distributed=0;
 while(best.total+distributed<cap){
   const candidates=coverageSites.filter(k=>packs[k]<1000&&best.local[k]<floors[k]);
   if(!candidates.length)break;
   candidates.sort((a,b)=>best.local[a]-best.local[b]||packs[a]-packs[b]);
   packs[candidates[0]]++;distributed++;
 }
 const final=assess(packs);
 return {...final,reserve:cap-final.total,distributed};
}

// Largest remainders with a per-site ceiling. Freeze saturated sites
// first, then recompute shares among the remaining sites.
function splitPacks(total,weights){
 if(!Number.isInteger(total)||total<0||total>3000||
    coverageSites.some(k=>!Number.isInteger(weights[k])||weights[k]<0||weights[k]>10000))
   throw RangeError("Invalid delivery total or scheduled count.");
 const packs={Harbor:0,Valley:0,Ridge:0};
 let active=coverageSites.slice();
 while(total){
   const sum=active.reduce((n,k)=>n+weights[k],0);
   const divisor=sum||active.length;
   const numerator=k=>total*(sum?weights[k]:1);
   const saturated=active.filter(k=>numerator(k)>=1000*divisor);
   if(saturated.length){
     for(const k of saturated){packs[k]=1000;total-=1000;}
     active=active.filter(k=>!saturated.includes(k));
     continue;
   }
   const order=active.slice().sort((a,b)=>numerator(b)%divisor-numerator(a)%divisor);
   let left=total;
   for(const k of active){packs[k]=Math.floor(numerator(k)/divisor);left-=packs[k];}
   for(const k of order.slice(0,left))packs[k]++;
   break;
 }
 return packs;
}

// Redirect only this delivery. Existing site inventory stays in place.
// Each move reduces an uncovered scheduled count without creating another.
function redirectPacks(base,usable,scheduled){
 const packs={...base};
 const gap=k=>scheduled[k]-usable[k]-packs[k];
 for(;;){
   let donor=null,recipient=null;
   for(const k of coverageSites){
     if(packs[k]>0&&gap(k)<0&&(!donor||gap(k)<gap(donor)))donor=k;
     if(packs[k]<1000&&gap(k)>0&&(!recipient||gap(k)>gap(recipient)))recipient=k;
   }
   if(!donor||!recipient)return packs;
   packs[donor]--;packs[recipient]++;
 }
}

// Tick offsets separate the fitting and evaluation draws. A visit history
// spans fewer than 65,536 hourly ticks even at the shortest interval.
function deliveryStudy(replay,out,settings,options,target,floors={Harbor:128,Valley:128,Ridge:128},cap=33,forecastChance=options.chance,prior=4,shift=null){
 if(shift?.window!==undefined&&(!Number.isInteger(shift.window)||shift.window<1||shift.window>10000))
   throw RangeError("Use 1 to 10,000 whole intervals for the recent history.");
 if(shift!==null&&(!Number.isInteger(shift.tick)||shift.tick<1||shift.tick>10000||
    !Number.isInteger(shift.chance)||shift.chance<0||shift.chance>100||
    ![...coverageSites,"All"].includes(shift.site)))
   throw RangeError("Choose a site, a whole interval from 1 to 10,000 and a chance from 0 to 100 percent.");
 if(!Number.isInteger(prior)||prior<0||prior>128)throw RangeError("Use a starting weight of 0 to 128 whole intervals.");
 if(!Number.isInteger(forecastChance)||forecastChance<0||forecastChance>100)
   throw RangeError("Use a whole forecast chance from 0 to 100 percent.");
 if(!Number.isInteger(cap)||cap<0||cap>3000)throw RangeError("Use a combined delivery limit of 0 to 3,000 whole packs.");
 validateFloors(floors,128);
 validateDemandOptions(options);
 if(!Number.isInteger(target)||target<1||target>128)throw RangeError("Choose 1 to 128 histories.");
 const {bySite,run}=stockEngine(replay,out,settings,stockTools.readMaternal);
 const thresholds=Array.from({length:128},(_,trial)=>{
   const draw=(site,tick)=>extraDemand(options,trial,site,tick);
   const sites={independent:bySite(false,draw),carried:bySite(true,draw)};
   return {trial,independent:equalLevel(sites.independent),carried:equalLevel(sites.carried),sites};
 });
 // Zero inventory exposes scheduled counts without reading any measurement.
 const empty=run(false,0,true);
 const scheduled=Object.fromEntries(coverageSites.map((k,i)=>[k,empty.reduce((n,w)=>n+w.ledger[i].missed,0)]));
 function fit(key){
   const levels=thresholds.map(t=>t[key]).filter(x=>x!==null).sort((a,b)=>a-b);
   const packs=levels[target-1]??null;
   const covered=n=>levels.filter(x=>x<=n).length;
   const local=thresholds.map(t=>t.sites[key]);
   const constrained=siteAllocation(local,target,floors);
   const siteCounts=plan=>Object.fromEntries(coverageSites.map(k=>[k,local.filter(t=>
     t[k]!==null&&(!plan||t[k]<=plan.packs[k])).length]));
   const allocation=siteAllocation(local,target);
   const capped=cappedAllocation(local,target,floors,cap);
   const splits={budgeted:capped.packs,even:splitPacks(capped.total,{Harbor:1,Valley:1,Ridge:1}),
     proportional:splitPacks(capped.total,scheduled)};
   return {packs,allocation,constrained,capped,splits,maximumBySite:siteCounts(null),
     initialBySite:allocation?siteCounts(allocation):null,constrainedBySite:constrained?siteCounts(constrained):null,attainable:levels.length,covered:packs===null?null:covered(packs),
     below:packs===null||packs===0?null:covered(packs-1)};
 }
 const independent=fit("independent"),carried=fit("carried");
 // Freeze both levels before examining the second set of histories.
 const offset=65536;
 const windowSize=shift?.window===undefined?4:shift.window;
 const changedOptions=shift?{...options,chance:shift.chance}:null;
 const evaluation=thresholds.map(({trial})=>{
   const draw=(site,tick)=>extraDemand(options,trial,site,tick+offset);
   // Reuse identical random variates. Only the retrospective stress replay
   // receives the new threshold, never the fitting set or dispatch rule.
   const shiftedDraw=(site,tick)=>tick>=shift.tick&&(shift.site==="All"||site===shift.site)?
     extraDemand(changedOptions,trial,site,tick+offset):draw(site,tick);
   function score(keep,packs,detail=false,access=false,adjust=false,requests=draw){
     if(packs===null)return null;
     const waves=run(keep,packs,false,requests,adjust);
     let missed=0,short=0;
     for(const wave of waves)for(const s of wave.ledger){
       missed+=s.missed;short+=s.otherMissed;
     }
     const result={missed,short,status:waves.at(-1).target.status};
     if(adjust)result.decisions=waves.map(w=>w.decision);
     if(access)result.starts=Object.fromEntries(coverageSites.map((k,i)=>[k,
       waves.reduce((n,w)=>n+w.ledger[i].used,0)]));
     if(detail)result.shortSites=waves[0].ledger.map(s=>s.site).filter((site,j)=>
       waves.some(w=>w.ledger[j].missed||w.ledger[j].otherMissed));
     return result;
   }
   function compare(keep,{packs,allocation,constrained,splits}){
     const current=score(keep,settings.packs);
     return {current,candidate:packs===settings.packs?current:score(keep,packs),allocated:score(keep,allocation?.packs??null,true),limited:score(keep,constrained?.packs??null,true),budgeted:score(keep,splits.budgeted,true,true),
       adaptive:score(keep,splits.budgeted,true,true,true),expiration:score(keep,splits.budgeted,true,true,"expiration"),
       projected:score(keep,splits.budgeted,true,true,{chance:forecastChance,extra:options.extra}),
       learned:score(keep,splits.budgeted,true,true,{chance:forecastChance,extra:options.extra,learn:true,prior}),
       ...(shift?{
         recent:score(keep,splits.budgeted,true,true,{chance:forecastChance,extra:options.extra,learn:true,prior,window:windowSize}),
         shiftedRecent:score(keep,splits.budgeted,true,true,{chance:forecastChance,extra:options.extra,learn:true,prior,window:windowSize},shiftedDraw),
         shiftedFixed:score(keep,splits.budgeted,true,true,{chance:forecastChance,extra:options.extra},shiftedDraw),
         shiftedLearned:score(keep,splits.budgeted,true,true,{chance:forecastChance,extra:options.extra,learn:true,prior},shiftedDraw)
       }:{}),
       even:score(keep,splits.even,true,true),proportional:score(keep,splits.proportional,true,true)};
   }
   return {trial,independent:compare(false,independent),carried:compare(true,carried)};
 });
 function summarize(key,selection){
   function totals(field){
     const runs=evaluation.map(t=>t[key][field]);
     return {covered:runs.filter(r=>!r.short&&!r.missed).length,
       available:runs.filter(r=>r.status==="Available").length};
   }
   function details(field){
     const shortBySite=Object.fromEntries(coverageSites.map(site=>
       [site,evaluation.filter(t=>t[key][field].shortSites.includes(site)).length]));
     return {...totals(field),shortBySite};
   }
   const budgeted=details("budgeted");
   budgeted.totalMissedStarts=evaluation.reduce((n,t)=>n+t[key].budgeted.missed,0);
   budgeted.totalOtherShort=evaluation.reduce((n,t)=>n+t[key].budgeted.short,0);
   function measure(field,packs){
     const runs=evaluation.map(t=>t[key][field]);
     const sites=Object.fromEntries(coverageSites.map(k=>{
       const due=scheduled[k]*runs.length,started=runs.reduce((n,r)=>n+r.starts[k],0);
       return [k,{due,started}];
     }));
     const missed=runs.reduce((n,r)=>n+r.missed,0);
     if(Object.values(sites).reduce((n,s)=>n+s.due-s.started,0)!==missed)
       throw Error("Scheduled starts do not reconcile.");
     const changed=available=>evaluation.filter(t=>(t[key][field].status==="Available")===available&&
       (t[key].budgeted.status==="Available")!==available).length;
     return {field,packs,sites,missed,otherShort:runs.reduce((n,r)=>n+r.short,0),
       ...totals(field),gained:changed(true),lost:changed(false)};
   }
   const access=Object.entries(selection.splits).map(([field,packs])=>measure(field,packs));
   const expiration=measure("expiration",null);
   expiration.changed=evaluation.reduce((n,t)=>n+t[key].expiration.decisions.filter((d,i)=>
     coverageSites.some(k=>d.packs[k]!==t[key].adaptive.decisions[i].packs[k])).length,0);
   function forecastSummary(method,reference){
     const summary=measure(method,null);
     summary.changed=0;summary.under=0;summary.over=0;
     for(const t of evaluation)for(const [i,d] of t[key][method].decisions.entries()){
       if(coverageSites.some(k=>d.packs[k]!==t[key][reference].decisions[i].packs[k]))summary.changed++;
       for(const {expected,actual} of Object.values(d.windows)){
         summary.under+=Math.max(0,actual-expected);
         summary.over+=Math.max(0,expected-actual);
       }
     }
     return summary;
   }
   const projected=forecastSummary("projected","expiration");
   const learned=forecastSummary("learned","projected");
   const stress=shift?{recentBaseline:forecastSummary("recent","learned"),recent:forecastSummary("shiftedRecent","recent"),fixed:forecastSummary("shiftedFixed","projected"),learned:forecastSummary("shiftedLearned","learned")}:null;
   const adaptive=measure("adaptive",null);
   const decisions=evaluation.flatMap(t=>t[key].adaptive.decisions);
   adaptive.changed=decisions.filter(d=>coverageSites.some(k=>d.packs[k]!==selection.capped.packs[k])).length;
   adaptive.deliveries=decisions.length;
   adaptive.range=Object.fromEntries(coverageSites.map(k=>{
     const amounts=decisions.map(d=>d.packs[k]);
     return [k,{min:Math.min(...amounts),max:Math.max(...amounts)}];
   }));
   return {...selection,access,adaptive,expiration,projected,learned,stress,budgeted,allocated:selection.allocation?details("allocated"):null,
     limited:selection.constrained?details("limited"):null,current:totals("current"),candidate:selection.packs===null?null:totals("candidate")};
 }
 let change=null;
 if(shift){
   const decisions=evaluation[0].carried.learned.decisions;
   const hour=decisions[0].start+shift.tick*(settings.interval??168);
   const sites=shift.site==="All"?coverageSites:[shift.site];
   const visits=decisions.map(({week,start},i)=>{
     const mean=method=>evaluation.reduce((sum,t)=>sum+sites.reduce((n,k)=>
       n+t.carried[method].decisions[i].windows[k].history.percent,0),0)/(sites.length*evaluation.length);
     return {week,start,before:mean("learned"),after:mean("shiftedLearned"),recentBefore:mean("recent"),recentAfter:mean("shiftedRecent")};
   });
   // Measure response against the matched unchanged runs, including for
   // falling demand. A missed crossing stays unknown beyond the cutoff.
   function halfway(before,after){
     const delta=shift.chance-options.chance;
     if(!delta||!options.extra)return null;
     const v=visits.find(v=>v.start>hour&&(v[after]-v[before])/delta>=0.5-1e-12);
     return v?{week:v.week,hours:v.start-hour}:null;
   }
   change={...shift,window:windowSize,halfway:{full:halfway("before","after"),recent:halfway("recentBefore","recentAfter")},hour,initial:options.chance,extra:options.extra,visits,
     reached:hour<=replay.absoluteHour,firstUpdate:options.extra?visits.find(v=>v.start>hour)?.week??null:null};
 }
 return {target,floors,cap,forecastChance,prior,shift,change,offset,thresholds,evaluation,independent:summarize("independent",independent),carried:summarize("carried",carried)};
}
if(typeof module!=="undefined")Object.assign(module.exports,{deliveryStudy,siteAllocation,cappedAllocation,splitPacks,redirectPacks,dispatchWindow});
