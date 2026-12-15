"use strict";
// Hypothetical starts and consumables in discrete periods. Workload is
// specified separately from monitoring; no biological relationship assumed.
function resourceStudy(sequence,settings){
 return simulateResources(sequence,settings,false);
}
// Use only reports already released to dispatch. Move unreserved pairs
// above projected demand, ignoring carried packs that may have expired.
function redirectPairs(visible,mobile,delivery,reserved,limit,buffer,credit){
 const delta=mobile.map(()=>0);
 if(!limit||!visible.some(r=>r.hospitals.some(h=>h.lostSlots||h.lostPacks))){
   if(credit)credit.fill(0);
   return delta;
 }
 const need=visible.at(-1).hospitals.map(h=>Math.max(0,h.waiting+h.demand-12));
 const balance=need.map((v,i)=>Math.min(mobile[i],delivery[i])-v);
 const spare=balance.map((v,i)=>Math.min(v-buffer,Math.min(mobile[i],delivery[i])-reserved[i]));
 // Credit outstanding assignments only against the waiting component.
 // Donor surplus stays based on local resources, even for arrivals due now.
 if(credit)for(const [i,h] of visible.at(-1).hospitals.entries()){
   credit[i]=Math.min(credit[i],h.waiting,Math.max(0,-balance[i]));
   balance[i]+=credit[i];
 }
 for(let j=0;j<limit;j++){
   const from=spare.indexOf(Math.max(...spare)),to=balance.indexOf(Math.min(...balance));
   if(spare[from]<=0||balance[to]>=0)break;
   spare[from]--;balance[from]--;balance[to]++;
   delta[from]--;delta[to]++;
 }
 for(const [i,d] of delta.entries()){mobile[i]+=d;delivery[i]+=d;}
 return delta;
}
// Only released reports cross this boundary. Each historical change spans
// the same number of periods as the gap from latest report to dispatch.
function arrivalBands(visible,lag,percentile){
 if(visible.length<=lag)return null;
 const latest=visible.at(-1).hospitals;
 function forecast(key){
   const changes=[];
   for(let j=lag;j<visible.length;j++){
     visible[j].hospitals.forEach((h,i)=>changes.push(h[key]-visible[j-lag].hospitals[i][key]));
   }
   changes.sort((a,b)=>a-b);
   const shift=p=>changes[Math.ceil(p*changes.length/100)-1];
   return latest.map(h=>{
     const value=p=>Math.max(12,h[key]+shift(p));
     return {last:h[key],low:value(10),median:value(50),high:value(90),plan:value(percentile)};
   });
 }
 const slots=forecast("arrivalSlots"),packs=forecast("arrivalPacks");
 return latest.map((_,i)=>({samples:(visible.length-lag)*latest.length,slots:slots[i],packs:packs[i]}));
}
function scoreBands(rounds,percentile){
 function score(key,field){
   let count=0,inside=0,width=0,loss=0,lastLoss=0,below=0,above=0,intervalScore=0;
   const penalty=d=>d*(percentile/100-(d<0?1:0));
   for(const r of rounds)for(const h of r.hospitals){
     const f=h.forecast?.[key];
     if(!f)continue;
     count++;
     const actual=h[field];
     if(actual<f.low)below++;else if(actual>f.high)above++;else inside++;
     width+=f.high-f.low;
     intervalScore+=f.high-f.low+10*Math.max(0,f.low-actual,actual-f.high);
     loss+=penalty(actual-f.plan);
     lastLoss+=penalty(actual-f.last);
   }
   return {count,inside,above,below,intervalScore:count?intervalScore/count:null,width:count?width/count:null,
     loss:count?loss/count:null,lastLoss:count?lastLoss/count:null};
 }
 return {slots:score("slots","arrivalSlots"),packs:score("packs","arrivalPacks")};
}
function simulateResources(sequence,settings,targetOnly,local=null,limit=0,buffer=0,travel=0,cutoffGuard=false,trackInbound=false,reviewGrid=null,work=null){
 const {signal,lag,first,sites,start,duration,extra,slots,packs,variation=0,queueShare=75,demandSeed=42,target=60}=settings;
 const outage=settings.outage??null;
 const n=sequence.rounds[0].current.length-1;
 const whole=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 if(!["noise","growth"].includes(signal)||!whole(lag,1,3)||!whole(first,1,n)||!whole(sites,1,n)||
    !whole(start,1,6)||!whole(duration,1,7-start)||!whole(extra,0,100)||!whole(slots,0,500)||!whole(packs,0,500))
   throw RangeError("Check whole resource counts, hospital numbers and periods. The extra workload must end by period 6.");
 if(!whole(target,0,100))throw RangeError("Use a whole access target from 0 to 100 percent.");
 if(!whole(variation,0,extra)||!whole(queueShare,0,100)||!whole(demandSeed,0,4294967295))
   throw RangeError("Use whole numbers. Variation cannot exceed extra requests. Queue share must be 0 to 100 percent and seed 0 to 4,294,967,295.");
 if(outage!==null&&(!whole(outage.start,1,6)||!whole(outage.duration,1,7-outage.start)||
   !whole(outage.slotLoss,0,100)||!whole(outage.packLoss,0,100)))
   throw RangeError("Choose whole losses from 0 to 100 percent and an interruption ending by period 6.");
 const available=Array.from({length:6},(_,t)=>{
   const hit=outage&&t+1>=outage.start&&t+1<outage.start+outage.duration;
   return {slots:hit?Math.floor(slots*(100-outage.slotLoss)/100):slots,
     packs:hit?Math.floor(packs*(100-outage.packLoss)/100):packs};
 });
 // Consume one draw per hospital and period before evaluating any method.
 // Varying budget, detection or lag cannot resample the workload.
 let state=(demandSeed^0xa59c37d1)>>>0;
 const demandGrid=Array.from({length:6},(_,t)=>Array.from({length:n},(_,i)=>{
   state=(state+0x6d2b79f5)>>>0;
   let x=Math.imul(state^(state>>>15),1|state);
   x^=x+Math.imul(x^(x>>>7),61|x);
   const offset=Math.floor((((x^(x>>>14))>>>0)/4294967296)*(2*variation+1))-variation;
   const surge=t+1>=start&&t+1<start+duration&&(i+1-first+n)%n<sites;
   return 12+(surge?extra+offset:0)+(reviewGrid?.[t][i]??0);
 }));
 function split(budget,priority,period){
   const result=Array(n).fill(0);
   const any=priority.some(Boolean);
   const eligible=Array.from({length:n},(_,i)=>i).filter(i=>!any||priority[i]);
   for(let j=0;j<budget;j++)result[eligible[((period-1)*budget+j)%eligible.length]]++;
   return result;
 }
 // At the source cutoff, project one additional period of the last
 // observed workload. Do not read newer arrivals, waiting lists or stock.
 function reserve(rounds,source,t){
   const pairs=Array(n).fill(0);
   if(source<0||!target)return pairs;
   const visible=rounds.slice(0,source+1);
   const prior=visible.at(-1).hospitals;
   const history=prior.map((last,i)=>({
     requests:visible.reduce((a,r)=>a+r.hospitals[i].demand,0)+last.demand,
     timely:visible.reduce((a,r)=>a+r.hospitals[i].onTime,0),
     waiting:last.waiting,expected:last.demand
   }));
   for(let j=0;j<Math.min(available[t].slots,available[t].packs);j++){
     let best=-1,num=0,den=1;
     for(let k=0;k<n;k++){
       const i=(t+j+k)%n,h=history[i];
       const starts=12+pairs[i]-h.waiting;
       if(starts>=h.expected)continue;
       const projected=h.timely+Math.max(0,starts);
       if(100*projected>=target*h.requests)continue;
       if(best<0||projected*den<num*h.requests){
         best=i;num=projected;den=h.requests;
       }
     }
     if(best<0)break;
     pairs[best]++;
   }
   return pairs;
 }
 function run(method){
   const rounds=[];
   const queues=work?Array.from({length:n},()=>[]):null;
   const classes=work?work.units.map(()=>({demand:0,onTime:0,late:0,missed:0,pending:0})):null;
   const totals={demand:0,onTime:0,late:0,missed:0,pending:0,expired:0,unusedSlots:0,remaining:0};
   for(let t=0;t<6;t++){
     const source=t-lag;
     const {slots,packs}=available[t];
     // Allocation can only see the selected earlier round, never current
     // requests, the generator's changed-site labels or retrospective timing.
     const queue=Array.from({length:n},(_,i)=>source>=0&&rounds[source].hospitals[i].waiting>0);
     const flagMethod=method==="hybrid"?"adaptive":method;
     const flags=Array.from({length:n},(_,i)=>source>=0&&method!=="rotate"&&method!=="queue"&&method!=="target"&&
       sequence.rounds[source][flagMethod][i+1][signal].status==="Flagged");
     let share=method==="queue"||method==="target"?100:method==="hybrid"?queueShare:0;
     if(share>0&&share<100){
       if(!flags.some(Boolean)||queue.every((x,i)=>x===flags[i]))share=100;
       else if(!queue.some(Boolean))share=0;
     }
     const priority=queue.map((x,i)=>share>0&&x||share<100&&flags[i]);
     const pairs=method==="target"?reserve(rounds,source,t):Array(n).fill(0);
     const used=pairs.reduce((a,b)=>a+b,0);
     function allocate(budget){
       budget-=used;
       const reserved=Math.round(budget*share/100);
       const byQueue=split(reserved,queue,t+1);
       const bySignal=split(budget-reserved,flags,t+1);
       return byQueue.map((x,i)=>x+bySignal[i]+pairs[i]);
     }
     // The point forecast uses the latest released report. Older queues and stock have
     // already reached their last possible period by the time lag exceeds one.
     const bands=work?.projected&&work.percentile!=null&&source>=0?
       arrivalBands(rounds.slice(0,source+1),lag,work.percentile):null;
     if(bands&&work.correction){
       for(const [i,band] of bands.entries())for(const key of ["slots","packs"]){
         const f=band[key],c=(Array.isArray(work.correction)?work.correction[i]:work.correction)[key];
         f.low=Math.max(12,f.low-c.pad);
         f.high+=c.pad;
         f.plan=Math.max(f.low,Math.min(f.high,f.plan+c.shift));
         if(work.feedbackWindow){
           // Compare against frozen ranges so yesterday's shift cannot feed back into itself.
           const errors=[];
           for(let j=source;j>=0&&errors.length<work.feedbackWindow;j--){
             const h=rounds[j].hospitals[i],prior=h.forecast?.[key].feedback;
             if(!prior)continue;
             const actual=key==="slots"?h.arrivalSlots:h.arrivalPacks;
             errors.push(actual-Math.min(prior.high,Math.max(prior.low,actual)));
           }
           const sum=errors.reduce((a,b)=>a+b,0);
           const shift=Math.sign(sum)*Math.round(Math.abs(sum)/(1+errors.length))||0;
           f.feedback={low:f.low,high:f.high,sourcePeriod:source+1,errors,shift};
           for(const field of ["low","median","high","plan"])f[field]=Math.max(12,f[field]+shift);
         }
       }
     }
     const estimate=work?.projected&&source>=0?rounds[source].hospitals.map((h,i)=>({
       slots:Math.max(0,(bands?.[i].slots.plan??h.arrivalSlots)+(lag===1?h.waitingSlots:0)-12-pairs[i]),
       packs:Math.max(0,(bands?.[i].packs.plan??h.arrivalPacks)+(lag===1?h.waitingPacks-h.remaining:0)-12-pairs[i])
     })):null;
     function distribute(budget,key){
       if(!estimate)return allocate(budget);
       const total=estimate.reduce((sum,h)=>sum+h[key],0);
       if(!total)return allocate(budget);
       const extra=Math.min(total,budget-used);
       const quotas=estimate.map((h,i)=>({i,count:Math.floor(extra*h[key]/total),rest:extra*h[key]%total}));
       const left=extra-quotas.reduce((s,h)=>s+h.count,0);
       const ranked=quotas.slice().sort((a,b)=>b.rest-a.rest||(a.i-t%n+n)%n-(b.i-t%n+n)%n);
       for(let j=0;j<left;j++)ranked[j].count++;
       const fallback=allocate(budget-extra);
       return quotas.map((h,i)=>fallback[i]+h.count);
     }
     const mobile=distribute(slots,"slots"),delivery=distribute(packs,"packs");
     const dispatchLimit=cutoffGuard&&t+travel>=6?0:limit;
     // The dispatcher knows its own departures even during reporting lag.
     // Only count earlier assignments scheduled for this period or later.
     const credit=trackInbound&&travel&&limit?mobile.map((_,i)=>
       rounds.slice(-travel).reduce((a,r)=>{
         // A request waiting at the end of source expires at source + 1.
         // r.period uses one-based periods, source is a zero-based index.
         if(trackInbound==="deadline"&&r.period+travel>source+2)return a;
         return a+Math.max(0,r.hospitals[i].redirected);
       },0)):null;
     const redirected=limit?redirectPairs(rounds.slice(0,Math.max(0,source+1)),mobile,delivery,pairs,dispatchLimit,buffer,credit):null;
     // Remove newly assigned inbound pairs until the destination receives
     // them. Donors have already surrendered their pairs at dispatch.
     const arriving=mobile.map((_,i)=>Math.max(0,travel?
       rounds[t-travel]?.hospitals[i].redirected??0:redirected?.[i]??0));
     if(travel&&redirected){
       for(const [i,d] of redirected.entries()){
         const change=arriving[i]-Math.max(0,d);
         mobile[i]+=change;
         delivery[i]+=change;
       }
     }
     const hospitals=mobile.map((add,i)=>{
       const prior=rounds.at(-1)?.hospitals[i];
       const carry=prior?.remaining??0,due=prior?.waiting??0;
       const demand=demandGrid[t][i];
       // Local failures happen after dispatch. Previous stock survives.
       const hit=local && t+1>=local.start && t+1<=local.end && local.sites.includes(i+1);
       const capacity=hit?Math.floor((12+add)*(100-local.slotLoss)/100):12+add;
       const fresh=hit?Math.floor((12+delivery[i])*(100-local.packLoss)/100):12+delivery[i];
       // Atomic jobs in arrival order. A blocked job holds up the rest
       // of the line until next period, even if a smaller job would fit.
       let served=0,usedSlots=0,usedPacks=0,requirements=null;
       if(work){
         const previous=queues[i],reviews=work.jobs[t][i];
         if(previous.length!==due||reviews.length!==reviewGrid[t][i])throw Error("Review queue mismatch.");
         const ordinary=Array(demand-reviews.length).fill(0);
         const current=work.costs.first?reviews.concat(ordinary):ordinary.concat(reviews);
         for(const type of previous.concat(current)){
           const [s,p]=work.units[type];
           if(usedSlots+s>capacity||usedPacks+p>carry+fresh)break;
           usedSlots+=s;usedPacks+=p;served++;
         }
         previous.forEach((type,j)=>classes[type][j<served?"late":"missed"]++);
         current.forEach((type,j)=>{
           classes[type].demand++;
           if(due+j<served)classes[type].onTime++;
           else if(t===5)classes[type].pending++;
         });
         queues[i]=current.slice(Math.max(0,served-due));
         if(work.projected){
           const sum=(jobs,resource)=>jobs.reduce((s,type)=>s+work.units[type][resource],0);
           requirements={arrivalSlots:sum(current,0),arrivalPacks:sum(current,1),
             waitingSlots:sum(queues[i],0),waitingPacks:sum(queues[i],1),
             projectedShortage:estimate?.[i]??null};
         }
       }else{
         served=Math.min(due+demand,capacity,carry+fresh);
         usedSlots=usedPacks=served;
       }
       const late=Math.min(due,served),onTime=served-late,waiting=demand-onTime;
       const missed=due-late,expired=Math.max(0,carry-usedPacks);
       const remaining=fresh-Math.max(0,usedPacks-carry);
       const unusedSlots=capacity-usedSlots;
       if(carry+fresh!==usedPacks+remaining+expired||due+demand!==served+waiting+missed)
         throw Error("Unbalanced hospital period.");
       const row={site:i+1,priority:priority[i]||pairs[i]>0,...(method==="target"?{reserved:pairs[i],queued:queue[i]}:{}),...(method==="hybrid"?{queued:queue[i],flagged:flags[i]}:{}),capacity,fresh,carry,due,demand,onTime,late,missed,waiting,remaining,expired,unusedSlots};
       if(work){
         if(requirements)Object.assign(row,requirements);
         if(work.projected&&work.percentile!=null)row.forecast=bands?.[i]??null;
         row.usedSlots=usedSlots;
         row.usedPacks=usedPacks;
         totals.usedSlots=(totals.usedSlots??0)+usedSlots;
         totals.usedPacks=(totals.usedPacks??0)+usedPacks;
       }
       if(local){
         if(redirected){
           if(credit)row.inboundCredit=credit[i];
           row.redirected=redirected[i];
           row.received=arriving[i];
           row.inTransit=(prior?.inTransit??0)+Math.max(0,redirected[i])-arriving[i];
           if(row.inTransit<0)throw Error("Negative transfer balance.");
         }
         row.lostSlots=12+add-capacity;
         row.lostPacks=12+delivery[i]-fresh;
       }
       for(const key of ["demand","onTime","late","missed","expired","unusedSlots"])totals[key]+=row[key];
       if(t===5){totals.pending+=waiting;totals.remaining+=remaining;}
       return row;
     });
     rounds.push({period:t+1,...(method==="hybrid"?{queueSlots:Math.round(slots*share/100),queuePacks:Math.round(packs*share/100)}:{}),source:method==="rotate"||source<0?null:source+1,hospitals});
   }
   const access=Array.from({length:n},(_,i)=>{
     const sum=k=>rounds.reduce((a,r)=>a+r.hospitals[i][k],0);
     const demand=sum("demand"),onTime=sum("onTime");
     return {site:i+1,demand,onTime,onTimeRate:onTime/demand,
       shortfall:Math.max(0,Math.ceil(target*demand/100)-onTime)};
   });
   const rates=access.map(s=>s.onTimeRate),worstRate=Math.min(...rates);
   if(classes)for(const h of classes){
     if(h.demand!==h.onTime+h.late+h.missed+h.pending)throw Error("Request class imbalance.");
   }
   return {totals,rounds,access,...(classes?{classes:{ordinary:classes[0],timely:classes[1],delayed:classes[2]}}:{}),worstRate,rateGap:Math.max(...rates)-worstRate,
     below:access.filter(s=>s.shortfall>0).map(s=>s.site),
     shortfall:access.reduce((a,s)=>a+s.shortfall,0)};
 }
 if(targetOnly)return run("target");
 const methods=Object.fromEntries(["rotate","queue","current","rolling","confirmed","adaptive","hybrid","target"].map(m=>[m,run(m)]));
 // Retrospective upper bound only. Give all extras to each candidate
 // group, ignore waiting requests and allow unlimited pack carryover.
 // A negative result does not prove that any dispatch can reach the target.
 const ordered=methods.queue.access.slice().sort((a,b)=>b.demand-a.demand||a.site-b.site);
 let bound=null;
 for(let k=1;k<=n;k++){
   const group=ordered.slice(0,k);
   const required=group.reduce((a,h)=>a+Math.ceil(h.demand*target/100),0);
   const slotLimit=demandGrid.reduce((sum,row,t)=>sum+Math.min(12*k+available[t].slots,
     group.reduce((a,h)=>a+row[h.site-1],0)),0);
   const packLimit=available.reduce((a,x)=>a+12*k+x.packs,0);
   const ceiling=Math.min(slotLimit,packLimit);
   if(required>ceiling&&(!bound||required-ceiling>bound.deficit))
     bound={sites:group.map(h=>h.site),required,slotLimit,packLimit,ceiling,deficit:required-ceiling};
 }
 if(bound&&Object.values(methods).some(m=>m.shortfall<bound.deficit))
   throw Error("Access shortfall contradicts the capacity bound.");
 return {version:"0.88.0",scope:"Synthetic diagnostic requests. Each hospital receives 12 routine slots and packs per period.",
   bound,available,sequenceOptions:sequence.options,periodSettings:{duration:sequence.duration,windowSize:sequence.windowSize,cutoff:sequence.cutoff},
   settings:{...settings,variation,queueShare,demandSeed,target},methods};
}
if(typeof module!=="undefined")module.exports={resourceStudy};

