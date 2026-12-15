"use strict";

// Baseline reservations are hard lower bounds. Each choice must also
// leave a feasible transition back to next week's protected pair.
function queueBooking(week,target,booked,floors,scan,lab,ctx){
 const {prices,fee,h,reference}=ctx;
 const {scanPrice,labPrice,credits}=prices;
 const first=floors[0].week;
 for(let w=week;w<target;w++){
   const slots=booked[w-first];
   if(w>=h.closed)scan=Math.max(0,scan-slots.scan);
   lab=Math.max(0,lab-slots.lab);
   if(w+1>=0)scan+=h.other+(w+1===0?h.backlog:0);
 }
 if(target<h.closed)scan=0;
 const j=target-first,previous=booked[j-1]??reference,floor=floors[j],next=floors[j+1];
 let best;
 function consider(x,y){
   if(x<floor.scan||x>50||y<floor.lab||y>16)return;
   const charge=x===previous.scan&&y===previous.lab?0:fee;
   const cost=x*scanPrice+y*labPrice+charge;
   if(cost>credits||next&&next.scan*scanPrice+next.lab*labPrice+
     (next.scan===x&&next.lab===y?0:fee)>credits)return;
   const score=Math.max(0,scan-x)**2+Math.max(0,lab-y)**2;
   if(!best||score<best.score||score===best.score&&(cost<best.cost||cost===best.cost&&y<best.lab))
     best={week:target,bookedAt:week,scan:x,lab:y,charge,cost,scanNeed:scan,labNeed:lab,score};
 }
 // An unchanged pair can waive the fee on either edge.
 consider(previous.scan,previous.lab);
 if(next)consider(next.scan,next.lab);
 for(let y=floor.lab;y<=Math.min(16,Math.max(floor.lab,lab));y++)
   consider(Math.min(50,Math.max(floor.scan,scan),Math.floor((credits-fee-y*labPrice)/scanPrice)),y);
 if(!best)throw Error("No feasible return to protected capacity");
 return best;
}

