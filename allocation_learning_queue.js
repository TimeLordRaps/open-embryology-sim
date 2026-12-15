"use strict";
const {priorVariance,propagate}=require("./allocation_interval_calibration");

// Only observed counts, nominal capacity and the wait limit enter here.
// Compare no repeats, existing repeats and committed learning work under
// the same projected arrival and staffing calendar for each branch.
function dailyAllowance(history,capacity,limit,protection=0,backup=0,renew=false){
 if(!Number.isInteger(protection)||protection<0||protection>4||
    !Number.isInteger(backup)||backup<0||backup>12)throw RangeError("Invalid recovery range");
 const today=history.length-1;
 if(today<0||today>=10||!Number.isInteger(capacity)||capacity<1||capacity>12||
    !Number.isInteger(limit)||limit<0||limit>5)throw RangeError("Invalid daily forecast");
 for(const h of history)if(![h.arrivals,h.available,h.served,h.used].every(x=>Number.isInteger(x)&&x>=0)||
    h.served+h.used>h.available||h.arrivals>36||h.available>12)throw RangeError("Invalid observed shift");
 if(history[today].used)throw RangeError("Today already committed");
 const mean=k=>Math.round(history.reduce((s,h)=>s+h[k],0)/history.length);
 const demand=mean("arrivals"),reserved=mean("served");
 const branches=[],durations=[];
 const events=[null];
 if(renew||!history.some(h=>h.closed)){
   for(let length=1;length<=protection;length++)
     for(let start=today+1;start<10;start++)
       for(const slots of backup?[0,backup]:[0])events.push({length,start,slots});
 }
 for(const event of events)
 for(const surge of [0,4])for(const shortage of [false,true]){
   const calendar=history.slice();
   for(let d=today+1;d<Math.max(10,event?event.start+event.length:0);d++){
     if(event&&d>=event.start&&d<event.start+event.length){
       calendar.push({arrivals:d<10?demand+(d===today+1?surge:0):0,available:event.slots,served:0,used:0});
       continue;
     }
     const available=shortage&&d===today+1?Math.floor(capacity/2):capacity;
     calendar.push({arrivals:demand+(d===today+1?surge:0),available,served:Math.min(available,reserved),used:0});
   }
   function drain(existing,learning){
     let pending=0;
     const dates=[];
     for(let day=0;day<10||pending;day++){
       const h=calendar[day];
       pending+=h?.arrivals??0;
       const slots=h?h.available-(existing?h.served:0)-(learning===null?0:day===today?learning:h.used):capacity;
       const count=Math.min(slots,pending);
       pending-=count;
       for(let k=0;k<count;k++)dates.push(day);
     }
     return dates;
   }
   const reference=drain(false,null),fixed=drain(true,null);
   const deadlines=fixed.map((d,i)=>Math.max(d,reference[i]+limit));
   let room=history[today].available-history[today].served;
   // A missed deadline in the past cannot be changed by today's choice.
   while(room>0&&drain(true,room).some((day,i)=>day>=today&&day>deadlines[i]))room--;
   if(event){
     const i=event.length-1;
     durations[i]=Math.min(durations[i]??Infinity,room);
   }else branches.push(room);
 }
 return {demand,reserved,branches,room:Math.min(...branches,...durations),
   ...(protection?{durations,scenarios:events.length*4}:{})};
}