// Search every point: rounding and rotating remainders can make allocation
// nonmonotonic. Screening and evaluation use different workload draws.
function* accessBudgets(sequence,settings,step=4,required=90){
 if(!Number.isInteger(step)||step<1||step>60||!Number.isInteger(required)||required<1||required>100)
   throw RangeError("Use a whole step of 1 to 60 and a whole success target of 1 to 100 percent.");
 const base=resourceStudy(sequence,settings);
 const fixed=base.settings.variation===0;
 const axis=initial=>Array.from({length:9},(_,i)=>initial+step*i).filter(x=>x<=500);
 const slots=axis(settings.slots),packs=axis(settings.packs);
 const grid=[];
 function evaluate(s,p,offset,count){
   let successes=0,shortfall=0,missed=0,pending=0;
   for(let i=0;i<count;i++){
     const demandSeed=(base.settings.demandSeed+offset+i)>>>0;
     const m=simulateResources(sequence,{...base.settings,slots:s,packs:p,demandSeed},true);
     if(!m.below.length)successes++;
     shortfall+=m.shortfall;missed+=m.totals.missed;pending+=m.totals.pending;
   }
   return {count,successes,meets:successes*100>=required*count,
     averageShortfall:shortfall/count,averageMissed:missed/count,averagePending:pending/count};
 }
 for(const s of slots)for(const p of packs){
   grid.push({slots:s,packs:p,extraSlots:s-settings.slots,extraPacks:p-settings.packs,
     screen:evaluate(s,p,0,fixed?1:64)});
   yield {tested:grid.length,total:slots.length*packs.length};
 }
 const eligible=grid.filter(r=>r.screen.meets);
 const frontier=eligible.filter(r=>!eligible.some(o=>o!==r&&o.slots<=r.slots&&o.packs<=r.packs));
 // Preserve all original finalists, even those missing the held-out target.
 // Use a separate fixed block for repeat comparisons across search seeds.
 const seed=base.settings.demandSeed;
 const repeatSeed=seed+191>=70000&&seed<70512?71000:70000;
 for(const r of new Set([grid[0],...frontier])){
   r.validation=fixed?null:evaluate(r.slots,r.packs,64,128);
   if(!fixed){
     const batches=Array.from({length:4},(_,i)=>evaluate(r.slots,r.packs,repeatSeed-seed+i*128,128).successes);
     const successes=batches.reduce((x,y)=>x+y,0);
     r.repeat={seed:repeatSeed,batches,successes,count:512,meets:successes*100>=required*512};
   }
 }
 return {version:base.version,sequenceOptions:base.sequenceOptions,periodSettings:base.periodSettings,
   settings:base.settings,step,required,fixed,slots,packs,grid,frontier};
}
if(typeof module!=="undefined")module.exports.accessBudgets=accessBudgets;

