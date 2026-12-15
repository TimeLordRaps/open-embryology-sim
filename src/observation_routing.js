"use strict";
// Rotate identical service opportunities through a four-site ring.
function routeReports(rows,sites,start,duration,capacity,policy,lag,link={}){
 const ring=[19,20,21,22];
 if(!Array.isArray(rows)||!rows.length||rows.some(r=>!ring.includes(r.site))||
   !Array.isArray(sites)||sites.some(s=>!ring.includes(s))||
   !Number.isInteger(start)||start<1||start>rows.length||
   !Number.isInteger(duration)||duration<0||duration>rows.length||
   ![1,2,4].includes(capacity)||!["local","pooled","neighbors"].includes(policy)||
   !Number.isInteger(lag)||lag<0||lag>rows.length)throw RangeError("Invalid routing settings");
 const {isolated=[],from=1,length=0,period=0,upload=4,storage=null,order="oldest"}=link;
 if((storage!==null&&(!Number.isSafeInteger(storage)||storage<1))||
    !["oldest","newest"].includes(order))throw RangeError("Invalid storage settings");
 if(!Array.isArray(isolated)||isolated.some(id=>!ring.includes(id))||
   !Number.isInteger(from)||from<1||from>rows.length||
   !Number.isInteger(length)||length<0||length>rows.length||
   ![0,5,10].includes(period)||![1,2,4].includes(upload))throw RangeError("Invalid link settings");
 const {intake=null,admission="oldest",reserve=0,lend=false,adaptive=false,guard=null}=link;
 if((intake!==null&&(!Number.isSafeInteger(intake)||intake<1))||
   !["oldest","ready","aged"].includes(admission))throw RangeError("Invalid intake settings");
 if(!Number.isSafeInteger(reserve)||reserve<0||typeof lend!=="boolean"||
   (reserve>0&&(intake===null||reserve*ring.length>intake)))throw RangeError("Invalid reservation");
 if(typeof adaptive!=="boolean"||adaptive&&(!lend||reserve!==1||![8,16].includes(intake)))throw RangeError("Invalid adaptive shares");
 if(guard!==null&&(!Number.isSafeInteger(guard)||guard<0))throw RangeError("Invalid intake guard");
 const sharing=link.sharing;
 if(sharing!==undefined&&(policy!=="local"||!Number.isSafeInteger(sharing?.start)||
    !Number.isSafeInteger(sharing.end)||sharing.start<1||sharing.end<=sharing.start))
   throw RangeError("Invalid temporary sharing interval");
 const allocations=[ring.map(()=>reserve)];
 const withheld=[0];
 const admitted=[],deferred=[0],requests=[];
 const standby=link.standby;
 if(standby!==undefined&&(!Number.isSafeInteger(standby?.at)||standby.at<1||
   !["processor","link"].every(key=>Array.isArray(standby[key])&&standby[key].every(s=>ring.includes(s)))||
   !Array.isArray(standby.breaks)||!standby.breaks.every(w=>Array.isArray(w)&&w.length===2&&
     w.every(Number.isSafeInteger)&&w[0]>=1&&w[1]>w[0])))throw RangeError("Invalid standby");
 const secondary=standby?.secondary;
 if(secondary!==undefined&&(!Number.isSafeInteger(secondary?.at)||secondary.at<standby.at||
    !["processor","link"].every(key=>Array.isArray(secondary[key])&&secondary[key].every(s=>ring.includes(s)))))
   throw RangeError("Invalid secondary activation");
 const backupActive=(site,t,key)=>standby!==undefined&&t>=standby.at&&
   (standby[key].includes(site)||(secondary!==undefined&&t>=secondary.at&&secondary[key].includes(site)))&&
   (key==="processor"||!standby.breaks.some(([a,b])=>a<=t&&t<b));
 const connected=(site,t)=>backupActive(site,t,"link")||!isolated.includes(site)||t<from||t>=from+length||
   (period>0&&(t-from+1)%period===0);
 const backlog=[0],arrivals=[],processors=[],slots=[0],loans=[0],queue=[];
 const processed=[],buffered=[0],fullSlots=[0],peakBox=[0],outboxes=new Map(ring.map(site=>[site,[]]));
 for(let t=1;t<=rows.length||requests.length||queue.length||buffered[t-1];t++){
   if(t<=rows.length)requests.push(t);
   const neighbors=policy==="neighbors"||Boolean(sharing&&t>=sharing.start&&t<sharing.end);
   const active=[];
   for(let j=0;j<capacity;j++){
     const site=ring[((t-1)*capacity+j)%4];
     if(t<start||t>=start+duration||!sites.includes(site)||backupActive(site,t,"processor"))active.push(site);
   }
   slots.push(active.length);
   // A full outbox at admission cannot accept new work until the next step.
   const available=active.filter(site=>storage===null||outboxes.get(site).length<storage);
   fullSlots.push(active.length-available.length);
   let borrowed=0;
   function serve(site,index){
     const [event]=queue.splice(index,1);
     processors[event-1]=site;
     processed[event-1]=t;
     outboxes.get(site).push(event);
     if(rows[event-1].site!==site)borrowed++;
   }
   const remote=(event,site)=>t-event>=lag&&connected(site,t)&&connected(rows[event-1].site,t);
   // Origin sites retain requests until there is space in the shared intake.
   // Readiness uses current connectivity and slots, without reserving service.
   const ready=event=>available.some(site=>{
     const distance=Math.abs(rows[event-1].site-site);
     return !distance||(remote(event,site)&&(policy==="pooled"||
       (neighbors&&(distance===1||distance===3))));
   });
   // Each origin owns its first reserved places. Excess work uses common space.
   const shares=ring.map(()=>reserve);
   if(adaptive){
     const counts=[0,0,0,0];
     const end=Math.min(t,rows.length);
     for(let i=Math.max(0,end-16);i<end;i++)counts[rows[i].site-19]++;
     for(let n=4;n<intake;n++){
       let best=0;
       for(let j=1;j<4;j++)if(counts[j]*(shares[best]+1)>counts[best]*(shares[j]+1))best=j;
       shares[best]++;
     }
   }
   allocations.push(shares);
   const occupancy=[0,0,0,0];
   for(const event of queue)occupancy[rows[event-1].site-19]++;
   while(requests.length&&(intake===null||queue.length<intake)){
     const below=event=>occupancy[rows[event-1].site-19]<shares[rows[event-1].site-19];
     const freeCommon=reserve===0||occupancy.reduce((n,v)=>n+Math.max(v,reserve),0)<intake;
     // Aged requests may bypass lendable targets, never a strict reservation.
     const urgent=guard!==null&&t-requests[0]>=guard;
     const priority=lend&&!urgent&&requests.some(below);
     const eligible=event=>below(event)||(!priority&&(lend||freeCommon));
     let index=requests.findIndex(eligible);
     if(index<0)break;
     const protect=(admission==="aged"&&t-requests[index]>=12)||(guard!==null&&t-requests[index]>=guard);
     if(intake!==null&&admission!=="oldest"&&!protect){
       const preferred=requests.findIndex(event=>eligible(event)&&ready(event));
       if(preferred>=0)index=preferred;
     }
     const [event]=requests.splice(index,1);
     occupancy[rows[event-1].site-19]++;
     admitted[event-1]=t;
     queue.push(event);
   }
   withheld.push(requests.length?intake-queue.length:0);
   deferred.push(requests.length);
   const spare=[];
   for(const site of available){
     const index=queue.findIndex(event=>rows[event-1].site===site||
       (policy==="pooled"&&remote(event,site)));
     if(index>=0)serve(site,index);
     else spare.push(site);
   }
   if(neighbors)for(const site of spare){
     const index=queue.findIndex(event=>remote(event,site)&&[1,3].includes(Math.abs(rows[event-1].site-site)));
     if(index>=0)serve(site,index);
   }
   loans.push(borrowed);
   let held=0;
   peakBox.push(Math.max(...ring.map(site=>outboxes.get(site).length)));
   for(const [site,box] of outboxes){
     if(connected(site,t)){
       const index=order==="oldest"?0:Math.max(0,box.length-upload);
       for(const event of box.splice(index,upload))arrivals[event-1]=t;
     }
     held+=box.length;
   }
   buffered.push(held);
   backlog.push(requests.length+queue.length+held);
 }
 const cleared=backlog.findIndex((depth,t)=>t>=start+duration&&depth===0);
 return {arrivals,allocations,admitted,deferred,withheld,processed,buffered,fullSlots,peakBox,processors,slots,loans,backlog,peak:Math.max(...backlog),
   cleared:cleared<0?null:cleared,reportSteps:backlog.reduce((a,b)=>a+b,0)};
}
module.exports={routeReports};
if(require.main===module){
 const {build}=require("./observation_shift");
 const {interleaveSites}=require("./observation_outage");
 const {replayArrivals}=require("./observation_alarm");
 const {seeds,onset,size,scenarios}=require("../fixtures/observation_alarm.json");
 const {rows}=build(seeds),plans=[],records=[];
 for(const [i,seed] of seeds.entries()){
   const cohort=interleaveSites(rows.slice(i*size,(i+1)*size));
   for(const sites of [[],[19],[19,20],[19,21],[19,20,21,22]])for(const capacity of [1,2,4])
     for(const lag of [0,3,10])for(const policy of ["local","pooled","neighbors"]){
       const plan=routeReports(cohort,sites,71,40,capacity,policy,lag);
       const id=[sites.join("-"),capacity,lag,policy].join("/");
       if(!i)plans.push({id,sites,capacity,lag,policy,peak:plan.peak,reportSteps:plan.reportSteps,
         loans:plan.loans.reduce((s,x)=>s+x,0),worst:Math.max(...plan.arrivals.map((t,j)=>t-j-1))});
       for(const name of ["stable","positive"]){
         const {status,elapsed}=replayArrivals(cohort,"same","all",scenarios[name],onset,6,plan.backlog.length-1,plan.arrivals);
         records.push({id,seed,name,status,elapsed});
       }
     }
 }
 console.log(JSON.stringify({seeds,onset,size,start:71,duration:40,threshold:6,plans,records}));
}