// The selected local repeat schedule is frozen. Unrelated work stays in
// arrival order. A backup scanner can clear unrelated work only.
function chargeLearning(plan,capacity,every,priority,baseline=null,limit=0,protection=4,backup=0){
 if(![0,1,4,8].includes(every)||!Number.isInteger(capacity)||capacity<1||capacity>12||
    !["spare","priority","bounded","online","recovery","renew"].includes(priority))throw RangeError("Invalid learning schedule");
 const bounded=priority==="bounded",online=["online","recovery","renew"].includes(priority),history=[];
 if(bounded&&(!baseline||!Number.isInteger(limit)||limit<0||limit>5||
    baseline.jobs.length!==plan.jobs.length||plan.jobs.some((job,i)=>{
      const ref=baseline.jobs[i];
      return !ref||ref.id!==job.id||ref.arrival!==job.arrival||
        !Number.isInteger(ref.done)||ref.done<ref.arrival||ref.done>job.done;
    })))throw RangeError("Invalid wait reference");
 // A frozen schedule may already miss the no-repeat deadline. For those
 // requests, forbid further delay and count the original breach separately.
 const deadlines=bounded?plan.jobs.map((job,i)=>Math.max(job.done,baseline.jobs[i].done+limit)):[];
 function feasible(today,completed,remaining){
   let day=today,free=remaining;
   for(let i=completed;i<plan.jobs.length;i++){
     const job=plan.jobs[i];
     while(day<job.arrival||free===0){
       if(++day>deadlines[i])return false;
       const shift=plan.days[day];
       free=shift?shift.available-shift.served:(plan.ledger.find(e=>e.day===day)?.available??capacity);
     }
     if(day>deadlines[i])return false;
     free--;
   }
   return true;
 }
 const days=[],waiting=[],done=[],bookings=[];
 const closed=new Set(plan.ledger.map(d=>d.day));
 for(let day=0;day<10||waiting.length;day++){
   if(day>1000)throw Error("Queue did not drain");
   const d=plan.days[day]??{available:plan.ledger.find(e=>e.day===day)?.available??capacity,arrivals:0,served:0};
   if(day<10&&(!plan.days[day]||!Number.isInteger(d.actualLag)||d.actualLag<0))
     throw Error("Missing service calendar");
   for(let i=0;i<d.arrivals;i++)waiting.push(done.length+waiting.length);
   const open=d.available-d.served;
   let room=closed.has(day)?0:Math.max(0,open-(priority==="spare"?waiting.length:0));
   let forecast;
   if(online&&day<10){
     history.push({closed:closed.has(day),arrivals:d.arrivals,available:d.available,served:d.served,used:0});
     forecast=dailyAllowance(history,capacity,limit,priority==="online"?0:protection,backup,priority==="renew");
     room=Math.min(room,forecast.room);
     if(!Number.isInteger(d.expectedLag)||d.expectedLag<0)throw RangeError("Missing announced report delay");
   }
   if(bounded&&room>0&&day<10){
     // Larger admissions can only move service later on this fixed calendar.
     while(room&&!feasible(day,done.length,open-room))room--;
   }
   let requested=0,used=0;
   if(day<10&&every)for(let i=day*12;i<(day+1)*12;i++)if((i+1)%every===0){
     requested++;
     if(room>0&&(!(bounded||online)||((day+(online?d.expectedLag:d.actualLag))<10&&i<119))){
       bookings.push({index:i,day,release:day+d.actualLag});
       room--;used++;
     }
   }
   const served=waiting.splice(0,open-used);
   for(const id of served)done[id]=day;
   if(forecast)history[day].used=used;
   days.push({day,requested,used,...(forecast?{forecast}:{}),other:served.length,pending:waiting.length,free:open-used-served.length});
 }
 if(done.length!==plan.jobs.length)throw Error("Lost competing requests");
 const delta=done.map((d,i)=>d-plan.jobs[i].done);
 if(delta.some(x=>x<0))throw Error("Unexpected service order");
 if(bounded&&done.some((d,i)=>d>deadlines[i]))throw Error("Wait guard failed");
 return {days,bookings,done,added:delta.reduce((s,x)=>s+x,0),delayed:delta.filter(x=>x>0).length};
}

function learnAfterRelease(fits,bookings){
 if(fits.length!==120)throw RangeError("Expected ten days of twelve cases");
 const releases=new Map();
 for(const b of bookings){
   if(!Number.isInteger(b.index)||b.index<0||b.index>=120||b.day!==Math.floor(b.index/12)||
     !Number.isInteger(b.release)||b.release<b.day)throw RangeError("Invalid report");
   const first=Math.max(b.index+1,b.release*12);
   if(!releases.has(first))releases.set(first,[]);
   releases.get(first).push(b.index);
 }
 const history=[];
 return fits.map((fit,i)=>{
   for(const k of releases.get(i)??[])history.push({pair:fits[k].pair,noise:fits[k].noise});
   const ratio=priorVariance(history);
   return {prior:history.length,ratio,metrics:fit.metrics.map((m,j)=>propagate(m,fit.gain[j],fit.noise,ratio))};
 });
}

// Retrospective error magnitudes enter only after forecasting.
function scoreLearning(replay,errors){
 let n=0,covered=0,interval=0;
 for(const [i,r] of replay.entries())for(const [j,f] of r.metrics.entries()){
   const radius=(f.high-f.low)/2,error=errors[i][j];
   if(!Number.isFinite(error)||error<0)throw RangeError("Invalid scoring error");
   n++;covered+=Number(error<=radius);
   interval+=2*radius+10*Math.max(0,error-radius);
 }
 return {n,covered,interval};
}
// Separate stress replay. Start from a no-repeat service calendar and
// apply a complete second interruption plus a demand step from day six.
function repeatDisruption(base,capacity,start,length,change){
 if(![capacity,start,length,change].every(Number.isInteger)||capacity<1||capacity>12||
   start<1||start>10||length<0||length>4||change< -12||change>12||
   base.days.some(d=>d.served))throw RangeError("Invalid disruption settings");
 const ledger=base.ledger.map(({day})=>({day}));
 const days=[],jobs=[];
 let head=0;
 for(let day=0;day<13||head<jobs.length;day++){
   const source=base.days[day];
   const down=day>=start-1&&day<start-1+length;
   if(down&&!ledger.some(d=>d.day===day))ledger.push({day});
   const available=down?0:source?.available??base.ledger.find(e=>e.day===day)?.available??capacity;
   const arrivals=day<10?Math.max(0,source.arrivals+(day>=5?change:0)):0;
   days.push({day,available,arrivals,served:0,actualLag:source?.actualLag,expectedLag:source?.expectedLag});
   for(let i=0;i<arrivals;i++)jobs.push({id:jobs.length,arrival:day});
   for(let i=0;i<available&&head<jobs.length;i++)jobs[head++].done=day;
 }
 return {days,jobs,ledger};
}