// The baseline and interruption share workload seeds. Screen the entire
// grid before evaluating any selected candidate on an unseen seed block.
function* disruptionSearch(sequence,settings,step,required,costs,outage){
 const {slotCost,packCost}=costs;
 if(![slotCost,packCost].every(v=>Number.isInteger(v)&&v>=1&&v<=10000))
   throw RangeError("Use whole costs between 1 and 10,000 credits.");
 if(!outage||settings.outage!=null)throw RangeError("Expected an uninterrupted baseline and an interruption.");
 const reduced=resourceStudy(sequence,{...settings,outage});
 const normal=yield* accessBudgets(sequence,settings,step,required);
 const seed=normal.settings.demandSeed;
 const checkSeed=seed+191>=80000&&seed<80512?81000:80000;
 function paired(row,start,count){
   let both=0,normalOnly=0,disruptedOnly=0,neither=0;
   for(let j=0;j<count;j++){
     const input={...normal.settings,slots:row.slots,packs:row.packs,demandSeed:(start+j)>>>0};
     const a=simulateResources(sequence,input,true).shortfall===0;
     const b=simulateResources(sequence,{...input,outage},true).shortfall===0;
     if(a&&b)both++;else if(a)normalOnly++;else if(b)disruptedOnly++;else neither++;
   }
   return {start,count,both,normalOnly,disruptedOnly,neither,meets:both*100>=required*count};
 }
 const grid=[];
 for(const row of normal.grid){
   const screen=paired(row,seed,normal.fixed?1:64);
   if(screen.both+screen.normalOnly!==row.screen.successes)throw Error("Workload replay mismatch");
   const cost=6*(row.slots*slotCost+row.packs*packCost);
   grid.push({slots:row.slots,packs:row.packs,cost,screen});
   yield {phase:"Interruptions",tested:grid.length,total:normal.grid.length};
 }
 const finalists=grid.filter(r=>r.screen.meets).sort((a,b)=>a.cost-b.cost||a.slots-b.slots);
 const selected=grid.filter((r,i)=>!i||normal.frontier.includes(normal.grid[i])||r.cost===finalists[0]?.cost&&r.screen.meets);
 for(const [i,r] of selected.entries()){
   r.lowestCost=r.cost===finalists[0]?.cost&&r.screen.meets;
   r.validation=normal.fixed?null:paired(r,checkSeed,512);
   yield {phase:"Checking candidates",tested:i+1,total:selected.length};
 }
 return {version:normal.version,settings:normal.settings,sequenceOptions:normal.sequenceOptions,
   periodSettings:normal.periodSettings,step,required,costs,outage,startingAvailability:reduced.available,
   fixed:normal.fixed,grid,selected};
}
if(typeof module!=="undefined")module.exports.disruptionSearch=disruptionSearch;

