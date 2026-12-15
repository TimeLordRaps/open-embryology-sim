"use strict";

// A separate reporting service for the invented maternal encounters.
// Hospital weeks can be negative because intake precedes the first follow-up.
function sharedBlood(people,step,settings,reader){
 const fixtures=typeof module==="undefined"?{cases,readMaternal}:{...require("./trajectory"),...require("./maternal")};
 const read=reader??fixtures.readMaternal;
 const {capacity,hold}=settings??{};
 if(!Number.isInteger(capacity)||capacity<0||capacity>16||!Number.isInteger(hold)||hold<0||hold>6||
    !Array.isArray(people)||!people.length||people.length>16||![4,5,6].includes(step))
   throw RangeError("Expected 0 to 16 weekly blood reporting slots and 0 to 6 weeks of delay");
 const jobs=[];
 const calendars=people.map((p,i)=>{
   const template=fixtures.cases.find(c=>c.name===p.profile);
   if(!template||!Number.isInteger(p.start)||p.start<0||p.start>20||!Number.isInteger(p.first)||
      p.first!==p.anchor.week+step||p.anchor.week<14||p.first+2*step>40||p.review!==p.start+step)
     throw RangeError("Invalid maternal encounter calendar");
   const target=p.first+2*step;
   for(const [week] of template.visits){
     if(week>=p.anchor.week&&week<target)
       jobs.push({i,week,submitted:p.start+week-p.first});
   }
   return {name:p.name,profile:p.profile,review:p.first+step,target};
 });
 jobs.sort((a,b)=>a.submitted-b.submitted||a.i-b.i);
 const last=Math.max(...people.map(p=>p.review+step-1));
 function run(slots){
   const work=jobs.map(job=>({...job,processed:null,release:null}));
   const ledger=[];
   let cursor=0;
   for(let week=-step;week<=last;week++){
     const opening=work.filter(j=>j.submitted<week&&j.processed===null).length;
     const added=work.filter(j=>j.submitted===week).length;
     const completed=Math.min(slots,opening+added);
     for(let j=0;j<completed;j++){
       const job=work[cursor++];
       job.processed=week;
       job.release=job.week+week-job.submitted+hold;
     }
     ledger.push({week,opening,added,completed,waiting:opening+added-completed});
   }
   const eligible=work.filter(j=>j.week<=calendars[j.i].review);
   const released=eligible.filter(j=>j.release!==null&&j.release<=calendars[j.i].review);
   const count={slots,due:eligible.length,released:released.length,casesWithRelease:new Set(released.map(j=>j.i)).size};
   return {work,ledger,count};
 }
 const {work,ledger}=run(capacity);
 const curve=Array.from({length:17},(_,slots)=>run(slots).count);
 const histories=calendars.map(({name,profile,review,target},i)=>{
   const samples=work.filter(j=>j.i===i);
   const snapshots=Array.from({length:step},(_,k)=>{
     const week=review+k;
     const rows=samples.filter(j=>j.week<=week).map(j=>{
       const available=j.release!==null&&j.release<=week;
       const observed=available?read(profile,j.week)??null:null;
       if(observed!==null&&(!Number.isFinite(observed)||observed<0))throw RangeError("Invalid fictional concentration");
       const status=!available?"Pending":observed===null?"No recorded value":"Available";
       return {sample:j.week,release:available?j.release:null,status,observed};
     });
     return {week,rows};
   });
   return {name,profile,snapshots};
 });
 return {measurement:"Maternal hemoglobin",unit:"grams per litre",source:"maternal.js / readMaternal",
   settings:{capacity,hold},histories,work,ledger,curve,
   minimumForAll:curve.find(c=>c.due>0&&c.due===c.released)?.slots??null,
   scope:"Fictional maternal encounters from each anchor until the week before its target. Laboratory work uses a separate queue in hospital weeks, with roster order breaking ties. Release is in gestational weeks after the hold. Counts compare releases with each case's original review. A released report can lack a recorded value. No effect on ultrasound forecasts."};
}
if(typeof module!=="undefined")module.exports={sharedBlood};

function bloodSummary(b){
 const row=b.curve[b.settings.capacity];
 const minimum=b.minimumForAll===null?"No tested capacity released every due report by its original review.":
   "Fewest weekly slots for every due release by original review · "+b.minimumForAll+".";
 return '<section id="bloodCapacity"><h4>Maternal blood reports</h4><p>'+row.released+' of '+row.due+
   ' reports collected through each case’s original review were released by then, across '+row.casesWithRelease+
   ' cases. '+minimum+'</p><details><summary>Compare laboratory capacity</summary>'+
   '<p>Weekly slots · reports released on time · cases with a release</p>'+
   b.curve.map(c=>'<p>'+c.slots+' · '+c.released+' of '+c.due+' · '+c.casesWithRelease+'</p>').join("")+'</details></section>';
}
function bloodAtReview(b,i,week){
 const h=b.histories[i],snapshot=h.snapshots.find(s=>s.week===week);
 return '<h4>Maternal hemoglobin · week '+week+'</h4><p>Fictional '+h.profile+
   ' encounter values in grams per litre. These reports use a separate laboratory queue and do not update fetal growth forecasts.</p>'+
   (snapshot.rows.map(r=>'<p>Sample week '+r.sample+' · '+(r.release===null?"Pending":
     'released week '+r.release+' · '+(r.observed??r.status))+'</p>').join("")||'<p>No sample in this review window.</p>');
}