// Generate only after reservations are frozen. Each path supplies identical
// attendance and intake to the protected and joint schedules.
function continuingArrivals(ctx,blood,baseline,choice,extended=false){
 const {h,people,sequence,deadlines,measure,read,reference,prices,fee}=ctx;
 const review=baseline.at(-1).week,through=review+(extended?26:12),seed=extended?205031:204031;
 const names=people.map(p=>p.name);
 let state=seed;
 function draw(n){
   state=state*16807%2147483647;
   return Math.floor(state*n/2147483647);
 }
 function run(schedule,visits,arrivals,adaptive=false,frozen=null){
   const last=schedule.at(-1);
   const change=last.scan===reference.scan&&last.lab===reference.lab?0:fee;
   const restore=reference.cost+change<=prices.credits;
   const tail=restore?reference:last;
   const total=frozen?frozen.reduce((s,b)=>s+b.cost,0):schedule.reduce((n,w)=>n+w.cost,0)+
     (through-review)*(tail.scan*prices.scanPrice+tail.lab*prices.labPrice)+(restore?change:0);
   const floors=adaptive?Array.from({length:through-baseline[0].week+1},(_,i)=>schedule[i]??{week:baseline[0].week+i,scan:tail.scan,lab:tail.lab}):[];
   const bookings=floors.slice(0,ctx.lead).map(w=>({...w,bookedAt:null}));
   const scans=[],labs=[],incoming=[],ledger=[];
   const original=people.map(()=>({scans:[],labs:[],due:0,values:0}));
   let remote=h.partner?.backlog??0;
   for(let week=baseline[0].week;week<=through;week++){

     for(const job of blood.work)if(job.submitted===week){
       labs.push({job});
       if(week<=deadlines[job.i])original[job.i].due++;
     }
     let help=0;
     if(week>=0){
       scans.push(...Array(h.other+(week===0?h.backlog:0)).fill(null));
       for(const i of sequence)if(visits[i]===week||people[i].review===week)scans.push({i});
       for(let k=0;k<arrivals[week];k++){
         const ticket={week,scan:null,lab:null};
         incoming.push(ticket);
         scans.push({ticket});
         labs.push({ticket});
       }
       if(h.partner){
         remote+=h.partner.other;
         const used=Math.min(remote,h.partner.capacity);
         remote-=used;
         help=Math.min(h.partner.limit,h.partner.capacity-used,scans.length);
       }
     }
     if(adaptive&&week+ctx.lead<=through)
       bookings.push(queueBooking(week,week+ctx.lead,bookings,floors,scans.length-help,labs.length,ctx));
     const slots=frozen?frozen[week-baseline[0].week]:adaptive?bookings[week-baseline[0].week]:week>review?tail:schedule[week-baseline[0].week];
     for(const item of scans.splice(0,help+(week<h.closed?0:slots.scan))){
       if(item?.ticket)item.ticket.scan=week;
       else if(item)original[item.i].scans.push(week);
     }
     for(const {ticket,job} of labs.splice(0,slots.lab)){
       const release=week+blood.settings.hold;
       if(ticket)ticket.lab=release;
       else{
         const c=original[job.i];
         c.labs.push(release);
         if(release<=deadlines[job.i]&&Number.isFinite(read(people[job.i].profile,job.week)))c.values++;
       }
     }
     ledger.push({week,scan:scans.length,lab:labs.length,remote});
   }
   const covered=original.flatMap((c,i)=>{
     const done=c.scans.filter(w=>w<=deadlines[i]).length;
     return done&&c.values&&(measure==="both"||done===6&&c.values===c.due)?[names[i]]:[];
   });
   for(const t of incoming)t.pair=t.scan!==null&&t.lab!==null&&t.lab<=through?Math.max(t.scan,t.lab):null;
   if(adaptive)return {covered,original,incoming,ledger,bookings,total:bookings.reduce((s,b)=>s+b.cost,0)};
   return {covered,original,incoming,ledger,total,restore};
 }
 const rows=[];
 for(let path=0;path<32;path++){
   const visits=people.map(p=>{
     const n=draw(8);
     return n===0?null:p.start+Number(n===1);
   });
   const arrivals=Array.from({length:through+1},()=>draw(4));
   const fixed=run(baseline,visits,arrivals);
   const joint=choice?run(choice,visits,arrivals):null;
   const row={visits,arrivals,fixed,joint};
   if(extended){
     const adaptive=run(baseline,visits,arrivals,true);
     const earlier=[],later=[],neither=[];
     for(const [i,t] of fixed.incoming.entries()){
       const x=t.pair??Infinity,y=adaptive.incoming[i].pair??Infinity;
       if(y<x)earlier.push(i);
       if(y>x)later.push(i);
       if(x===Infinity&&y===Infinity)neither.push(i);
     }
     const lost=fixed.covered.filter(n=>!adaptive.covered.includes(n));
     const gained=adaptive.covered.filter(n=>!fixed.covered.includes(n));
     const delays=names.filter((_,i)=>["scans","labs"].some(k=>fixed.original[i][k].some((v,j)=>
       v<=through&&(adaptive.original[i][k][j]??Infinity)>v)));
     const growth=v=>{
       const start=v.ledger[review-baseline[0].week],end=v.ledger.at(-1);
       return {scan:end.scan-start.scan,lab:end.lab-start.lab};
     };
     if(lost.length||later.length||delays.length)throw Error("Protected service regressed");
     row.response={adaptive,earlier,later,neither,lost,gained,delays,before:growth(fixed),after:growth(adaptive)};
   }
   if(joint){
     row.lost=fixed.covered.filter(n=>!joint.covered.includes(n));
     row.gained=joint.covered.filter(n=>!fixed.covered.includes(n));
     row.delayedLab=names.filter((_,i)=>fixed.original[i].labs.some((w,j)=>
       w<=through&&(joint.original[i].labs[j]??Infinity)>w));
     row.earlier=[];
     row.later=[];
     row.neither=[];
     fixed.incoming.forEach((ticket,i)=>{
       const a=ticket.pair,b=joint.incoming[i].pair;
       if(a===null&&b===null)row.neither.push(i);
       else if((a??Infinity)<(b??Infinity))row.later.push(i);
       else if((a??Infinity)>(b??Infinity))row.earlier.push(i);
     });
   }
   rows.push(row);
 }
 function reserveTrial(initialSeed,maximum,alternating=false,variable=false,aligned=false){
   state=initialSeed;
   const tests=[];
   const calendar=new Map();
   for(const job of blood.work)calendar.set(job.submitted,1+(calendar.get(job.submitted)??0));
   for(let i=0;i<32;i++){
     const visits=people.map(p=>{
       const u=draw(8);
       return u===0?null:p.start+Number(u===1);
     });
     // Generate the calendar separately from all booking inputs. Only
     // counts through the decision week reach the rolling estimator.
     // Fixed draw horizon keeps each fresh path aligned across different
     // appointment spacing and therefore different review horizons.
     const drawThrough=aligned?63:through;
     if(drawThrough<through)throw RangeError("Review extends beyond paired arrival stream");
     const phases=[];
     if(variable){
       let start=0,busy=false;
       while(start<=drawThrough){
         const duration=start===0?1+draw(9):2+draw(8);
         phases.push({start,busy,duration});
         start+=duration;
         busy=!busy;
       }
     }
     const arrivals=Array.from({length:drawThrough+1},(_,w)=>variable?
       (phases.findLast(p=>p.start<=w).busy?3+draw(3):draw(2)):alternating?
       (Math.floor(w/6)%2?3+draw(3):draw(2)):draw(maximum+1)).slice(0,through+1);
     const standard=run(baseline,visits,arrivals,true);
     function comparePolicy(rolling,minimum=0,targeted=false){
       const bookings=[];
       for(const b of standard.bookings){
         // No target-week arrivals are available for advance bookings.
         const end=b.bookedAt;
         const density=(calendar.get(b.week-1)??0)+(calendar.get(b.week)??0);
         const allowance=rolling&&end!==null&&end>=3&&!(targeted&&density>=3)?
           Math.max(minimum,Math.min(3,arrivals.slice(end-3,end+1).sort((a,b)=>b-a)[1])):3;
         const booking=reserveLab(b,bookings.at(-1)??reference,calendar.get(b.week)??0,
           through-blood.settings.hold,prices,fee,allowance);
         bookings.push(targeted?{...booking,allowance,density}:rolling?{...booking,allowance}:booking);
       }
       const actual=run(baseline,visits,arrivals,false,bookings);
       const result={bookings,total:actual.total,covered:actual.covered,original:actual.original,incoming:actual.incoming};
       const delta=compareReserve(standard,result,names,through);
       if(delta.later.length||delta.lost.length||delta.delayedOriginal.length)
         throw Error("Additional slots delayed an existing request");
       return {result,delta};
     }
     const fixed=comparePolicy(false),recent=comparePolicy(true),buffered=comparePolicy(true,2);
     function relative(policy){
       const difference=compareReserve(fixed.result,policy.result,names,through);
       const laterLab=fixed.result.incoming.flatMap((t,j)=>t.lab!==null&&t.lab<=through&&
         (policy.result.incoming[j].lab??Infinity)>t.lab?[j]:[]);
       return {...difference,laterLab};
     }
     const targeted=comparePolicy(true,0,true);
     tests.push({visits,arrivals,phases:phases.filter(p=>p.start<=through),standard,reserved:fixed.result,delta:fixed.delta,
       targeted:targeted.result,targetedDelta:targeted.delta,targetedVersusFixed:relative(targeted),
       rolling:recent.result,rollingDelta:recent.delta,versusFixed:relative(recent),
       buffered:buffered.result,bufferedDelta:buffered.delta,bufferedVersusFixed:relative(buffered)});
   }
   const trial={seed:initialSeed,maximum,alternating,variable,aligned,tests};
   if(aligned){
     const cutoff=Math.min(30,through);
     const date=t=>Math.min(cutoff+1,t.pair??Infinity);
     const rows=["standard","reserved","rolling","buffered","targeted"].map(key=>{
       let credits=0,completed=0,later=0,waiting=0,incoming=0;
       for(const t of tests){
         for(const b of t[key].bookings)if(b.week<=cutoff)credits+=b.cost;
         for(const [i,x] of t[key].incoming.entries()){
           if(x.week>cutoff)break;
           incoming++;
           completed+=Number(date(x)<=cutoff);
           later+=Number(date(x)>date(t.reserved.incoming[i]));
           waiting+=date(x)-x.week;
         }
       }
       return {key,credits,completed,later,waiting,incoming};
     });
     trial.common={cutoff,rows};
     // Service is first come, first served. Within each case the releases
     // form a prefix of the chronologically submitted sample list.
     trial.reviews=people.map((person,i)=>{
       const jobs=blood.work.filter(j=>j.i===i);
       const deadline=deadlines[i],changes=[];
       for(const [index,t] of tests.entries()){
         const fixed=t.reserved.original[i],calendar=t.targeted.original[i];
         for(const [j,job] of jobs.entries()){
           const release=c=>c.labs[j]<=through?c.labs[j]:null;
           const before=release(fixed),after=release(calendar);
           if(before===after)continue;
           const usable=Number.isFinite(read(person.profile,job.week));
           const visible=w=>usable&&w!==null&&w<=deadline;
           changes.push({path:index+1,week:job.week,before,after,usable,
             change:Number(visible(after))-Number(visible(before))});
         }
       }
       return {name:person.name,deadline,changes};
     });
   }
   return trial;
 }
 if(extended)return {seed,review,through,names,rows,lead:ctx.lead,credits:prices.credits,
   reserveTrials:[reserveTrial(208031,3),reserveTrial(782913,5),reserveTrial(962041,5,true),reserveTrial(210073,5,false,true),reserveTrial(211217,5,false,true,true)],
   matched:rotateBookings(rows,names,through,(r,b)=>run(baseline,r.visits,r.arrivals,false,b)),
   scope:"New synthetic stream. Preserve both frozen service floors. Project current queues through existing commitments with routine background scans only. Minimize squared remaining jobs, then spending and lab slots. Growth is closing minus review backlog, by service."};
 const sustained=continuingArrivals(ctx,blood,baseline,null,true);
 return {sustained,seed,review,through,names,starts:people.map(p=>p.start),rows,
   scope:"Synthetic draws shared across frozen plans. Each first visit is missed or a week late on one of eight outcomes each. Zero to three paired requests enter weekly after scheduled jobs. Background and partner arrivals continue. Pair dates beyond observation are unknown. No optimization uses these paths."};
}