// Last excess anywhere in the network determines sustained queue recovery.
// Clearing a queue through a missed request is separately counted.
function queueRecovery(normal,shock,end){
 const excess=shock.rounds.map((r,t)=>r.hospitals.reduce((sum,h,i)=>
   sum+Math.max(0,h.waiting-normal.rounds[t].hospitals[i].waiting),0));
 const last=excess.findLastIndex(x=>x>0)+1;
 return {excess,status:!last?"unaffected":last===6?"unresolved":"recovered",
   periods:!last||last===6?null:Math.max(1,last+1-end),
   missedChange:shock.totals.missed-normal.totals.missed};
}
function replayLocal(sequence,report,budgetIndex,trialIndex){
 const event=report.scenarios[trialIndex],row=report.results[budgetIndex];
 if(!event||!row)throw RangeError("Unknown budget or scenario.");
 const settings={...report.settings,slots:row.slots,packs:row.packs,demandSeed:event.demandSeed};
 const normal=simulateResources(sequence,settings,true);
 const shock=simulateResources(sequence,settings,true,event);
 const {limit=12,buffer=0,travel=1,cutoffGuard=false}=report.controls??{};
 checkLimit(limit,buffer,travel,cutoffGuard);
 const adaptive=simulateResources(sequence,settings,true,event,limit,buffer);
 const delayed=simulateResources(sequence,settings,true,event,limit,buffer,travel,cutoffGuard);
 const aware=simulateResources(sequence,settings,true,event,limit,buffer,travel,cutoffGuard,true);
 const deadline=simulateResources(sequence,settings,true,event,limit,buffer,travel,cutoffGuard,"deadline");
 return {event,settings,normal,shock,adaptive,delayed,aware,deadline};
}
function checkLimit(limit,buffer,travel,cutoffGuard){
 if(typeof cutoffGuard!=="boolean")throw RangeError("Choose whether to allow transfers after the cutoff.");
 if(!Number.isInteger(travel)||travel<0||travel>6)throw RangeError("Use a whole transfer delay from 0 to 6 periods.");
 if(!Number.isInteger(buffer)||buffer<0||buffer>500)throw RangeError("Use a whole donor buffer from 0 to 500 pairs.");
 if(!Number.isInteger(limit)||limit<0||limit>500)throw RangeError("Use a whole redirection limit from 0 to 500 pairs.");
}
function* recoveryStudy(sequence,search,controls){
 const {limit=12,buffer=0,travel=1,cutoffGuard=false,repeat=false}=controls;
 if(typeof repeat!=="boolean")throw RangeError("Choose the original or repeat sample.");
 checkLimit(limit,buffer,travel,cutoffGuard);
 const {sites,slotLoss,packLoss,seed}=controls;
 const n=sequence.rounds[0].current.length-1;
 if(![sites,slotLoss,packLoss,seed].every(Number.isInteger)||sites<1||sites>n||
    slotLoss<0||slotLoss>100||packLoss<0||packLoss>100||seed<0||seed>4294967295)
   throw RangeError("Use 1 to "+n+" hospitals, losses from 0 to 100 percent and a seed from 0 to 4,294,967,295. Use whole numbers.");
 if(search.settings.outage!=null)throw RangeError("Expected an uninterrupted baseline.");
 const count=256,base=search.settings.demandSeed;
 const block=repeat?92000:90000;
 const startSeed=base+191>=block&&base<block+count?block+1000:block;
 let state=repeat?(seed^0x97d13f28)>>>0:seed;
 function draw(limit){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   return Math.floor(state/4294967296*limit);
 }
 const scenarios=Array.from({length:count},(_,i)=>{
   const start=2+draw(3),end=start+draw(2);
   const pool=Array.from({length:n},(_,j)=>j+1);
   const affected=Array.from({length:sites},()=>pool.splice(draw(pool.length),1)[0]);
   return {demandSeed:startSeed+i,start,end,sites:affected,slotLoss,packLoss};
 });
 const results=[];
 for(const row of search.selected){
   const {slots,packs,cost}=row;
   const trials=[];
   for(const event of scenarios){
     const input={...search.settings,slots,packs,demandSeed:event.demandSeed};
     const a=simulateResources(sequence,input,true);
     const b=simulateResources(sequence,input,true,event);
     const c=simulateResources(sequence,input,true,event,limit,buffer);
     const d=travel?simulateResources(sequence,input,true,event,limit,buffer,travel,cutoffGuard):c;
     function outcome(c){
       const moved=c.rounds.reduce((s,r)=>s+r.hospitals.reduce((x,h)=>x+Math.max(0,h.redirected??0),0),0);
       const inTransit=c.rounds.at(-1).hospitals.reduce((s,h)=>s+(h.inTransit??0),0);
       return {moved,inTransit,pass:!c.shortfall,...queueRecovery(a,c,event.end),
         missedDelta:c.totals.missed-b.totals.missed,pendingDelta:c.totals.pending-b.totals.pending,
         onTimeDelta:c.totals.onTime-b.totals.onTime,
         worseSites:c.access.filter((h,i)=>h.onTime<b.access[i].onTime).map(h=>h.site)};
     }
     const e=travel&&limit?simulateResources(sequence,input,true,event,limit,buffer,travel,cutoffGuard,true):d;
     const f=travel&&limit?simulateResources(sequence,input,true,event,limit,buffer,travel,cutoffGuard,"deadline"):d;
     const adaptive=outcome(c),delayed=outcome(d),aware=outcome(e),deadline=outcome(f);
     deadline.usedCredit=f.rounds.some(r=>r.hospitals.some(h=>h.inboundCredit>0));
     deadline.changed=f.rounds.some((r,k)=>r.hospitals.some((h,i)=>h.redirected!==e.rounds[k].hospitals[i].redirected));
     aware.usedCredit=e.rounds.some(r=>r.hospitals.some(h=>h.inboundCredit>0));
     const first=e.rounds.findIndex((r,k)=>r.hospitals.some((h,i)=>h.redirected!==d.rounds[k].hospitals[i].redirected));
     aware.firstChange=first<0?null:{
       period:first+1,source:e.rounds[first].source,
       sites:e.rounds[first].hospitals.flatMap((h,i)=>{
         const before=d.rounds[first].hospitals[i].redirected;
         return before===h.redirected&&!h.inboundCredit?[]:
           [{site:h.site,credit:h.inboundCredit,before,after:h.redirected}];
       })
     };
     aware.worseVsDelayed=e.access.filter((h,i)=>h.onTime<d.access[i].onTime).map(h=>h.site);
     aware.betterVsDelayed=e.access.filter((h,i)=>h.onTime>d.access[i].onTime).map(h=>h.site);
     const loss=key=>b.rounds.reduce((s,r)=>s+r.hospitals.reduce((x,h)=>x+h[key],0),0);
     trials.push({demandSeed:event.demandSeed,normalPass:!a.shortfall,shockPass:!b.shortfall,
       adaptive,delayed,aware,deadline,lostSlots:loss("lostSlots"),lostPacks:loss("lostPacks"),...queueRecovery(a,b,event.end)});
   }
   const tally=fn=>trials.filter(fn).length;
   const both=tally(t=>t.normalPass&&t.shockPass);
   function summarize(key){
     return {
       moved:tally(t=>t[key].moved>0),
       both:tally(t=>t.normalPass&&t[key].pass),
       gained:tally(t=>t.normalPass&&!t.shockPass&&t[key].pass),
       lost:tally(t=>t.normalPass&&t.shockPass&&!t[key].pass),
       unresolved:tally(t=>t[key].status==="unresolved"),
       cleared:tally(t=>t.status==="unresolved"&&t[key].status!=="unresolved"),
       relapsed:tally(t=>t.status!=="unresolved"&&t[key].status==="unresolved"),
       fewerMisses:tally(t=>t[key].missedDelta<0),moreMisses:tally(t=>t[key].missedDelta>0),
       fewerPending:tally(t=>t[key].pendingDelta<0),morePending:tally(t=>t[key].pendingDelta>0),
       worseSites:tally(t=>t[key].worseSites.length>0)
     };
   }
   const adaptive=summarize("adaptive"),delayed=summarize("delayed");
   delayed.outstanding=tally(t=>t.delayed.inTransit>0);
   delayed.sentPairs=trials.reduce((s,t)=>s+t.delayed.moved,0);
   delayed.transitPairs=trials.reduce((s,t)=>s+t.delayed.inTransit,0);
   delayed.gainedVsImmediate=tally(t=>t.normalPass&&!t.adaptive.pass&&t.delayed.pass);
   delayed.lostVsImmediate=tally(t=>t.normalPass&&t.adaptive.pass&&!t.delayed.pass);
   const aware={
     ...summarize("aware"),
     changed:tally(t=>t.aware.firstChange!==null),
     credited:tally(t=>t.aware.usedCredit),
     sentPairs:trials.reduce((s,t)=>s+t.aware.moved,0),
     transitPairs:trials.reduce((s,t)=>s+t.aware.inTransit,0),
     gainedVsDelayed:tally(t=>t.normalPass&&!t.delayed.pass&&t.aware.pass),
     lostVsDelayed:tally(t=>t.normalPass&&t.delayed.pass&&!t.aware.pass),
     betterVsDelayed:tally(t=>t.aware.betterVsDelayed.length>0),
     worseVsDelayed:tally(t=>t.aware.worseVsDelayed.length>0),
     fewerPendingVsDelayed:tally(t=>t.aware.pendingDelta<t.delayed.pendingDelta),
     morePendingVsDelayed:tally(t=>t.aware.pendingDelta>t.delayed.pendingDelta),
     fewerMissesVsDelayed:tally(t=>t.aware.missedDelta<t.delayed.missedDelta),
     moreMissesVsDelayed:tally(t=>t.aware.missedDelta>t.delayed.missedDelta)
   };
   const deadline={
     ...summarize("deadline"),credited:tally(t=>t.deadline.usedCredit),changed:tally(t=>t.deadline.changed),
     sentPairs:trials.reduce((s,t)=>s+t.deadline.moved,0),
     fewerMissesVsAware:tally(t=>t.deadline.missedDelta<t.aware.missedDelta),
     moreMissesVsAware:tally(t=>t.deadline.missedDelta>t.aware.missedDelta),
     fewerPendingVsAware:tally(t=>t.deadline.pendingDelta<t.aware.pendingDelta),
     morePendingVsAware:tally(t=>t.deadline.pendingDelta>t.aware.pendingDelta)
   };
   results.push({slots,packs,cost,both,adaptive,delayed,aware,deadline,meets:both*100>=search.required*count,
     normal:tally(t=>t.normalPass),shock:tally(t=>t.shockPass),
     unaffected:tally(t=>t.status==="unaffected"),unresolved:tally(t=>t.status==="unresolved"),
     recovered:tally(t=>t.status==="recovered"),moreMissed:tally(t=>t.missedChange>0),
     recoveredWithMoreMissed:tally(t=>t.status==="recovered"&&t.missedChange>0),
     excessByPeriod:Array.from({length:6},(_,i)=>tally(t=>t.excess[i]>0)),trials});
   yield {tested:results.length,total:search.selected.length};
 }
 const {version,sequenceOptions,periodSettings,settings,required,step,costs,outage,selected}=search;
 return {version,sequenceOptions,periodSettings,settings,required,step,costs,outage,selected,
   scope:"Synthetic local loss after dispatch, replacing the network interruption. Compare each queue with its matched baseline through period 6.",
   controls:{...controls,limit,buffer,travel,cutoffGuard,repeat},count,scenarios,results};
}
if(typeof module!=="undefined")Object.assign(module.exports,{queueRecovery,recoveryStudy,replayLocal});

