"use strict";
(function(){
 const solve=typeof module==="undefined"?plan:require("./planner");
 const fields=[
   ["intake","Histories per week",10,1,10000],["weeks","Intake weeks",8,1,52],
   ["offset","Weeks from intake to demand",20,1,52],["advance","Weeks earlier per affected group",2,0,52],
   ["groups","Final intake groups affected",1,1,52],["moved","Histories moved per group",5,0,10000],["stock","Fresh packs per week",15,0,100000],
   ["capacity","Weekly route capacity in packs",15,0,100000],["life","Shelf life in weeks",4,1,52],
   ["reserve","Target reserve in packs",10,0,90000],["lead","Reserve lead in weeks",20,0,52],["outage","First closed week (−1 for none)",23,-1,103],
   ["dipStart","First reduced stock week",0,0,103],["dipWeeks","Reduced stock weeks",1,1,104],
   ["dip","Weekly stock reduction in packs",0,0,100000],
   ["closureWeeks","Consecutive closed weeks",1,1,104],
   ["boost","Adaptive extra packs",5,0,90000],["hold","Adaptive duration in weeks",2,1,104]
 ];
 function readiness(input){
   input={dipStart:0,dipWeeks:1,dip:0,groups:1,closureWeeks:1,boost:5,hold:2,...input};
   for(const [key,label,,min,max] of fields){
     const value=input[key];
     if(!Number.isInteger(value)||value<min||value>max)throw RangeError(label+" requires a whole number from "+min+" to "+max+".");
   }
   const {intake,weeks,offset,advance,moved,reserve}=input;
   if(input.groups>weeks)throw RangeError("Affected groups exceed intake weeks.");
   if(moved>intake)throw RangeError("Moved histories exceed each intake.");
   if(advance>offset)throw RangeError("Demand cannot precede intake.");
   return {version:"0.224.0",input:{...input},histories:intake*weeks,base:simulate(input,0),buffered:simulate(input,reserve),
     adaptive:simulate(input,reserve,solve,true),
     response:"After a closed road or demand above schedule, raise the target by boost packs for the next hold weeks. Repeat observations restart the interval. Total reserve capped at 90000 packs.",
     assumptions:"Synthetic single-site exercise. One sealed pack per history. Each week starts with fresh depot supply. No depot carryover. Travel 12 hours, deadline 24 hours. Hospital expiry checked before receipt. Earliest expiry used first. Unfilled demand is lost. Scenarios are alternatives."};
 }
 function simulate(input,buffer,dispatch=solve,adaptive=false,failures=0){
     const {intake,weeks,offset,advance,moved,stock,capacity,life,lead,outage}=input;
     const last=offset+weeks-1;
     const firstAffected=last-input.groups+1;
     const shiftedAt=w=>advance>0&&w>=firstAffected&&w<=last?moved:0;
     const lots=[],rows=[];
     let lastSignal=null;
     let remaining=0,short=0,received=0,expired=0;
     for(let week=0;week<=last;week++){
       const opening=remaining;
       let waste=0;
       while(lots.length&&lots[0].expiry<=week)waste+=lots.shift().packs;
       remaining-=waste;
       const scheduled=week>=offset?intake:0;
       // Only completed weeks can affect this week's extra target.
       const signalWeek=adaptive&&lastSignal!==null&&week-lastSignal<=input.hold?lastSignal:null;
       const fixedTarget=week>=offset-lead?buffer:0;
       const extra=signalWeek===null?0:Math.min(input.boost,90000-fixedTarget);
       const reserveTarget=fixedTarget+extra;
       const request=Math.max(0,scheduled+reserveTarget-remaining);
       const closed=outage>=0&&week>=outage&&week<outage+input.closureWeeks;
       const reduced=week>=input.dipStart&&week<input.dipStart+input.dipWeeks;
       const index=week-offset;
       const failed=index>=0&&index<8&&(failures&(1<<index))!==0;
       const available=failed?0:reduced?Math.max(0,stock-input.dip):stock;
       const shipment=dispatch({item:"Synthetic pack",lots:[{name:"Lot "+week,depot:"Hub",stock:available,expires:life*168,released:true}],
         sites:[{name:"Hospital",need:request,deadline:24}],
         routes:[{name:"Road",depot:"Hub",site:"Hospital",capacity,hours:12,cleared:!closed}]});
       if(shipment.filled)lots.push({expiry:week+life,packs:shipment.filled});
       remaining+=shipment.filled;
       const advancedIn=shiftedAt(week+advance),advancedOut=shiftedAt(week);
       const demand=scheduled+advancedIn-advancedOut;
       if(closed||demand>scheduled)lastSignal=week;
       const used=Math.min(remaining,demand);
       let take=used;
       while(take){
         const amount=Math.min(take,lots[0].packs);
         take-=amount;
         lots[0].packs-=amount;
         if(!lots[0].packs)lots.shift();
       }
       remaining-=used;
       received+=shipment.filled;
       expired+=waste;
       short+=demand-used;
       rows.push({week,available,signalWeek,extra,closed,advancedIn,advancedOut,reserveTarget,opening,expired:waste,scheduled,demand,request,received:shipment.filled,used,short:demand-used,remaining});
     }
     return {buffer,firstReserveWeek:rows.find(r=>r.reserveTarget>0)?.week??null,received,expired,short,remaining,rows};
   }
 const probabilities=[
   ["early","Earlier demand",30],
   ["normalClosure","Road closes if demand stays on time",10],
   ["earlyClosure","Road closes if demand moves earlier",40]
 ];
 function supplyRisk(input,chances){
   for(const [key,label] of probabilities){
     const value=chances?.[key];
     if(!Number.isInteger(value)||value<0||value>100)throw RangeError(label+" requires a whole percentage from 0 to 100.");
   }
   // Validate even inputs belonging to a zero-probability branch.
   const both=readiness(input);
   const advancePossible=input.moved>0&&input.advance>0;
   const closurePossible=input.outage>=0&&input.outage<both.base.rows.length;
   const early=advancePossible?chances.early:0;
   const normalRoad=closurePossible?chances.normalClosure:0;
   const earlyRoad=closurePossible?chances.earlyClosure:0;
   // Integer weights out of 10,000 keep percentile boundaries exact.
   const cases=[];
   for(const shifted of [false,true])for(const closed of [false,true]){
     const road=shifted?earlyRoad:normalRoad;
     const weight=(shifted?early:100-early)*(closed?road:100-road);
     if(!weight)continue;
     const run=shifted&&closed?both:readiness({...input,moved:shifted?input.moved:0,outage:closed?input.outage:-1});
     cases.push({name:shifted?(closed?"Both":"Earlier only"):(closed?"Closure only":"Neither"),
       shifted,closed,weight,probability:weight/10000,run});
   }
   function mean(f){return cases.reduce((sum,c)=>sum+c.weight*f(c),0)/10000;}
   return {version:both.version,input:both.input,chances:{...chances},advancePossible,closurePossible,
     base:summary(cases,"base"),buffered:summary(cases,"buffered"),adaptive:summary(cases,"adaptive"),cases,
     adaptiveVsFixed:{
       less:mean(c=>Number(c.run.adaptive.short<c.run.buffered.short)),
       equal:mean(c=>Number(c.run.adaptive.short===c.run.buffered.short)),
       more:mean(c=>Number(c.run.adaptive.short>c.run.buffered.short))
     },
     less:mean(c=>Number(c.run.buffered.short<c.run.base.short)),
     equal:mean(c=>Number(c.run.buffered.short===c.run.base.short)),
     more:mean(c=>Number(c.run.buffered.short>c.run.base.short)),
     meaning:"Input chances are percentages. Output probabilities are fractions. Each weight is out of 10000. Cases include only positive probability calendars. All shortages and expirations count packs over the whole horizon."};
 }
   function summary(cases,key){
     function mean(f){return cases.reduce((sum,c)=>sum+c.weight*f(c),0)/10000;}
     const ordered=cases.slice().sort((a,b)=>a.run[key].short-b.run[key].short);
     let cumulative=0;
     const p95=ordered.find(c=>(cumulative+=c.weight)>=9500).run[key].short;
     return {chanceShort:mean(c=>Number(c.run[key].short>0)),expectedShort:mean(c=>c.run[key].short),
       expectedExpired:mean(c=>c.run[key].expired),expectedReceived:mean(c=>c.run[key].received),
       percentile95:p95,worst:ordered.at(-1).run[key].short};
   }
 function strategySweep(input,chances){return comparePolicies(input,chances,false);}
 function responseSweep(input,chances){return comparePolicies(input,chances,true);}
 function comparePolicies(input,chances,adaptive){
   const risk=supplyRisk(input,chances);
   const {reserve,offset,lead,boost,hold}=risk.input;
   const ceiling=adaptive?boost:reserve;
   const sizes=new Set([0,ceiling]);
   for(const limit of [ceiling,input.intake,input.moved,input.intake+input.moved]){
     for(let i=1;i<=20;i++)sizes.add(Math.round(i*Math.min(limit,ceiling)/20));
   }
   const quantities=[...sizes].sort((a,b)=>a-b);
   const dispatch=cachedDispatch();
   const candidates=[];
   const first=adaptive?1:0;
   const last=adaptive?hold:offset;
   for(const amount of quantities)for(let weeks=first;weeks<=(amount?last:first);weeks++){
     const settings=adaptive?{boost:amount,hold:weeks}:{reserve:amount,lead:weeks};
     let extraWeight=0,extraPacks=0;
     const cases=risk.cases.map(({weight,run})=>{
       const policy=simulate({...run.input,...settings},adaptive?reserve:amount,dispatch,adaptive);
       const difference=policy.received-run.buffered.received;
       if(adaptive&&policy.short===run.buffered.short&&difference>0){
         extraWeight+=weight;
         extraPacks+=weight*difference;
       }
       return {weight,run:{policy}};
     });
     const row={...settings,...summary(cases,"policy")};
     if(adaptive){
       row.chanceExtraSameShort=extraWeight/10000;
       row.meanExtraSameShort=extraPacks/10000;
     }
     candidates.push(row);
   }
   const metrics=["chanceShort","expectedShort","expectedExpired","expectedReceived","percentile95","worst"];
   if(adaptive)metrics.push("chanceExtraSameShort","meanExtraSameShort");
   const dominates=(a,b)=>metrics.every(k=>a[k]<=b[k])&&metrics.some(k=>a[k]<b[k]);
   const groups=new Map();
   for(const row of candidates){
     const key=metrics.map(k=>row[k]).join("/");
     if(!groups.has(key))groups.set(key,{...row,count:0});
     groups.get(key).count++;
   }
   const unique=[...groups.values()];
   const frontier=unique.filter(b=>!unique.some(a=>dominates(a,b)))
     .sort((a,b)=>a.expectedShort-b.expectedShort||a.expectedReceived-b.expectedReceived);
   const current=candidates.find(r=>adaptive?r.boost===boost&&r.hold===(boost?hold:1):r.reserve===reserve&&r.lead===(reserve?Math.min(offset,lead):0));
   return {version:risk.version,input:risk.input,chances:risk.chances,quantities,sampled:quantities.length!==ceiling+1,
     metrics,candidates,frontier,current,dominated:frontier.some(a=>dominates(a,current)),
     meaning:adaptive?"Frontier minimizes all eight metrics. Count groups equal metrics. Boost in packs and hold in weeks. Chances are fractions. Extra packs count only positive net receipts above fixed with equal total shortfall, averaged over all calendars. Other amounts are packs.":"For each frontier row, no tested row improves a metric without worsening another. Count groups equal metrics. Lead in weeks. Shortage probability is a fraction. Other metrics count packs."};
 }
 function responseStress(input,chances,spread=10,loss=10){
   const nominal=supplyRisk(input,chances);
   if(!Number.isInteger(spread)||spread<0||spread>100)throw RangeError("Chance variation must be 0 to 100 whole percentage points.");
   if(!Number.isInteger(loss)||loss<0||loss>100)throw RangeError("Supply reduction must be 0 to 100 whole packs.");
   const limit=Math.min(input.stock,input.capacity);
   const floor=Math.max(0,limit-loss);
   const endpoints=p=>[...new Set([Math.max(0,p-spread),Math.min(100,p+spread)])];
   const bounds=Object.fromEntries(probabilities.map(([k])=>[k,endpoints(chances[k])]));
   const rows=[];
   // At a fixed supply limit, the weights are affine in each probability separately.
   // Replay every possible branch even when its nominal probability is zero.
   for(let cap=limit;cap>=floor;cap--){
     const all=supplyRisk({...input,capacity:cap},{early:50,normalClosure:50,earlyClosure:50});
     for(const early of bounds.early)for(const normalClosure of bounds.normalClosure)for(const earlyClosure of bounds.earlyClosure){
       let saved=0,received=0,expired=0;
       for(const {shifted,closed,run} of all.cases){
         const move=all.advancePossible?early:0;
         const road=all.closurePossible?(shifted?earlyClosure:normalClosure):0;
         const weight=(shifted?move:100-move)*(closed?road:100-road);
         saved+=weight*(run.buffered.short-run.adaptive.short);
         received+=weight*(run.adaptive.received-run.buffered.received);
         expired+=weight*(run.adaptive.expired-run.buffered.expired);
       }
       rows.push({cap,early,normalClosure,earlyClosure,saved:saved/10000,received:received/10000,expired:expired/10000});
     }
   }
   const ranges={};
   for(const k of ["saved","received","expired"]){
     const low=rows.reduce((a,b)=>b[k]<a[k]?b:a);
     const high=rows.reduce((a,b)=>b[k]>a[k]?b:a);
     ranges[k]={low,high};
   }
   return {version:nominal.version,input:nominal.input,chances:nominal.chances,spread,loss,limit,floor,bounds,ranges,rows,
     meaning:"Cap is the weekly open-road ceiling in packs before temporary stock limits. Probabilities are percentages. Saved is fixed minus adaptive mean shortage. Received and expired are adaptive minus fixed means in packs. Each endpoint has its own witness. Rows are alternative assumptions with no assigned probabilities."};
 }
 function durationRisk(input,chances,continuation){
   if(!Number.isInteger(continuation)||continuation<0||continuation>100)
     throw RangeError("Continuation requires a whole percentage from 0 to 100.");
   const nominal=supplyRisk(input,chances);
   const horizon=input.offset+input.weeks;
   const probability=nominal.cases.reduce((n,c)=>n+(c.closed?c.weight:0),0)/10000;
   const maximum=probability?horizon-input.outage:0;
   const rows=[];
   const totals={};
   for(const key of ["buffered","adaptive"])totals[key]={chanceShort:0,expectedShort:0,expectedReceived:0,expectedExpired:0};
   function include(run,weight){
     for(const key of Object.keys(totals)){
       const p=run[key],t=totals[key];
       t.chanceShort+=weight*Number(p.short>0);
       t.expectedShort+=weight*p.short;
       t.expectedReceived+=weight*p.received;
       t.expectedExpired+=weight*p.expired;
     }
   }
   for(const c of nominal.cases)if(!c.closed)include(c.run,c.probability);
   const q=continuation/100;
   for(let weeks=1;weeks<=maximum;weeks++){
     // All longer closures have the same observed prefix in the final row.
     const tail=weeks===maximum;
     const fraction=q**(weeks-1)*(tail?1:1-q);
     if(!fraction)continue;
     let fixed=0,adaptive=0;
     for(const c of nominal.cases)if(c.closed){
       const run=readiness({...c.run.input,closureWeeks:weeks});
       include(run,c.probability*fraction);
       fixed+=c.probability*run.buffered.short;
       adaptive+=c.probability*run.adaptive.short;
     }
     rows.push({weeks,tail,probability:probability*fraction,fixed:fixed/probability,adaptive:adaptive/probability});
   }
   return {version:nominal.version,input:nominal.input,chances:nominal.chances,continuation,maximum,
     noClosure:1-probability,...totals,rows,
     meaning:"Replaces configured duration only. Continuation is a percentage conditional on a closed week. Row probabilities are unconditional fractions. Row mean shortages in packs condition on duration. Totals include open calendars. Tail includes closures through the last week or longer."};
 }
 function cachedDispatch(){
   // One cache per site and scenario. Capacity and shelf life must be constant.
   const cache=new Map();
   function dispatch(order){
     const key=2*(100001*order.lots[0].stock+order.sites[0].need)+Number(order.routes[0].cleared);
     if(!cache.has(key))cache.set(key,solve(order).filled);
     return {filled:cache.get(key)};
   }
   return dispatch;
 }
 // Only the weekly target and exogenous supply/demand are reusable from the
 // local run. Recompute shipments, expiry and use after any inventory change.
 // Triggered only by a current shortage, so the recipient has no usable
 // stock left. Project only scheduled demand and observed receipts.
 function arrivalGap(now,delay,offset,intake,life,receipt,inbound,adjustment=0){
   const stock=[];
   let gap=0;
   for(let step=1;step<=delay;step++){
     const week=now+step;
     while(stock.length&&stock[0].expiry<=week)stock.shift();
     for(const lot of inbound)if(lot.step===step&&lot.expiry>week)
       stock.push({expiry:lot.expiry,amount:lot.amount});
     if(receipt)stock.push({expiry:week+life,amount:receipt});
     if(inbound.length)stock.sort((a,b)=>a.expiry-b.expiry);
     gap=Math.max(0,(week>=offset?intake:0)+adjustment);
     while(gap&&stock.length){
       const used=Math.min(stock[0].amount,gap);
       stock[0].amount-=used;
       gap-=used;
       if(!stock[0].amount)stock.shift();
     }
   }
   return gap;
 }
 function assist(left,right,input,settings,policy="repeat"){
   if(!settings.transfer||!((left.surplus&right.weeks)|(right.surplus&left.weeks)))
     return {first:left.short,second:right.short,sent:0,arrived:0,spoiled:0,pending:0,together:Boolean(left.weeks&right.weeks)};
   const site=()=>({lots:[],head:0,stock:0,short:0,received:0,expired:0});
   const a=site(),b=site();
   const usesHistory=policy==="learn"||policy==="average"||policy==="adjusted";
   if(usesHistory)for(const s of [a,b]){
     s.history=[];
     if(policy==="learn")s.selector=selector();
   }
   let sent=0,arrived=0,spoiled=0,pending=0,together=false;
   const transit=[];
   let clock=0;
   function advance(i,open){
     if(open)clock++;
     for(let j=transit.length-1;j>=0;j--){
       const cargo=transit[j];
       if(cargo.origin+input.life<=i)spoiled+=cargo.amount;
       else if(cargo.due<=clock){
         const dest=cargo.dest;
         dest.lots[cargo.origin]+=cargo.amount;
         dest.head=Math.min(dest.head,cargo.origin);
         dest.stock+=cargo.amount;
         arrived+=cargo.amount;
       }else continue;
       pending-=cargo.amount;
       transit.splice(j,1);
     }
   }
   function consume(s,amount){
     s.stock-=amount;
     while(amount){
       const take=Math.min(s.lots[s.head],amount);
       s.lots[s.head]-=take;
       amount-=take;
       if(!s.lots[s.head])s.head++;
     }
   }
   function local(s,r,i){
     if(s.head<=i-input.life){
       s.expired+=s.lots[s.head];
       s.stock-=s.lots[s.head++];
     }
     // Single cleared route, fresh lot and fixed deadline reduce to this bound.
     const order=Math.max(0,r.scheduled+r.reserveTarget-s.stock);
     const received=r.closed?0:Math.min(input.capacity,r.available,order);
     s.lots.push(received);
     s.lastReceipt=received;
     if(s.history){
       s.history.push({week:i,received,demand:r.demand,scheduled:r.scheduled});
       if(s.history.length>3)s.history.shift();
     }
     s.received+=received;
     s.stock+=received;
     const used=Math.min(s.stock,r.demand);
     consume(s,used);
     return r.demand-used;
   }
   for(let i=0;i<left.rows.length;i++){
     const open=settings.linkStart<0||i<settings.linkStart||i>=settings.linkStart+settings.linkWeeks;
     if(settings.delay)advance(i,open);
     let x=local(a,left.rows[i],i),y=local(b,right.rows[i],i);
     if(policy==="learn"){
       a.selector.observe(i,x);
       b.selector.observe(i,y);
     }
     if(x&&y)together=true;
     if(open&&i+settings.delay<left.rows.length&&Boolean(x)!==Boolean(y)){
       const donor=x?b:a;
       // Credit only this recipient's still-viable incoming packs. Assume
       // future travel is uninterrupted, without reading future link states.
       let gap=x||y;
       if((policy==="arrival"||usesHistory)&&settings.delay){
         const recipient=x?a:b;
         const inbound=transit.filter(t=>t.dest===recipient).map(t=>({
           step:t.due-clock,expiry:t.origin+input.life,amount:t.amount
         }));
         if(usesHistory){
           const forecasts=predictLocal(recipient.history,settings.delay,input.offset,input.intake,input.life,inbound);
           const choice=policy==="learn"?recipient.selector.issue(i+settings.delay,forecasts):policy;
           gap=Math.round(forecasts[choice].short);
         }else gap=arrivalGap(i,settings.delay,input.offset,input.intake,input.life,recipient.lastReceipt,inbound);
       }
       if(policy==="credit")for(const cargo of transit){
         const earliest=i+(cargo.due-clock);
         if(cargo.dest===(x?a:b)&&cargo.origin+input.life>earliest)
           gap=Math.max(0,gap-cargo.amount);
       }
       const amount=Math.min(gap,settings.transfer,Math.max(0,donor.stock-settings.protect));
       if(!settings.delay){
         consume(donor,amount);
         sent+=amount;
         arrived+=amount;
         if(x)x-=amount;
         else y-=amount;
       }else{
         // Only send stock viable at nominal arrival. Future link outages
         // are not known to the sender. The current shortage stays lost.
         let leftToSend=amount;
         for(let origin=Math.max(donor.head,i+settings.delay-input.life+1);origin<=i&&leftToSend;origin++){
           const take=Math.min(leftToSend,donor.lots[origin]);
           if(!take)continue;
           donor.lots[origin]-=take;
           donor.stock-=take;
           transit.push({origin,amount:take,dest:x?a:b,due:clock+settings.delay});
           sent+=take;
           pending+=take;
           leftToSend-=take;
         }
       }
     }
     a.short+=x;
     b.short+=y;
   }
   if(sent!==arrived+spoiled+pending||a.received+b.received!==spoiled+pending+a.expired+b.expired+a.stock+b.stock+2*input.intake*input.weeks-a.short-b.short)
     throw Error("Paired inventory balance failed.");
   return {first:a.short,second:b.short,sent,arrived,spoiled,pending,together};
 }
 const pairFields=[
   ["secondStock","Second depot packs per week",15,0,100000],
   ["start","Failure chance after normal supply (%)",15,0,100],
   ["persist","Failure chance after failure (%)",60,0,100],
   ["shared","Chance of a shared draw (%)",75,0,100],
   ["transfer","Weekly transfer limit in packs",5,0,100000],
   ["protect","Packs retained by donor",5,0,100000],
   ["delay","Transfer travel in open weeks",0,0,52],
   ["linkStart","First blocked transfer week (−1 for none)",-1,-1,103],
   ["linkWeeks","Blocked transfer weeks",1,1,104]
 ];
 // Forecast from at most three completed weeks. No future rows enter this function.
 function selector(){
   const losses={latest:0,average:0,adjusted:0};
   const pending=new Map();
   return {
     observe(week,short){
       const due=pending.get(week);
       if(!due)return;
       for(const k of Object.keys(losses))losses[k]+=Math.abs(due[k].short-short);
       pending.delete(week);
     },
     issue(target,forecasts){
       pending.set(target,forecasts);
       let best="latest";
       for(const k of ["average","adjusted"])if(losses[k]<losses[best]-1e-10)best=k;
       return best;
     }
   };
 }
 function predictLocal(history,delay,offset,intake,life,inbound=[]){
   const now=history.at(-1).week;
   const average=history.reduce((sum,r)=>sum+r.received,0)/history.length;
   const deviation=history.reduce((sum,r)=>sum+r.demand-r.scheduled,0)/history.length;
   function project(receipt,change){
     return {demand:Math.max(0,(now+delay>=offset?intake:0)+change),
       short:arrivalGap(now,delay,offset,intake,life,receipt,inbound,change)};
   }
   return {latest:project(history.at(-1).received,0),average:project(average,0),adjusted:project(average,deviation)};
 }
 function scoreLocal(paths,input,settings,span){
   const {delay,start,persist,linkStart,linkWeeks}=settings;
   const scores={};
   let expectedCount=0,example=null;
   if(delay)paths.forEach(({rows},mask)=>{
     // Sharing the random draw changes joint outcomes only. Each site's
     // individual path probability is the same under both sharing modes.
     let weight=1;
     for(let i=0;i<span;i++){
       const chance=i&&(mask&(1<<(i-1)))?persist:start;
       weight*=((mask&(1<<i))?chance:100-chance)/100;
     }
     if(!weight)return;
     const model=selector();
     for(let i=0;i+delay<rows.length;i++){
       model.observe(i,rows[i].short);
       if(!rows[i].short||linkStart>=0&&i>=linkStart&&i<linkStart+linkWeeks)continue;
       const history=rows.slice(Math.max(0,i-2),i+1).map(({week,received,demand,scheduled})=>({week,received,demand,scheduled}));
       const forecasts=predictLocal(history,delay,input.offset,input.intake,input.life);
       const method=model.issue(i+delay,forecasts);
       forecasts.selected=forecasts[method];
       const {week,demand,short}=rows[i+delay];
       if(!example)example={history,forecasts,observed:{week,demand,short}};
       expectedCount+=weight;
       for(const [key,p] of Object.entries(forecasts)){
         const s=scores[key]??={demandError:0,shortError:0,shortBias:0};
         s.demandError+=weight*Math.abs(p.demand-demand);
         s.shortError+=weight*Math.abs(p.short-short);
         s.shortBias+=weight*(p.short-short);
       }
     }
   });
   for(const s of Object.values(scores))for(const k of Object.keys(s))s[k]/=expectedCount;
   return {expectedCount,scores:expectedCount?scores:null,example};
 }
 function pairedSupply(input,settings){return replayPair(input,settings,false);}
 function policyShift(input,settings,change){
   if(!change)throw RangeError("Specify the changed failure assumptions.");
   return replayPair(input,settings,false,change);
 }
 function policyRobustness(input,settings,endpoints,midpoints=false){
   if(typeof midpoints!=="boolean")throw TypeError("Midpoint selection must be boolean.");
   return replayPair(input,settings,false,{...endpoints,after:0},true,midpoints);
 }
 function replayPair(input,settings,donorOnly,change=null,grid=false,midpoints=false){
   settings={transfer:5,protect:5,delay:0,linkStart:-1,linkWeeks:1,...settings};
   const baseline=readiness(input);
   for(const [k,label,,min,max] of pairFields){
     const v=settings?.[k];
     if(!Number.isInteger(v)||v<min||v>max)throw RangeError(label+" requires a whole number from "+min+" to "+max+".");
   }
   const {secondStock,start,persist,shared}=settings;
   const span=Math.min(input.weeks,8);
   if(change){
     for(const key of ["after","start","persist","shared"]){
       const max=key==="after"?span-1:100;
       if(!Number.isInteger(change[key])||change[key]<0||change[key]>max)
         throw RangeError("Changed "+key+" must be a whole number from 0 to "+max+".");
     }
   }
   function site(stock){
     const dispatch=cachedDispatch();
     return Array.from({length:1<<span},(_,mask)=>{
       const run=simulate({...baseline.input,stock},input.reserve,dispatch,true,mask);
       const weeks=run.rows.reduce((bits,r)=>r.short?bits|(1n<<BigInt(r.week)):bits,0n);
       const surplus=run.rows.reduce((bits,r)=>r.remaining>settings.protect?bits|(1n<<BigInt(r.week)):bits,0n);
       return {weeks,surplus,rows:run.rows,short:run.short};
     });
   }
   const a=site(input.stock),b=secondStock===input.stock?a:site(secondStock);
   const replay=[],credited=[],forecast=[],learned=[],means=[],adjustments=[];
   // Only external failure probabilities change. Inventory histories are
   // reusable across environments, but the original support must stay fixed.
   const support=change?new Uint8Array(a.length*b.length):null;
   const costs=grid?new Array(a.length*b.length):null;
   function evaluate(mix,shift=null){
     const aid={meanFirst:0,meanSecond:0,meanShort:0,meanSent:0,meanArrived:0,meanSpoiled:0,meanPending:0,together:0,firstShort:0,secondShort:0,improved:0,worse:0,siteWorse:0};
     const incoming={meanFirst:0,meanSecond:0,meanSent:0,meanArrived:0,meanSpoiled:0,meanPending:0,meanShort:0,
       together:0,firstShort:0,secondShort:0,fewerSent:0,moreSent:0,improved:0,worse:0,siteWorse:0,fewerWithoutSiteLoss:0};
     const arrival={...incoming},learning={...incoming};
     const fixed={latest:{...incoming},average:{...incoming},adjusted:{...incoming}};
     let hindsight=0;
     const result={mass:0,paths:0,firstShort:0,secondShort:0,together:0,either:0,meanShort:0};
     if(shift)result.newMass=0;
     const totals=[0,0,0,0];
     function visit(i,x,y,weight){
       if(!weight)return;
       if(i===span){
         const index=x*b.length+y;
         if(support&&!shift)support[index]=1;
         if(shift&&!support[index])result.newMass+=weight;
         if(grid&&costs[index]){
           result.mass+=weight;
           for(let k=0;k<4;k++)totals[k]+=weight*costs[index][k];
           return;
         }
         const left=a[x],right=b[y];
         result.mass+=weight;
         result.paths++;
         if(left.short)result.firstShort+=weight;
         if(right.short)result.secondShort+=weight;
         if(left.weeks&right.weeks)result.together+=weight;
         if(left.short||right.short)result.either+=weight;
         result.meanShort+=weight*(left.short+right.short);
         const r=replay[x*b.length+y]??=assist(left,right,input,settings);
         const combined=r.first+r.second;
         aid.meanFirst+=weight*r.first;
         aid.meanSecond+=weight*r.second;
         aid.meanShort+=weight*combined;
         aid.meanSent+=weight*r.sent;
         aid.meanArrived+=weight*r.arrived;
         aid.meanSpoiled+=weight*r.spoiled;
         aid.meanPending+=weight*r.pending;
         if(r.together)aid.together+=weight;
         if(r.first)aid.firstShort+=weight;
         if(r.second)aid.secondShort+=weight;
         if(combined<left.short+right.short)aid.improved+=weight;
         if(combined>left.short+right.short)aid.worse+=weight;
         if(r.first>left.short||r.second>right.short)aid.siteWorse+=weight;
         if(donorOnly)return;
         // A one-week shipment arrives before another departure is possible.
         const c=settings.delay<2||!r.sent?r:(credited[x*b.length+y]??=assist(left,right,input,settings,"credit"));
         const f=!settings.delay||!r.sent?r:(forecast[x*b.length+y]??=assist(left,right,input,settings,"arrival"));
         const l=!settings.delay||!r.sent?r:(learned[x*b.length+y]??=assist(left,right,input,settings,"learn"));
         // A first feasible departure requires surplus and a gap. Until that
         // point all policies share the same inventory as repeat requests.
         const m=!settings.delay||!r.sent?r:(means[x*b.length+y]??=assist(left,right,input,settings,"average"));
         const d=!settings.delay||!r.sent?r:(adjustments[x*b.length+y]??=assist(left,right,input,settings,"adjusted"));
         if(grid){
           costs[index]=[f.first+f.second,m.first+m.second,d.first+d.second,l.first+l.second];
           for(let k=0;k<4;k++)totals[k]+=weight*costs[index][k];
           return;
         }
         hindsight+=weight*Math.min(f.first+f.second,m.first+m.second,d.first+d.second);
         function compare(metrics,c,reference=r){
           const combined=reference.first+reference.second;
           const total=c.first+c.second;
           metrics.meanSent+=weight*c.sent;
           metrics.meanArrived+=weight*c.arrived;
           metrics.meanSpoiled+=weight*c.spoiled;
           metrics.meanPending+=weight*c.pending;
           metrics.meanFirst+=weight*c.first;
           metrics.meanSecond+=weight*c.second;
           metrics.meanShort+=weight*total;
           if(c.together)metrics.together+=weight;
           if(c.first)metrics.firstShort+=weight;
           if(c.second)metrics.secondShort+=weight;
           if(c.sent<reference.sent)metrics.fewerSent+=weight;
           if(c.sent>reference.sent)metrics.moreSent+=weight;
           if(total<combined)metrics.improved+=weight;
           if(total>combined)metrics.worse+=weight;
           if(c.first>reference.first||c.second>reference.second)metrics.siteWorse+=weight;
           else if(c.sent<reference.sent)metrics.fewerWithoutSiteLoss+=weight;
         }
         compare(incoming,c);
         compare(arrival,f);
         compare(learning,l,f);
         compare(fixed.latest,f,l);
         compare(fixed.average,m,l);
         compare(fixed.adjusted,d,l);
         return;
       }
       const bit=1<<i;
       const changed=shift&&i>=shift.after;
       const normal=changed?shift.start:start;
       const repeat=changed?shift.persist:persist;
       const sharing=changed?shift.shared:mix;
       const p=x&(bit>>1)?repeat:normal;
       const q=y&(bit>>1)?repeat:normal;
       // Equal random draws overlap below the smaller threshold.
       const both=(100-sharing)*p*q+sharing*100*Math.min(p,q);
       const next=weight/1000000;
       visit(i+1,x,y,next*(1000000-10000*(p+q)+both));
       visit(i+1,x|bit,y,next*(10000*p-both));
       visit(i+1,x,y|bit,next*(10000*q-both));
       visit(i+1,x|bit,y|bit,next*both);
     }
     visit(0,0,0,1);
     if(grid){
       const [latest,average,adjusted,selected]=totals;
       const best=Math.min(...totals);
       return {change:shift,mass:result.mass,newMass:result.newMass??0,best,means:{latest,average,adjusted,selected}};
     }
     if(donorOnly)return aid;
     result.aid=aid;
     result.incoming=incoming;
     result.arrival=arrival;
     result.learning=learning;
     const minimum=Math.min(...Object.values(fixed).map(r=>r.meanShort));
     const leaders=Object.keys(fixed).filter(k=>fixed[k].meanShort-minimum<1e-9);
     result.policies={fixed,leaders,minimum,hindsight,
       meaning:"Each fixed method controls both sites for a complete history. Differences compare that method to adaptive selection. Minimum is the lowest fixed mean combined shortfall in packs. Hindsight averages the smallest fixed shortfall per history and uses future outcomes. Ties within one billionth of a pack are listed."};
     return result;
   }
   if(grid){
     const rows=[evaluate(shared)];
     const axes={};
     for(const k of ["start","persist","shared"]){
       const values=new Set([settings[k],change[k]]);
       if(midpoints)values.add(Math.round((settings[k]+change[k])/2));
       axes[k]=[...values];
     }
     function append(interior){
       for(let after=0;after<span;after++)for(const start of axes.start)
         for(const persist of axes.persist)for(const shared of axes.shared){
           if(start===settings.start&&persist===settings.persist&&shared===settings.shared)continue;
           const middle=start!==settings.start&&start!==change.start||
             persist!==settings.persist&&persist!==change.persist||
             shared!==settings.shared&&shared!==change.shared;
           if(middle===interior)rows.push(evaluate(settings.shared,{after,start,persist,shared}));
         }
     }
     function summarize(sample){
       const rules=Object.keys(sample[0].means);
       const summary={};
       for(const rule of rules){
         const value=(r,relative)=>r.means[rule]-(relative?r.best:0);
         function worst(relative){
           let at=0;
           for(let i=1;i<sample.length;i++)if(value(sample[i],relative)>value(sample[at],relative))at=i;
           const packs=value(sample[at],relative);
           return {packs:relative&&packs<1e-9?0:packs,at:sample.findIndex(r=>packs-value(r,relative)<1e-9)};
         }
         summary[rule]={short:worst(false),regret:worst(true)};
       }
       function leaders(metric){
         const minimum=Math.min(...rules.map(k=>summary[k][metric].packs));
         return rules.filter(k=>summary[k][metric].packs-minimum<1e-9);
       }
       return {summary,lowestWorst:leaders("short"),lowestRegret:leaders("regret")};
     }
     append(false);
     const endpointOnly={count:rows.length,...summarize(rows)};
     if(midpoints)append(true);
     const full=midpoints?summarize(rows):endpointOnly;
     return {version:baseline.version,input:baseline.input,settings,span,
       endpoints:{start:change.start,persist:change.persist,shared:change.shared},
       rows,axes,midpoints,endpointOnly,summary:full.summary,lowestWorst:full.lowestWorst,lowestRegret:full.lowestRegret,
       meaning:"All combinations of the listed percentages at each possible change week. Optional midpoints round half up to whole percentages. Endpoint rows come first. Untested probabilities may produce worse outcomes. Null change is original. Short is worst mean combined packs short. Regret is largest excess over the lowest mean among all four rules in the same environment. At is a zero-based row index. These environments have no assigned weights."};
   }
   if(donorOnly)return evaluate(shared);
   if(change){
     const original=evaluate(shared);
     const locked=original.policies.leaders[0];
     const changed=evaluate(shared,change);
     const difference=changed.policies.fixed[locked].meanShort-changed.policies.minimum;
     return {version:baseline.version,input:baseline.input,settings,span,change:{...change},
       firstChangedWeek:input.offset+change.after,locked,original,changed,
       excess:difference<1e-9?0:difference,
       meaning:"Lock the first lowest-mean fixed rule under original assumptions, breaking ties in latest, average, adjusted order. After counts prior scheduled weeks. Retain depot states at the change. Excess counts full-calendar mean packs short above the lowest fixed mean under changed assumptions. NewMass is the changed probability of failure histories with zero original probability."};
   }
   return {version:baseline.version,input:baseline.input,settings:{...settings},span,
     independent:evaluate(0),selected:evaluate(shared),
     forecastCheck:{first:scoreLocal(a,input,settings,span),second:scoreLocal(b,input,settings,span),
       meaning:"Local adaptive histories without transfers. Each short week with an open link and a future nominal arrival inside the calendar contributes its path probability. Errors are mean absolute errors per forecast in packs. Short bias is forecast minus observed. Null means no eligible forecasts. Latest repeats current receipt. Average repeats up to three weeks of mean receipts. Adjusted also adds mean demand deviation from schedule, floored at zero demand. Selected uses the smallest past cumulative absolute shortfall error within each local path."},
     meaning:"Learning compares per-site selection by cumulative absolute error on matured transfer forecasts against arrival. Requests round to whole packs. Arrival compares projecting the scheduled gap at nominal arrival against repeat requests. It repeats the latest depot receipt and assumes uninterrupted travel. Incoming compares crediting viable recipient-bound packs against repeat requests (aid). FewerWithoutSiteLoss means fewer sent with neither hospital short more packs. Aid leaves after local use. Delay counts subsequent open weeks. Link blocks stop departures and pause travel while expiry continues. Pending counts packs in transit at the horizon and spoiled counts in-transit expiry. Mean sent and short count packs. Improved and worse compare combined shortfall, siteWorse compares either individual shortfall. Two separate depots and hospitals use adaptive orders under the configured events. Failure sets fresh stock to zero during the first span scheduled demand weeks. Both start normal. Percent settings. Output chances are fractions over the whole calendar. Together means a shortage in the same week. Mean short counts combined packs."};
 }
 if(typeof module!=="undefined"){module.exports=readiness;module.exports.supplyRisk=supplyRisk;module.exports.strategySweep=strategySweep;module.exports.responseSweep=responseSweep;module.exports.responseStress=responseStress;module.exports.durationRisk=durationRisk;module.exports.pairedSupply=pairedSupply;module.exports.policyShift=policyShift;module.exports.policyRobustness=policyRobustness;return;}
 const panel=document.getElementById("readiness");
 const query=new URLSearchParams(location.search);
 const imported=["intake","weeks","offset"].some(k=>query.has(k));
 panel.innerHTML='<h2>Weekly newborn supply</h2><p id="readinessOrigin"></p>'+
   '<p>One fictional pack per history. Calendar week zero starts the first intake. Each week the hospital orders for scheduled demand plus a reserve, less usable stock. Reserve lead counts weeks before the first scheduled demand, starting no earlier than week zero. The final intake groups can each move the same number of histories earlier. Fixed orders follow the original schedule. A temporary stock reduction affects every calendar, down to zero fresh packs. Stock returns to its usual level after that interval.</p>'+
   '<div class="supplyControls">'+fields.map(([key,label,value,min,max])=>'<label>'+label+' <input type="number" required min="'+min+'" max="'+max+'" value="'+value+'" data-pack="'+key+'"></label>').join("")+'</div>'+
   '<p>Independent of the single-departure exercise above. Weekly fresh stock, 12 hours in transit and a 24-hour deadline. Hospital stock expires before new arrivals. Unfilled requests do not roll forward. No clinical use or dispatch.</p>'+
   '<h3>Uncertain demand and road access</h3><p>Illustrative chances in percent. One event shifts all affected groups together. One closure blocks the entire selected stretch of weeks. Chances apply once per calendar. With no shift possible, only the on-time closure chance applies. With no closure week in the calendar, the road stays open.</p>'+
   '<div class="supplyControls">'+probabilities.map(([key,label,value])=>'<label>'+label+' <input type="number" required min="0" max="100" value="'+value+'" data-chance="'+key+'"></label>').join("")+'</div>'+
   '<button id="saveReadiness">Export weekly comparison</button><div id="weeklySupply" aria-live="polite"></div>';
 const controls=[...panel.querySelectorAll("[data-pack]")];
 const chanceControls=[...panel.querySelectorAll("[data-chance]")];
 const output=panel.querySelector("#weeklySupply"),save=panel.querySelector("button");
 const origin=panel.querySelector("#readinessOrigin");
 origin.textContent=imported?"Starting values from a calendar link. The forecast horizon supplies an editable demand offset. It does not predict birth timing.":"Standalone example. Demand timing is an exercise assumption.";
 if(imported)for(const control of controls){
   const key=control.dataset.pack;
   if(["intake","weeks","offset"].includes(key)){
     const v=query.get(key);
     control.value=query.getAll(key).length===1&&/^[0-9]+$/.test(v??"")?v:"";
   }
 }
 if(imported){
   controls.find(x=>x.dataset.pack==="moved").value=0;
   controls.find(x=>x.dataset.pack==="advance").value=0;
   controls.find(x=>x.dataset.pack==="outage").value=-1;
 }
 let record=null;
 const pairValues=pairFields.map(f=>String(f[2]));
 let durationValue="50";
 const stressValues=["10","10"];
 function refresh(){
   record=null;
   save.disabled=true;
   output.replaceChildren();
   try{
     record=readiness(Object.fromEntries(controls.map(x=>[x.dataset.pack,x.valueAsNumber])));
     const chanceInput=Object.fromEntries(chanceControls.map(x=>[x.dataset.chance,x.valueAsNumber]));
     const risk=supplyRisk(record.input,chanceInput);
     record.risk=risk;
     const {buffered}=record;
     const pct=x=>(x*100).toFixed(2)+"%";
     output.innerHTML='<h3>Across possible calendars</h3>'+
       '<p>'+risk.cases.length+(risk.cases.length===1?' possible calendar. ':' possible calendars. ')+'Chance of a smaller shortfall with reserve is '+pct(risk.less)+'. The chance of no change is '+pct(risk.equal)+' and of a larger shortfall is '+pct(risk.more)+'.</p>'+
       '<table id="supplyRisk"><thead><tr><th>Reserve</th><th>Chance of shortage</th><th>Mean short</th><th>95th percentile</th><th>Mean expired</th></tr></thead><tbody>'+
       [risk.base,risk.buffered].map((r,i)=>'<tr><td>'+(i?buffered.buffer:0)+'</td><td>'+pct(r.chanceShort)+'</td><td>'+r.expectedShort.toFixed(2)+'</td><td>'+r.percentile95+'</td><td>'+r.expectedExpired.toFixed(2)+'</td></tr>').join("")+'</tbody></table>'+
       '<p>Shortfalls count packs over the entire calendar. The 95th percentile is the smallest shortfall with at least a 95% chance of staying at or below it. Means can be fractional.</p>'+
       '<table id="supplyCases"><thead><tr><th>Events</th><th>Chance</th><th>Short without reserve</th><th>Short with reserve</th></tr></thead><tbody>'+
       risk.cases.map(c=>'<tr><td>'+c.name+'</td><td>'+pct(c.probability)+'</td><td>'+c.run.base.short+'</td><td>'+c.run.buffered.short+'</td></tr>').join("")+'</tbody></table>'+
       '<h3>Adaptive replenishment</h3><p>After a road closure or demand above schedule, the adaptive rule adds extra packs to the reserve target starting next week, even before regular reserve orders begin. Each signal restarts the duration. The target cannot exceed 90,000 packs. Missed demand stays lost.</p>'+
       '<table id="responseRisk"><thead><tr><th>Rule</th><th>Chance short</th><th>Mean short</th><th>Mean expired</th><th>Mean received</th></tr></thead><tbody>'+
       [risk.buffered,risk.adaptive].map((r,i)=>'<tr><td>'+(i?'Adaptive':'Fixed')+'</td><td>'+pct(r.chanceShort)+'</td><td>'+r.expectedShort+'</td><td>'+r.expectedExpired+'</td><td>'+r.expectedReceived+'</td></tr>').join("")+'</tbody></table>'+
       '<p>Compared with the fixed reserve, the adaptive rule has a smaller shortage in '+pct(risk.adaptiveVsFixed.less)+' of weighted calendars, the same in '+pct(risk.adaptiveVsFixed.equal)+' and a larger one in '+pct(risk.adaptiveVsFixed.more)+'.</p>'+
       '<p>Compare extra targets from zero through your setting and durations from one week through your setting, keeping the fixed reserve unchanged. Zero extra packs represents fixed orders.</p>'+
       '<button id="compareResponses">Compare adaptive responses</button><div id="responses"></div>'+
       '<h3>Two hospitals under repeated supply failures</h3>'+
       '<p>Each hospital has a separate depot and uses adaptive orders. Both follow the same configured demand shift, stock reduction and road closure regardless of the event chances above. Each starts with normal supply. In weeks '+record.input.offset+' through '+(record.input.offset+Math.min(8,record.input.weeks)-1)+', a depot failure removes all fresh supply for that week. Later weeks resume the configured supply schedule. The first comparison keeps inventory local.</p>'+
       '<p>Each week a shared draw gives both depots the same random number to compare with their own failure chances. Otherwise the draws are independent. The shared draw percentage controls how often the draws are shared.</p>'+
       '<div class="supplyControls">'+pairFields.map(([k,label,,min,max])=>'<label>'+label+'<input type="number" data-pair="'+k+'" min="'+min+'" max="'+max+'" required></label>').join("")+'</div>'+
       '<button id="runPair">Compare hospital shortages</button><div id="pairResults"></div>'+
       '<h3>Uncertain reopening</h3><p>This separate comparison replaces the fixed closure length. A closure lasts at least one week. Each closed week has the same chance of another closed week, independent of demand. Other comparisons still use the configured duration.</p>'+
       '<label>Chance of staying closed in percent<input type="number" id="continuation" required min="0" max="100"></label>'+
       '<button id="runDuration">Compare reopening times</button><div id="durationResults"></div>'+
       '<h3>Stress test the current response</h3><p>Vary each chance independently above and below its setting, bounded by 0% and 100%. Reduce the smaller of weekly stock and route capacity in one-pack steps, down to zero at most. The temporary stock reduction can further constrain shipments below that limit. The selected response and fixed reserve stay unchanged.</p>'+
       '<div class="supplyControls"><label>Variation in percentage points<input type="number" id="spread" min="0" max="100" value="10" required></label><label>Maximum reduction in packs<input type="number" id="loss" min="0" max="100" value="10" required></label></div>'+
       '<button id="runStress">Test response under uncertainty</button><div id="stressResults"></div>'+
       '<h3>Reserve tradeoffs</h3><p>For fixed orders only. Try targets from zero through your reserve and all distinct start weeks. Large ranges may be sampled. The comparison keeps options where improving any of six measures requires giving up ground elsewhere among the tested options.</p>'+
       '<button id="compareStrategies">Compare reserve strategies</button><div id="strategies"></div>'+
       '<h3>Inspect a calendar</h3><p>Configured events applies the full demand shift and closure regardless of their chances. Export includes this exercise and every positive-probability calendar.</p>'+
       '<label>Events <select id="supplyCalendar"><option value="">Configured events</option>'+
       risk.cases.map((c,i)=>'<option value="'+i+'">'+c.name+' · '+pct(c.probability)+'</option>').join("")+'</select></label><div id="caseLedger"></div>';
     const pairView=output.querySelector("#pairResults");
     const pairInputs=[...output.querySelectorAll("[data-pair]")];
     pairInputs.forEach((field,i)=>{
       field.value=pairValues[i];
       field.oninput=e=>{
         e.stopPropagation();
         pairValues[i]=field.value;
         delete record.pair;
         pairView.replaceChildren();
       };
     });
     output.querySelector("#runPair").onclick=()=>{
       delete record.pair;
       try{
         const pair=pairedSupply(record.input,Object.fromEntries(pairInputs.map(f=>[f.dataset.pair,f.valueAsNumber])));
         record.pair=pair;
         const labels=[["First hospital","firstShort"],["Second hospital","secondShort"],["At least one","either"],["Both in the same week","together"],["Mean combined packs short","meanShort"]];
         pairView.innerHTML='<p>Chance of at least one shortage during the full calendar. Both in the same week counts any week when both hospitals run short together. The final row counts packs.</p>'+
           '<table id="pairTotals"><thead><tr><th>Measure</th><th>Independent draws</th><th>Selected sharing</th></tr></thead><tbody>'+
           labels.map(([label,k])=>'<tr><td>'+label+'</td>'+[pair.independent,pair.selected].map(r=>'<td>'+(k==="meanShort"?r[k].toFixed(2):pct(r[k]))+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
         const aidLabels=[["Mean combined packs short","meanShort"],["Mean packs sent","meanSent"],["Mean arrived","meanArrived"],["Mean expired in transit","meanSpoiled"],["Mean still in transit","meanPending"],["First hospital short","firstShort"],["Second hospital short","secondShort"],["Both short in the same week","together"],["Combined shortfall falls","improved"],["Combined shortfall rises","worse"],["Either hospital loses ground","siteWorse"]];
         pairView.innerHTML+='<h3>Mutual assistance</h3><p>After local demand, a shortage can trigger a transfer from surplus above the donor minimum. Zero travel covers the current gap. Delayed packs arrive before later orders and cannot undo a missed request. Only packs viable at nominal arrival are sent, oldest eligible first. A blocked link stops departures and pauses travel while packs age. No departures are scheduled beyond the calendar.</p>'+
           '<table id="aidTotals"><thead><tr><th>With transfers</th><th>Independent draws</th><th>Selected sharing</th></tr></thead><tbody>'+
           aidLabels.map(([label,k])=>'<tr><td>'+label+'</td>'+[pair.independent.aid,pair.selected.aid].map(r=>'<td>'+(k.startsWith("mean")?r[k].toFixed(2):pct(r[k]))+'</td>').join("")+'</tr>').join("")+'</tbody></table>'+
           '<p>The last three rows compare the same failure histories with and without transfers. A hospital loses ground when its total shortfall increases, even if the combined shortfall falls. These outcomes can overlap.</p>'+
           '<h3>Incoming transfers</h3><p>Compare repeated requests with subtracting viable packs already heading to the requesting hospital from its current gap before applying transfer limits. The estimate assumes no further interruption. Depot orders still use only stock on hand. Transfers arriving later cannot fill a missed request.</p>'+
           '<div id="incomingResults"></div>'+
           '<h3>Demand at arrival</h3><p>When a hospital runs short, estimate the gap in the week a new transfer could arrive. Repeat the latest depot receipt each week, add existing shipments when due, remove expired packs and consume the oldest stock against scheduled demand. Earlier misses stay lost. Future interruptions and demand shifts are unknown.</p><div id="arrivalResults"></div>'+
           '<h3>Forecast accuracy at nominal arrival</h3><div id="forecastCheck"></div>'+
           '<h3>Transfer decisions from past errors</h3><div id="learningResults"></div>'+
           '<h3>Separate policy replays</h3><div id="policyResults"></div>'+
           '<h3>Donor minimums</h3><p>Under selected sharing with repeat requests, compare keeping zero packs, the entered minimum and the fixed reserve target. Identical minimums appear once. The final column shows the chance that either hospital has a larger total shortfall than with local inventory.</p><div id="donorResults"></div>';
         const {aid,incoming,arrival}=pair.selected;
         const incomingRows=[["Mean packs sent","meanSent"],["Mean short at first hospital","meanFirst"],["Mean short at second hospital","meanSecond"],["Mean combined shortfall","meanShort"],["Both short in the same week","together"]];
         pairView.querySelector("#incomingResults").innerHTML=
           '<table id="incomingTotals"><thead><tr><th>Selected sharing</th><th>Repeat requests</th><th>Count incoming</th><th>Project to arrival</th></tr></thead><tbody>'+
           incomingRows.map(([label,k])=>'<tr><td>'+label+'</td>'+[aid,incoming,arrival].map(r=>'<td>'+(k==="together"?pct(r[k]):r[k].toFixed(2))+'</td>').join("")+'</tr>').join("")+'</tbody></table>'+
           '<p>Counting incoming packs sends fewer in '+pct(incoming.fewerSent)+' of histories. It sends fewer without increasing either hospital’s shortfall in '+pct(incoming.fewerWithoutSiteLoss)+'. At least one hospital has a larger shortfall in '+pct(incoming.siteWorse)+'.</p>'+
           (pair.settings.delay<2?'<p>With less than two open weeks of travel, arrivals precede the next possible departure. Try two weeks to test overlapping requests.</p>':'');
         pairView.querySelector("#arrivalResults").innerHTML=
           '<p>Compared with repeat requests, combined shortfall falls in '+pct(arrival.improved)+' of histories and rises in '+pct(arrival.worse)+'. At least one hospital has more unfilled demand in '+pct(arrival.siteWorse)+'.</p>'+
           (!pair.settings.delay?'<p>Set travel above zero to project future demand. Immediate transfers use the current gap.</p>':'');
         const methods=[["latest","Latest receipt"],["average","Mean receipts"],["adjusted","Mean receipts and adjusted demand"],["selected","Selected from past errors"]];
         const display=n=>Math.abs(n)<0.005&&n!==0?(Math.abs(n)<1e-10?"0.00":n.toExponential(2)):n.toFixed(2);
         pairView.querySelector("#forecastCheck").innerHTML=
           '<p>Use the same local histories without transfers for all methods. Score each shortage week when the link is open and the nominal arrival is inside the calendar, even if no donor has surplus. Each forecast counts in proportion to the probability of its history.</p>'+
           '<p>Latest and mean receipts use scheduled demand. The adjusted method adds the average difference between observed and scheduled demand, with demand floored at zero. Means use up to three weeks ending at the request. Errors are mean absolute differences in packs. Positive shortfall bias means overprediction. Each hospital selects the method with the smallest total absolute shortfall error so far. Only forecasts whose target week has been observed count. Ties favor the first listed method.</p>'+
           [pair.forecastCheck.first,pair.forecastCheck.second].map((site,i)=>{
             const heading='<h4>'+(i?'Second':'First')+' hospital</h4>';
             if(!site.scores)return heading+'<p>'+(pair.settings.delay?'No eligible forecast weeks.':'Set travel above zero to score future outcomes.')+'</p>';
             return heading+'<p>Expected forecasts per calendar · '+display(site.expectedCount)+'</p>'+
               '<table><thead><tr><th>Method</th><th>Demand error</th><th>Shortfall error</th><th>Shortfall bias</th></tr></thead><tbody>'+
               methods.map(([k,label])=>'<tr><td>'+label+'</td>'+["demandError","shortError","shortBias"].map(metric=>'<td>'+display(site.scores[k][metric])+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
           }).join("");
         const {learning}=pair.selected;
         pairView.querySelector("#learningResults").innerHTML=
           '<p>Replay transfers under selected sharing. Each hospital learns separately from its own transfer history, including the effects of prior deliveries. Forecasts are issued when one hospital is short, the link is open and arrival fits the calendar, even if the donor has no surplus. Forecasts include incoming stock. Requests round to whole packs.</p>'+
           '<table id="learningTotals"><thead><tr><th>Measure</th><th>Latest receipt</th><th>Selected from past errors</th></tr></thead><tbody>'+
           incomingRows.map(([label,k])=>'<tr><td>'+label+'</td>'+[arrival,learning].map(r=>'<td>'+(k==="together"?pct(r[k]):r[k].toFixed(2))+'</td>').join("")+'</tr>').join("")+'</tbody></table>'+
           (pair.settings.delay?'<p>Selection reduces combined shortfall in '+pct(learning.improved)+' of histories and increases it in '+pct(learning.worse)+'. At least one hospital has a higher shortfall in '+pct(learning.siteWorse)+'.</p>':'<p>Immediate transfers use the observed shortage. No forecast is selected.</p>');
         const {fixed,leaders,minimum,hindsight}=pair.selected.policies;
         const names=Object.fromEntries(methods);
         const policies={...fixed,selected:learning};
         pairView.querySelector("#policyResults").innerHTML=
           '<p>Each rule starts fresh on the same disruption histories under selected sharing. Its transfers change its own future stock, orders and receipts. Fixed rules use one method at both hospitals. The selector learns separately at each site. All means count packs.</p>'+
           '<table id="policyTotals"><thead><tr><th>Rule</th><th>Sent</th><th>First short</th><th>Second short</th><th>Total short</th></tr></thead><tbody>'+
           methods.map(([k,label])=>'<tr><td>'+label+'</td>'+["meanSent","meanFirst","meanSecond","meanShort"].map(m=>'<td>'+display(policies[k][m])+'</td>').join("")+'</tr>').join("")+'</tbody></table>'+
           '<p>Lowest fixed mean shortfall of '+display(minimum)+' packs under these assumptions comes from '+leaders.map(k=>names[k]).join(", ")+'. Picking the best fixed rule after seeing each history would give '+display(hindsight)+' packs. That hindsight comparison uses future information.</p>'+
           '<table id="policyChanges"><thead><tr><th>Fixed rule versus selector</th><th>Total falls</th><th>Total rises</th><th>Either site worse</th></tr></thead><tbody>'+
           Object.entries(fixed).map(([k,r])=>'<tr><td>'+names[k]+'</td><td>'+pct(r.improved)+'</td><td>'+pct(r.worse)+'</td><td>'+pct(r.siteWorse)+'</td></tr>').join("")+'</tbody></table>'+
           '<p>Each percentage compares switching from the selector to that fixed rule on identical histories. One site can lose ground even if the total falls.</p>';
         const shiftFields=[
           ["after","Scheduled weeks before change",Math.floor(pair.span/2),pair.span-1],
           ["start","New failure chance after normal supply (%)",55,100],
           ["persist","New failure chance after failure (%)",90,100],
           ["shared","New chance of a shared draw (%)",25,100]
         ];
         const shiftView=document.createElement("div");
         pairView.querySelector("#policyResults").append(shiftView);
         shiftView.innerHTML='<h3>Changing failure conditions</h3><p>Choose the fixed rule with the lowest original mean combined shortfall, taking the first listed fixed method in a tie. Keep that choice for the entire calendar. Change the failure chances during the '+pair.span+' scheduled weeks with simulated failures. Depot states, inventory and past errors carry forward. Zero weeks before change applies the new settings from the start.</p>'+
           '<div class="supplyControls">'+shiftFields.map(([k,label,value,max])=>'<label>'+label+'<input data-shift="'+k+'" type="number" min="0" max="'+max+'" required value="'+value+'"></label>').join("")+'</div>'+
           '<button id="runShift">Test original choice</button><div id="shiftResults"></div>';
         shiftView.insertAdjacentHTML("beforeend",'<h3>Worst outcomes across environments</h3><p>Use every possible change week in the failure window, regardless of the week entered above. For each of the three probabilities, test its original and new values in every combination. Optionally add each midpoint rounded to the nearest whole percent, rounding halves up. Untested values may produce worse outcomes.</p><button id="runGrid">Compare all change weeks</button> <button id="runMidpoints">Include intermediate probabilities</button><div id="gridResults"></div>');
         const gridOutput=shiftView.querySelector("#gridResults");
         const shiftOutput=shiftView.querySelector("#shiftResults");
         const shiftInputs=[...shiftView.querySelectorAll("[data-shift]")];
         function clearShift(){
           delete pair.shift;
           shiftOutput.replaceChildren();
         }
         shiftView.oninput=e=>{
           e.stopPropagation();
           clearShift();
           if(e.target.dataset.shift!=="after"){
             delete pair.grid;
             gridOutput.replaceChildren();
           }
         };
         for(const id of ["runGrid","runMidpoints"])shiftView.querySelector("#"+id).onclick=()=>{
           delete pair.grid;
           gridOutput.replaceChildren();
           try{
             const endpoints=Object.fromEntries(shiftInputs.filter(f=>f.dataset.shift!=="after").map(f=>[f.dataset.shift,f.valueAsNumber]));
             const grid=policyRobustness(record.input,pair.settings,endpoints,id==="runMidpoints");
             const {rows,summary,lowestWorst,lowestRegret}=grid;
             const describe=i=>{
               const c=rows[i].change;
               return c?'Week '+(record.input.offset+c.after)+' · '+c.start+'% after normal supply · '+c.persist+'% after failure · '+c.shared+'% shared':'Original settings';
             };
             const base=grid.endpointOnly;
             const delta=grid.midpoints?
               '<h4>What changed across '+(rows.length-base.count)+' extra settings?</h4>'+
               '<p>Tested percentages after normal supply · '+grid.axes.start.join(", ")+'. After failure · '+grid.axes.persist.join(", ")+'. Shared · '+grid.axes.shared.join(", ")+'.</p>'+
               '<table id="gridDelta"><thead><tr><th>Rule</th><th>Endpoint regret</th><th>Expanded regret</th></tr></thead><tbody>'+
               methods.map(([k,label])=>'<tr><td>'+label+'</td><td>'+base.summary[k].regret.packs.toFixed(4)+'</td><td>'+summary[k].regret.packs.toFixed(4)+'</td></tr>').join("")+'</tbody></table>'+
               '<p>Lowest maximum regret at endpoints · '+base.lowestRegret.map(k=>names[k]).join(", ")+'.</p>':"";
             gridOutput.innerHTML='<p>'+rows.length+' settings tested. Worst mean counts combined packs short over the full calendar. Regret measures extra packs short compared with the best of all four rules in the same setting. Each column reports its own maximum.</p>'+
               '<table id="gridTotals"><thead><tr><th>Rule</th><th>Worst mean</th><th>Largest regret</th></tr></thead><tbody>'+
               methods.map(([k,label])=>'<tr><td>'+label+'</td><td>'+summary[k].short.packs.toFixed(4)+'</td><td>'+summary[k].regret.packs.toFixed(4)+'</td></tr>').join("")+'</tbody></table>'+
               '<p>Lowest worst mean · '+lowestWorst.map(k=>names[k]).join(", ")+'. Lowest maximum regret · '+lowestRegret.map(k=>names[k]).join(", ")+'.</p>'+
               delta+'<details><summary>Inspect a setting for each maximum</summary>'+
               methods.map(([k,label])=>'<h4>'+label+'</h4><p>Worst mean · '+describe(summary[k].short.at)+'</p><p>Largest regret · '+describe(summary[k].regret.at)+'</p>').join("")+
               '<p>Export includes every tested setting. No likelihood is assigned to the settings.</p></details>';
             pair.grid=grid;
           }catch(error){gridOutput.textContent=error.message;}
         };
         shiftView.querySelector("#runShift").onclick=()=>{
           clearShift();
           try{
             const change=Object.fromEntries(shiftInputs.map(el=>[el.dataset.shift,el.valueAsNumber]));
             const test=policyShift(record.input,pair.settings,change);
             const {locked,original,changed,firstChangedWeek,excess}=test;
             const scores=result=>({...result.policies.fixed,selected:result.learning});
             const before=scores(original),after=scores(changed);
             const unseen=changed.newMass===0?'0%':changed.newMass<.0001?'less than 0.01%':pct(changed.newMass);
             shiftOutput.innerHTML='<p>Original choice · '+names[locked]+'. Starting week '+firstChangedWeek+', the changed assumptions give '+unseen+' probability to failure histories impossible under the original assumptions.</p>'+
               '<table id="shiftTotals"><thead><tr><th>Rule</th><th>Original mean short</th><th>Changed mean short</th><th>Changed mean sent</th></tr></thead><tbody>'+
               methods.map(([k,label])=>'<tr><td>'+label+'</td><td>'+display(before[k].meanShort)+'</td><td>'+display(after[k].meanShort)+'</td><td>'+display(after[k].meanSent)+'</td></tr>').join("")+'</tbody></table>'+
               '<p>Lowest fixed mean shortfall under changed assumptions · '+changed.policies.leaders.map(k=>names[k]).join(", ")+'. The original choice leaves '+display(excess)+' extra packs short on average compared with that fixed benchmark. All totals cover the full calendar. The adaptive selector is shown separately from the fixed choices.</p>';
             pair.shift=test;
           }catch(error){shiftOutput.textContent=error.message;}
         };
         pair.donorComparison=[...new Set([0,pair.settings.protect,record.input.reserve])].sort((a,b)=>a-b).map(protect=>{
           const aid=protect===pair.settings.protect?pair.selected.aid:replayPair(record.input,{...pair.settings,protect},true);
           return {protect,...aid};
         });
         pairView.querySelector("#donorResults").innerHTML='<table><thead><tr><th>Keep</th><th>Mean sent</th><th>Mean short</th><th>Both short together</th><th>Either worse</th></tr></thead><tbody>'+
           pair.donorComparison.map(r=>'<tr><td>'+r.protect+'</td><td>'+r.meanSent.toFixed(2)+'</td><td>'+r.meanShort.toFixed(2)+'</td><td>'+pct(r.together)+'</td><td>'+pct(r.siteWorse)+'</td></tr>').join("")+'</tbody></table>';
       }catch(error){delete record.pair;pairView.textContent=error.message;}
     };
     const durationView=output.querySelector("#durationResults");
     const continuation=output.querySelector("#continuation");
     continuation.value=durationValue;
     continuation.oninput=e=>{
       e.stopPropagation();
       durationValue=continuation.value;
       delete record.duration;
       durationView.replaceChildren();
     };
     output.querySelector("#runDuration").onclick=()=>{
       delete record.duration;
       try{
         const d=durationRisk(record.input,chanceInput,continuation.valueAsNumber);
         record.duration=d;
         const chance=x=>x>0&&x<.0001?'&lt;0.01%':pct(x);
         durationView.innerHTML='<p>Chance of no closure is '+chance(d.noClosure)+'. Totals include these open calendars. Means count packs.</p>'+
           '<table id="durationTotals"><thead><tr><th>Rule</th><th>Chance short</th><th>Mean short</th><th>Mean received</th><th>Mean expired</th></tr></thead><tbody>'+
           [d.buffered,d.adaptive].map((r,i)=>'<tr><td>'+(i?'Adaptive':'Fixed')+'</td><td>'+chance(r.chanceShort)+'</td><td>'+r.expectedShort.toFixed(3)+'</td><td>'+r.expectedReceived.toFixed(3)+'</td><td>'+r.expectedExpired.toFixed(3)+'</td></tr>').join("")+'</tbody></table>'+
           (d.rows.length?'<p>Each chance includes the probability of closure. Shortfalls are averages for that duration alone. A plus sign includes longer closures beyond the calendar.</p>'+
           '<table id="durationRows"><thead><tr><th>Weeks closed</th><th>Chance</th><th>Fixed short</th><th>Adaptive short</th></tr></thead><tbody>'+
           d.rows.map(r=>'<tr><td>'+r.weeks+(r.tail?'+':'')+'</td><td>'+chance(r.probability)+'</td><td>'+r.fixed.toFixed(3)+'</td><td>'+r.adaptive.toFixed(3)+'</td></tr>').join("")+'</tbody></table>':'<p>No closed weeks are possible with these settings.</p>');
       }catch(error){durationView.textContent=error.message;}
     };
     const stressView=output.querySelector("#stressResults");
     const stressInputs=[output.querySelector("#spread"),output.querySelector("#loss")];
     stressInputs.forEach((field,i)=>{
       field.value=stressValues[i];
       field.oninput=e=>{
         stressValues[i]=field.value;
       e.stopPropagation();
       delete record.stress;
       stressView.replaceChildren();
       };
     });
     output.querySelector("#runStress").onclick=()=>{
       delete record.stress;
       try{
         const stress=responseStress(record.input,chanceInput,...stressInputs.map(x=>x.valueAsNumber));
         record.stress=stress;
         const {ranges,limit,floor}=stress;
         const worst=ranges.saved.low;
         const verdict=worst.saved>0?'Mean shortfall falls throughout this range.':worst.saved<0?'Mean shortfall can rise in this range.':ranges.saved.high.saved===0?'Mean shortfall is unchanged throughout this range.':'The benefit can disappear in this range.';
         const metrics=[["Shortfall avoided","saved"],["Change in receipts","received"],["Change in expiry","expired"]];
         stressView.innerHTML='<p>'+verdict+' Tested weekly limits from '+floor+' to '+limit+' packs. The ranges below describe changes in mean packs versus fixed orders. Each extreme can occur under different assumptions.</p>'+
           '<table><thead><tr><th>Measure</th><th>Lowest</th><th>Highest</th></tr></thead><tbody>'+
           metrics.map(([label,k])=>'<tr><td>'+label+'</td><td>'+ranges[k].low[k]+'</td><td>'+ranges[k].high[k]+'</td></tr>').join("")+'</tbody></table>'+
           '<p>One setting with the smallest reduction in shortfall has a weekly limit of '+worst.cap+' packs, '+worst.early+'% earlier demand, '+worst.normalClosure+'% closure if on time and '+worst.earlyClosure+'% closure if early. Export includes the endpoint comparisons.</p>';
       }catch(error){stressView.textContent=error.message;}
     };
     for(const adaptive of [false,true]){
       const button=output.querySelector(adaptive?"#compareResponses":"#compareStrategies");
       button.onclick=()=>showComparison(adaptive,button);
     }
     function showComparison(adaptive,button){
       const sweep=comparePolicies(record.input,chanceInput,adaptive);
       const key=adaptive?"responses":"strategies";
       const name=adaptive?"response":"strategy";
       record[key]=sweep;
       const view=output.querySelector("#"+key);
       const {frontier,current}=sweep;
       const label=r=>adaptive?(r.boost?r.boost+' extra · '+r.hold+' weeks':'Fixed orders'):r.reserve+' packs · '+r.lead+' weeks lead';
       const rows=[['Chance of shortage','chanceShort'],['Mean short','expectedShort'],
         ['95th percentile short','percentile95'],['Worst short','worst'],
         ['Mean expired','expectedExpired'],['Mean received','expectedReceived']];
       if(adaptive)rows.push(['Chance of extra receipts with equal shortfall','chanceExtraSameShort'],['Mean extra packs with equal shortfall','meanExtraSameShort']);
       view.innerHTML=(adaptive?'<p>Extra receipts count only calendars with more total deliveries and unchanged total shortage versus fixed orders. The mean includes zero for every other calendar. Extra receipts may remain usable.</p>':'')+'<p>'+sweep.candidates.length+' strategies tested across '+sweep.quantities.length+
         (sweep.sampled?' sampled quantities. Untested quantities could change the comparison. ':' quantities covering every whole pack in range. ')+
         (sweep.dominated?'At least one tested strategy improves a measure without worsening any other. ':'Your settings are among the tradeoffs. ')+
         'Export includes all tested strategies. Editing inputs clears the comparison.</p>'+
         '<label>Tradeoffs ('+frontier.length+') <select id="'+name+'Choice">'+frontier.map((r,i)=>'<option value="'+i+'">'+label(r)+'</option>').join("")+'</select></label>'+
         '<div id="'+name+'Result"></div><button id="'+(adaptive?'applyResponse':'applyStrategy')+'">Use in simulation</button>';
       const choice=view.querySelector("select");
       function showStrategy(){
         const r=frontier[Number(choice.value)];
         view.querySelector("#"+name+"Result").innerHTML='<p>'+r.count+' tested '+(r.count===1?'strategy has':'strategies have')+' these results. Showing the smallest '+(adaptive?'increase, then shortest duration':'reserve, then shortest lead')+' for ties. All amounts in packs. Lower values are favored for each measure.</p>'+
           '<table><thead><tr><th>Measure</th><th>Current</th><th>Selected</th></tr></thead><tbody>'+
           rows.map(([title,k])=>'<tr><td>'+title+'</td>'+[current,r].map(x=>'<td>'+(k.startsWith("chance")?pct(x[k]):x[k])+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
       }
       choice.oninput=e=>{e.stopPropagation();showStrategy();};
       showStrategy();
       view.querySelector("button").onclick=()=>{
         const selected=frontier[Number(choice.value)];
         for(const key of (adaptive?["boost","hold"]:["reserve","lead"]))controls.find(x=>x.dataset.pack===key).value=selected[key];
         refresh();
         output.querySelector(adaptive?"#compareResponses":"#compareStrategies").focus();
       };
     };
     const select=output.querySelector("#supplyCalendar");
     function showCase(){
       const scenario=select.value===""?record:risk.cases[Number(select.value)].run;
       const {base,buffered,adaptive,histories}=scenario;
       const delta=base.short-buffered.short;
       const affected=buffered.rows.filter(r=>r.closed||r.advancedIn||r.advancedOut);
       const blocked=affected.filter(r=>r.closed).length;
       const trace=affected.length?'<details id="eventTrace"><summary>'+blocked+' closed weeks in view · '+affected.reduce((n,r)=>n+r.advancedIn,0)+' histories moved earlier</summary>'+
         '<p>Add early arrivals to scheduled demand and subtract histories already served or missed earlier. Both changes can happen in one week. Closure weeks beyond the calendar are excluded.</p>'+
         '<table><thead><tr><th>Week</th><th>Scheduled</th><th>Early arrivals</th><th>Already due</th><th>Demand</th></tr></thead><tbody>'+
         affected.map(r=>'<tr><td>'+r.week+(r.closed?' closed':'')+'</td><td>'+r.scheduled+'</td><td>'+r.advancedIn+'</td><td>'+r.advancedOut+'</td><td>'+r.demand+'</td></tr>').join("")+'</tbody></table></details>':'';

       output.querySelector("#caseLedger").innerHTML='<h3>'+histories+' histories · '+(delta===0?'same shortfall':Math.abs(delta)+(delta>0?' fewer':' more')+' packs short with reserve')+'</h3>'+
       '<table id="weeklyTotals"><thead><tr><th>Reserve</th><th>Received</th><th>Expired</th><th>Short</th><th>Left</th></tr></thead><tbody>'+
       [base,buffered].map(p=>'<tr><td>'+p.buffer+'</td><td>'+p.received+'</td><td>'+p.expired+'</td><td>'+p.short+'</td><td>'+p.remaining+'</td></tr>').join("")+
       '</tbody></table><p>All counts in packs. '+(buffered.buffer?'Reserve orders begin in week '+buffered.firstReserveWeek+'. ':'')+'The two scenarios use separate copies of the same supply. Remaining packs are counted after the final demand week.</p>'+
       (scenario.input.dip?'<details id="stockTrace"><summary>Weekly fresh supply and receipts</summary><table><thead><tr><th>Week</th><th>Fresh</th><th>Fixed received</th><th>Adaptive received</th></tr></thead><tbody>'+
       buffered.rows.map(r=>'<tr><td>'+r.week+(r.closed?' closed':'')+'</td><td>'+r.available+'</td><td>'+r.received+'</td><td>'+adaptive.rows[r.week].received+'</td></tr>').join("")+'</tbody></table></details>':'')+
       trace+'<details id="responseTrace"><summary>Adaptive orders · '+adaptive.short+' packs short · '+adaptive.expired+' expired · '+adaptive.remaining+' left</summary>'+
       '<p>Signal shows the most recent qualifying week still in effect. Extra counts packs added to the target. Orders can exceed deliveries.</p>'+
       '<table><thead><tr><th>Week</th><th>Signal</th><th>Extra</th><th>Order</th><th>Received</th><th>Short</th></tr></thead><tbody>'+
       adaptive.rows.map(r=>'<tr><td>'+r.week+'</td><td>'+(r.signalWeek??'—')+'</td><td>'+r.extra+'</td><td>'+r.request+'</td><td>'+r.received+'</td><td>'+r.short+'</td></tr>').join("")+'</tbody></table></details>'+
       '<table id="weeklyLedger"><thead><tr><th>Week</th><th>Demand</th><th>Short without reserve</th><th>Short with reserve</th><th>Reserve stock left</th></tr></thead><tbody>'+
       buffered.rows.map((r,i)=>'<tr><td>'+i+(r.closed?' closed':'')+'</td><td>'+r.demand+'</td><td>'+base.rows[i].short+'</td><td>'+r.short+'</td><td>'+r.remaining+'</td></tr>').join("")+'</tbody></table>';
     }
     select.oninput=event=>{event.stopPropagation();showCase();};
     showCase();
     save.disabled=false;
   }catch(e){record=null;output.textContent=e.message;}
 }
 panel.oninput=refresh;
 save.onclick=()=>{
   if(!record)return;
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}));
   a.download="weekly-supply.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 refresh();
})();