// A different next shadow pair already budgets its fee. If the shadow
// pair stays unchanged, the explicit return check below covers that fee.
function reserveLab(b,previous,scheduled,cutoff,prices,fee,allowance){
 const {scan,week,bookedAt}=b;
 const price=lab=>{
   const charge=previous.scan===scan&&previous.lab===lab?0:fee;
   return {charge,cost:scan*prices.scanPrice+lab*prices.labPrice+charge};
 };
 const eligible=bookedAt!==null&&bookedAt<week&&week>=0&&week<=cutoff&&scheduled+allowance>b.lab;
 const add=eligible&&b.lab<16&&price(b.lab+1).cost<=prices.credits&&
   scan*prices.scanPrice+b.lab*prices.labPrice+fee<=prices.credits;
 const lab=b.lab+Number(add);
 const result={week,bookedAt,scheduled,eligible,add,scan,lab,...price(lab)};
 if(result.cost>prices.credits)throw Error("Reserve exceeds weekly limit");
 return result;
}

function compareReserve(standard,reserved,names,through){
 const earlier=[],later=[],earlierLab=[],delayedOriginal=[],advancedOriginal=[];
 let saved=0;
 for(const [j,a] of standard.incoming.entries()){
   const b=reserved.incoming[j];
   const x=a.pair??through+1,y=b.pair??through+1;
   if(y<x)earlier.push(j);
   if(x<y)later.push(j);
   if(b.lab!==null&&b.lab<=through&&b.lab<(a.lab??Infinity))earlierLab.push(j);
   saved+=x-y;
 }
 for(const [i,name] of names.entries()){
   const a=standard.original[i].labs,b=reserved.original[i].labs;
   if(a.some((w,j)=>w<=through&&w<(b[j]??Infinity)))delayedOriginal.push(name);
   if(b.some((w,j)=>w<=through&&w<(a[j]??Infinity)))advancedOriginal.push(name);
 }
 const gained=reserved.covered.filter(n=>!standard.covered.includes(n));
 const lost=standard.covered.filter(n=>!reserved.covered.includes(n));
 return {earlier,later,earlierLab,saved,advancedOriginal,delayedOriginal,gained,lost};
}