// Match by construction within each generated history. Store grouped scores
// and one reproducible example per transition instead of all individual rows.
function delayComparison(sequence,settings,threshold,visit=null){
 const generate=typeof module==="undefined"?reviewPeriod:require("./cohort").reviewPeriod;
 const group=()=>({count:0,availableError:0,lateError:0,worse:0,better:0,tied:0,example:null});
 const groups={both:group(),lost:group(),gained:group(),neither:group()};
 const all=group(),widerSmallerGap=group(),widerSmallerRatio=group();
 const matrix=()=>sequence.rounds.map(r=>Array(r.current.length-1).fill(0));
 const available=matrix(),late=matrix();
 function add(g,p){
   g.count++;
   g.availableError+=p.available.error;
   g.lateError+=p.late.error;
   g[p.late.error>p.available.error?"worse":p.late.error<p.available.error?"better":"tied"]++;
   g.example??=p;
 }
 const periods=sequence.rounds.map(r=>generate({...sequence.options,changedSites:r.changedSites},r.period,threshold,p=>{
   const a=p.available,b=p.late;
   available[p.period-1][p.site-1]+=Number(a.review);
   late[p.period-1][p.site-1]+=Number(b.review);
   add(all,p);
   add(groups[a.review?(b.review?"both":"lost"):(b.review?"gained":"neither")],p);
   if(b.deviation>a.deviation){
     if(b.gap<a.gap)add(widerSmallerGap,p);
     if(b.ratio<a.ratio)add(widerSmallerRatio,p);
   }
   if(visit)visit(p);
 }));
 for(const g of [all,widerSmallerGap,widerSmallerRatio,...Object.values(groups)]){
   g.availableError=g.count?g.availableError/g.count:null;
   g.lateError=g.count?g.lateError/g.count:null;
 }
 const run=grid=>simulateResources(sequence,settings,true,null,0,0,0,false,false,grid);
 return {periods,paired:{all,groups,widerSmallerGap,widerSmallerRatio,available:run(available),late:run(late)}};
}
function inspectDelayPair(report,period,site,caseAtSite){
 const generate=typeof module==="undefined"?reviewPeriod:require("./cohort").reviewPeriod;
 const row=report.periods[period-1]?.[site-1];
 if(![period,site,caseAtSite].every(Number.isInteger)||!row||caseAtSite<1||caseAtSite>row.cases)
   throw RangeError("Choose an existing period, hospital and case.");
 const changedSites=report.changedSitesByPeriod[period-1];
 let found;
 generate({...report.options,changedSites},period,report.threshold,p=>{
   if(p.site===site&&p.caseAtSite===caseAtSite)found=p;
 });
 if(!found)throw Error("Case unavailable.");
 return found;
}

