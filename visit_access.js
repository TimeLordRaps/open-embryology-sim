"use strict";
// Permute paths before assigning visits. No outcomes or model scores enter the roster.
function visitSchedule(seed,counts,weeks,calendar=weeks.slice(1).map(()=>counts)){
 const allocate=typeof module==="undefined"?scanAllocation:require("./joint_models").scanAllocation;
 if(counts.length!==4||!counts.every(n=>Number.isInteger(n)&&n>=0&&n<=500)||
    weeks.length<3||!weeks.every((w,i)=>Number.isInteger(w)&&(!i||w>weeks[i-1])))
   throw RangeError("Invalid repeated visit schedule");
 if(!Array.isArray(calendar)||calendar.length!==weeks.length-1||
    Array.from(calendar).some(row=>!Array.isArray(row)||row.length!==4||
      Array.from(row).some((n,i)=>!Number.isInteger(n)||n<0||n>counts[i])))
   throw RangeError("Invalid weekly scan capacity");
 const cursor=[0,0,0,0];
 const starts=calendar.map(row=>row.map((n,i)=>{
   const start=cursor[i];
   cursor[i]=(start+n)%500;
   return start;
 }));
 const order=allocate(Array(2000).fill(0),2000,seed).lottery;
 const ranks=Array(4).fill(0),masks=[];
 for(const id of order){
   const site=(id-1)%4,rank=ranks[site]++;
   masks[id-1]={repeat:calendar.map(row=>rank<row[site]),
     rotate:calendar.map((row,j)=>(rank-starts[j][site]+500)%500<row[site])};
 }
 return masks;
}
function visitTrace(inputs,sample,mask){
 const update=typeof module==="undefined"?jointUpdate:require("./joint_update").jointUpdate;
 const {anchor,step,persistence,spread,headAbdomen,headFemur,residual,noise}=inputs;
 if(mask.length!==sample.visits.length-1||!mask.every(x=>typeof x==="boolean"))throw RangeError("Invalid visit mask");
 const scans=[anchor,...sample.visits.map((visit,j)=>({week:visit.week,sizes:mask[j]?visit.sizes:null}))];
 const {trace}=update({scans,step,persistence,spread,headAbdomen,headFemur,residual,noise,now:scans.at(-1).week},null,true);
 return trace;
}
function* visitStudy(inputs,samples,counts,calendar=null){
 if(samples.length!==2000)throw RangeError("Expected 2000 paths");
 const weeks=samples[0].visits.map(v=>v.week);
 calendar??=weeks.slice(1).map(()=>[...counts]);
 const masks=visitSchedule(inputs.seed,counts,weeks,calendar);
 const reference=visitSchedule(inputs.seed,counts,weeks);
 const policies={};
 for(const key of ["repeat","rotate"]){
   const rows=weeks.map(week=>({week,seen:0,metrics:[0,1,2].map(()=>({error:0,width:0,inside:0}))}));
   const sites=counts.map(()=>({reached:0,referenceReached:0,changed:0,
     metrics:[0,1,2].map(()=>({error:0,referenceError:0,width:0,referenceWidth:0,closer:0,farther:0,reduction:0,increase:0}))}));
   let reached=0;
   for(const [i,s] of samples.entries()){
     if(i%200===0)yield i+(key==="repeat"?0:2000);
     const mask=masks[i][key];
     if(mask.some(Boolean))reached++;
     const trace=visitTrace(inputs,s,mask);
     const site=sites[i%4],original=reference[i][key];
     const changed=mask.some((v,j)=>v!==original[j]);
     site.changed+=Number(changed);
     site.reached+=Number(mask.some(Boolean));
     site.referenceReached+=Number(original.some(Boolean));
     const baseline=changed?visitTrace(inputs,s,original):trace;
     trace.at(-1).forecast.forEach((f,m)=>{
       const ref=baseline.at(-1).forecast[m],truth=s.truth.at(-1)[m],a=site.metrics[m];
       const error=Math.abs(f.mean-truth),before=Math.abs(ref.mean-truth);
       a.error+=error/500;
       a.referenceError+=before/500;
       a.width+=(f.high-f.low)/500;
       a.referenceWidth+=(ref.high-ref.low)/500;
       a.closer+=Number(error<before);
       a.farther+=Number(error>before);
       a.reduction+=Math.max(0,before-error);
       a.increase+=Math.max(0,error-before);
     });
     trace.forEach(({week,observed,forecast},j)=>{
       const row=rows[j];
       if(week!==row.week)throw Error("Visit calendar mismatch");
       row.seen+=Number(observed);
       forecast.forEach(({mean,low,high},m)=>{
         const truth=s.truth[j][m],a=row.metrics[m];
         a.error+=Math.abs(mean-truth)/2000;
         a.width+=(high-low)/2000;
         a.inside+=Number(low<=truth&&truth<=high);
       });
     });
   }
   policies[key]={reached,rows,sites};
 }
 return {units:"Weeks, sizes in millimetres. Mean absolute error, mean 80% interval width, count inside out of 2000. Final visit withheld. Site scores average 500 paths. Reduction and increase sum absolute error changes in millimetres against the unchanged calendar.",
   counts,calendar,weeks,policies,masks,reference};
}
if(typeof module!=="undefined")module.exports={visitSchedule,visitTrace,visitStudy};