// Every nonzero cyclic shift pairs each workload with one different
// schedule and uses every booking sequence exactly once, including fees.
function rotateBookings(rows,names,through,replay){
 const weekly=rows[0].response.adaptive.bookings.map(({week})=>({week,scan:0,lab:0,charge:0,cost:0}));
 const perPath=rows.map(()=>({earlier:0,later:0,neither:0,gained:0,lost:0}));
 const bins=()=>({completed:Array(through+1).fill(0),pending:Array(through+2).fill(0)});
 const distribution={through,own:bins(),rotated:bins(),exact:Array(through+1).fill(0),
   minimum:Array(through+2).fill(0),cases:[]};
 const delayed=new Map();
 const totals=[];
 for(let shift=0;shift<rows.length;shift++){
   const ledger=weekly.map(({week})=>({week,scan:0,lab:0,charge:0,cost:0}));
   const stats={shift,cost:0,covered:0,completed:0,waiting:0,earlier:0,later:0,neither:0,
     gained:names.map(()=>0),lost:names.map(()=>0)};
   for(const [i,path] of rows.entries()){
     const booked=rows[(i+shift)%rows.length].response.adaptive.bookings;
     for(const [j,b] of booked.entries()){
       if(ledger[j].week!==b.week)throw Error("Booking week mismatch");
       for(const k of ["scan","lab","charge","cost"])ledger[j][k]+=b[k];
     }
     const own=path.response.adaptive;
     const other=replay(path,booked);
     stats.cost+=other.total;
     stats.covered+=other.covered.length;
     for(const [j,n] of names.entries()){
       const a=own.covered.includes(n),b=other.covered.includes(n);
       if(a!==b){
         const key=a?"gained":"lost";
         stats[key][j]++;
         perPath[i][key]++;
       }
     }
     for(const [j,t] of other.incoming.entries()){
       const a=own.incoming[j].pair,b=t.pair;
       const hist=shift?distribution.rotated:distribution.own;
       if(b!==null){stats.completed++;hist.completed[b-t.week]++;}
       else hist.pending[through+1-t.week]++;
       // Count end-of-week snapshots still pending, never impute a release.
       stats.waiting+=(b??through+1)-t.week;
       if(!shift){
         if(a!==b)throw Error("Self replay changed an incoming report");
         continue;
       }
       const key=a===b?(a===null?"neither":null):(a??Infinity)<(b??Infinity)?"earlier":"later";
       if(key){stats[key]++;perPath[i][key]++;}
       if(key==="later"){
         const id=i+"/"+j;
         const ticket=own.incoming[j];
         if(!delayed.has(id)){
           const waiting=[];
           if(ticket.scan===null||ticket.scan>through)waiting.push("scan");
           if(ticket.lab===null||ticket.lab>through)waiting.push("laboratory");
           const limiting=waiting.length?waiting.join(" and "):ticket.scan===ticket.lab?"both":
             ticket.scan>ticket.lab?"scan":"laboratory";
           delayed.set(id,{path:i+1,caseNumber:j+1,own:ticket,limiting,comparisons:[]});
         }
         const weeks=(a??through+1)-b;
         distribution[a===null?"minimum":"exact"][weeks]++;
         delayed.get(id).comparisons.push({shift,donor:(i+shift)%rows.length+1,
           scan:t.scan,lab:t.lab,pair:b,weeks,lowerBound:a===null});
       }
     }
     if(!shift&&(other.total!==own.total||other.covered.length!==own.covered.length||
       own.covered.some(n=>!other.covered.includes(n))))throw Error("Self replay changed cost or coverage");
   }
   if(!shift)weekly.splice(0,weekly.length,...ledger);
   else if(stats.cost!==totals[0].cost||ledger.some((w,i)=>["scan","lab","charge","cost"].some(k=>w[k]!==weekly[i][k])))
     throw Error("Rotation did not preserve weekly resources");
   totals.push(stats);
 }
 const [own,...rotations]=totals;
 distribution.cases=[...delayed.values()].sort((a,b)=>a.path-b.path||a.caseNumber-b.caseNumber);
 const wait=hist=>[hist.completed,hist.pending].reduce((n,v)=>n+v.reduce((s,x,j)=>s+x*j,0),0);
 if(wait(distribution.own)!==own.waiting||wait(distribution.rotated)!==rotations.reduce((n,r)=>n+r.waiting,0))
   throw Error("Incoming waiting distribution mismatch");
 return {weekly,own,rotations,perPath,distribution,
   scope:"Shift zero replays each path's own commitments. Other shifts reuse a different path's entire schedule. Weekly resources match across paths, not necessarily within a path. Earlier, later, gained and lost refer to own relative to rotated. Waiting sums pending incoming pairs at each week end. Rotations reuse observations."};
}

if(typeof module!=="undefined")module.exports={continuingArrivals};
function showContinuingArrivals(anchor,a){
 const {rows,names,through,review}=a;
 const compare=!!rows[0].joint;
 const paths=k=>rows.filter(r=>r[k].length).length;
 const count=k=>rows.reduce((s,r)=>s+r[k].length,0);
 const total=rows.reduce((s,r)=>s+r.fixed.incoming.length,0);
 anchor.insertAdjacentHTML("afterend",'<section id="ongoing"><h4>Keep admissions open</h4>'+
   '<p>These '+rows.length+' synthetic paths were excluded from scheduling. From week zero through week '+through+', zero to three new cases per week each request one scan and one laboratory report. Background arrivals continue. First visits can be missed or delayed independently.</p>'+
   (compare?'<p>Both queues compared with protected bookings · original cases lost coverage in '+paths("lost")+' paths and gained it in '+paths("gained")+'. At least one original laboratory release was later or missing in '+paths("delayedLab")+' paths.</p>'+
   '<p>Across '+total+' incoming cases · '+count("earlier")+' earlier pairs · '+count("later")+' later pairs · '+count("neither")+' unfinished under both. A pair observed under only one schedule is earlier under that schedule.</p>':
   '<p>No qualifying joint schedule. Only the protected schedule is shown.</p>')+
   '<label>Arrival path<select id="arrivalPath">'+rows.map((r,i)=>'<option value="'+i+'">'+(i+1)+(r.lost?.length?' · coverage loss':'')+'</option>').join("")+'</select></label><div id="arrivalDetail"></div></section>');
 const panel=anchor.nextElementSibling;
 showSustainedDemand(panel,a.sustained);
 const select=panel.querySelector("#arrivalPath");
 select.selectedIndex=Math.max(0,rows.findIndex(r=>r.lost?.length));
 function draw(){
   const r=rows[select.selectedIndex];
   const list=x=>x.join(", ")||"none";
   const block=(title,v)=>{
     const end=v.ledger.at(-1);
     return '<p><strong>'+title+'</strong> · '+v.total+' credits through week '+through+'<br>Still queued · '+end.scan+' scan / '+end.lab+' lab jobs<br>Original cases covered by review · '+list(v.covered)+'</p>';
   };
   const date=w=>w===null||w>through?'pending':w;
   panel.querySelector("#arrivalDetail").innerHTML=block("Protected",r.fixed)+(compare?block("Both queues",r.joint)+
     '<p>Original coverage lost · '+list(r.lost)+'<br>Gained · '+list(r.gained)+'<br>Original laboratory releases later or missing · '+list(r.delayedLab)+'</p>':'')+
     '<p>Missed · '+list(names.filter((_,i)=>r.visits[i]===null))+'<br>One week late · '+list(names.filter((_,i)=>r.visits[i]===a.starts[i]+1))+'</p>'+
     '<details><summary>Weekly waiting jobs</summary><p>Scan / laboratory counts after service. Last original review in week '+review+'.</p>'+
     r.fixed.ledger.map((w,i)=>'<p>Week '+w.week+' · new cases '+(r.arrivals[w.week]??0)+'<br>Protected '+w.scan+' / '+w.lab+
       (compare?' · Both queues '+r.joint.ledger[i].scan+' / '+r.joint.ledger[i].lab:'')+'</p>').join("")+'</details>'+
     '<details><summary>Incoming report pairs</summary><p>First week with both reports by the observation limit. Pending means the final date is unknown.</p>'+
     r.fixed.incoming.map((t,i)=>'<p>Case '+(i+1)+' · entered '+t.week+'<br>Protected '+date(t.pair)+(compare?' · Both queues '+date(r.joint.incoming[i].pair):'')+'</p>').join("")+'</details>';
 }
 select.onchange=draw;
 draw();
}