// A separate hypothetical load experiment. The budget search is unchanged.
function forecastWorkload(sequence,settings,threshold){
 const baseline=simulateResources(sequence,settings,true);
 const {periods,paired}=delayComparison(sequence,settings,threshold);
 const grid=periods.map(sites=>sites.map(h=>h.count));
 const reviews=grid.flat().reduce((s,x)=>s+x,0);
 const expanded=sequence.options.late?paired.late:paired.available;
 const mean=(group,count)=>count?periods.flat().reduce((s,h)=>s+h.errors[group],0)/count:null;
 const heldOut={review:mean("review",reviews),other:mean("other",sequence.options.count*6-reviews)};
 if(expanded.totals.demand-baseline.totals.demand!==reviews)throw Error("Review workload imbalance.");
 return {version:"0.88.0",scope:"Synthetic forecast disagreement work only. No clinical interpretation.",
   options:sequence.options,duration:sequence.duration,windowSize:sequence.windowSize,cutoff:sequence.cutoff,
   settings,threshold,changedSitesByPeriod:sequence.rounds.map(r=>r.changedSites),periods,reviews,heldOut,baseline,expanded,paired};
}
if(typeof module!=="undefined")Object.assign(module.exports,{forecastWorkload,inspectDelayPair,delayComparison});

// Rank only released forecast features. A separate array holds the scores
// against withheld readings and is never passed into this function.
// Twice the zero-based midrank keeps tied scores equal using integer arithmetic.
function combinedOrder(group,blend){
 const scores=new Map(group.map(x=>[x.id,0]));
 for(const [key,weight] of [["ratio",100-blend.weight],["deviation",blend.weight]]){
   const order=group.slice().sort((a,b)=>a[key]-b[key]);
   for(let i=0,j;i<order.length;i=j){
     j=i+1;
     while(j<order.length&&order[j][key]===order[i][key])j++;
     for(let k=i;k<j;k++){
       const id=order[k].id;
       scores.set(id,scores.get(id)+weight*(i+j-1));
     }
   }
 }
 const order=group.slice().sort((a,b)=>scores.get(b.id)-scores.get(a.id)||b.ratio-a.ratio||a.id-b.id);
 return order;
}
function combinedRank(group,count,blend){
 return reserveReviews(combinedOrder(group,blend),count,blend);
}
function reserveReviews(order,count,blend){
 const raw=order.slice(0,count).map(x=>x.id);
 const minimum=Math.min(Math.floor(count/2),Math.ceil(count*blend.minimum/100));
 const keep=new Set();
 for(const late of [true,false]){
   for(const h of order.filter(x=>x.late===late).slice(0,minimum))keep.add(h.id);
 }
 const unavailable=2*minimum-keep.size;
 for(const x of order){
   if(keep.size===count)break;
   keep.add(x.id);
 }
 return {raw,protectedIds:[...keep],minimum,unavailable};
}
function rankReviews(features,local,blend=null,limits=[]){
 const selected={ratio:[],gap:[],uncertainty:[]};
 if(blend){
   selected.combined=[];
   selected.protected=[];
 }
 const groups=new Map();
 for(const x of features){
   const key=local?x.site:0;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(x);
   if(x.review)selected.ratio.push(x.id);
 }
 for(const group of groups.values()){
   const count=group.filter(x=>x.review).length;
   if(blend){
     const {raw,protectedIds,minimum,unavailable}=combinedRank(group,count,blend);
     selected.combined.push(...raw);
     selected.protected.push(...protectedIds);
     limits.push({site:local?group[0].site:null,count,minimum,unavailable});
   }
   const gap=(a,b)=>b.gap-a.gap||a.id-b.id;
   const uncertainty=(a,b)=>b.deviation-a.deviation||b.ratio-a.ratio||a.id-b.id;
   for(const [key,compare] of Object.entries({gap,uncertainty})){
     selected[key].push(...group.slice().sort(compare).slice(0,count).map(x=>x.id));
   }
 }
 for(const ids of Object.values(selected))ids.sort((a,b)=>a-b);
 return selected;
}

// Work types 0, 1 and 2 represent ordinary requests, timely-report
// reviews and delayed-report reviews. Unit inputs retain the original path.
function reviewWork(costs,projected=false,percentile=null){
 if(percentile!==null&&(!projected||!Number.isInteger(percentile)||percentile<10||percentile>90))
   throw RangeError("Use projected dispatch and a whole planning percentile from 10 to 90.");
 if(typeof projected!=="boolean")throw RangeError("Choose count or projected resource dispatch.");
 if(costs===undefined){
   if(!projected)return null;
   costs={timelySlots:1,timelyPacks:1,delayedSlots:1,delayedPacks:1,first:false};
 }
 if(!costs||typeof costs.first!=="boolean"||
    ![costs.timelySlots,costs.timelyPacks,costs.delayedSlots,costs.delayedPacks].every(v=>Number.isInteger(v)&&v>=1&&v<=6))
   throw RangeError("Use whole review requirements from 1 to 6 slots and packs and choose an arrival order.");
 const units=[[1,1],[costs.timelySlots,costs.timelyPacks],[costs.delayedSlots,costs.delayedPacks]];
 if(!projected&&units.flat().every(x=>x===1))return null;
 return {costs,units,projected,percentile,jobs:[]};
}
function mixedReviewStudy(sequence,settings,threshold,controls,collect=null,corrections=null,bySite=null,feedbackWindow=0){
 if(!Number.isInteger(feedbackWindow)||feedbackWindow<0||feedbackWindow>3)
   throw RangeError("Choose zero to three released forecasts.");
 const {firstSites,firstRate,otherRate,seed,local,blend=null}=controls;
 if(blend!==null&&(!Number.isInteger(blend.weight)||blend.weight<0||blend.weight>100||
    !Number.isInteger(blend.minimum)||blend.minimum<0||blend.minimum>50))
   throw RangeError("Use a whole uncertainty weight from 0 to 100 and a minimum share from 0 to 50 percent.");
 const n=sequence.rounds[0].current.length-1;
 if(![firstSites,firstRate,otherRate,seed].every(Number.isInteger)||firstSites<0||firstSites>n||
    firstRate<0||firstRate>100||otherRate<0||otherRate>100||seed<0||seed>4294967295||typeof local!=="boolean")
   throw RangeError("Use 0 to "+n+" hospitals, whole percentages from 0 to 100 and a whole seed from 0 to 4,294,967,295.");
 const generate=typeof module==="undefined"?reviewPeriod:require("./cohort").reviewPeriod;
 const baseline=simulateResources(sequence,settings,true);
 const names=["ratio","gap","uncertainty"];
 if(blend)names.push("combined","protected");
 const work=Object.fromEntries(names.map(key=>[key,reviewWork(controls.costs,controls.projected,controls.percentile)]));
 const policies=Object.fromEntries(names.map(key=>[key,{reviews:0,lateReviews:0,replaced:0,selectedError:0,otherError:0,grid:[]}]));
 let state=(seed^0xc7f031a9)>>>0;
 function draw(){
   state=(state+0x6d2b79f5)>>>0;
   let x=Math.imul(state^(state>>>15),1|state);
   x^=x+Math.imul(x^(x>>>7),61|x);
   return ((x^(x>>>14))>>>0)/4294967296;
 }
 const sites=Array.from({length:n},(_,i)=>({site:i+1,rate:i<firstSites?firstRate:otherRate,cases:0,late:0}));
 const periods=sequence.rounds.map(r=>{
   const features=[],errors=[],lateCases=[];
   generate({...sequence.options,changedSites:r.changedSites},r.period,threshold,p=>{
     const site=sites[p.site-1],late=draw()*100<site.rate;
     const {ratio,gap,deviation,review,error}=late?p.late:p.available;
     const id=features.length+1;
     site.cases++;
     if(late){site.late++;lateCases.push(id);}
     features.push({id,site:p.site,caseAtSite:p.caseAtSite,late,ratio,gap,deviation,review});
     errors.push(error);
   });
   if(collect)collect(features,errors);
   const limits=[],selected=rankReviews(features,local,blend,limits),delayed=new Set(lateCases);
   for(const key of names){
     const jobs=work[key]?Array.from({length:n},()=>[]):null;
     if(jobs)work[key].jobs.push(jobs);
     const policy=policies[key],grid=Array(n).fill(0),ids=new Set(selected[key]);
     for(const f of features){
       if(ids.has(f.id)){
         grid[f.site-1]++;
         if(jobs)jobs[f.site-1].push(f.late?2:1);
         policy.reviews++;
         if(delayed.has(f.id))policy.lateReviews++;
         if(!f.review)policy.replaced++;
         policy.selectedError+=errors[f.id-1];
       }else policy.otherError+=errors[f.id-1];
     }
     policy.grid.push(grid);
   }
   return {period:r.period,changedSites:r.changedSites,lateCases,selected,...(blend?{limits}:{})};
 });
 const cases=sites.reduce((s,x)=>s+x.cases,0),late=sites.reduce((s,x)=>s+x.late,0);
 for(const [key,p] of Object.entries(policies)){
   p.selectedError=p.reviews?p.selectedError/p.reviews:null;
   p.otherError=p.reviews<cases?p.otherError/(cases-p.reviews):null;
   p.resources=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,work[key]);
   if(work[key]){
     const c=work[key].costs;
     if(work[key].projected){
       if(work[key].percentile!=null){
         p.lastDispatch=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,{...work[key],percentile:null});
         p.forecastScore=scoreBands(p.resources.rounds,work[key].percentile);
         if(corrections){
           p.adjusted=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,{...work[key],correction:corrections[key]});
           p.adjustedScore=scoreBands(p.adjusted.rounds,work[key].percentile);
           if(bySite)p.siteAdjusted=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,{...work[key],correction:bySite[key]});
           if(bySite&&feedbackWindow)p.adaptive=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,
             {...work[key],correction:bySite[key],feedbackWindow});
         }
       }
       p.countDispatch=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,{...work[key],projected:false});
     }
     p.requiredSlots=(p.reviews-p.lateReviews)*c.timelySlots+p.lateReviews*c.delayedSlots;
     p.requiredPacks=(p.reviews-p.lateReviews)*c.timelyPacks+p.lateReviews*c.delayedPacks;
     const unitWork=work[key].projected?{...work[key],units:[[1,1],[1,1],[1,1]]}:null;
     p.unitTotals=simulateResources(sequence,settings,true,null,0,0,0,false,false,p.grid,unitWork).totals;
   }
   if(p.reviews!==policies.ratio.reviews||p.resources.totals.demand!==baseline.totals.demand+p.reviews)
     throw Error("Matched review counts do not balance.");
 }
 return {version:"0.88.0",scope:"Synthetic week 28 report delays. Equal review counts per period. No intervention effect modeled.",
   options:sequence.options,duration:sequence.duration,windowSize:sequence.windowSize,cutoff:sequence.cutoff,
   settings,threshold,controls,cases,late,sites,periods,policies,baseline};
}
if(typeof module!=="undefined")Object.assign(module.exports,{mixedReviewStudy,rankReviews});