// Missed sampling targets can be filled by different, later cases only.
// Preserve every existing booking and use only idle primary slots.
function fillIdle(plan,schedule,every){
 if(![1,4,8].includes(every))throw RangeError("Invalid sample cadence");
 const bookings=schedule.bookings.slice(),days=schedule.days.map(d=>({...d}));
 let missing=0;
 for(const d of days.slice(0,10)){
   const shift=plan.days[d.day];
   if(!plan.ledger.some(e=>e.day===d.day)&&d.day+shift.expectedLag<10){
     for(let i=d.day*12;i<(d.day+1)*12&&missing&&d.free;i++){
       if(i===119||(i+1)%every===0)continue;
       bookings.push({index:i,day:d.day,release:d.day+shift.actualLag,substitute:true});
       missing--;d.free--;d.used++;
     }
   }
   missing+=d.requested-schedule.days[d.day].used;
 }
 bookings.sort((a,b)=>a.index-b.index);
 return {...schedule,days,bookings};
}
// Counterfactual allocation of the same daily sampling budget. Use only
// template identifiers and announced timing. Keep zero-lag order intact.
function balanceSamples(bookings,templates,announced){
 if(templates.length!==120||announced.length!==10||
    ![...templates].every(k=>Number.isInteger(k)&&k>=0&&k<8)||
    ![...announced].every(k=>Number.isInteger(k)&&k>=0))throw RangeError("Invalid sampling calendar");
 const counts=Array(8).fill(0),seen=new Set(),result=[];
 for(const b of bookings){
   if(!Number.isInteger(b.index)||b.index<0||b.index>=120||b.day!==Math.floor(b.index/12)||seen.has(b.index))
     throw RangeError("Invalid sample case");
   seen.add(b.index);
 }
 for(let day=0;day<10;day++){
   const candidates=Array.from({length:12},(_,i)=>day*12+i);
   for(const b of bookings.filter(b=>b.day===day)){
     if(announced[day]>0)candidates.sort((a,b)=>counts[templates[a]]-counts[templates[b]]||a-b);
     const index=announced[day]>0?candidates.shift():b.index;
     counts[templates[index]]++;
     result.push({index,day,release:b.release});
   }
 }
 return result.sort((a,b)=>a.index-b.index);
}
// Shuffle whole records, keeping paired readings and retrospective scores
// attached. Neither the permutation nor template selection uses outcomes.
function caseOrder(seed,scope){
 if(!Number.isInteger(seed)||seed<1||seed>4294967295||!["day","all"].includes(scope))
   throw RangeError("Invalid ordering");
 const order=Array.from({length:120},(_,i)=>i);
 const size=scope==="day"?12:120;
 let state=seed;
 function random(){
   state=(state+0x6d2b79f5)>>>0;
   let t=Math.imul(state^(state>>>15),1|state);
   t^=t+Math.imul(t^(t>>>7),61|t);
   return ((t^(t>>>14))>>>0)/4294967296;
 }
 for(let start=0;start<120;start+=size)for(let i=size-1;i>0;i--){
   const j=start+Math.floor(random()*(i+1)),k=start+i;
   [order[j],order[k]]=[order[k],order[j]];
 }
 return order;
}

function compareOrders(fits,bookings,announced,scope){
 if(fits.length!==120)throw RangeError("Expected 120 cases");
 const results=[];
 for(let seed=1;seed<=32;seed++){
   const cases=caseOrder(seed,scope).map(i=>fits[i]);
   const balanced=balanceSamples(bookings,cases.map(f=>f.template),announced);
   const runs=[bookings,balanced].map(b=>learnAfterRelease(cases,b));
   const errors=cases.map(f=>f.errors);
   const [fixed,alternative]=runs.map(r=>scoreLearning(r,errors));
   const delta=(alternative.interval-fixed.interval)/fixed.n;
   results.push({seed,fixed,alternative,delta});
 }
 return results;
}
module.exports={caseOrder,compareOrders,balanceSamples,repeatDisruption,fillIdle,dailyAllowance,chargeLearning,learnAfterRelease,scoreLearning};