function showSustainedDemand(anchor,{rows,lead,credits,review,through,matched,names,reserveTrials}){
 const sum=f=>rows.reduce((s,r)=>s+f(r),0);
 const total=sum(r=>r.fixed.incoming.length);
 const completed=v=>v.incoming.filter(t=>t.pair!==null).length;
 const fixed=r=>r.fixed,adaptive=r=>r.response.adaptive;
 const pair=f=>sum(r=>f(fixed(r)))+' → '+sum(r=>f(adaptive(r)));
 anchor.insertAdjacentHTML("afterend",'<section id="sustained"><h4>Respond to sustained demand</h4>'+
   '<p>Separate 32-path test through week '+through+', 26 weeks past review. Keep protected slots and buy extra capacity against observed queues. Allow '+lead+' weeks of notice and up to '+credits+' credits per week including change fees. Future arrivals are hidden.</p>'+
   '<p>Protected → adaptive across all paths<br>Incoming pairs · '+pair(completed)+' of '+total+'<br>Original targets met · '+pair(v=>v.covered.length)+
   '<br>Mean credits per path · '+(sum(r=>r.fixed.total)/rows.length).toFixed(2)+' → '+(sum(r=>r.response.adaptive.total)/rows.length).toFixed(2)+
   '<br>Scans waiting at observation end · '+pair(v=>v.ledger.at(-1).scan)+'<br>Laboratory jobs waiting · '+pair(v=>v.ledger.at(-1).lab)+'</p>'+
   '<p>Incoming pairs earlier · '+sum(r=>r.response.earlier.length)+' · later · '+sum(r=>r.response.later.length)+' · unfinished under both · '+sum(r=>r.response.neither.length)+
   '. Original cases with delayed or missing previously observed reports · '+sum(r=>r.response.delays.length)+'.</p>'+
   '<label>Demand path<select id="sustainedPath">'+rows.map((_,i)=>'<option value="'+i+'">'+(i+1)+'</option>').join("")+'</select></label><div id="sustainedDetail"></div></section>');
 const panel=anchor.nextElementSibling;
 showMatchedSpending(panel,matched,names);
 showCaseWaits(panel.nextElementSibling,matched,rows);
 showReserveTrials(panel.nextElementSibling.nextElementSibling,reserveTrials,names);
 const select=panel.querySelector("#sustainedPath");
 function draw(){
   const r=rows[select.selectedIndex],s=r.response;
   const comparisons=matched.perPath[select.selectedIndex];
   const change=v=>v.scan+' scan / '+v.lab+' lab';
   panel.querySelector("#sustainedDetail").innerHTML='<p>Change in waiting jobs from week '+review+' to '+through+'<br>Protected · '+change(s.before)+'<br>Adaptive · '+change(s.after)+
     '<br>Original coverage gained · '+(s.gained.join(", ")||"none")+'<br>Lost · '+(s.lost.join(", ")||"none")+'</p>'+
     '<p>Across the 31 alternative schedules for this path, own bookings delivered incoming pairs earlier in '+comparisons.earlier+' comparisons and later in '+comparisons.later+'. Both unfinished · '+comparisons.neither+'. Repeated comparisons count the same cases more than once.</p>'+
     '<details><summary>Inspect weekly commitments</summary><p>Each pair lists scan slots first. Forecasts use the observed queue and scheduled background demand. Negative weeks precede the first scan visit.</p>'+
     s.adaptive.bookings.map((b,i)=>'<p>Week '+b.week+' · '+(b.bookedAt===null?'locked':'booked in '+b.bookedAt+' for projected demand '+b.scanNeed+' / '+b.labNeed)+
       '<br>Reserved '+b.scan+' / '+b.lab+' · '+b.cost+' credits including '+b.charge+' fee<br>Waiting after service · '+change(s.adaptive.ledger[i])+'</p>').join("")+'</details>';
 }
 select.onchange=draw;
 draw();
}