// Eight blocks per cohort cover the original evaluation, history, periods
// two through six and a spare block. Each history uses 16 uniform draws.
function reviewSeeds(options,controls,i){
 const offset=Math.imul(0x6d2b79f5,i*8*8192*16);
 return {cohortSeed:(options.seed+offset)>>>0,delaySeed:(((controls.seed^0xc7f031a9)+offset)^0xc7f031a9)>>>0};
}
function* repeatMixedReviews(report){
 const make=typeof module==="undefined"?periodStudy:require("./periods").periodStudy;
 const {options,duration,windowSize,cutoff,settings,threshold,controls}=report;
 if(!controls.blend)throw RangeError("Run the combined comparison first.");
 const rows=[];
 for(let i=1;i<=16;i++){
   const {cohortSeed,delaySeed}=reviewSeeds(options,controls,i);
   const seq=make({...options,seed:cohortSeed},duration,windowSize,cutoff);
   const run=mixedReviewStudy(seq,settings,threshold,{...controls,seed:delaySeed});
   const policies={};
   for(const [key,p] of Object.entries(run.policies)){
     const {missed,pending,onTime}=p.resources.totals;
     policies[key]={reviews:p.reviews,lateReviews:p.lateReviews,selectedError:p.selectedError,
       otherError:p.otherError,missed,pending,onTime,
       ...(p.lastDispatch?{lastTotals:p.lastDispatch.totals,forecastScore:p.forecastScore}:{}),
       ...(p.countDispatch?{countTotals:p.countDispatch.totals}:{})};
   }
   rows.push({cohortSeed,delaySeed,late:run.late,policies,
     unavailable:run.periods.flatMap(r=>r.limits).reduce((s,x)=>s+x.unavailable,0)});
   yield i;
 }
 return {version:report.version,options,duration,windowSize,cutoff,settings,threshold,controls,rows};
}
if(typeof module!=="undefined")module.exports.repeatMixedReviews=repeatMixedReviews;

// Each grid point sees the same cohort, reporting delays and surge. Reuse
// ordering across reservation levels. Held-out errors enter after selection.
function* reviewTradeoffs(report){
 const make=typeof module==="undefined"?periodStudy:require("./periods").periodStudy;
 const {options,duration,windowSize,cutoff,settings,threshold,controls}=report;
 if(!controls.blend)throw RangeError("Run the combined comparison first.");
 const axis=values=>[...new Set(values)].sort((a,b)=>a-b);
 const weights=axis([0,5,10,25,50,100,controls.blend.weight]);
 const minimums=axis([0,10,20,30,40,50,controls.blend.minimum]);
 const cohorts=[],cells=weights.flatMap(weight=>minimums.map(minimum=>({weight,minimum,rows:[]})));
 for(let i=1;i<=32;i++){
   const {cohortSeed,delaySeed}=reviewSeeds(options,controls,i);
   const seq=make({...options,seed:cohortSeed},duration,windowSize,cutoff);
   const periods=[];
   const run=mixedReviewStudy(seq,settings,threshold,{...controls,seed:delaySeed},(features,errors)=>{
     const groups=new Map();
     for(const f of features){
       const key=controls.local?f.site:0;
       if(!groups.has(key))groups.set(key,[]);
       groups.get(key).push(f);
     }
     periods.push({features,errors,groups:[...groups.values()].map(group=>({
       group,count:group.filter(f=>f.review).length
     }))});
   });
   const base=run.policies.ratio;
   const {missed,pending,onTime}=base.resources.totals;
   cohorts.push({cohortSeed,delaySeed,reviews:base.reviews,lateReviews:base.lateReviews,
     selectedError:base.selectedError,missed,pending,onTime});
   for(const weight of weights){
     for(const period of periods)for(const g of period.groups)g.order=combinedOrder(g.group,{weight});
     for(const cell of cells.filter(c=>c.weight===weight)){
       let unavailable=0,lateReviews=0,error=0,reviews=0;
       const work=reviewWork(controls.costs,controls.projected,controls.percentile);
       const grid=periods.map(({features,errors,groups})=>{
         const jobs=work?Array.from({length:run.sites.length},()=>[]):null;
         if(jobs)work.jobs.push(jobs);
         const counts=Array(run.sites.length).fill(0);
         const selected=new Set();
         for(const g of groups){
           const pick=reserveReviews(g.order,g.count,cell);
           unavailable+=pick.unavailable;
           for(const id of pick.protectedIds)selected.add(id);
         }
         for(const f of features)if(selected.has(f.id)){
           counts[f.site-1]++;
           if(jobs)jobs[f.site-1].push(f.late?2:1);
           lateReviews+=Number(f.late);
           error+=errors[f.id-1];
           reviews++;
         }
         return counts;
       });
       if(reviews!==base.reviews)throw Error("Unequal review workload.");
       const result=simulateResources(seq,settings,true,null,0,0,0,false,false,grid,work);
       const t=result.totals;
       cell.rows.push({lateReviews,unavailable,selectedError:reviews?error/reviews:null,
         missed:t.missed,pending:t.pending,onTime:t.onTime});
     }
   }
   yield i;
 }
 function summary(cell,start){
   const rows=cell.rows.slice(start,start+16);
   const sum=fn=>rows.reduce((s,x,i)=>s+fn(x,cohorts[start+i]),0);
   const total=sum((x,b)=>b.reviews);
   const delta=key=>sum((x,b)=>x[key]-b[key])/rows.length;
   return {missed:delta("missed"),pending:delta("pending"),onTime:delta("onTime"),
     fewer:sum((x,b)=>Number(x.missed<b.missed)),more:sum((x,b)=>Number(x.missed>b.missed)),
     lateShare:total?sum(x=>x.lateReviews)/total:null,
     error:total?sum((x,b)=>b.reviews*(x.selectedError-b.selectedError))/total:null,
     unavailable:sum(x=>x.unavailable)};
 }
 for(const cell of cells){
   cell.initial=summary(cell,0);
   cell.repeat=summary(cell,16);
 }
 return {version:report.version,options,duration,windowSize,cutoff,settings,threshold,controls,
   scope:"Synthetic ranking grid. Paired changes from ratio. First and second sets each contain 16 cohorts.",
   weights,minimums,cohorts,cells};
}
if(typeof module!=="undefined")module.exports.reviewTradeoffs=reviewTradeoffs;