function visitChart({traces,truth},m){
 const series=[traces.repeat,traces.rotate].map(rows=>rows.map(({week,forecast},j)=>{
   const {low,mean,high}=forecast[m],actual=truth[j][m];
   return {week,low:low-actual,mean:mean-actual,high:high-actual};
 }));
 const extent=Math.max(1,Math.ceil(Math.max(...series.flat().map(r=>Math.max(-r.low,r.high)))));
 const y=value=>110-90*value/extent;
 const x=week=>70+300*(week-series[0][0].week)/(series[0].at(-1).week-series[0][0].week);
 return '<p>Forecast minus simulated size in millimetres. Bars show the 80% interval. Dots show the mean. Zero marks the simulated size.</p>'+
   '<svg viewBox="0 0 420 248" role="img" aria-label="Individual forecast deviations by week" font-size="16" fill="#d9e8e6">'+
   [extent,0,-extent].map(v=>'<text x="45" text-anchor="end" y="'+(y(v)+5)+'">'+v+'</text>'+
     '<path d="M50 '+y(v)+'H398" stroke="'+(v?'#416568':'#c3dcdf')+'"/>').join("")+
   series[0].map(r=>'<text x="'+x(r.week)+'" y="231" text-anchor="middle">'+r.week+'</text>').join("")+
   series.map((rows,k)=>rows.map(r=>{
     const cx=x(r.week)+(k?7:-7),color=k?"#ffc289":"#9debc8";
     return '<path stroke="'+color+'" stroke-width="3" d="M'+cx+' '+y(r.low)+'V'+y(r.high)+'"/>'+
       '<circle cx="'+cx+'" cy="'+y(r.mean)+'" r="5" fill="'+color+'"/>';
   }).join("")).join("")+'</svg><p>Week · <span style="color:#9debc8">Repeat left</span> · <span style="color:#ffc289">Rotate right</span></p>';
}
function visitControls(){
 return '<h3>Access across pregnancy</h3>'+
   '<p>Reduce available slots by hospital and week to simulate disruptions. Each cell starts at the on-time capacity for that hospital. Unused slots expire. Repeat one seeded lottery roster or rotate through the same order. The final visit is held out. Forecasts use the fixed persistence setting and only earlier available scans.</p>'+
   '<label>Capacity from <select id="visitRoads"><option value="adaptiveTraffic">Adaptive routes</option><option value="traffic">Fixed routes</option></select></label>'+
   '<div id="visitCalendar"></div><button id="visitReset">Restore all slots</button> '+
   '<button id="visitRun">Compare repeated visits</button><div id="visitOutput" aria-live="polite"></div>'+
   '<div id="visitDetail" hidden><label class="control">Fictional path <output id="visitNumber"></output><input type="range" id="visitPath" min="1" max="2000" value="1"></label>'+
   '<label>Measurement <select id="visitMetric"><option>Head circumference</option><option>Abdominal circumference</option><option>Femur length</option></select></label><div id="visitRows"></div>'+recoveryControls()+'</div>';
}
let visitRevision=0;
function clearVisits(){
 clearRecovery();
 visitRevision++;
 el("visitRun").disabled=el("visitDetail").hidden=true;
 el("visitRun").onclick=el("visitRoads").onchange=el("visitPath").oninput=el("visitMetric").onchange=null;
 el("visitReset").disabled=true;
 el("visitReset").onclick=null;
 el("visitCalendar").replaceChildren();
 el("visitOutput").replaceChildren();
 el("visitRows").replaceChildren();
}
function bindVisits(study,inputs,samples,table){
 clearVisits();
 study.visits=null;
 const routes=el("visitRoads"),run=el("visitRun"),out=el("visitOutput");
 const mode=routes.value,replay=study[mode];
 if(!replay){out.textContent="No feasible plan for repeated visits.";return;}
 routes.onchange=()=>bindVisits(study,inputs,samples,table);
 const weeks=samples[0].visits.slice(0,-1).map(v=>v.week);
 const grid=el("visitCalendar"),reset=el("visitReset");
 grid.innerHTML=table(["Week","Site 1","Site 2","Site 3","Site 4"],weeks.map(w=>[w,...replay.counts.map((n,i)=>
   '<input type="number" style="width:100%;min-width:0;padding:5px 1px" required min="0" max="'+n+'" step="1" value="'+n+'" aria-label="Week '+w+' site '+(i+1)+' slots">')]));
 grid.querySelector("table").style.tableLayout="fixed";
 const cells=Array.from(grid.querySelectorAll("input"));
 function resetResults(){
   clearRecovery();
   visitRevision++;
   study.visits=null;
   el("visitDetail").hidden=true;
   el("visitRows").replaceChildren();
   el("visitPath").oninput=el("visitMetric").onchange=null;
   run.disabled=cells.some(cell=>!cell.validity.valid);
   reset.disabled=cells.every(cell=>cell.value===cell.defaultValue);
   const total=cells.reduce((n,c)=>n+c.valueAsNumber,0);
   out.textContent=run.disabled?"Use whole slots from zero to each site's limit of "+replay.counts.join(", ")+" respectively.":
     total+" available scans over "+weeks.length+" visits. Editing a cell clears the comparison.";
 }
 cells.forEach(cell=>cell.oninput=resetResults);
 reset.onclick=()=>{cells.forEach(cell=>cell.value=cell.defaultValue);resetResults();};
 resetResults();
 run.onclick=async()=>{
   const revision=visitRevision;
   run.disabled=true;
   const calendar=weeks.map((_,j)=>cells.slice(j*4,j*4+4).map(c=>c.valueAsNumber));
   const g=visitStudy(inputs,samples,replay.counts,calendar);
   let r=g.next();
   while(!r.done){
     out.textContent="Replaying "+r.value+" of 4,000 path histories";
     await new Promise(resolve=>setTimeout(resolve,0));
     if(revision!==visitRevision)return;
     r=g.next();
   }
   const report=study.visits={...r.value,mode};
   const {repeat,rotate}=report.policies;
   out.textContent="Paths with at least one follow-up out of 2,000 · repeat "+repeat.reached+" · rotate "+rotate.reached+".";
   const path=el("visitPath"),metric=el("visitMetric");
   function draw(){
     const id=path.valueAsNumber,i=id-1,m=metric.selectedIndex;
     const fmt=x=>x.toFixed(2);
     el("visitNumber").value=id+" · site "+(i%4+1);
     const traces=Object.fromEntries(["repeat","rotate"].map(key=>[key,visitTrace(inputs,samples[i],report.masks[i][key])]));
     const original=Object.fromEntries(["repeat","rotate"].map(key=>[key,visitTrace(inputs,samples[i],report.reference[i][key])]));
     report.example={id,traces,original,truth:samples[i].truth};
     const cell=row=>{
       const f=row.forecast[m];
       return fmt(f.mean)+"<br><small>"+fmt(f.low)+"–"+fmt(f.high)+"<br>"+(row.observed?"Scan":"No scan")+"</small>";
     };
     el("visitRows").innerHTML='<p>Week '+report.weeks.at(-1)+' · all paths. Mean absolute error and mean interval width in millimetres. Inside counts simulated sizes in the nominal 80% interval.</p>'+
       table(["Roster","Error","Width","Inside"],[repeat,rotate].map((p,k)=>{
         const a=p.rows.at(-1).metrics[m];
         return [k?"Rotate":"Repeat",fmt(a.error),fmt(a.width),a.inside];
       }))+
       '<p>Site '+(i%4+1)+' · final forecast for 500 paths. Each pair shows full availability → edited calendar. Reach counts paths scanned at least once.</p>'+
       table(["Roster","Reach","Error","Width"],[repeat,rotate].map((p,k)=>{
         const site=p.sites[i%4],a=site.metrics[m];
         return [k?"Rotate":"Repeat",site.referenceReached+" → "+site.reached,
           fmt(a.referenceError)+" → "+fmt(a.error),fmt(a.referenceWidth)+" → "+fmt(a.width)];
       }))+
       '<p>Paths with changed scan histories at this site. Closer and farther show the count and average change in absolute error in millimetres within each group. Ties count only under changed.</p>'+
       table(["Roster","Changed","Closer","Farther"],[repeat,rotate].map((p,k)=>{
         const site=p.sites[i%4],a=site.metrics[m];
         const group=(n,total)=>n?n+"<br>"+fmt(total/n):"0";
         return [k?"Rotate":"Repeat",site.changed,group(a.closer,a.reduction),group(a.farther,a.increase)];
       }))+
       '<p>Path '+id+' · final interval width in millimetres, full availability → edited calendar</p>'+
       table(["Roster","Full","Edited"],["repeat","rotate"].map(key=>{
         const width=t=>{const f=t[key].at(-1).forecast[m];return fmt(f.high-f.low);};
         return [key,width(original),width(traces)];
       }))+
       visitChart(report.example,m)+
       '<p>Individual pre-scan forecasts and 80% intervals in millimetres. Scan status affects later weeks only. Truth is the hidden simulated size.</p>'+
       table(["Week","Repeat","Rotate","Truth"],report.weeks.map((w,j)=>[w,cell(traces.repeat[j]),cell(traces.rotate[j]),fmt(samples[i].truth[j][m])]));
   }
   el("visitDetail").hidden=false;
   const redrawRecovery=bindRecovery(report,inputs,table,samples,study);
   path.oninput=draw;
   metric.onchange=()=>{draw();redrawRecovery();};
   draw();
 };
}