function showMatchedSpending(panel,{own,rotations,weekly},names){
 const mean=k=>(rotations.reduce((n,r)=>n+r[k],0)/rotations.length).toFixed(1);
 const metrics=[["covered","Original targets met"],["completed","Incoming pairs"],["waiting","Weeks waiting"]];
 panel.insertAdjacentHTML("afterend",'<section id="matchedSpending"><h4>Same spending, different queues</h4>'+
   '<p>Each rotation moves all 32 booking schedules to different demand paths. Every week keeps the same total slots and fees across paths. Individual paths can spend different amounts. Each rotation costs '+own.cost+' credits in total.</p>'+
   '<table><thead><tr><th>Outcome</th><th>Own</th><th>Rotated mean</th></tr></thead><tbody>'+
   metrics.map(([k,label])=>'<tr><td>'+label+'</td><td>'+own[k]+'</td><td>'+mean(k)+'</td></tr>').join("")+'</tbody></table>'+
   '<p>Weeks waiting counts incoming cases still awaiting a pair at each week end. The 31 rotations reuse the same demand paths and are not independent trials.</p>'+
   '<label>Schedule shift<select id="bookingShift">'+rotations.map(r=>'<option>'+r.shift+'</option>').join("")+'</select></label>'+
   '<div id="shiftDetail"></div><details><summary>Weekly totals across paths</summary>'+
   weekly.map(w=>'<p>Week '+w.week+' · '+w.scan+' scan / '+w.lab+' lab · '+w.cost+' credits including '+w.charge+' in fees</p>').join("")+'</details></section>');
 const host=panel.nextElementSibling,select=host.querySelector("#bookingShift");
 function draw(){
   const r=rotations[select.selectedIndex];
   const counts=k=>names.flatMap((n,i)=>r[k][i]?[n+' × '+r[k][i]]:[]).join(", ")||"none";
   host.querySelector("#shiftDetail").innerHTML='<p>Rotated schedule · '+r.completed+' incoming pairs · '+r.waiting+' weeks waiting.</p>'+
     '<p>Own schedule relative to this shift · '+r.earlier+' earlier pairs · '+r.later+' later · '+r.neither+' unfinished under both.<br>Original coverage gained · '+counts("gained")+'<br>Lost · '+counts("lost")+'</p>';
 }
 select.onchange=draw;
 draw();
}

function showCaseWaits(anchor,{distribution:d,rotations},rows){
 const count=a=>a.reduce((n,v)=>n+v,0);
 const cases=d.cases;
 const total=count(d.exact)+count(d.minimum);
 const table=kind=>{
   const own=d.own[kind],other=d.rotated[kind].map(n=>n/rotations.length);
   const max=Math.max(1,...own,...other);
   const cell=(v,digits,color)=>'<td>'+v.toFixed(digits)+'<div style="height:4px;border-radius:2px;background:'+color+';width:'+(100*v/max)+'%"></div></td>';
   return '<table><thead><tr><th>Weeks</th><th>Own</th><th>Rotated mean</th></tr></thead><tbody>'+
     own.map((v,i)=>v||other[i]?'<tr><td>'+i+'</td>'+cell(v,0,'#149487')+cell(other[i],1,'#bd8056')+'</tr>':'').join("")+'</tbody></table>';
 };
 anchor.insertAdjacentHTML("afterend",'<section id="caseWaits"><h4>Who waited longer?</h4>'+
   '<p>Own bookings finished later in '+total+' comparisons across '+cases.length+' distinct incoming cases. Each case belongs to one demand path and can appear in several shifts.</p>'+
   '<p>Measured delays · '+count(d.exact)+' · minimum delays with a pending pair · '+count(d.minimum)+'.</p>'+
   (cases.length?'<label>Demand path and incoming case<select id="waitCase">'+cases.map((c,i)=>'<option value="'+i+'">Path '+c.path+' · case '+c.caseNumber+'</option>').join("")+'</select></label>'+
    '<label>Earlier schedule<select id="waitDonor"></select></label><div id="waitDetail"></div>':'')+
   '<details><summary>Waiting time distribution</summary><p>Completed pairs by weeks from entry to release. Same-week completion takes zero weeks.</p>'+table("completed")+
   '<p>Still waiting at week '+d.through+' by number of week ends pending. These counts give minimum waits.</p>'+table("pending")+'</details></section>');
 if(!cases.length)return;
 const host=anchor.nextElementSibling,choice=host.querySelector("#waitCase"),donor=host.querySelector("#waitDonor");
 const date=w=>w===null||w>d.through?"pending":w;
 function draw(){
   const c=cases[choice.selectedIndex],alt=c.comparisons[donor.selectedIndex];
   const own=rows[c.path-1].response.adaptive.bookings,other=rows[alt.donor-1].response.adaptive.bookings;
   const line=(name,t)=>'<tr><td>'+name+'</td><td>'+date(t.scan)+'</td><td>'+date(t.lab)+'</td><td>'+date(t.pair)+'</td></tr>';
   const slot=b=>b.scan+' / '+b.lab;
   host.querySelector("#waitDetail").innerHTML='<p>Entered week '+c.own.week+' · '+(alt.lowerBound?'at least ':'')+alt.weeks+' extra week'+(alt.weeks===1?'':'s')+' · last or pending service · '+c.limiting+'.</p>'+
     '<table><thead><tr><th>Plan</th><th>Scan</th><th>Lab</th><th>Pair</th></tr></thead><tbody>'+line("Own",c.own)+line("Rotated",alt)+'</tbody></table>'+
     '<details><summary>Different bookings through release</summary><p>Scan / laboratory slots. Earlier differences can change the waiting queue.</p>'+
     own.map((b,j)=>b.week<=(c.own.pair??d.through)&&(b.scan!==other[j].scan||b.lab!==other[j].lab)?
       '<p>Week '+b.week+' · own '+slot(b)+' · rotated '+slot(other[j])+'</p>':'').join("")+'</details>';
 }
 function choose(){
   donor.innerHTML=cases[choice.selectedIndex].comparisons.map(c=>'<option>Shift '+c.shift+' · path '+c.donor+'</option>').join("");
   draw();
 }
 choice.onchange=choose;
 donor.onchange=draw;
 choose();
}