// Fit one correction per ranking and resource, then freeze it before testing.
// Padding changes the interval. Only the planning value changes dispatch.
function* calibrateArrivals(report,stress=null){
 const {options,duration,windowSize,cutoff,settings,threshold,controls}=report;
 const {percentile}=controls;
 if(!controls.projected||percentile==null)throw RangeError("Choose historical changes first.");
 if(settings.lag>=3)throw RangeError("No eligible forecasts in six periods at this reporting lag.");
 const make=typeof module==="undefined"?periodStudy:require("./periods").periodStudy;
 const resources={slots:"arrivalSlots",packs:"arrivalPacks"};
 const fitSeeds=[],tests=[],samples={},corrections={},summary={};
 const n=options.siteCount??16;
 if(stress!==null&&(!Number.isInteger(stress.first)||stress.first<1||stress.first>n||
    !Number.isInteger(stress.extra)||stress.extra<(settings.variation??0)||stress.extra>100))
   throw RangeError("Choose a test hospital from 1 to "+n+" and whole extra requests from "+(settings.variation??0)+" to 100.");
 const feedbackWindow=stress?.feedbackWindow??0;
 if(!Number.isInteger(feedbackWindow)||feedbackWindow<0||feedbackWindow>3)
   throw RangeError("Choose zero to three released forecasts.");
 const bySite=stress?{}:null;
 function sample(i,adjustment,shift=false){
   const {cohortSeed,delaySeed}=reviewSeeds(options,controls,i);
   const demandSeed=((settings.demandSeed??42)+i)>>>0;
   const seq=make({...options,seed:cohortSeed},duration,windowSize,cutoff);
   const input=shift?{...settings,first:stress.first,extra:stress.extra,demandSeed}:{...settings,demandSeed};
   const run=mixedReviewStudy(seq,input,threshold,{...controls,seed:delaySeed},null,adjustment,adjustment?bySite:null,feedbackWindow);
   return {seeds:{cohortSeed,delaySeed,demandSeed},policies:run.policies};
 }
 for(let i=33;i<=48;i++){
   const {seeds,policies}=sample(i,null);
   fitSeeds.push(seeds);
   for(const [key,p] of Object.entries(policies)){
     const pool=samples[key]??={slots:[],packs:[]};
     for(const round of p.resources.rounds)for(const h of round.hospitals){
       if(!h.forecast)continue;
       for(const [name,field] of Object.entries(resources)){
         const f=h.forecast[name],y=h[field];
         pool[name].push({site:h.site,outside:Math.max(0,f.low-y,y-f.high),residual:y-f.plan});
       }
     }
   }
   yield {phase:"Fitting",completed:i-32};
 }
 for(const [key,pool] of Object.entries(samples)){
   corrections[key]={};
   for(const [name,rows] of Object.entries(pool)){
     function fit(data){
       if(!data.length)throw Error("Missing calibration history.");
       const quantile=(field,q)=>data.map(r=>r[field]).sort((a,b)=>a-b)[Math.ceil(data.length*q/100)-1];
       return {count:data.length,pad:quantile("outside",80),shift:quantile("residual",percentile)};
     }
     corrections[key][name]=fit(rows);
     if(bySite){
       bySite[key]??=Array.from({length:n},()=>({}));
       bySite[key].forEach((c,i)=>c[name]=fit(rows.filter(r=>r.site===i+1)));
     }
   }
 }
 // Accumulate the same held-out hospital-period observations under all
 // three dispatch rules. Include service before forecast history is available.
 const comparisons={original:{},shifted:{}};
 function record(scenario,policies){
   const row={};
   for(const [key,p] of Object.entries(policies)){
     const group=comparisons[scenario][key]??={};
     row[key]={};
     for(const [method,m] of Object.entries({raw:p.resources,pooled:p.adjusted,local:p.siteAdjusted,...(feedbackWindow?{adaptive:p.adaptive}:{})})){
       const sites=group[method]??=Array.from({length:n+1},()=>({
         missed:0,pending:0,onTime:0,slots:{count:0,inside:0,width:0,intervalScore:0,loss:0},
         packs:{count:0,inside:0,width:0,intervalScore:0,loss:0}
       }));
       const {missed,pending,onTime}=m.totals;
       row[key][method]={missed,pending,onTime};
       for(const r of m.rounds)for(const h of r.hospitals){
         for(const acc of [sites[0],sites[h.site]]){
           acc.missed+=h.missed;
           acc.onTime+=h.onTime;
           if(r.period===6)acc.pending+=h.waiting;
           if(!h.forecast)continue;
           for(const [name,field] of Object.entries(resources)){
             const a=acc[name],f=h.forecast[name],y=h[field];
             if(f.feedback){
               a.available=(a.available??0)+Number(f.feedback.errors.length>0);
               a.shifted=(a.shifted??0)+Number(f.feedback.shift!==0);
             }
             a.count++;
             a.inside+=Number(y>=f.low&&y<=f.high);
             a.width+=f.high-f.low;
             a.intervalScore+=f.high-f.low+10*Math.max(0,f.low-y,y-f.high);
             a.loss+=(y-f.plan)*(percentile/100-Number(y<f.plan));
           }
         }
       }
     }
   }
   return row;
 }
 for(let i=49;i<=64;i++){
   const {seeds,policies}=sample(i,corrections);
   const outcomes={};
   for(const [key,p] of Object.entries(policies)){
     outcomes[key]={raw:p.forecastScore,adjusted:p.adjustedScore,before:p.resources.totals,after:p.adjusted.totals};
   }
   const test={...seeds,outcomes};
   if(stress){
     test.original=record("original",policies);
     test.shifted=record("shifted",sample(i,corrections,true).policies);
   }
   tests.push(test);
   yield {phase:"Testing",completed:i-48};
 }
 for(const key of Object.keys(corrections)){
   const pairs=tests.map(t=>t.outcomes[key]);
   const compare=field=>({
     fewer:pairs.filter(x=>x.after[field]<x.before[field]).length,
     more:pairs.filter(x=>x.after[field]>x.before[field]).length,
     change:pairs.reduce((s,x)=>s+x.after[field]-x.before[field],0)
   });
   const result=summary[key]={missed:compare("missed"),pending:compare("pending"),onTime:compare("onTime")};
   for(const name of Object.keys(resources)){
     const aggregate=kind=>{
       const rows=pairs.map(p=>p[kind][name]);
       const count=rows.reduce((s,x)=>s+x.count,0);
       if(!count)throw Error("Missing test forecasts.");
       const mean=field=>rows.reduce((s,x)=>s+x.count*x[field],0)/count;
       return {count,inside:rows.reduce((s,x)=>s+x.inside,0),width:mean("width"),intervalScore:mean("intervalScore"),loss:mean("loss")};
     };
     result[name]={raw:aggregate("raw"),adjusted:aggregate("adjusted")};
   }
 }
 if(stress)for(const scenario of Object.values(comparisons))for(const group of Object.values(scenario))
   for(const sites of Object.values(group))for(const site of sites)for(const name of Object.keys(resources)){
     const a=site[name];
     if(!a.count)throw Error("Missing hospital test observations.");
     for(const field of ["width","intervalScore","loss"])a[field]/=a.count;
   }
 return {...(stress?{stress:{first:stress.first,extra:stress.extra,...(feedbackWindow?{feedbackWindow}:{})},bySite,comparisons}:{}),version:report.version,scope:"Synthetic arrival corrections. Separate fit and test blocks. No coverage guarantee.",
   options,duration,windowSize,cutoff,settings,threshold,controls,fitSeeds,corrections,tests,summary};
}
if(typeof module!=="undefined")module.exports.calibrateArrivals=calibrateArrivals;
