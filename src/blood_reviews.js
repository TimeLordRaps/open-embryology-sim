"use strict";
const reviewTools=typeof module==="undefined"?{requestTrials,readMaternal}:
 {...require("./demand"),...require("./maternal")};

// Compare every run at one network clock time. Earlier arrival shifts the
// position in the queue, never the time of the review.
function bloodReviews(replay,context,report,reader=reviewTools.readMaternal){
 const {choice,selected,networkHour}=replay;
 const job=selected.snapshot.services.find(s=>s.name==="Blood count");
 if(!job)throw Error("No assigned blood count.");
 const {site}=job;
 const trials=reviewTools.requestTrials(context.selected,context.lanes,context.extra,context.burstHour);
 if(trials.length!==report.rows.length)throw Error("Scenario count mismatch.");
 const rows=trials.map((trial,i)=>{
   const row=report.rows[i],queue=trial.requests[site];
   const index=queue.findIndex(q=>q.caseNumber===choice.number);
   if(row.label!==trial.label||index<0)throw Error("Scenario or encounter mismatch.");
   const eligible=queue[index].eligible;
   const planned=trial.starts[site][index];
   function outcome(run){
     const result=run.outcomes.find(s=>s.site===site);
     if(!result||result.starts.length+result.unfilled!==queue.length)throw Error("Inconsistent site queue.");
     return bloodOutcome(result,index,eligible,planned,replay,job,reader);
   }
   return {label:row.label,position:index+1,eligible,planned,existing:outcome(row.existing),resupplied:outcome(row.resupplied)};
 });
 return {site,networkHour,extra:context.extra,burstHour:context.burstHour,percent:report.percent,lag:report.lag,
   options:report.options,measurement:"Maternal hemoglobin",unit:"grams per litre",rows};
}

function bloodOutcome(result,index,eligible,planned,replay,job,reader){
 const {choice,selected,networkHour}=replay;
 const start=result.starts[index]??null;
 if(start!==null&&(!Number.isInteger(start)||start<planned))throw Error("Invalid blood count start.");
 const release=start===null?null:start+job.finish-job.start;
 const observed=release!==null&&networkHour>=release?reader(choice.name,selected.snapshot.week)??null:null;
 if(observed!==null&&(!Number.isFinite(observed)||observed<0))throw Error("Invalid fictional concentration.");
 const status=start===null?"Unfilled":networkHour<eligible?"Referral":networkHour<planned?"Queued":
   networkHour<start?"Delayed":networkHour<release?"Reporting":observed===null?"No recorded value":"Available";
 return {start,release,status,observed};
}

function bloodLimits(replay,reviews,comparison,storage,reader=reviewTools.readMaternal){
 const job=replay.selected.snapshot.services.find(s=>s.name==="Blood count");
 if(!job||job.site!==reviews.site||reviews.networkHour!==replay.networkHour)
   throw Error("Review clock or site mismatch.");
 const rows=reviews.rows.map(({label,position,eligible,planned},i)=>{
   function policy(key){
     const before=comparison[key].rows[i],after=storage.policies[key][i];
     if(before.label!==label||after.label!==label)throw Error("Scenario order mismatch.");
     const site=before.sites.find(s=>s.site===job.site);
     const limited=after.sites.find(s=>s.site===job.site);
     if(!site||!limited||site.starts.length+site.unfilled!==limited.starts.length+limited.missing||
        position<1||position>site.starts.length+site.unfilled)
       throw Error("Inconsistent constrained queue.");
     const result=s=>bloodOutcome(s,position-1,eligible,planned,replay,job,reader);
     return {expiration:result(site),storage:result(limited),refusedAtSite:limited.rejected};
   }
   return {label,position,fixed:policy("fixed"),adaptive:policy("adaptive")};
 });
 return {life:comparison.fixed.life,caps:storage.caps,site:job.site,networkHour:replay.networkHour,rows};
}
if(typeof module!=="undefined")module.exports={bloodReviews,bloodLimits};

// The transport experiment freezes all destinations except the selected one.
// Keep the receiving-aware plan as the baseline for every destination.
function bloodTransport(replay,reviews,{forecast,shock,service,revised,confirmed},reader=reviewTools.readMaternal){
 const job=replay.selected.snapshot.services.find(s=>s.name==="Blood count");
 if(!job||job.site!==reviews.site||reviews.networkHour!==replay.networkHour||
    reviews.rows.length!==forecast.rows.length)throw Error("Transport review mismatch.");
 const local=job.site===shock.site;
 const rows=reviews.rows.map(({label,position,eligible,planned},i)=>{
   const base=forecast.rows[i].sites.find(s=>s.site===job.site);
   if(!base||[forecast,shock,service,revised,confirmed].some(x=>x.rows[i]?.label!==label))
     throw Error("Transport scenario mismatch.");
   const count=base.starts.length+base.unfilled;
   if(!Number.isInteger(position)||position<1||position>count)throw Error("Invalid queue position.");
   const outcome=result=>bloodOutcome(result,position-1,eligible,planned,replay,job,reader);
   const scheduled=outcome(base);
   function evaluate(run){
     if(!local)return scheduled;
     const result=run.rows[i].actual;
     if(result.starts.length+result.missing!==count)throw Error("Transport queue size changed.");
     return outcome(result);
   }
   return {label,position,affectedPacks:shock.rows[i].affected,scheduled,delayed:evaluate(shock),
     reported:evaluate(service),updated:evaluate(revised),confirmed:evaluate(confirmed)};
 });
 return {site:job.site,networkHour:replay.networkHour,destination:shock.site,departure:shock.departure,
   delay:shock.delay,noticeLag:service.noticeLag,reportedDelay:service.reportedDelay,
   followUp:revised.followUp??null,receiptLag:confirmed.receiptLag,rows};
}
if(typeof module!=="undefined")module.exports.bloodTransport=bloodTransport;