function showReserveTrials(anchor,trials,names){
 anchor.insertAdjacentHTML("afterend",'<section id="reserveTest"><h4>Plan for unexpected laboratory work</h4>'+
   '<p>Before arrivals are known, add one laboratory slot when scheduled submissions plus three exceed the usual booking. Keep all scan slots. Check notice, fees, the weekly limit and time for release. Each demand pattern uses 32 paths. Alternating demand switches between zero to one and three to five arrivals every six weeks.</p>'+
   '<label>Incoming cases per week<select id="reserveDemand"><option value="0">Zero to three</option><option value="1">Zero to five</option><option value="2">Alternating</option><option value="3">Variable surges</option><option value="4">Aligned calendar test</option></select></label>'+
   '<div id="reserveOutcome"></div><div id="recentDemand"></div><div id="calendarReserve"></div><label>Test path<select id="reservePath">'+trials[0].tests.map((_,i)=>'<option value="'+i+'">'+(i+1)+'</option>').join("")+
   '</select></label><div id="reserveDetail"></div></section>');
 const host=anchor.nextElementSibling,load=host.querySelector("#reserveDemand"),choice=host.querySelector("#reservePath");
 function draw(){
   const {tests}=trials[load.selectedIndex];
   const sum=f=>tests.reduce((n,t)=>n+f(t),0);
   const completed=k=>sum(t=>t[k].incoming.filter(x=>x.pair!==null).length);
   const changed=k=>sum(t=>t.delta[k].length);
   host.querySelector("#reserveOutcome").innerHTML='<p>Standard adaptive → with reserve<br>Pairs observed · '+completed("standard")+' → '+completed("reserved")+' of '+sum(t=>t.arrivals.reduce((n,v)=>n+v,0))+
     '<br>Total credits · '+sum(t=>t.standard.total)+' → '+sum(t=>t.reserved.total)+'</p>'+
     '<p>Incoming laboratory reports earlier · '+changed("earlierLab")+'<br>Incoming pairs earlier · '+changed("earlier")+' · later · '+changed("later")+
     '<br>Weeks of waiting avoided through observation end · '+sum(t=>t.delta.saved)+'<br>Original review targets gained · '+changed("gained")+' · lost · '+changed("lost")+'</p>';
   const diff=k=>sum(t=>t.versusFixed[k].length);
   const row=(title,f)=>'<tr><td>'+title+'</td><td>'+sum(t=>f(t.reserved,t.delta,t))+'</td><td>'+sum(t=>f(t.rolling,t.rollingDelta,t))+'</td></tr>';
   host.querySelector("#recentDemand").innerHTML='<h4>Use recent arrivals?</h4>'+
     '<p>Fixed allows for three incoming cases. Rolling uses the second-highest count from the last four observed weeks, capped at three. It starts with three. Buffered uses the rolling estimate with a minimum of two. Each rule can buy one extra laboratory slot per week.</p>'+
     '<table><thead><tr><th>Compared with standard</th><th>Fixed</th><th>Rolling</th></tr></thead><tbody>'+
     row("Extra credits",(v,d,t)=>v.total-t.standard.total)+row("Earlier pairs",(v,d)=>d.earlier.length)+
     row("Weeks saved",(v,d)=>d.saved)+'</tbody></table>'+
     '<p>Rolling compared with fixed · '+diff("later")+' incoming pairs later or still pending across '+sum(t=>Number(t.versusFixed.later.length>0))+' paths. '+
     diff("earlier")+' pairs earlier. Original cases with later laboratory releases · '+diff("delayedOriginal")+'. Review targets lost · '+diff("lost")+'.</p>';
   const variable=trials[load.selectedIndex].variable;
   const t=tests[choice.selectedIndex],d=t.delta;
   const loss=(group,k)=>group.reduce((n,r)=>n+r[k].later.length,0);
   const starts=variable?Array.from({length:9},(_,i)=>{
     const group=tests.filter(r=>r.phases[1].start===i+1);
     return '<tr><td>'+(i+1)+' / '+group.length+'</td><td>'+loss(group,"versusFixed")+'</td><td>'+loss(group,"bufferedVersusFixed")+'</td></tr>';
   }).join(""):"";
   host.querySelector("#recentDemand").insertAdjacentHTML("beforeend",'<div id="bufferSummary"><h4>Keep an allowance of two</h4>'+
     '<p>Buffered · '+sum(r=>r.buffered.total-r.standard.total)+' extra credits · '+sum(r=>r.bufferedDelta.earlier.length)+' earlier pairs · '+sum(r=>r.bufferedDelta.saved)+' weeks saved compared with standard.</p>'+
     '<p>Compared with fixed · '+loss(tests,"bufferedVersusFixed")+' incoming pairs later or still pending across '+tests.filter(r=>r.bufferedVersusFixed.later.length).length+
     ' paths. Original cases with later laboratory releases · '+sum(r=>r.bufferedVersusFixed.delayedOriginal.length)+'. Review targets lost · '+sum(r=>r.bufferedVersusFixed.lost.length)+'.</p>'+
     (variable?'<p>The first quiet period lasts one to nine weeks. Subsequent busy and quiet periods last two to nine weeks. The table groups later pairs relative to fixed by first busy week. Group sizes differ.</p>'+
       '<table><thead><tr><th>Week / paths</th><th>Rolling</th><th>Buffered</th></tr></thead><tbody>'+starts+'</tbody></table>':'')+'</div>');
   const common=trials[load.selectedIndex].common;
   const labels={standard:"Standard",reserved:"Fixed",rolling:"Rolling",buffered:"Buffered",targeted:"Calendar"};
   host.querySelector("#calendarReserve").innerHTML='<h4>Use scheduled submissions</h4>'+
     '<p>Calendar uses an allowance of three when the target week and previous week have at least three scheduled submissions combined. Otherwise it uses rolling.</p>'+
     '<p>Full run · '+sum(r=>r.targeted.total-r.standard.total)+' extra credits · '+sum(r=>r.targetedDelta.earlier.length)+' earlier pairs · '+sum(r=>r.targetedDelta.saved)+' weeks saved compared with standard.</p>'+
     '<p>Compared with fixed · '+loss(tests,"targetedVersusFixed")+' incoming pairs later or still pending. Original cases with later laboratory releases · '+sum(r=>r.targetedVersusFixed.delayedOriginal.length)+'. Review targets lost · '+sum(r=>r.targetedVersusFixed.lost.length)+'.</p>'+
     (common?'<h4>Through week '+common.cutoff+' · '+common.rows[0].incoming+' arrivals</h4>'+
       '<p>Keep cohort size and visit step unchanged to compare spacing. The same arrival paths repeat. Credits include setup. Wait counts weeks without both results, including pending pairs. Later counts pairs behind fixed at this cutoff.</p>'+
       '<table><thead><tr><th>Rule</th><th>Credits</th><th>Paired</th><th>Wait</th><th>Later</th></tr></thead><tbody>'+
       common.rows.map(r=>'<tr><td>'+labels[r.key]+'</td><td>'+r.credits+'</td><td>'+r.completed+'</td><td>'+r.waiting+'</td><td>'+r.later+'</td></tr>').join("")+'</tbody></table>':'');
   const reviews=trials[load.selectedIndex].reviews;
   if(reviews){
     const date=w=>w===null?"pending":w;
     host.querySelector("#calendarReserve").insertAdjacentHTML("beforeend",
       '<div id="reserveReviews"><h4>Which reports missed review?</h4>'+
       '<p>Full run · Calendar compared with fixed across 32 paths. Open a case for changed reports. Sample dates use pregnancy weeks. Releases and deadlines use hospital weeks. Pending means unseen at the end of the run.</p>'+
       reviews.map(r=>'<details><summary>'+r.name+' · '+r.changes.length+' changed reports · '+r.changes.filter(c=>c.change<0).length+' usable readings lost · '+r.changes.filter(c=>c.change>0).length+' gained</summary>'+
         '<p>Review deadline · '+r.deadline+'</p>'+r.changes.map(c=>'<p>Path '+c.path+' · sample week '+c.week+' · fixed '+date(c.before)+' → calendar '+date(c.after)+' · '+
           (!c.usable?'no usable reading':c.change<0?'missed review':c.change>0?'reached review':'review availability unchanged')+'</p>').join("")+'</details>').join("")+'</div>');
   }
   const extra=t.reserved.bookings.filter(b=>b.add);
   const list=a=>a.join(", ")||"none";
   const wave=variable?'<p>Busy weeks · '+list(t.phases.filter(p=>p.busy).map(p=>p.start+'–'+Math.min(p.start+p.duration-1,t.arrivals.length-1)))+'</p>'+
     '<div id="arrivalBars" role="img" aria-label="Incoming cases per week from week zero. '+t.arrivals.join(", ")+'" style="display:flex;align-items:end;gap:2px;height:72px;border-bottom:1px solid currentColor">'+
     t.arrivals.map((n,i)=>'<span title="Week '+i+' · '+n+' cases" style="flex:1;height:'+(n*14)+'px;background:'+(n>=3?'#bd8056':'#149487')+'"></span>').join("")+'</div>'+
     '<p>Incoming cases by week · 0 through '+(t.arrivals.length-1)+' · peak '+Math.max(...t.arrivals)+'</p>':'';
   host.querySelector("#reserveDetail").innerHTML=wave+'<p>Additional slots · '+extra.length+' · change in credits · '+(t.reserved.total-t.standard.total)+
     '<br>Earlier original laboratory reports · '+list(d.advancedOriginal)+'<br>Original reports delayed · '+list(d.delayedOriginal)+
     '<br>Earlier incoming pairs by case number · '+list(d.earlier.map(i=>i+1))+'</p>'+
     '<p>Rolling compared with fixed · '+(t.rolling.total-t.reserved.total)+' credits difference<br>Later incoming pairs · '+list(t.versusFixed.later.map(i=>i+1))+
     '<br>Original laboratory releases delayed · '+list(t.versusFixed.delayedOriginal)+'</p>'+
     '<p>Buffered compared with fixed · '+(t.buffered.total-t.reserved.total)+' credits difference<br>Later incoming pairs · '+list(t.bufferedVersusFixed.later.map(i=>i+1))+
     '<br>Original laboratory releases delayed · '+list(t.bufferedVersusFixed.delayedOriginal)+'</p>'+
     '<p>Calendar compared with fixed · '+(t.targeted.total-t.reserved.total)+' credits difference<br>Later incoming pairs · '+list(t.targetedVersusFixed.later.map(i=>i+1))+
     '<br>Original laboratory releases delayed · '+list(t.targetedVersusFixed.delayedOriginal)+'</p>'+
     '<details><summary>Inspect reserve decisions</summary><p>Actual arrivals are shown for comparison after the decision.</p>'+
     t.reserved.bookings.map((b,i)=>'<p>Week '+b.week+' · '+(b.bookedAt===null?'locked':'booked in '+b.bookedAt)+' · scheduled submissions '+b.scheduled+
       '<br>Laboratory slots '+t.standard.bookings[i].lab+' → '+b.lab+' · '+b.cost+' credits including '+b.charge+' fee'+
       '<br>Rolling allowance '+t.rolling.bookings[i].allowance+' · actual arrivals '+(t.arrivals[b.week]??0)+
       '<br>Rolling slots '+t.rolling.bookings[i].lab+' · '+t.rolling.bookings[i].cost+' credits<br>Buffered allowance '+t.buffered.bookings[i].allowance+' · slots '+t.buffered.bookings[i].lab+' · '+t.buffered.bookings[i].cost+' credits'+
       '<br>Scheduled over two weeks · '+t.targeted.bookings[i].density+' · calendar allowance '+t.targeted.bookings[i].allowance+' · slots '+t.targeted.bookings[i].lab+' · '+t.targeted.bookings[i].cost+' credits</p>').join("")+'</details>';
 }
 load.onchange=choice.onchange=draw;
 draw();
}
