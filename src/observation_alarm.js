"use strict";
// Scale signed residuals by a fixed ten millimetres. No future data enter this state.
function monitor(threshold){
 if(!Number.isFinite(threshold)||threshold<=0)throw RangeError("Invalid threshold");
 let up=0,down=0,magnitude=0,count=0,first=null;
 return error=>{
   if(!Number.isFinite(error))throw RangeError("Invalid residual");
   const z=error/10;
   count++;
   up=Math.max(0,up+z-.5);
   down=Math.max(0,down-z-.5);
   magnitude=Math.max(0,magnitude+Math.abs(z)-1);
   const peak=Math.max(up,down,magnitude);
   if(!first&&peak>=threshold)first=Object.freeze({count,channel:peak===up?"positive":peak===down?"negative":"magnitude"});
   return {count,up,down,magnitude,first};
 };
}
function scheduleReports(size,seed,profile){
 if(!Number.isInteger(size)||size<1||!Number.isSafeInteger(seed)||
    !["instant","fixed","jitter","loss"].includes(profile))throw RangeError("Invalid schedule");
 let state=seed>>>0;
 function draw(){
   state=(state+0x6d2b79f5)>>>0;
   let v=Math.imul(state^(state>>>15),state|1);
   v^=v+Math.imul(v^(v>>>7),v|61);
   return ((v^(v>>>14))>>>0)/4294967296;
 }
 return Array.from({length:size},(_,i)=>{
   const lag=Math.floor(21*draw()),lost=draw()<.25;
   if(profile==="loss"&&lost)return null;
   return i+1+(profile==="instant"?0:profile==="fixed"?10:lag);
 });
}
function replayArrivals(rows,mode,group,scenario,onset,threshold,limit,schedule){
 if(!Number.isInteger(onset)||onset<1||onset>rows.length||
    !Number.isInteger(limit)||limit<0||!Array.isArray(schedule)||schedule.length!==rows.length||
    !["both","later","all"].includes(group))throw RangeError("Invalid replay");
 const next=monitor(threshold),trace=[],events=[];
 let missing=0,lost=0,pending=0,changed=0;
 for(let i=0;i<schedule.length;i++){
   const arrival=schedule[i];
   if(arrival!==null&&(!Number.isSafeInteger(arrival)||arrival<i+1))throw RangeError("Invalid arrival");
   if(i+1>limit)continue;
   if(arrival===null)lost++;
   else if(arrival>limit)pending++;
   else events.push({arrival,position:i+1});
 }
 events.sort((a,b)=>a.arrival-b.arrival||a.position-b.position);
 for(const {arrival,position} of events){
   const row=rows[position-1],{first,forecast}=row[mode];
   if(group!=="all"&&first!==(group==="both"))continue;
   if(!forecast){missing++;continue;}
   const prior=position<onset;
   if(!prior)changed++;
   const y=target(row,...(prior?[.5,1,0]:scenario));
   trace.push({...next(y-forecast.mean),position,arrival,changed});
 }
 const alarm=trace.at(-1)?.first;
 const hit=alarm?trace[alarm.count-1]:null;
 const stable=scenario[0]===.5&&scenario[1]===1&&scenario[2]===0;
 const status=hit?(stable?"false":!hit.changed?"early":hit.position<onset?"mixed":"detected"):
   limit<rows.length||pending?"pending":!trace.length?"unobserved":stable?"quiet":!changed?"unobserved":"missed";
 return {status,position:hit?.position??null,arrival:hit?.arrival??null,channel:alarm?.channel??null,
   delay:status==="detected"?hit.changed:null,elapsed:status==="detected"?hit.arrival-onset:null,
   lost,pending,received:events.length,missing,trace};
}
function replayAlarm(rows,mode,group,scenario,onset,threshold,limit=rows.length){
 if(limit>rows.length)throw RangeError("Invalid replay");
 const {status,position,channel,delay,missing,trace}=replayArrivals(rows,mode,group,scenario,onset,threshold,limit,
   scheduleReports(rows.length,0,"instant"));
 return {status,position,channel,delay,missing,trace};
}
const {target}=require("./observation_shift");
module.exports={monitor,replayAlarm,replayArrivals,scheduleReports};
if(require.main===module){
 const {build}=require("./observation_shift");
 const seeds=Array.from({length:40},(_,i)=>910019+107*i);
 const {rows,draws}=build(seeds),size=rows.length/seeds.length;
 const scenarios={stable:[.5,1,0],positive:[.5,1,10],negative:[.5,1,-10],variable:[.5,1.5,0],reversed:[-.5,1,0]};
 const records=[],onset=81;
 for(const [i,seed] of seeds.entries()){
   const cohort=rows.slice(size*i,size*(i+1));
   for(const mode of ["same","rotate","once"])for(const threshold of [4,6,8])
     for(const [name,scenario] of Object.entries(scenarios)){
       const {trace,...summary}=replayAlarm(cohort,mode,"all",scenario,onset,threshold);
       records.push({seed,mode,threshold,name,...summary});
     }
 }
 console.log(JSON.stringify({seeds,draws,size,onset,scenarios,records}));
}
