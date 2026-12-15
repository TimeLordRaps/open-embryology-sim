"use strict";
const recoveryEngine=typeof module==="undefined"?{routeManifest,requestTrials,receiveLots}:
 {routeManifest:require("./transport").routeManifest,requestTrials:require("./demand").requestTrials,
 receiveLots:require("./storage").receiveLots};

// Keep each planned lot reserved for its original destination. Never release a
// lot before its original departure, even when an earlier slot has space.
function recoverRoute(context,forecast,caps,shock,noticeLag,protect=false,reportedDelay=shock.delay,followUp=null,receiptLag=null){
 if(receiptLag!==null&&(!Number.isInteger(receiptLag)||receiptLag<0||receiptLag>168))
   throw RangeError("Use 0 to 168 whole hours for confirmation lag.");
 if(followUp!==null&&(!Number.isInteger(followUp.after)||followUp.after<0||followUp.after>168||
   !Number.isInteger(followUp.estimate)||followUp.estimate<0||followUp.estimate>48))
   throw RangeError("Use 0 to 168 whole hours after the first report and a new delay of 0 to 48 whole hours.");
 if(!Number.isInteger(reportedDelay)||reportedDelay<0||reportedDelay>48)
   throw RangeError("Reported delay must be 0 to 48 whole hours.");
 if(!Number.isInteger(noticeLag)||noticeLag<0||noticeLag>168)throw RangeError("Report lag must be 0 to 168 whole hours.");
 const {site,departure,delay}=shock;
 const {selected,lanes,extra,burstHour,ledger}=context;
 const notice=departure+noticeLag;
 const travel=ledger.find(s=>s.site===site).arrival-context.settings.dispatch;
 const trials=recoveryEngine.requestTrials(selected,lanes,extra,burstHour);
 const rows=forecast.rows.map((row,i)=>{
   const ref=shock.rows[i],base=row.sites.find(s=>s.site===site);
   const manifest=recoveryEngine.routeManifest(row,site,forecast.life);
   const confirmHour=receiptLag!==null&&ref.affected?ref.actualArrival+receiptLag:null;
   const hours=[...new Set([...manifest.map(t=>t.hour),...row.decisions.map(d=>d.hour)])].sort((a,b)=>a-b);
   const opening=base.lots.find(l=>l.source==="local");
   const lots=[opening],pending=[],history=[];
   const times=trials[i].starts[site],requests=trials[i].requests[site];
   let transit=0,expiredHeld=0;
   const sum=list=>list.reduce((n,l)=>n+l.quantity,0);
   const evaluate=(t,arrivals)=>recoveryEngine.receiveLots(t,lanes[site],arrivals,ref.horizon,caps[site]);
   for(const hour of hours){
     const planned=manifest.find(t=>t.hour===hour)?.lots??[];
     const confirmed=confirmHour!==null&&hour>=confirmHour;
     const notified=Boolean(!confirmed&&ref.affected&&hour>departure&&hour>=notice);
     const updated=Boolean(notified&&followUp&&hour>=notice+followUp.after);
     const estimate=confirmed?delay:updated?followUp.estimate:notified?reportedDelay:null;
     const informed=Boolean(estimate);
     // Rebuild the projected inventory from immutable departures. A revised
     // estimate can move the shipment across its expiration boundary either way.
     const expected=[opening];
     if(informed)for(const prior of history){
       const projected=prior.hour+travel+(prior.hour===departure?estimate:0);
       for(const load of prior.loads)if(projected<load.expires)expected.push({...load,arrival:projected});
     }
     const arrival=hour+travel;
     const visible=requests.filter(r=>r.eligible<=hour).length;
     const known=times.slice(0,visible);
     const sent=[];
     let overrides=0;
     pending.push(...planned.map(l=>({...l})));
     pending.sort((a,b)=>a.expires-b.expires);
     for(const lot of pending){
       if(!lot.quantity)continue;
       if(lot.expires<=hour){expiredHeld+=lot.quantity;lot.quantity=0;continue;}
       let quantity=lot.quantity;
       if(informed){
         if(lot.expires<=arrival)continue;
         // Allow only quantities that do not raise projected total refusals,
         // including at any later arrival already on the road.
         const allowed=evaluate(known,expected).rejected;
         let low=0,high=quantity;
         while(low<high){
           const mid=Math.ceil((low+high)/2);
           const test=evaluate(known,[...expected,{arrival,expires:lot.expires,quantity:mid}]);
           if(test.rejected<=allowed)low=mid;else high=mid-1;
         }
         if(protect&&low<quantity){
           const project=n=>evaluate(known,[...expected,{arrival,expires:lot.expires,quantity:n}]).starts;
           const full=project(quantity),limited=project(low);
           if(full.length>limited.length||full.some((v,i)=>v<limited[i]))overrides++;
           else quantity=low;
         }else quantity=low;
       }
       if(!quantity)continue;
       lot.quantity-=quantity;
       if(arrival<lot.expires)expected.push({arrival,expires:lot.expires,quantity});
       sent.push({expires:lot.expires,quantity});
     }
     history.push({hour,overrides,visible,informed,...(followUp||receiptLag!==null?{estimate,updated}:{}),...(receiptLag!==null?{confirmed}:{}),planned:sum(planned),sent:sum(sent),held:sum(pending),loads:sent});
   }
   // Attach realized arrival times only after the last decision is fixed.
   for(const h of history)for(const load of h.loads){
     load.arrival=h.hour+travel+(h.hour===departure?delay:0);
     if(load.arrival>=load.expires)transit+=load.quantity;else lots.push(load);
   }
   const actual=evaluate(times,lots);
   const receipt=confirmHour===null?null:deliveryReceipt(history,departure,ref.actualArrival,confirmHour,actual,caps[site]);
   const held=sum(pending.filter(l=>l.expires>ref.horizon));
   expiredHeld+=sum(pending)-held;
   const total=opening.quantity+manifest.reduce((n,t)=>n+sum(t.lots),0);
   if(total!==actual.starts.length+actual.expired+actual.unused+actual.rejected+transit+held+expiredHeld)
     throw Error("Reserved pack accounting failed.");
   const a=ref.actual.starts,b=actual.starts;
   let longer=0,shorter=0;
   for(let k=0;k<Math.min(a.length,b.length);k++){
     if(a[k]<b[k])longer++;
     if(a[k]>b[k])shorter++;
   }
   return {label:row.label,...(receiptLag!==null?{receipt}:{}),history,held,expiredHeld,transit,total,actual,
     previousMissing:ref.actual.networkMissing,networkMissing:ref.actual.networkMissing+a.length-b.length,
     previousRejected:ref.actual.rejected,longer,shorter,gained:Math.max(0,b.length-a.length),lost:Math.max(0,a.length-b.length)};
 });
 return {noticeLag,notice,protect,reportedDelay,...(receiptLag!==null?{receiptLag}:{}),...(followUp?{followUp,updateHour:notice+followUp.after}:{}),rows};
}
if(typeof module!=="undefined")module.exports={recoverRoute};
function correctionReplay(context,forecast,caps,shock,service,index,followUp){
 const run=after=>recoverRoute(context,forecast,caps,shock,service.noticeLag,true,service.reportedDelay,
   {after,estimate:followUp.estimate});
 const revised=run(followUp.after);
 const selected=service.rows[index];
 // Between two decision hours there is no opportunity to act. Evaluate
 // each distinct information window once for this selected scenario.
 const windows=[];
 let start=0;
 const cuts=selected.history.filter(h=>h.hour>shock.departure&&h.hour>=service.notice)
   .map(h=>h.hour-service.notice).filter(n=>n<168);
 for(const end of [...cuts,168]){
   const r=(start<=followUp.after&&followUp.after<=end?revised:run(start)).rows[index];
   windows.push({start,end,missing:r.networkMissing,refused:r.actual.rejected,
     firstUse:r.history.find(h=>h.updated)?.hour??null});
   start=end+1;
 }
 return {scenario:selected.label,revised,windows};
}
if(typeof module!=="undefined")module.exports.correctionReplay=correctionReplay;

// Attribute simultaneous receipts in the same order as receiveLots. Earlier
// expiry takes precedence, then departure order for equal expirations.
function deliveryReceipt(history,departure,arrival,confirmHour,actual,capacity){
 const arrivals=history.flatMap(h=>h.loads.filter(l=>l.arrival===arrival)
   .map(l=>({...l,selected:h.hour===departure}))).sort((a,b)=>a.expires-b.expires);
 const event=actual.receipts.find(r=>r.hour===arrival);
 let free=capacity-(event?.before??0),expired=0,accepted=0,refused=0,overflow=0;
 for(const lot of arrivals){
   if(lot.expires<=arrival){
     if(lot.selected)expired+=lot.quantity;
     continue;
   }
   const stored=Math.min(free,lot.quantity);
   free-=stored;overflow+=lot.quantity-stored;
   if(lot.selected){accepted+=stored;refused+=lot.quantity-stored;}
 }
 const total=history.find(h=>h.hour===departure).sent;
 if(accepted+refused+expired!==total||overflow!==(event?.overflow??0))
   throw Error("Confirmation does not reconcile with the site ledger.");
 return {departure,arrival,confirmHour,total,accepted,refused,expired};
}
