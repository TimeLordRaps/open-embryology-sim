"use strict";
let publishBloodTransport=()=>{};
let publishBloodReviews=()=>{},publishBloodLimits=()=>{};
function mountProjection(input,out,settings,supply){
 publishBloodReviews=()=>{};
 publishBloodLimits=()=>{};
 publishBloodTransport=()=>{};
 const variablePanel=read("variableResult");
 read("variableControls").oninput=read("varyDemand").oninput=null;
 const stockPanel=read("stockComparison");
 read("stockFields").oninput=null;
 const earlierPanel=read("earlierResults");
 priorLoad++;
 const transportPanel=read("bloodTransportResult");
 let route=null,renderRoute=null;
 const limitPanel=read("bloodLimitResult");
 let constraints=null;
 const reviewPanel=read("bloodReviewResult");
 let current=null;
 const bloodPanel=read('individualBloodResult');
 const panel=read("individual"),fields=read("projectionFields"),body=read("projectionResult");
 const save=read("saveProjection"),position=read("position"),profile=read("profile"),visit=read("visit");
 function clear(){read("networkTiming").replaceChildren();read("futureSpacing").oninput=read("historyGenerator").oninput=read("historyNoise").oninput=read("historySeed").oninput=read("calendarPairs").oninput=read("calendarNetwork").oninput=read("calendarQueue").oninput=read("calendarOffset").oninput=read("combineScans").oninput=read("scanSpread").oninput=read("sharedPriorDelay").oninput=read("priorDelayWeeks").oninput=read("reportDelay").oninput=null;read("delayResults").replaceChildren();variablePanel.replaceChildren();stockPanel.replaceChildren();earlierPanel.replaceChildren();renderRoute=null;transportPanel.replaceChildren();save.disabled=true;save.onclick=null;body.replaceChildren();bloodPanel.replaceChildren();reviewPanel.replaceChildren();limitPanel.replaceChildren();}
 clear();fields.oninput=read("futureSpacing").oninput=read("historyGenerator").oninput=read("historyNoise").oninput=read("historySeed").oninput=read("calendarPairs").oninput=read("calendarNetwork").oninput=read("calendarQueue").oninput=read("calendarOffset").oninput=read("combineScans").oninput=read("scanSpread").oninput=read("sharedPriorDelay").oninput=read("priorDelayWeeks").oninput=read("reportDelay").oninput=null;panel.hidden=!input;
 if(!input)return;
 function visits(){
   const person=cases[profile.selectedIndex];
   visit.replaceChildren(...person.visits.map(([week],i)=>new Option("Week "+week,i)));
   visit.selectedIndex=person.visits.length-1;
 }
 if(!profile.options.length){
   profile.replaceChildren(...cases.map(c=>new Option(c.name,c.name)));
   read("dimension").replaceChildren(...measurements.map(m=>new Option(m,m)));
   visits();
 }
 position.max=input.cases.length;
 if(position.valueAsNumber>input.cases.length)position.value=input.cases.length;
 function update(event){
   clear();
   if(event?.target===profile)visits();
   if(event?.target===profile||event?.target===visit){
     priorLoad++;read("priorMessage").textContent="";drawEarlier();
   }
   try{
     const choice={number:position.valueAsNumber,name:profile.value,visit:visit.selectedIndex,
       priorPlans:earlierPlans[profile.selectedIndex].slice(0,visit.selectedIndex).map(p=>({...p})),
       metric:read("dimension").value,hour:read("elapsed").valueAsNumber};
     const replay=surgeProjection(input,out,choice);
     let warningSupply=null;
     let delays=null,backlog=null,workload=null,calendar=null,histories=null,futures=null,revisionScores=null,curveCoverage=null,bandStudy=null,joint=null,population=null,revisions=null,schedules=null,biasStudy=null,adaptiveStudy=null;
     let readiness=null,networkTiming=null,placement=null,showReadiness=()=>{};
     function refreshDelays(){
       delays=null;
       let studyShown=false;
       try{
         delays=reportDelayStudy(replay,read("reportDelay").valueAsNumber,read("priorDelayWeeks").valueAsNumber,read("sharedPriorDelay").checked,read("scanSpread").valueAsNumber,read("combineScans").checked);
         showReportDelays(delays);studyShown=true;
         if(!out.baseline||!out.selected)throw RangeError("Network timing unavailable without an assigned schedule.");
         backlog=forecastBacklog(out,replay,delays);
         read("delayResults").insertAdjacentHTML("beforeend",'<h3>How many scan updates are outstanding?</h3>'+
           '<p>At network hour '+backlog.networkHour+', count arrived, assigned encounters still waiting for a scan or report. Group by the chosen encounter and its latest visible scan week. Each current reporting delay is equally likely. Compare independent draws with one delay shared across hospitals. These are synthetic workloads.</p>'+
           '<div style="overflow:auto"><table><caption>Outstanding updates by forecast history</caption><thead><tr><th>Route</th><th>Current scan</th><th>Latest week</th><th>Histories</th><th>Arrived</th><th>Independent mean</th><th>Independent 95th percentile</th><th>Shared mean</th><th>Shared 95th percentile</th></tr></thead><tbody id="backlogRows">'+
           backlog.rows.map(b=>'<tr>'+[b.route,b.status,b.week??"None",b.histories+"/"+backlog.total,b.arrived,b.independent.mean.toFixed(2),b.independent.p95,b.shared.mean.toFixed(2),b.shared.p95].map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>');
         workload=scanWorkload(replay,delays);
         const percent=n=>(100*n/workload.total).toFixed(1)+"%";
         const overlap=route=>percent(workload.peaks[route].slice(2).reduce((n,x)=>n+x,0));
         read("delayResults").insertAdjacentHTML("beforeend",'<h3>Which scans were still pending at each visit?</h3>'+
           '<p>One pregnancy, reviewed '+workload.hour+' hours after each visit. Earlier schedules are identical across routes. Each earlier hold persists across visits and includes assigned reports with missing measurements. Only the current visit uses the network queue.</p>'+
           '<p id="overlap">Two or more pending together at any review across '+workload.total+' histories &middot; baseline '+overlap("baseline")+' &middot; selected '+overlap("selected")+'</p>'+
           '<div style="overflow:auto"><table><caption>Individual reporting workload</caption><thead><tr><th>Route</th><th>Week</th><th>Unassigned to date</th><th>Mean pending</th><th>Any pending</th><th>No visible measurement</th></tr></thead><tbody id="workloadRows">'+
           workload.rows.map(b=>'<tr>'+[b.route,b.week,b.unassigned,(b.pending.reduce((s,n,k)=>s+n*k,0)/workload.total).toFixed(2),percent(workload.total-b.pending[0]),percent(b.anchors.none??0)].map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>');
         if(read("calendarNetwork").checked&&!read("calendarQueue").checked)throw RangeError("Enable shared starts for network bookings.");
         const reservations=read("calendarNetwork").checked?calendarReservations(out.selected,replay,read("calendarOffset").valueAsNumber):[];
         calendar=scanCalendar(earlierPlans,read("calendarOffset").valueAsNumber,choice.hour,delays.maxHours,delays.priorWeeks,delays.shared,read("calendarQueue").checked?input.lanes:null,read("calendarPairs").valueAsNumber,reservations);
         const c=calendar;
         read("delayResults").insertAdjacentHTML("beforeend",'<h3>'+(2*c.pairsCount)+' pregnancy schedules on one calendar</h3>'+
           '<p>Weeks follow Aster. Review each week after '+c.hour+' hours. Both profiles use individual visit plans, including defaults for unedited visits. Shared starts keep local bookings as the earliest possible times. Each new pair repeats the two schedules one week later. Earlier bookings go first, then earlier pairs and then Aster. Reserved network starts take priority. They align with the first pair at the chosen encounter, exclude that encounter and do not contribute to pending counts. Reporting time does not occupy a start slot. Each report has an independent hourly delay and a one-in-two chance of the extra hold. Shared mode applies one hold decision to both pregnancies.</p>'+
           '<p id="calendarLoad">Visits '+c.visits.length+' &middot; Network reservations '+c.reservations.length+'</p><p id="calendarWait">'+(c.lanes?'Shared starts (first eight delays listed) &middot; Visits delayed '+c.visits.filter(v=>v.wait).length+' &middot; Total extra hours '+c.visits.reduce((s,v)=>s+v.wait,0):'Separate starts')+'</p>'+
           c.visits.filter(v=>v.wait).slice(0,8).map(v=>'<p>Pair '+v.pair+' &middot; '+v.name+' at pregnancy week '+v.week+' &middot; '+v.site+' &middot; Extra hours '+v.wait+'</p>').join("")+
           '<div style="overflow:auto"><table><caption>Expected pending reports per weekly review</caption><thead><tr><th>Week</th><th>Visits this week</th><th>Unassigned to date</th>'+c.sites.map(s=>'<th>'+s+'</th>').join("")+'<th>Separate total</th><th>Modeled total</th><th>Chance of two or more</th></tr></thead><tbody id="calendarRows">'+
           c.rows.map(r=>'<tr>'+[r.week,r.scheduled,r.unassigned,...c.sites.map(s=>r.bySite[s].toFixed(2)),r.originalMean.toFixed(2),r.mean.toFixed(2),(100*r.overlap).toFixed(1)+"%"].map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>');
         const errorSetting=read("historyNoise").value;
         histories=calendarHistories(c,choice.metric,read("historySeed").valueAsNumber,delays.scanSpread,
           read("historyGenerator").value,errorSetting==="match"?delays.scanSpread:Number(errorSetting));
         const checks=histories.histories.flatMap(h=>h.records.filter(r=>r.check.estimate).map(r=>({...r,id:h.id})));
         const scored=checks.filter(r=>r.check.status==="Scored");
         read("delayResults").insertAdjacentHTML("beforeend",'<h3>Individual forecasts before each visit</h3>'+
           '<p>One seeded history per schedule. '+(histories.generator==="logistic"?"Hypothetical logistic curves share timing and scale across measurements.":"The first measurement center varies with a 3% standard deviation. Growth increments share the forecast model.")+' Generated reading error has standard deviation '+histories.noise+' millimetres. Forecasts assume '+histories.spread+' millimetres. Missing visits stay missing. Forecasts use only earlier reports released strictly before the target visit. Results are scored through the last calendar review.</p>'+
           '<p id="historySummary">'+histories.histories.length+' histories &middot; '+checks.length+' forecasts &middot; '+scored.length+' scored &middot; '+scored.filter(r=>r.check.combined.inside).length+' inside the modeled 80% interval. Clinical accuracy unknown.</p>'+
           '<div style="overflow:auto"><table><caption>'+choice.metric+' in millimetres, supported forecasts only</caption><thead><tr><th>Profile / pair</th><th>Week</th><th>Input weeks</th><th>Mean</th><th>80% interval</th><th>Reading</th></tr></thead><tbody id="historyRows">'+
           checks.map(r=>{const e=r.check.estimate,f=e.combined;return '<tr>'+[r.id,r.week,e.inputs.join(", "),f.mean.toFixed(1),f.low.toFixed(1)+" to "+f.high.toFixed(1),r.observed?.toFixed(1)??r.status].map(x=>'<td>'+x+'</td>').join("")+'</tr>';}).join("")+'</tbody></table></div>');
         futures=calendarFutures(histories,Number(read("futureSpacing").value));
         schedules=null;biasStudy=null;adaptiveStudy=null;warningSupply=null;
         const scheduleInputs=histories;
         read("delayResults").insertAdjacentHTML("beforeend",'<button type="button" id="compareSchedules">Compare three synthetic visit schedules</button><div id="scheduleComparison" aria-live="polite"></div>');
         read("compareSchedules").onclick=()=>{
           schedules=compareCalendarSchedules(c,scheduleInputs.seed,scheduleInputs.spread,scheduleInputs.noise);
           biasStudy=null;adaptiveStudy=null;warningSupply=null;
           showCalendarSchedules(read("scheduleComparison"),schedules);
           read("runCalendarAdaptive").onclick=()=>{
             adaptiveStudy=adaptiveCalendarStudy(c,scheduleInputs.spread,scheduleInputs.noise);
             showAdaptiveStudy(read("calendarAdaptiveResult"),adaptiveStudy);
             showWarningSupply(read("calendarAdaptiveResult"),adaptiveStudy.shift.comparison,supply,settings,x=>{warningSupply=x;},c,scheduleInputs.spread,scheduleInputs.noise);
           };
           read("runBiasStudy").onclick=()=>{
             biasStudy=calendarBiasStudy(c,scheduleInputs.spread,scheduleInputs.noise);
             showCalendarBias(read("biasResult"),biasStudy);
           };
         };
         joint=null;population=null;
         const allMetrics=measurements.map(m=>m===choice.metric?histories:calendarHistories(c,m,histories.seed,histories.spread,histories.generator,histories.noise));
         drawCalendarPopulation(read("delayResults"),c,allMetrics,futures.step,x=>{population=x;revisions=null;},x=>{revisions=x;});
         curveCoverage=null;bandStudy=null;
         revisionScores=scoreLogisticRevisions(histories,futures);
         drawCalendarFutures(read("delayResults"),futures,choice.metric,revisionScores,(r,rho)=>{
           joint=jointCalendarIssue(allMetrics,r.id,r.issued,futures.step,rho);
           return joint;
         });
         if(revisionScores){
           read("delayResults").insertAdjacentHTML("beforeend",'<h3>How often did the 80% intervals contain the simulated size?</h3><p>Retrospective check across all projected weeks, including first reports. The same synthetic readings are reused. Lead time starts when a report becomes available. Repeated forecasts can describe the same pregnancy and week.</p><button type="button" id="checkCoverage">Compare assumed reading errors</button><div id="coverageReport" aria-live="polite"></div>');
           read("checkCoverage").onclick=()=>{
             curveCoverage=logisticCoverage(histories,futures.step);
             const x=curveCoverage;
             read("coverageReport").innerHTML='<p>'+x.metric+' · generated reading error standard deviation '+x.noise+' millimetres · current assumption '+x.assumed+' millimetres. Below and above describe the simulated size relative to the interval. A dash means no targets.</p>'+
               '<div style="overflow:auto"><table><caption>Assumed standard deviation and mean interval width in millimetres</caption><thead><tr><th>Assumed</th><th>Lead time</th><th>Inside / total</th><th>Coverage</th><th>Below</th><th>Above</th><th>Mean width</th></tr></thead><tbody id="coverageRows">'+
               x.rows.map(r=>'<tr>'+[r.spread,r.horizon,r.inside+' / '+r.count,r.count?(100*r.inside/r.count).toFixed(1)+'%':'-',r.below,r.above,r.meanWidth?.toFixed(2)??'-'].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
           };
           read("delayResults").insertAdjacentHTML("beforeend",'<button type="button" id="fitBands">Test interval calibration on separate histories</button><div id="bandReport" aria-live="polite"></div>');
           read("fitBands").onclick=()=>{
             bandStudy=calibrateGrowthBands(c,histories.metric,histories.spread,histories.noise,futures.step,undefined,undefined,[15000,15001,15002]);
             const show=(a,b,format)=>[a,b].map(x=>x?format(x):"-").join(" → ");
             read("bandReport").innerHTML='<h4>'+bandStudy.metric+' · original → adjusted</h4><p>Three synthetic seeds fit a width multiplier per lead time. Three other seeds test it. Each forecast target counts once, including repeated weeks within a pregnancy. Width and interval score are in millimetres. Lower scores favor narrow intervals with smaller misses. A dash means unavailable. The forecast chart stays unchanged.</p>'+
               '<div style="overflow:auto"><table><caption>Held-out simulated sizes · 80% target</caption><thead><tr><th>Lead time</th><th>Fit targets</th><th>Multiplier</th><th>Test targets</th><th>Coverage</th><th>Width</th><th>Score</th></tr></thead><tbody id="bandRows">'+
               bandStudy.bands.map(b=>{
                 const {count,original:a,adjusted:z}=b.evaluation;
                 return '<tr>'+[b.near?'Through eight weeks':'Beyond eight weeks',b.training,b.scale?.toFixed(3)??'-',count,show(a,z,x=>(100*x.inside/count).toFixed(1)+'%'),show(a,z,x=>x.meanWidth.toFixed(2)),show(a,z,x=>x.meanScore.toFixed(2))].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
               }).join("")+'</tbody></table></div>';
             read("bandReport").insertAdjacentHTML("beforeend",'<h4>What if later readings become more or less noisy?</h4><p>From pregnancy week 24 onward, simulated reading noise changes while the assumed error and fitted multipliers stay fixed. Only forecasts issued with at least one such reading count. Each row compares original → adjusted intervals for the same targets. Noise, width and score are in millimetres.</p>'+
               '<div style="overflow:auto"><table><thead><tr><th>Lead time</th><th>Later noise</th><th>Targets</th><th>Coverage</th><th>Width</th><th>Score</th></tr></thead><tbody id="noiseShiftRows">'+
               bandStudy.bands.flatMap(b=>b.afterRelease.map(({lateNoise,count,original:a,adjusted:z})=>
                 '<tr>'+[b.near?'Through eight weeks':'Beyond eight weeks',lateNoise+(lateNoise===bandStudy.noise?' (unchanged)':''),count,show(a,z,x=>(100*x.inside/count).toFixed(1)+'%'),show(a,z,x=>x.meanWidth.toFixed(2)),show(a,z,x=>x.meanScore.toFixed(2))].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>');
             const warning=bandStudy.warning;
             const misses=group=>group.length&&group.every(r=>r.missed!==null)?group.filter(r=>r.missed).length+' / '+group.length:'-';
             read("bandReport").insertAdjacentHTML("beforeend",'<h4>Did an unexpected reading precede a missed interval?</h4><p>At each report, compare newly released readings with their earlier predictions. The largest absolute error in predicted standard deviations must exceed '+(warning.threshold===null?'an unavailable threshold':warning.threshold.toFixed(2))+' to flag a report. The threshold uses the 90th percentile of '+warning.training+' eligible training reports and needs at least 20. This is a synthetic forecast check only.</p>'+
               '<p>A miss means at least one simulated size outside its adjusted interval in that horizon. Counts are reports, not weeks. Unscored reports lack a usable prediction or threshold. A dash means unavailable.</p>'+
               '<div style="overflow:auto"><table><thead><tr><th>Lead time</th><th>Later noise in millimetres</th><th>Flagged</th><th>Unscored</th><th>Misses / flagged</th><th>Misses / unflagged</th></tr></thead><tbody id="surpriseRows">'+
               bandStudy.bands.flatMap(b=>b.afterRelease.map(({lateNoise,reports})=>{
                 const flagged=reports.filter(r=>r.flagged===true),quiet=reports.filter(r=>r.flagged===false);
                 return '<tr>'+[b.near?'Through eight weeks':'Beyond eight weeks',lateNoise,flagged.length,reports.length-flagged.length-quiet.length,misses(flagged),misses(quiet)].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
               })).join("")+'</tbody></table></div>');
             const pairedTable=(key,rule="separate",percent=100)=>bandStudy.bands.flatMap(b=>b.afterRelease.map(row=>{
               const {excluded,misses:m,noMiss:n}=rule==="separate"?row[key]:row.shared[Number(rule)][percent/25][key];
               const flags=g=>g.total?(g.both+g.lost)+' → '+(g.both+g.gained)+' of '+g.total:'-';
               return '<tr>'+[b.near?'Through eight weeks':'Beyond eight weeks',row.lateNoise,flags(m),m.gained,m.lost,flags(n),excluded].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
             })).join("");
             read("bandReport").insertAdjacentHTML("beforeend",'<h4>Does remembering earlier discrepancies help?</h4><p>Current report → comparison score. The second rule uses the root mean square of available report scores for this pregnancy through the issue hour. Its separately fitted 90th percentile is '+(warning.historyThreshold?.toFixed(2)??'unavailable')+'. A report needs a current score for both comparisons.</p>'+
               '<p>Share a cutoff to isolate the effect of earlier readings. The blend combines the current score with the accumulated score, which already includes the current reading. Zero percent gives identical rules.</p>'+
               '<label>Cutoff <select id="warningCutoff"><option value="separate">Separate fitted cutoffs</option><option value="0">Both use current cutoff · '+(warning.threshold?.toFixed(3)??'unavailable')+'</option><option value="1">Both use accumulated cutoff · '+(warning.historyThreshold?.toFixed(3)??'unavailable')+'</option></select></label>'+
               '<label>Accumulated share of score <select disabled id="warningBlend"><option value="0">0%</option><option value="25">25%</option><option value="50">50%</option><option value="75">75%</option><option selected value="100">100%</option></select></label>'+
               '<label>Include <select id="warningSubset"><option value="paired">All reports</option><option value="repeated">At least two scored reports</option></select></label>'+
               '<div style="overflow:auto"><table><caption>Warnings with and without a later interval miss</caption><thead><tr><th>Lead time</th><th>Later noise in millimetres</th><th>Flagged among misses</th><th>Newly caught</th><th>Lost</th><th>Flagged without a miss</th><th>Excluded</th></tr></thead><tbody id="pairedWarningRows">'+pairedTable("paired")+'</tbody></table></div>');
             read("bandReport").insertAdjacentHTML("beforeend",'<h4>Do the warning changes repeat?</h4><p>The same controls apply below. Fitting stays fixed. Compare seeds 13000–13002 with fresh synthetic histories 15000–15002. Positive changes mean more flags. Each cell gives the net change in flags divided into reports with a later miss and reports without one. Counts after “of” are eligible reports in that group.</p>'+
               '<div style="overflow:auto"><table><caption>Change in flags compared with the current score</caption><thead><tr><th>Lead time</th><th>Later noise in millimetres</th><th>Misses · original</th><th>Misses · fresh</th><th>No miss · original</th><th>No miss · fresh</th></tr></thead><tbody id="warningReplayRows"></tbody></table></div>');
             const replayWarnings=(key,rule,percent)=>{
               const pick=row=>rule==="separate"?row[key]:row.shared[Number(rule)][percent/25][key];
               const delta=g=>g.total?((g.gained>g.lost?"+":"")+(g.gained-g.lost)+" of "+g.total):"-";
               read("warningReplayRows").innerHTML=bandStudy.bands.flatMap((b,i)=>b.afterRelease.map((row,j)=>{
                 const a=pick(row),z=pick(bandStudy.replication.bands[i].afterRelease[j]);
                 return '<tr>'+[b.near?'Through eight weeks':'Beyond eight weeks',row.lateNoise,...[a.misses,z.misses,a.noMiss,z.noMiss].map(delta)].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
               })).join("");
             };
             const scanRule=bandStudy.scanRule;
             const scanCounts=g=>g.total?(g.both+g.lost)+' → '+(g.both+g.gained)+' of '+g.total:'-';
             read("bandReport").insertAdjacentHTML("beforeend",'<h4>Do the other measurements help?</h4><p>Single measurement → same-scan contrast. Compare the selected signed error with the average of the other two, each in predicted standard deviations. Both rules use their own 90th percentile from '+scanRule.training+' complete training reports. Cutoffs are '+(scanRule.current?.toFixed(2)??'unavailable')+' and '+(scanRule.contrast?.toFixed(2)??'unavailable')+'. This table uses all eligible reports independently of the history controls.</p>'+
               '<div style="overflow:auto"><table><caption>Warnings for '+bandStudy.metric+' · simulated reports only</caption><thead><tr><th>Sample</th><th>Lead time</th><th>Later noise in millimetres</th><th>Flagged among misses</th><th>Flagged without miss</th><th>Excluded</th></tr></thead><tbody id="contrastRows">'+
               [bandStudy,bandStudy.replication].flatMap((sample,i)=>sample.bands.flatMap(b=>b.afterRelease.map(({lateNoise,crossScan:x})=>
                 '<tr>'+[i?'Fresh':'Original',b.near?'Through eight weeks':'Beyond eight weeks',lateNoise,scanCounts(x.misses),scanCounts(x.noMiss),x.excluded].map(v=>'<td>'+v+'</td>').join("")+'</tr>'))).join("")+'</tbody></table></div>');
             replayWarnings("paired","separate",100);
             read("warningSubset").onchange=read("warningCutoff").onchange=read("warningBlend").onchange=()=>{
               const rule=read("warningCutoff").value,blend=read("warningBlend");
               blend.disabled=rule==="separate";
               if(blend.disabled)blend.value="100";
               replayWarnings(read("warningSubset").value,rule,Number(blend.value));
               read("pairedWarningRows").innerHTML=pairedTable(read("warningSubset").value,rule,Number(blend.value));
             };
           };
         }
       }catch(error){
         delays=null;
         if(!(error instanceof RangeError))throw error;
         // Keep the report delay study when only the network sections are unavailable.
         if(studyShown){const note=document.createElement("p");note.textContent=error.message;read("delayResults").append(note);}
         else read("delayResults").textContent=error.message;
       }
       showReadiness();
       save.disabled=!delays||!save.onclick;
     }
     read("futureSpacing").oninput=read("historyGenerator").oninput=read("historyNoise").oninput=read("historySeed").oninput=read("calendarPairs").oninput=read("calendarNetwork").oninput=read("calendarQueue").oninput=read("calendarOffset").oninput=read("combineScans").oninput=read("scanSpread").oninput=read("sharedPriorDelay").oninput=read("priorDelayWeeks").oninput=read("reportDelay").oninput=refreshDelays;
     refreshDelays();
     showEarlierVisits(earlierPanel,replay);
     let stock=null,ensemble=null,study=null;
     const varying=read("varyDemand").checked;
     read("variableControls").hidden=!varying;
     try{
       stock=visitStock(replay,out,{packs:read("visitPacks").valueAsNumber,life:read("visitLife").valueAsNumber,
         interval:read("otherInterval").valueAsNumber,
         background:Object.fromEntries(["Harbor","Valley","Ridge"].map(s=>[s,read("other"+s).valueAsNumber]))});
       showVisitStock(stockPanel,stock);
     }catch(error){
       if(!(error instanceof RangeError))throw error;
       stockPanel.textContent=error.message+" The individual export omits this experiment.";
     }
     if(stock&&varying){
       try{
         ensemble=stockEnsemble(replay,out,stock.settings,{
           seed:read("demandSeed").valueAsNumber,extra:read("demandExtra").valueAsNumber,
           chance:read("demandChance").valueAsNumber,shared:read("sharedDemand").checked
         });
         showStockEnsemble(variablePanel,ensemble);
         bindDeliveryStudy(variablePanel,ensemble.options.chance,(target,floors,cap,chance,prior,shift)=>{
           study=null;
           if(target!==null)study=deliveryStudy(replay,out,stock.settings,ensemble.options,target,floors,cap,chance,prior,shift);
           return study;
         });
       }catch(error){
         if(!(error instanceof RangeError))throw error;
         variablePanel.textContent=error.message+" The individual export omits variable demand.";
       }
     }
     const plans=[replay.baseline,replay.selected];
     const weeks=[...new Set(plans.flatMap(p=>p.snapshot.forecast.map(f=>f.week)))].sort((a,b)=>a-b);
     const row=(title,fn)=>'<tr><th scope="row">'+title+'</th>'+plans.map(p=>'<td>'+fn(p)+'</td>').join("")+'</tr>';
     body.innerHTML='<p>Encounter '+choice.number+' · arrival at network hour '+replay.arrival+' · review at network hour '+replay.networkHour+'</p>'+
       '<div style="overflow:auto"><table><caption>'+choice.name+' · '+choice.metric+' in millimetres</caption>'+
       '<thead><tr><th>Ultrasound</th><th>Separate plans</th><th>Selected schedule</th></tr></thead><tbody>'+
       row("Report after arrival",p=>p.site?p.site+' · '+p.release+' hours':'Unassigned')+
       row("Status",p=>p.snapshot.scanStatus)+row("Latest reading",p=>p.snapshot.anchor?'Week '+p.snapshot.anchor.week+' · '+p.snapshot.anchor.observed:'Unknown')+
       weeks.map(w=>row('Week '+w,p=>{
         const f=p.snapshot.forecast.find(t=>t.week===w);
         return f?f.center.toFixed(1)+' ('+f.low.toFixed(1)+'–'+f.high.toFixed(1)+')':'Unavailable';
       })).join("")+'</tbody></table></div>'+(weeks.length?'':'<p>No future interval available for this history.</p>');
     if(out.selected&&!supply){
       bloodPanel.textContent="Check pack inventory and road settings before exporting.";
       return;
     }
     const blood=individualBlood(replay,supply);
     const when=h=>h===null?"No release":"hour "+h;
     bloodPanel.innerHTML=blood.site?
       '<p>'+blood.site+' · '+(blood.source??"No")+' pack · planned report '+when(blood.plannedRelease)+
       ' · with stock constraints '+when(blood.release)+'</p><p><b>'+blood.status+'</b> · maternal hemoglobin · '+
       (blood.observed===null?"Unknown":blood.observed+" "+blood.unit)+'</p>':"Unassigned";
     if(blood.site)bloodPanel.insertAdjacentHTML("beforeend",'<div id="diagnosticTiming" aria-live="polite"></div>');
     showReadiness=()=>{
       const network=read("networkTiming");
       network.replaceChildren();
       networkTiming=null;placement=null;
       const maxHours=read("reportDelay").valueAsNumber;
       if(Number.isInteger(maxHours)&&maxHours>=0&&maxHours<=168&&(delays||!out.selected)){
         networkTiming=networkReadiness(input,out,supply,maxHours);
         network.innerHTML='<h4>Report access by originating hospital</h4><p>Referrals count encounters with either service at another hospital. Unassigned encounters stay in the encounter count and have no scheduled reports. Each assigned encounter contributes '+(maxHours+1)+' scan delays at its own deadline. Rates use assigned scenarios only.</p>'+
           '<div style="overflow:auto"><table><caption>First shipment · scheduled releases by deadline</caption><thead><tr><th>Origin</th><th>Encounters</th><th>Unassigned</th><th>Referred</th><th>No pack</th><th>Planned both</th><th>Both with stock</th><th>Scan only</th><th>Blood only</th><th>Neither</th><th>Joint losses</th></tr></thead><tbody id="networkTimingRows">'+
           networkTiming.origins.map(g=>{
             const n=(g.encounters-g.unassigned)*(maxHours+1);
             return '<tr>'+[g.origin,g.encounters,g.unassigned,g.referred,g.noPack,g.planned,n?g.both+' / '+n+' ('+(100*g.both/n).toFixed(1)+'%)':'-',g.scanOnly,g.bloodOnly,g.neither,g.lost].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
           }).join("")+'</tbody></table></div>';
         if(out.selected){
           network.insertAdjacentHTML("beforeend",'<button type="button" id="compareOpening">Compare opening stock placements</button><div id="openingReport" aria-live="polite"></div>');
           read("compareOpening").onclick=()=>{
             placement=compareOpeningStock(input,out,settings,maxHours);
             const x=placement;
             read("openingReport").innerHTML='<p>'+x.total+' opening packs · '+x.tested+' placements tested · '+(x.exhaustive?'all feasible placements':'up to '+x.limit+' packs moved')+'. Depot, roads and bookings stay fixed. Joint gains and losses count scan-delay scenarios. Blood losses count encounters losing an on-time blood report. No placement is applied.</p>'+
               '<div style="overflow:auto"><table><thead><tr><th>Placement</th><th>Harbor</th><th>Valley</th><th>Ridge</th><th>Both</th><th>Gained</th><th>Lost</th><th>Blood losses</th></tr></thead><tbody id="placementRows">'+
               [["Current",x.current],["Most joint releases tested",x.best],["Preserve on-time blood reports",x.protectedPlan]].map(([label,p])=>'<tr>'+[label,p.opening.Harbor,p.opening.Valley,p.opening.Ridge,p.both,p.gained,p.lost,p.bloodLost].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'+
               [x.best,x.protectedPlan].map((p,i)=>'<details><summary>'+(i?'Preserved blood deadlines':'Most joint releases')+' · '+p.changes.length+' changed encounters</summary>'+p.changes.map(t=>'<p>Encounter '+t.number+' from '+t.origin+' · blood at '+t.bloodSite+' · '+(t.after?'gained':'lost')+' on-time report · joint change '+t.delta+'</p>').join("")+'</details>').join("");
             if(current){
               const {extra,burstHour}=current.context;
               const stress=x.stress=stressOpeningStock(input,out,settings,x,extra,burstHour);
               const safe=stress.resilient.opening;
               read("openingReport").insertAdjacentHTML("beforeend",'<h4>What changes after shipment commitments?</h4><p>Each placement keeps its own scheduled shipment. All combinations of active blood sites are tested. Bursts add '+extra+' requests per affected site at network hour '+burstHour+'. Earlier arrivals advance blood queue eligibility by up to six hours. Original scan times and deadlines stay fixed. Lost deadlines compare each alternative with current stock under the same demand. Extra requests count separately and have no modeled deadline.</p><p>Across all listed trials, the placement with the most scheduled joint releases that preserves current blood deadlines and the extra requests filled at each site uses Harbor '+safe.Harbor+', Valley '+safe.Valley+', Ridge '+safe.Ridge+'. This comparison covers only tested placements and demand patterns.</p>'+
                 '<div style="overflow:auto"><table><caption>Original encounters and additional requests</caption><thead><tr><th>Demand</th><th>Placement</th><th>Both scenarios</th><th>On-time blood</th><th>Unfilled</th><th>Lost deadlines · encounter numbers</th><th>Extra filled</th><th>Extra filled by blood site</th></tr></thead><tbody id="openingStressRows">'+
                 stress.rows.flatMap(t=>t.results.map((p,i)=>'<tr>'+[t.label,["Current","Most joint releases","Preserved on schedule","Demand only","Demand and delays","Including cancellations"][i],p.both,p.timely.length,p.unfilled,p.lost.join(", ")||"None",p.extraFilled+" / "+p.extraTotal,p.bySite.filter(s=>s.extraTotal).map(s=>s.site+" "+s.extraFilled+" / "+s.extraTotal).join(", ")||"-"].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>');
               read("openingReport").insertAdjacentHTML("beforeend",'<h4>What if every depot shipment arrives late?</h4><label>Additional delay in hours <input type="range" min="0" max="168" value="6" id="sharedDepotHours"> <output id="sharedDepotValue"></output></label><p>Only shipment arrivals shift. First loss is the extra whole hour when a previously on-time blood report first misses its deadline. A dash means no on-time report depends on a shipment. Delay losses compare each placement with itself at zero delay. Displaced encounters compare with current stock under the same delay. Extra requests retain queue positions and have no deadlines.</p><div id="sharedDepotResult" aria-live="polite"></div>');
               const protectedStock=stress.delayProtected.opening;
               read("openingReport").insertAdjacentHTML("beforeend",'<p id="delayPlacement">Demand and delays · Harbor '+protectedStock.Harbor+', Valley '+protectedStock.Valley+', Ridge '+protectedStock.Ridge+'. This placement maximizes scheduled joint releases among tested placements that preserve current-stock blood deadlines at every matching demand pattern and delay from 0 to 168 hours. The current placement can itself lose deadlines as delays increase. No stock is moved.</p>');
               const windows=stress.rows.flatMap(t=>t.results[3].displacementWindows.map(w=>({...w,label:t.label})));
               read("openingReport").insertAdjacentHTML("beforeend",'<details id="delayWindows"><summary>Demand-protected placement · '+windows.length+' displacement windows across delays of 0–168 hours</summary><p>Each window lists the inclusive hours when current stock meets a blood deadline and the demand-protected placement misses it. An encounter can appear under several demand patterns.</p>'+
                 windows.map(w=>'<p>'+w.label+' · encounter '+w.caseNumber+' · '+(w.from===w.through?'hour '+w.from:'hours '+w.from+'–'+w.through)+'</p>').join("")+'</details>');
               const redrawDelay=()=>{
                 const d=x.depotDelay=sharedDepotDelay(stress,read("sharedDepotHours").valueAsNumber);
                 read("sharedDepotValue").value=d.hours;
                 read("sharedDepotResult").innerHTML='<div style="overflow:auto"><table><caption>Fixed shipments · '+d.hours+' extra hours</caption><thead><tr><th>Demand</th><th>Placement</th><th>First loss in hours</th><th>Joint scenarios</th><th>On-time blood</th><th>Delay losses</th><th>Displaced encounters</th></tr></thead><tbody id="sharedDepotRows">'+
                   d.rows.flatMap(t=>t.results.map((p,i)=>'<tr>'+[t.label,["Current","Most joint releases","Preserved on schedule","Demand only","Demand and delays","Including cancellations"][i],p.firstHour??"-",p.both,p.timely.length,p.lost.join(", ")||"None",p.displaced.join(", ")||"None"].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>';
               };
               read("sharedDepotHours").oninput=redrawDelay;
               redrawDelay();
               const routeSites=["Harbor","Valley","Ridge"],opening=stress.routeProtected.opening;
               read("openingReport").insertAdjacentHTML("beforeend",'<h4>Independent shipment disruptions</h4><p>These controls replace the shared delay for the table below. A cancellation removes a shipment without rerouting it. Opening stock remains available. The cancellation-protected placement uses '+routeSites.map(s=>s+' '+opening[s]).join(", ")+'. It preserves current-stock deadlines and extra requests filled at each site under the same disruptions.</p>'+
                 routeSites.map(s=>'<label>'+s+' extra hours <input id="routeHours'+s+'" type="range" min="0" max="168" value="0"><output id="routeValue'+s+'"></output></label><label><input type="checkbox" id="routeCancel'+s+'"> Cancel '+s+' shipment</label>').join("")+'<div id="routeComparison" aria-live="polite"></div>');
               read("openingReport").insertAdjacentHTML("beforeend",'<h4>Backup dispatch for current stock</h4><p>Assume cancellations are known at dispatch and a backup carrier is available. Only uncommitted depot packs can replace cancelled shipments. One split serves every listed demand trial. It maximizes joint scenarios summed equally across trials. No shipment is applied.</p><label>Shared backup capacity in packs <input id="backupCapacity" type="range" min="0" max="24" value="6"></label><label>Hours after original dispatch <input id="backupWait" type="range" min="0" max="168" value="6"></label><label>Possible additional departure delay in hours <input id="backupSlack" type="range" min="0" max="24" value="6"></label><div id="backupReport" aria-live="polite"></div>');
               const drawBackup=()=>{
                 const b=x.backup=backupDispatch(input,out,settings,x,read("backupCapacity").valueAsNumber,read("backupWait").valueAsNumber,read("backupSlack").valueAsNumber);
                 const u=b.uncertainty;
                 const selected=u.encounters.find(r=>r.caseNumber===choice.number);
                 const {sameGap,ceiling,minimum}=u.preservation;
                 const losses=u.encounters.filter(r=>r.change<0).length;
                 const gains=u.encounters.filter(r=>r.change>0).length;
                 read("backupReport").innerHTML='<p>Capacity '+b.capacity+' · departure delay '+b.wait+' hours · uncommitted '+b.remaining+' · sent '+b.sent+' · remaining '+b.left+' · splits tested '+b.tested+' · equally scoring splits at the top '+b.tied+'</p><p>'+b.shipments.map(r=>r.site+' '+r.replacement+(r.arrival===null?'':' at network hour '+r.arrival)).join(' · ')+'</p>'+
                   '<details id="backupWindow"><summary>Departure uncertainty · up to '+u.slack+' extra hours, capped at hour 168 after dispatch · worst score gap '+u.nominalGap+' → '+u.worstGap+'</summary><p>One fixed split minimizes the largest shortfall against choosing again at each hour. '+u.tied+' splits share this minimum. The comparison below uses joint scenarios across demand trials. The recovery table still uses the original departure.</p><p>'+b.shipments.map((r,i)=>r.site+' '+u.allocation[i]).join(' · ')+'</p><table><thead><tr><th>Delay in hours</th><th>Original split</th><th>Fixed alternative</th><th>Best at hour</th></tr></thead><tbody>'+u.hours.map(r=>'<tr>'+[r.wait,r.nominal,r.fixed,r.best].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></details>'+
                   '<p id="backupImpact">'+(selected?'Encounter '+selected.caseNumber+' · both reports on time in '+selected.nominal+' → '+selected.fixed+' of '+u.scenariosPerEncounter+' scenarios. ':'Selected encounter unavailable. ')+gains+' encounters gain scenarios and '+losses+' lose scenarios.</p>'+
                   '<p id="backupPreserve">Preserve every original timely report pair · smallest worst gap with current transport '+sameGap+' versus '+u.worstGap+' unrestricted. '+
                   (minimum?'To match or beat the unrestricted gap requires '+minimum.extra+' additional transport slots for packs. Split · '+b.shipments.map((r,i)=>r.site+' '+minimum.allocation[i]).join(' · ')+'.':'No matching split with available stock and up to '+ceiling+' packs.')+
                   ' The hourly benchmark stays at current capacity. Only scheduled encounters and paired reports count.</p>'+
                   '<details><summary>Compare report access by encounter</summary><p>Counts combine demand trials, departure hours and ultrasound delays. Each combination counts once. These are synthetic counts, without probability weights.</p><div style="overflow:auto"><table><thead><tr><th>Encounter</th><th>Original split</th><th>Fixed alternative</th><th>Change</th></tr></thead><tbody id="backupCases">'+
                   u.encounters.map(r=>'<tr>'+[r.caseNumber,r.nominal,r.fixed,r.change].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>'+
                   '<div style="overflow:auto"><table><caption>Recovery compared with the same disruptions without backup</caption><thead><tr><th>Demand</th><th>Joint before</th><th>Joint after</th><th>Restored deadlines · encounters</th><th>Newly filled original</th><th>Newly filled extra</th></tr></thead><tbody id="backupRows">'+
                   b.rows.map(r=>'<tr>'+[r.label,r.before,r.after,r.restored.join(", ")||"None",r.filledGain,r.extraGain].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
               };
               read("backupCapacity").oninput=read("backupWait").oninput=read("backupSlack").oninput=drawBackup;
               const drawRoutes=()=>{
                 const routes={};
                 for(const s of routeSites){
                   const field=read("routeHours"+s);
                   field.disabled=read("routeCancel"+s).checked;
                   routes[s]=field.disabled?null:field.valueAsNumber;
                   read("routeValue"+s).value=routes[s]??"Cancelled";
                 }
                 const d=x.routeStudy=independentDepotRoutes(stress,routes);
                 drawBackup();
                 read("routeComparison").innerHTML='<div style="overflow:auto"><table><caption>Independent routes · first shipment</caption><thead><tr><th>Demand</th><th>Placement</th><th>Joint scenarios</th><th>On-time blood</th><th>Unfilled original</th><th>Extra filled by site</th><th>Displaced encounters</th></tr></thead><tbody id="routeStudyRows">'+
                   d.rows.flatMap(t=>t.results.map((p,i)=>'<tr>'+[t.label,["Current","Most joint releases","Preserved on schedule","Demand only","Demand and delays","Including cancellations"][i],p.both,p.timely.length,p.bySite.reduce((n,s)=>n+s.unfilled,0),p.bySite.filter(s=>s.extraTotal).map(s=>s.site+' '+s.extraFilled+' / '+s.extraTotal).join(', ')||'-',p.displaced.join(', ')||'None'].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>';
               };
               for(const s of routeSites)read("routeHours"+s).oninput=read("routeCancel"+s).onchange=drawRoutes;
               drawRoutes();
             }
           };
         }
       }
       if(!blood.site)return;
       const box=read("diagnosticTiming");
       readiness=null;
       if(!delays){box.textContent="Check scan delay settings.";return;}
       readiness=diagnosticReadiness(replay,blood,input.cases[choice.number-1].deadline,delays.maxHours);
       const x=readiness;
       box.innerHTML='<h4>Ultrasound and maternal blood count</h4><p>Current visit at hour '+x.review+' after arrival · ultrasound '+x.scanStatus+' · blood count '+x.bloodStatus+'.</p>'+
         '<p>Earliest joint release with current stock · '+when(x.earliestBoth)+'. Each row counts '+x.total+' possible scan delays from zero through '+x.maxHours+' hours. Counts refer to scheduled reports. A released report can lack a reading.</p>'+
         '<div style="overflow:auto"><table><caption>Report timing after arrival · deadline at hour '+x.deadline+'</caption><thead><tr><th>Checkpoint</th><th>Both</th><th>Scan only</th><th>Blood only</th><th>Neither</th></tr></thead><tbody id="diagnosticRows">'+
         [["Review with stock",x.current],["Deadline as planned",x.planned],["Deadline with stock",x.constrained]].map(([label,r])=>'<tr>'+[label,r.both,r.scanOnly,r.bloodOnly,r.neither].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'+
         '<p>Joint releases lost by the deadline due to pack constraints · '+x.lost+' of '+x.total+' delay scenarios.</p>';
     };
     showReadiness();
     let reviews=null,limits=null,transport=null;
     if(blood.site){
       if(!current){
         reviewPanel.textContent="Check additional requests, dispatch and replenishment settings to enable the comparison and export.";
         return;
       }
       reviews=bloodReviews(replay,current.context,current.report);
       showBloodReviews(reviewPanel,reviews);
       if(constraints){
         limits=bloodLimits(replay,reviews,constraints.comparison,constraints.storage);
         showBloodLimits(limitPanel,limits);
         renderRoute=()=>{
           transport=null;
           transportPanel.textContent="Transport comparison unavailable. Check shipment and report settings.";
           if(route){
             transport=bloodTransport(replay,reviews,route);
             showBloodTransport(transportPanel,transport);
           }
         };
         renderRoute();
       }else limitPanel.textContent="Expiration and storage comparison unavailable. Check lifetime and capacity inputs. Export omits this comparison.";
     }
     save.onclick=()=>{
       const record={version:"0.59.0",scope:"Fictional queue and scan comparison. Queue snapshots precede pack constraints. Blood covers the first shipment. Reviews compare repeated dispatches in network hours.",input,replay,delays,backlog,workload,calendar,histories,futures,revisionScores,curveCoverage,bandStudy,joint,population,revisions,schedules,biasStudy,adaptiveStudy,warningSupply,settings,blood,readiness,networkTiming,placement,reviews,limits,transport,stock,ensemble,study};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="individual-replay.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     save.disabled=!delays;
   }catch(error){body.textContent=error.message;}
 }
 publishBloodReviews=(context,report)=>{
   route=null;constraints=null;
   current=context&&context.selected===out.selected?{context,report}:null;
   update();
 };
 publishBloodLimits=value=>{
   if(!current||(!value&&!constraints))return;
   route=null;
   constraints=value?.report===current.report?value:null;
   update();
 };
 publishBloodTransport=value=>{
   route=value&&constraints&&value.report===current?.report&&value.caps===constraints.storage.caps?value:null;
   if(renderRoute)renderRoute();
 };
 const drawEarlier=bindEarlierVisits(profile,visit,visits,update);
 read("variableControls").oninput=read("varyDemand").oninput=update;
 read("stockFields").oninput=update;fields.oninput=update;update();
}
function showBloodReviews(panel,data){
 function cell(v){
   if(v.release===null)return "Unfilled";
   return "Hour "+v.release+" · "+(v.observed===null?v.status:v.observed+" grams per litre");
 }
 panel.innerHTML='<h3>What changes when new stock arrives?</h3>'+
   '<p>'+data.site+' · review at network hour '+data.networkHour+'. Both columns include repeated dispatches. The second adds the <a href="#replenishPanel">depot delivery</a>. Each row is a separate scenario. Report hours are measured from the start of the network exercise.</p>'+
   '<div style="overflow:auto"><table><caption>Maternal hemoglobin · report time and current availability</caption>'+
   '<thead><tr><th>Scenario</th><th>Site queue position</th><th>Existing stock</th><th>With delivery</th></tr></thead><tbody id="bloodReviewRows">'+
   data.rows.map(r=>'<tr><th scope="row">'+r.label+'</th><td>'+r.position+'</td><td>'+cell(r.existing)+'</td><td>'+cell(r.resupplied)+'</td></tr>').join("")+
   '</tbody></table></div><p>Unfilled means no pack was assigned during this run. Expiration, storage limits and later transport experiments are excluded.</p>';
}
function showBloodLimits(panel,data){
 const cell=v=>v.release===null?"Unfilled":"Hour "+v.release+" · "+(v.observed===null?v.status:v.observed+" grams per litre");
 panel.innerHTML='<h3>Which reports survive expiration and storage limits?</h3>'+
   '<p>'+data.site+' · '+data.caps[data.site]+' pack spaces · network hour '+data.networkHour+
   '. Compare <a href="#expiryPanel">expiration alone</a> with <a href="#storagePanel">limited storage</a> added. Revised dispatches account for expiration. Both plans keep shipments fixed when storage fills.</p>'+
   '<div style="overflow:auto"><table><caption>Maternal hemoglobin · report times in network hours</caption>'+
   '<thead><tr><th>Scenario</th><th>Dispatch</th><th>Expiration alone</th><th>With storage limit</th><th>Site refusals in packs</th></tr></thead><tbody id="bloodLimitRows">'+
   data.rows.map(r=>[r.fixed,r.adaptive].map((p,i)=>'<tr><th scope="row">'+r.label+'</th><td>'+(i?"Revised":"Fixed")+'</td><td>'+cell(p.expiration)+'</td><td>'+cell(p.storage)+'</td><td>'+p.refusedAtSite+'</td></tr>').join("")).join("")+
   '</tbody></table></div><p>Refusals cover the entire site and run. A missed report cannot be attributed to any particular pack.</p>';
}
function showBloodTransport(panel,data){
 const cell=v=>v.release===null?"Unfilled":"Hour "+v.release+" · "+(v.observed===null?v.status:v.observed+" grams per litre");
 const local=data.site===data.destination;
 panel.innerHTML='<h3>How does a late shipment change this report?</h3>'+
   '<p>Blood count at '+data.site+' · review at network hour '+data.networkHour+'. The <a href="#transportPanel">'+data.destination+' shipment</a> leaves at hour '+data.departure+' with '+data.delay+' extra travel hours. '+
   (local?'The starting plan accounts for expected storage space.':'This experiment keeps other destinations on their original receiving schedules.')+'</p>'+
   '<div style="overflow:auto"><table><caption>Maternal hemoglobin · report times in network hours</caption><thead><tr><th>Scenario</th><th>On schedule</th><th>Delay alone</th><th>First report</th>'+
   (data.followUp?'<th>Follow-up</th>':'')+'<th>With confirmation</th></tr></thead><tbody id="bloodTransportRows">'+
   data.rows.map(r=>'<tr><th scope="row">'+r.label+(local&&!r.affectedPacks?' · no shipment':'')+'</th><td>'+cell(r.scheduled)+'</td><td>'+cell(r.delayed)+'</td><td>'+cell(r.reported)+'</td>'+
     (data.followUp?'<td>'+cell(r.updated)+'</td>':'')+'<td>'+cell(r.confirmed)+'</td></tr>').join("")+
   '</tbody></table></div><p>Each column replays a separate plan. <a href="#recoveryPanel">Delay reports and confirmation</a> can change later dispatches. Future release hours are simulated. Readings remain hidden until release in each plan.</p>';
}
function showVisitStock(panel,stock){
 const minimum=n=>n===null?"No solution through 1,000 packs":n+" packs";
 const summary=(waves,key)=>{
   const sites=waves.flatMap(w=>w.ledger);
   const sum=k=>sites.reduce((n,s)=>n+s[k],0);
   return "<tr><th>"+(key==="carried"?"Keep":"Discard")+"</th><td>"+sum("missed")+"</td><td>"+sum("otherUsed")+"</td><td>"+sum("otherMissed")+"</td><td>"+minimum(stock.minimum[key])+"</td></tr>";
 };
 const value=t=>t.observed===null?t.status:t.observed+" grams per litre";
 panel.innerHTML='<div style="overflow:auto"><table><caption>Maternal hemoglobin at the current review</caption>'+
   '<thead><tr><th>Week</th><th>Site</th><th>Discard leftovers</th><th>Keep usable packs</th></tr></thead><tbody id="stockOutcomes">'+
   stock.carried.map((r,i)=>'<tr><td>'+r.week+'</td><td>'+(r.target.site??"—")+'</td><td>'+value(stock.independent[i].target)+'</td><td>'+value(r.target)+'</td></tr>').join("")+
   '</tbody></table></div><p>At the same hour, stock expires first, deliveries arrive, scheduled starts take packs and then other departments draw stock. The closing balance includes time until the next queue opens, or until this review for the selected visit. Earlier reports above assume unrestricted stock.</p>'+
   '<div style="overflow:auto"><table><caption>All sites through this review</caption><thead><tr><th>Policy</th><th>Missed starts</th><th>Other packs used</th><th>Other packs short</th><th>Minimum equal delivery</th></tr></thead><tbody id="stockCoverage">'+
   summary(stock.independent,"independent")+summary(stock.carried,"carried")+'</tbody></table></div><p>The minimum is the smallest whole delivery per site per visit that covers every scheduled start and other request through this review. Unassigned encounters have no scheduled starts. This assumes the displayed demand and timing are known.</p>'+
   '<div style="overflow:auto"><table><caption>Local inventory in packs · all requests</caption><thead><tr><th>Week</th><th>Site</th><th>Policy</th><th>Opening</th><th>Received</th><th>Scheduled use</th><th>Other use</th><th>Other packs short</th><th>Expired</th><th>Discarded</th><th>Closing</th><th>Missed starts</th></tr></thead><tbody id="visitLedger">'+
   stock.carried.map((r,i)=>r.ledger.map((s,j)=>[s,stock.independent[i].ledger[j]].map((a,k)=>'<tr><td>'+r.week+'</td><td>'+a.site+'</td><td>'+(k?"Discard":"Keep")+'</td><td>'+[a.opening,a.received,a.used,a.otherUsed,a.otherMissed,a.expired,a.discarded,a.closing,a.missed].join('</td><td>')+'</td></tr>').join("")).join("")).join("")+
   '</tbody></table></div>';
}
function showStockEnsemble(panel,data){
 const n=data.trials.length;
 function row(label,r){
   const available=r.statuses.Available??0;
   return '<tr><th scope="row">'+label+'</th><td>'+available+' of '+n+
     '<div class="bar"><div style="background:#83e4c5;width:'+100*available/n+'%"></div></div></td><td>'+
     Object.entries(r.statuses).filter(([status])=>status!=="Available").map(([status,count])=>status+' '+count).join(" · ")+
     '</td><td>'+r.covered+' of '+n+'</td><td>'+r.missed.join(" / ")+'</td><td>'+r.short.join(" / ")+'</td></tr>';
 }
 panel.innerHTML='<p id="pairedChange">Keeping usable packs made the selected maternal result available in '+data.gains+
   ' additional runs and unavailable in '+data.losses+' runs where discarding had supplied it.</p>'+
   '<div style="overflow:auto"><table><caption>Through this review · 128 fictional runs per policy</caption>'+
   '<thead><tr><th>Policy</th><th>Selected result available</th><th>Other outcomes</th><th>All demand covered</th><th>Missed starts</th><th>Other packs short</th></tr></thead>'+
   '<tbody id="pairedRows">'+row("Discard",data.independent)+row("Keep",data.carried)+'</tbody></table></div>'+
   '<p>Missed starts and pack shortages show the 10th, 50th and 90th percentiles across runs. Coverage counts scheduled starts and competing pack requests across all sites. The minimum deliveries above use fixed demand only. These frequencies reflect invented demand assumptions and have no established predictive accuracy.</p>';
}
function bindDeliveryStudy(panel,chance,compute){
 panel.insertAdjacentHTML("beforeend",
   '<h4>Test equal and site-specific deliveries</h4>'+
   '<p>Choose how many of the first 128 histories must cover every request. Compare equal deliveries with the smallest combined delivery that meets the same target across all sites. Each site gets its chosen quantity every visit. Both plans are then tested on 128 separate histories.</p>'+
   '<label>Required histories <input id="studyTarget" type="number" min="1" max="128" value="122" style="width:6rem"></label> '+
   '<p>Also compare a split with minimum coverage at each site. Each target counts first-set histories with every local request filled. Zero adds no local requirement.</p>'+
   '<div class="controls" id="siteTargets">'+coverageSites.map(k=>'<label>'+k+' histories<input type="number" min="0" max="128" value="128" id="floor'+k+'"></label>').join("")+'</div>'+
   '<label>Shared limit in packs per visit <input id="studyCap" type="number" min="0" max="3000" value="33" style="width:6rem"></label> '+
   '<label>Forecast chance per interval in percent <input id="forecastChance" type="number" min="0" max="100" value="'+chance+'" style="width:6rem"></label> '+
   '<label>Starting weight in intervals <input id="priorWeight" type="number" min="0" max="128" value="4" style="width:6rem"></label> '+
   '<p>Both forecast rules start with the forecast chance. Only the updating rule uses the starting weight. Demand histories use the chance set above.</p>'+
   '<div id="shiftControls"><label><input type="checkbox" id="shiftOn"> Test a sudden change in competing demand</label>'+
   '<div class="controls" style="display:none" id="shiftFields"><label>Site<select id="shiftSite"><option>Ridge</option><option>Harbor</option><option>Valley</option><option>All</option></select></label>'+
   '<label>First changed interval<input id="shiftTick" type="number" min="1" max="10000" value="8"></label>'+
   '<label>Recent intervals to retain<input id="recentWindow" type="number" min="1" max="10000" value="4"></label>'+
   '<label>New chance in percent<input id="shiftChance" type="number" min="0" max="100" value="90"></label></div></div>'+
   '<button id="studyRun" type="button">Compare delivery levels</button><div id="studyResult" aria-live="polite"></div>');
 const field=read("studyTarget"),body=read("studyResult");
 read("priorWeight").oninput=read("forecastChance").oninput=read("studyCap").oninput=read("siteTargets").oninput=field.oninput=()=>{compute(null);body.replaceChildren();};
 read("shiftControls").oninput=()=>{
   read("shiftFields").style.display=read("shiftOn").checked?"grid":"none";
   field.oninput();
 };
 read("studyRun").onclick=()=>{
   body.replaceChildren();
   try{
     const shift=read("shiftOn").checked?{site:read("shiftSite").value,tick:read("shiftTick").valueAsNumber,
       chance:read("shiftChance").valueAsNumber,window:read("recentWindow").valueAsNumber}:null;
     const data=compute(field.valueAsNumber,Object.fromEntries(coverageSites.map(k=>[k,read("floor"+k).valueAsNumber])),read("studyCap").valueAsNumber,read("forecastChance").valueAsNumber,read("priorWeight").valueAsNumber,shift);
     function row(label,s){
       const comparison=key=>s.current[key]+" → "+(s.candidate?.[key]??"—");
       return '<tr><th scope="row">'+label+'</th><td>'+(s.packs??"No fit")+'</td><td>'+(s.below??"—")+
         '</td><td>'+(s.covered??"—")+'</td><td>'+comparison("covered")+'</td><td>'+comparison("available")+'</td></tr>';
     }
     function allocation(label,s){
       const a=s.allocation;
       if(!a)return '<tr><th>'+label+'</th><td colspan="7">No fit</td></tr>';
       const cells=[a.packs.Harbor,a.packs.Valley,a.packs.Ridge,3*s.packs+' → '+a.total,
         a.covered,s.candidate.covered+' → '+s.allocated.covered,s.candidate.available+' → '+s.allocated.available];
       return '<tr><th scope="row">'+label+'</th><td>'+cells.join('</td><td>')+'</td></tr>';
     }
     function protectedRows(label,s){
       if(!s.constrained){
         const failed=coverageSites.filter(k=>s.maximumBySite[k]<data.floors[k]);
         const why=failed.length?failed.map(k=>k+" covers at most "+s.maximumBySite[k]).join(" · "):"Network covers at most "+s.attainable;
         return '<tr><th>'+label+'</th><td colspan="5">No fit · '+why+'</td></tr>';
       }
       const change=(a,b)=>a+" → "+b;
       const line=cells=>'<tr><th scope="row">'+label+'</th><td>'+cells.join("</td><td>")+'</td></tr>';
       return coverageSites.map(k=>line([k,data.floors[k],change(s.allocation.packs[k],s.constrained.packs[k]),
         change(s.initialBySite[k],s.constrainedBySite[k]),
         change(128-s.allocated.shortBySite[k],128-s.limited.shortBySite[k])])).join("")+
         line(["Network",data.target,change(s.allocation.total,s.constrained.total),
           change(s.allocation.covered,s.constrained.covered),change(s.allocated.covered,s.limited.covered)]);
     }
     function capped(label,s){
       const a=s.capped,b=s.budgeted;
       const cells=[a.total,a.reserve,a.gap??"Unattainable",a.deficit,a.covered,b.covered,b.available];
       return '<tr><th scope="row">'+label+'</th><td>'+cells.join('</td><td>')+'</td></tr>';
     }
     function partial(label,s){
       return '<p>'+label+' · '+s.capped.distributed+' packs per visit distributed after coverage ties. Across all 128 second-set histories, '+s.budgeted.totalMissedStarts+' scheduled starts missed and '+s.budgeted.totalOtherShort+' packs short for other departments.</p>';
     }
     function accessRows(label,s){
       const names={budgeted:"Coverage targets",even:"Even split",proportional:"By scheduled starts"};
       function siteCell(r,k){
         const {due,started}=r.sites[k];
         const percent=due?100*started/due:null;
         return '<td>'+r.packs[k]+' packs<br>'+(due?started+' / '+due+
           '<div class="bar"><div style="background:#83e4c5;width:'+percent+'%"></div></div>':'No scheduled starts')+'</td>';
       }
       return s.access.map(r=>'<tr><th scope="row">'+label+' · '+names[r.field]+'</th>'+
         coverageSites.map(k=>siteCell(r,k)).join("")+'<td>'+[r.missed,r.otherShort,r.covered,r.available,
           r.field==="budgeted"?"Reference":r.gained+" gained · "+r.lost+" lost"].join('</td><td>')+'</td></tr>').join("");
     }
     function breakdown(label,s){
       return coverageSites.map(k=>'<tr><th>'+label+'</th><td>'+[k,s.capped.packs[k],data.floors[k],
         s.capped.local[k],128-s.budgeted.shortBySite[k]].join('</td><td>')+'</td></tr>').join("");
     }
     function shortages(label,s){
       if(!s.allocated)return "";
       return '<p>'+label+' · second-set histories with shortages by site · '+
         Object.entries(s.allocated.shortBySite).map(([site,n])=>site+' '+n).join(' · ')+'</p>';
     }
     body.innerHTML='<div style="overflow:auto"><table><caption>Target '+data.target+' of 128 · delivery in packs · all other columns in histories</caption>'+
       '<thead><tr><th>Policy</th><th>Trial delivery</th><th>First set with one fewer pack</th><th>First set covered</th><th>Second set covered · current → trial</th><th>Second set with selected result · current → trial</th></tr></thead>'+
       '<tbody id="studyRows">'+row("Discard",data.independent)+row("Keep",data.carried)+'</tbody></table></div>'+
       '<h4>Equal → site-specific deliveries</h4><div style="overflow:auto"><table><caption>Site quantities and network totals in packs per visit · coverage in histories out of 128</caption>'+
       '<thead><tr><th>Policy</th><th>Harbor</th><th>Valley</th><th>Ridge</th><th>Network total</th><th>First set covered by split</th><th>Second set covered</th><th>Second set with selected result</th></tr></thead>'+
       '<tbody id="allocationRows">'+allocation("Discard",data.independent)+allocation("Keep",data.carried)+'</tbody></table></div>'+
       shortages("Discard",data.independent)+shortages("Keep",data.carried)+
       '<h4>Network target alone → network and site targets</h4><div style="overflow:auto"><table><caption>Delivery per visit and histories covered out of 128</caption>'+
       '<thead><tr><th>Policy</th><th>Scope</th><th>Target</th><th>Packs</th><th>First set</th><th>Second set</th></tr></thead>'+
       '<tbody id="localCoverageRows">'+protectedRows("Discard",data.independent)+protectedRows("Keep",data.carried)+'</tbody></table></div>'+
       '<p>The second set tests the chosen quantities without adjusting them. A site can fall short of its first-set target here. Network coverage counts histories where all three sites met demand together.</p>'+
       '<p>One history may have shortages at several sites. Equal totals favor higher first-set coverage, then fewer packs at Harbor and then Valley.</p>'+
       '<h4>Shared supply limit · '+data.cap+' packs per visit</h4>'+
       '<div style="overflow:auto"><table><caption>Network totals in packs and coverage in histories out of 128</caption>'+
       '<thead><tr><th>Policy</th><th>Sent</th><th>Unused</th><th>Extra packs needed for targets</th><th>Largest first-set shortfall in histories</th><th>First set covered</th><th>Second set covered</th><th>Second set with selected result</th></tr></thead>'+
       '<tbody id="capRows">'+capped("Discard",data.independent)+capped("Keep",data.carried)+'</tbody></table></div>'+
       '<div style="overflow:auto"><table><caption>Site coverage under the shared limit</caption>'+
       '<thead><tr><th>Policy</th><th>Site</th><th>Packs per visit</th><th>Target</th><th>First set</th><th>Second set</th></tr></thead>'+
       '<tbody id="capSites">'+breakdown("Discard",data.independent)+breakdown("Keep",data.carried)+'</tbody></table></div>'+
       partial("Discard",data.independent)+partial("Keep",data.carried)+
       '<p>If the limit allows, the simulation uses the smallest split meeting all targets. Otherwise it minimizes the largest shortfall across the network and sites, then favors more fully covered network histories and then more covered site histories. Remaining packs go to sites below target, starting with the lowest coverage and then the lowest stock. This rule can leave some sites with few or no packs.</p>'+
       '<h4>Who gets a scheduled start?</h4>'+
       '<p>Within each policy, all three splits send the same total as the shared-limit plan. The even split divides it as equally as possible. The proportional split uses scheduled counts through this review. Both use largest remainders, breaking ties in Harbor, Valley, Ridge order.</p>'+
       '<div style="overflow:auto"><table><caption>Second set · packs per visit and supplied starts / scheduled starts across 128 histories</caption>'+
       '<thead><tr><th>Policy and split</th><th>Harbor</th><th>Valley</th><th>Ridge</th><th>Missed starts</th><th>Other packs short</th><th>Histories fully covered</th><th>Selected result available</th><th>Selected result change</th></tr></thead>'+
       '<tbody id="partialAccessRows">'+accessRows("Discard",data.independent)+accessRows("Keep",data.carried)+'</tbody></table></div>'+
       '<p>Gains and losses compare the selected result with the coverage-target split in each matching history. Bars show the fraction of scheduled starts supplied at each site. They exclude unassigned encounters and do not measure health outcomes.</p>'+
       '<h4>Adjust each delivery at dispatch</h4>'+
       '<p>Start with the coverage-target split. Compare usable stock and incoming packs with scheduled starts through the review. Redirect one incoming pack at a time from the largest surplus to the largest shortage. Existing stock stays at its site. This rule assumes the schedule is known and cannot see future competing requests.</p>'+
       '<div id="redirectComparison"></div>'+
       '<p>Unattainable means that even 1,000 packs per site would miss a target under these timing assumptions.</p>'+
       '<p>No fit means the target was unreachable through 1,000 packs per site per visit. The second set uses the same hypothetical demand model. Reusing the seed repeats both sets. These counts do not establish hospital supply requirements.</p>';
     if(data.change)showDemandChange(body,data);
     showRedirects(data);
   }catch(error){body.textContent=error.message;}
 };
}
function showRedirects(data){
 const panel=read("redirectComparison");
 function row(label,s,expire=false){
   const fixed=expire==="learned"?s.projected:expire==="projected"?s.expiration:expire?s.adaptive:s.access[0];
   const adjusted=expire==="learned"?s.learned:expire==="projected"?s.projected:expire?s.expiration:s.adaptive;
   const cells=[adjusted.changed+" of "+s.adaptive.deliveries,...coverageSites.map(k=>
     fixed.sites[k].started+" → "+adjusted.sites[k].started),
     ...["missed","otherShort","covered","available"].map(k=>fixed[k]+" → "+adjusted[k])];
   return '<tr><th>'+label+'</th><td>'+cells.join("</td><td>")+"</td></tr>";
 }
 panel.innerHTML='<div style="overflow:auto"><table><caption>Coverage targets → adjusted deliveries · all 128 second-set histories</caption>'+
   '<thead><tr><th>Policy</th><th>Deliveries changed</th><th>Harbor starts</th><th>Valley starts</th><th>Ridge starts</th><th>Missed starts</th><th>Other packs short</th><th>Fully covered histories</th><th>Selected result available</th></tr></thead>'+
   '<tbody id="redirectRows">'+row("Discard",data.independent)+row("Keep",data.carried)+'</tbody></table></div>'+
   '<p>Stock usable at dispatch can expire before a scheduled start. A change may improve network totals while reducing access at one site.</p>'+
   '<h4>Check expiration at scheduled start times</h4>'+
   '<p>Match carried stock to appointments in expiration order. Only count appointments before the incoming packs expire when redirecting deliveries. Both rules ignore future competing requests. The second rule can improve individual access while leaving more starts unfilled elsewhere.</p>'+
   '<div style="overflow:auto"><table><caption>Dispatch count → expiration check · 128 second-set histories</caption>'+
   '<thead><tr><th>Policy</th><th>Different deliveries</th><th>Harbor starts</th><th>Valley starts</th><th>Ridge starts</th><th>Missed starts</th><th>Other packs short</th><th>Fully covered histories</th><th>Selected result available</th></tr></thead>'+
   '<tbody id="expirationDispatchRows">'+row("Discard",data.independent,true)+row("Keep",data.carried,true)+'</tbody></table></div>'+
   '<h4>Allow for competing requests</h4>'+
   '<p>Forecast chance · '+data.forecastChance+' percent. For each site, add fixed competing requests and round cumulative expected extras to whole packs within each visit. Only requests before the delivery expires enter the estimate. At the same hour, scheduled starts take priority.</p>'+
   '<div style="overflow:auto"><table><caption>Expiration check → competing demand forecast · 128 second-set histories</caption>'+
   '<thead><tr><th>Policy</th><th>Different deliveries</th><th>Harbor starts</th><th>Valley starts</th><th>Ridge starts</th><th>Missed starts</th><th>Other packs short</th><th>Fully covered histories</th><th>Selected result available</th></tr></thead>'+
   '<tbody id="forecastDispatchRows">'+row("Discard",data.independent,"projected")+row("Keep",data.carried,"projected")+'</tbody></table></div>'+
   '<p id="forecastErrors">Summed across sites, visits and histories, forecasts fell short by '+data.carried.projected.under+' packs where too low and exceeded demand by '+data.carried.projected.over+' packs where too high. These errors describe requests, regardless of stock availability.</p>'+
   '<h4>Update estimates from earlier requests</h4>'+
   '<p>At dispatch, each site combines its starting estimate, weighted as '+data.prior+' intervals, with earlier intervals from this history. An event means extra packs were requested, even if none were supplied. With zero extra packs or no observations, the starting estimate remains in effect.</p>'+
   '<div style="overflow:auto"><table><caption>Fixed forecast → updated estimate · 128 second-set histories</caption>'+
   '<thead><tr><th>Policy</th><th>Different deliveries</th><th>Harbor starts</th><th>Valley starts</th><th>Ridge starts</th><th>Missed starts</th><th>Other packs short</th><th>Fully covered histories</th><th>Selected result available</th></tr></thead>'+
   '<tbody id="learningRows">'+row("Discard",data.independent,"learned")+row("Keep",data.carried,"learned")+'</tbody></table></div>'+
   '<p id="learningError">Total absolute error in packs · '+(data.carried.projected.under+data.carried.projected.over)+' → '+(data.carried.learned.under+data.carried.learned.over)+'. Errors are summed by visit and site before combining histories. The same requests apply to both stock policies.</p>'+
   '<div class="controls"><label>Stock policy<select id="redirectPolicy"><option value="carried">Keep</option><option value="independent">Discard</option></select></label>'+
   '<label>Second-set history<select id="redirectTrial"></select></label></div><div id="redirectTrace"></div><div id="expirationTrace"></div><div id="forecastTrace"></div><div id="learningTrace"></div>';
 const policy=read("redirectPolicy"),trial=read("redirectTrial");
 function draw(){
   const key=policy.value,base=data[key].capped.packs;
   const run=data.evaluation[Number(trial.value)][key];
   read("learningTrace").innerHTML='<p>Selected result · fixed forecast '+run.projected.status+' → updated estimate '+run.learned.status+'</p>'+
     '<div style="overflow:auto"><table><caption>Evidence before dispatch · actual demand shown retrospectively</caption>'+
     '<thead><tr><th>Week</th><th>Site</th><th>Events / prior intervals</th><th>Updated chance</th><th>Forecast packs · fixed → updated</th><th>Actual packs</th><th>Sent · fixed → updated</th></tr></thead><tbody>'+
     run.learned.decisions.map((d,i)=>coverageSites.map(k=>{
       const w=d.windows[k],h=w.history,prior=run.projected.decisions[i];
       return '<tr><td>'+[d.week,k,h.events+' / '+h.intervals,h.percent.toFixed(1)+'%',prior.windows[k].expected+' → '+w.expected,w.actual,prior.packs[k]+' → '+d.packs[k]].join('</td><td>')+'</td></tr>';
     }).join("")).join("")+'</tbody></table></div>';
   read("forecastTrace").innerHTML='<p>Selected result · expiration check '+run.expiration.status+' → competing demand forecast '+run.projected.status+'</p>'+
     '<div style="overflow:auto"><table><caption>Competing requests in packs · actual counts shown after replay</caption>'+
     '<thead><tr><th>Week</th><th>Site</th><th>Forecast</th><th>Actual</th><th>Sent · expiration → forecast</th></tr></thead><tbody>'+
     run.projected.decisions.map((d,i)=>coverageSites.map(k=>{
       const w=d.windows[k];
       return '<tr><td>'+[d.week,k,w.expected,w.actual,run.expiration.decisions[i].packs[k]+' → '+d.packs[k]].join('</td><td>')+'</td></tr>';
     }).join("")).join("")+'</tbody></table></div>';
   read("expirationTrace").innerHTML='<p>Selected result · dispatch count '+run.adaptive.status+' → expiration check '+run.expiration.status+'</p>'+
     '<div style="overflow:auto"><table><caption>Expiration check · projections at dispatch before competing demand</caption>'+
     '<thead><tr><th>Week</th><th>Site</th><th>Usable packs</th><th>Carried packs matched</th><th>Carried packs expiring by last start</th><th>Starts at or after new stock expires</th><th>Sent · count → expiration check</th></tr></thead><tbody>'+
     run.expiration.decisions.map((d,i)=>coverageSites.map(k=>{
       const w=d.windows[k];
       return '<tr><td>'+[d.week,k,d.usable[k],w.matched,w.expired,w.late,run.adaptive.decisions[i].packs[k]+' → '+d.packs[k]].join('</td><td>')+'</td></tr>';
     }).join("")).join("")+'</tbody></table></div>';
   read("redirectTrace").innerHTML='<p>Selected result · '+run.budgeted.status+' → '+run.adaptive.status+'</p>'+
     '<div style="overflow:auto"><table><caption>Dispatch by visit · stock and deliveries in packs</caption>'+
     '<thead><tr><th>Visit week</th><th>Site</th><th>Usable at dispatch</th><th>Scheduled starts</th><th>Planned → sent</th></tr></thead><tbody>'+
     run.adaptive.decisions.map(d=>coverageSites.map(k=>'<tr><td>'+d.week+'</td><td>'+k+'</td><td>'+d.usable[k]+'</td><td>'+d.scheduled[k]+'</td><td>'+base[k]+' → '+d.packs[k]+'</td></tr>').join("")).join("")+'</tbody></table></div>';
 }
 function choices(){
   const key=policy.value,base=data[key].capped.packs;
   const changed=t=>t[key].adaptive.decisions.some(d=>coverageSites.some(k=>d.packs[k]!==base[k]));
   const different=t=>t[key].expiration.decisions.some((d,i)=>coverageSites.some(k=>d.packs[k]!==t[key].adaptive.decisions[i].packs[k]));
   trial.replaceChildren(...data.evaluation.map(t=>new Option((t.trial+1)+(changed(t)?" · changed":"")+(different(t)?" · expiration differs":""),t.trial)));
   trial.value=String(data.evaluation.find(different)?.trial??data.evaluation.find(changed)?.trial??0);
   draw();
 }
 policy.onchange=choices;trial.onchange=draw;choices();
}
function showDemandChange(panel,data){
 const c=data.change;
 const timing=!c.reached?"The change falls after this review.":!c.extra?"Extra packs are zero, so no change is observable.":
   c.firstUpdate===null?"No later dispatch can use these observations.":"The first dispatch that can use observations from this interval is week "+c.firstUpdate+".";
 function rows(label,policy){
   return [["Fixed",policy.projected,policy.stress.fixed],["Updating",policy.learned,policy.stress.learned]].map(([rule,a,b])=>{
     const fields=["missed","otherShort","covered","available"].map(k=>a[k]+" → "+b[k]);
     return '<tr><th>'+label+' · '+rule+'</th><td>'+[...fields,(a.under+a.over)+' → '+(b.under+b.over)].join('</td><td>')+'</td></tr>';
   }).join("");
 }
 function response(v){
   if(!c.extra||c.initial===c.chance)return "No observable change";
   if(!c.reached)return "Change after review";
   return v?"Week "+v.week+" · "+v.hours+" hours":"Not reached by review";
 }
 function recent(label,s){
   const a=s.stress.learned,b=s.stress.recent;
   const cells=["missed","otherShort","covered","available"].map(k=>a[k]+" → "+b[k]);
   return '<tr><th>'+label+'</th><td>'+[s.learned.missed+" → "+s.stress.recentBaseline.missed,...cells,
     (a.under+a.over)+" → "+(b.under+b.over)].join("</td><td>")+"</td></tr>";
 }
 panel.insertAdjacentHTML("beforeend",'<h4>Demand change without advance warning</h4>'+
   '<p id="shiftTiming">'+(c.site==="All"?"All sites":c.site)+' · '+c.initial+'% → '+c.chance+'% from interval '+c.tick+' (hour '+c.hour+' from gestational week zero). '+timing+'</p>'+
   '<div style="overflow:auto"><table><caption>Original → changed demand · same 128 second-set histories and initial allocations</caption>'+
   '<thead><tr><th>Policy and forecast</th><th>Missed starts</th><th>Other packs short</th><th>Fully covered histories</th><th>Selected result available</th><th>Absolute error in packs</th></tr></thead><tbody id="shiftRows">'+
   rows("Discard",data.independent)+rows("Keep",data.carried)+'</tbody></table></div>'+
   '<div style="overflow:auto"><table><caption>Mean estimated event chance at dispatch · selected sites across histories</caption>'+
   '<thead><tr><th>Week</th><th>Original</th><th>Changed</th></tr></thead><tbody id="shiftVisits">'+
   c.visits.map(v=>'<tr><td>'+v.week+'</td><td>'+v.before.toFixed(1)+'%</td><td>'+v.after.toFixed(1)+'%<div class="bar"><div style="background:#83e4c5;width:'+v.after+'%"></div></div></td></tr>').join("")+
   '</tbody></table></div><p>Only this comparison changes the simulated event chance. Both rules see current stock. The individual trace retains the original demand.</p>'+
   '<h4>Does a shorter history help?</h4>'+
   '<p>The recent rule uses up to '+c.window+' previous intervals at each site, with the same starting weight as the full history. Both rules use the same paired demand draws.</p>'+
   '<div style="overflow:auto"><table><caption>Full history → recent history · 128 runs per policy</caption>'+
   '<thead><tr><th>Policy</th><th>Original missed starts</th><th>Changed missed starts</th><th>Other packs short after change</th><th>Fully covered after change</th><th>Selected result after change</th><th>Absolute error in packs after change</th></tr></thead>'+
   '<tbody id="recentRows">'+recent("Discard",data.independent)+recent("Keep",data.carried)+'</tbody></table></div>'+
   '<p>Response time starts at the changed interval. It ends at the first later dispatch where the mean estimate moves at least halfway toward the size of the imposed change, relative to matching runs without the change. A faster response can still miss more starts.</p>'+
   '<p id="responseTime">Full history · '+response(c.halfway.full)+'<br>Recent history · '+response(c.halfway.recent)+'</p>'+
   '<div style="overflow:auto"><table><caption>Mean event estimates by dispatch · original → changed demand</caption>'+
   '<thead><tr><th>Week</th><th>Full history</th><th>Recent history</th></tr></thead><tbody id="responseVisits">'+
   c.visits.map(v=>'<tr><td>'+v.week+'</td><td>'+v.before.toFixed(1)+'% → '+v.after.toFixed(1)+'%</td><td>'+v.recentBefore.toFixed(1)+'% → '+v.recentAfter.toFixed(1)+'%</td></tr>').join("")+'</tbody></table></div>');
}

function delayBandChart(d){
 const rows=d.selected.forecasts.filter(r=>r.band);
 if(!rows.length||!d.scanSpread)return "";
 const comparison=r=>d.combine?r.latest:r.fixed;
 const label=d.combine?"latest only":"fixed scan";
 const end=rows.flatMap(r=>[r.band.low,r.band.high,comparison(r).low,comparison(r).high,r.mean]);
 const min=Math.floor(Math.min(...end)),max=Math.ceil(Math.max(...end));
 const x=v=>84+298*(v-min)/Math.max(1,max-min);
 const line=(b,y,c)=>'<line x1="'+x(b.low)+'" x2="'+x(b.high)+'" y1="'+y+'" y2="'+y+'" stroke="'+c+'" stroke-width="6" stroke-linecap="round"/>';
 return '<figure style="margin:16px 0"><figcaption>Selected schedule · fully covered weeks · millimetres</figcaption>'+
   '<svg style="width:100%;max-width:600px" viewBox="0 0 414 '+(44+rows.length*46)+'" role="img" aria-label="Selected schedule intervals. Upper blue bars include scan spread. Lower gold bars show '+label+'. Values are in the table.">'+
   '<g font-size="15" fill="#bed0cf"><text x="84" y="20" text-anchor="middle">'+min+'</text><text x="382" y="20" text-anchor="middle">'+max+'</text>'+
   rows.map((r,i)=>{
     const y=49+i*46;
     return '<text x="2" y="'+(y+5)+'">Week '+r.week+'</text>'+line(r.band,y-6,"#70cfe6")+line(comparison(r),y+6,"#ffc289")+
       '<path stroke="white" stroke-width="2" d="M'+x(r.mean)+' '+(y-13)+'v26"/>';
   }).join("")+'</g></svg><figcaption>Upper blue · with scan spread &nbsp; Lower gold · '+label+' &nbsp; White mark · blue centre</figcaption></figure>';
}
function showReportDelays(d){
 const range=b=>b.low.toFixed(1)+"–"+b.high.toFixed(1);
 const cell=f=>f.mean===null?"Unavailable ("+f.count+"/"+d.total+" covered)":
   f.mean.toFixed(1)+"<br>"+range(f.band)+
   (d.combine?"<br>Latest only · "+f.latestMean.toFixed(1)+" ("+range(f.latest)+")":"")+(d.scanSpread?"<br>Fixed scan · "+range(f.fixed):"");
 const errors=c=>c.count?c.combined.toFixed(2)+" / "+c.latest.toFixed(2)+"<br>"+c.count+" of "+d.total+" scored":"Unscored";
 function checkText(c){
   if(!c)return "";
   if(!c.estimate)return "<br>"+c.status;
   const point=p=>p.mean.toFixed(2)+" ("+range(p)+")";
   return "<br>Earlier weeks · "+c.estimate.inputs.join(", ")+"<br>Combined · "+point(c.estimate.combined)+
     "<br>Latest only · "+point(c.estimate.latest)+"<br>"+(c.status==="Scored"?"Withheld reading · "+c.observed:c.status);
 }
 const detail=p=>p.status+" · "+(p.anchor?"week "+p.anchor.week:"no anchor")+
   (p.trace?.length?'<details><summary>Scan updates</summary>'+p.trace.map(t=>
      'Week '+t.week+' · reading '+t.observed+' · '+(t.reset?'restart':t.predicted===null?'initial':'prediction '+t.predicted.toFixed(2)+' · reading weight '+(100*t.weight).toFixed(1)+'%')+
      ' · estimate '+t.mean.toFixed(2)+' · standard deviation '+t.spread.toFixed(2)).join('<br>')+'</details>':"")+
   checkText(p.check)+p.forecast.map(f=>"<br>Week "+f.week+" · "+f.center.toFixed(1)+" ("+f.low.toFixed(1)+"–"+f.high.toFixed(1)+")").join("");
 const fraction=n=>n+"/"+d.total+" ("+(100*n/d.total).toFixed(1)+"%)";
 const exposure=g=>g.held?'<br>Held weeks · '+(g.held.join(", ")||"none")+'<br>Earlier weeks visible · '+(g.visible.join(", ")||"none"):"";
 read("delayResults").innerHTML='<p>'+d.patterns+(d.patterns===1?' earlier hold pattern × ':' earlier hold patterns × ')+(d.maxHours+1)+' current delays = '+d.total+' paired histories</p>'+delayBandChart(d)+'<div style="overflow:auto"><table><caption>Current reading and future centres in millimetres</caption>'+
   '<thead><tr><th>At review</th><th>Separate plans</th><th>Selected schedule</th></tr></thead><tbody>'+
   '<tr><th>Reading available</th><td>'+fraction(d.baseline.available)+'</td><td>'+fraction(d.selected.available)+'</td></tr>'+
   '<tr><th>No usable scan</th><td>'+fraction(d.baseline.withoutAnchor)+'</td><td>'+fraction(d.selected.withoutAnchor)+'</td></tr>'+
   d.baseline.forecasts.map((f,i)=>'<tr><th>Week '+f.week+'</th><td>'+cell(f)+'</td><td>'+cell(d.selected.forecasts[i])+'</td></tr>').join("")+
   '</tbody></table></div><p>Each centre averages forecasts across delays. Its range shows pooled 10th and 90th percentiles, weighting paths by the number of delays in each group. Latest only uses the same scan spread without earlier updates. Fixed scan uses the same delays with zero measurement spread. If any delay lacks a forecast for that week, the table shows coverage instead. Different starting weeks can leave gaps even when every history has a usable scan. Below, parentheses show the 10th and 90th percentiles of 2,000 simulated paths within each delay group.</p>'+
   (d.combine?'<section id="visitScore"><h3>Withhold the current reading</h3><p>Only readings released before the visit starts enter this reconstruction. Errors compare the two estimates with the same fictional reading once released. Repeated delays are scenarios for one visit, not independent observations.</p>'+
   '<div style="overflow:auto"><table><caption>Mean absolute error in millimetres · combined / latest only</caption><thead><tr><th>Separate plans</th><th>Selected schedule</th></tr></thead><tbody><tr><td>'+errors(d.baseline.check)+'</td><td>'+errors(d.selected.check)+'</td></tr></tbody></table></div>'+
   '<p>Below, the two pre-visit ranges include measurement noise on the withheld scan. They use the model’s normal 10th and 90th percentiles.</p></section>':"")+
   '<div style="overflow:auto"><table><caption>Report status, latest scan and forecasts in millimetres</caption><thead><tr><th>Extra hours</th><th>Separate plans</th><th>Selected schedule</th></tr></thead><tbody>'+
   d.groups.map(g=>'<tr><th>'+g.from+'–'+g.to+exposure(g)+'</th><td>'+detail(g.baseline)+'</td><td>'+detail(g.selected)+'</td></tr>').join("")+
   '</tbody></table></div>';
}

function drawCalendarFutures(panel,futures,metric,scores,projectJoint){
 const rows=futures.people.flatMap(p=>p.updates.map(u=>({...u,id:p.id})));
 const active=rows.filter(r=>r.points.length);
 panel.insertAdjacentHTML("beforeend",'<h3>Possible growth paths after each report</h3>'+
   '<p id="futureSummary">'+active.length+' projections across '+futures.people.length+' histories. Each projection uses 2,000 simulated paths. Only measurements released by the issue hour enter the estimate. Hours start at each pregnancy\'s week zero. No projection is drawn without a visible measurement and a future grid point through week 40.</p>');
 if(!active.length)return;
 panel.insertAdjacentHTML("beforeend",'<label>Profile, pair and issue hour<select id="futureIssue">'+active.map((r,i)=>'<option value="'+i+'">'+r.id+' at hour '+r.issued+'</option>').join("")+'</select></label><div id="futureChart"></div><h3>Three measurements on the same paths</h3><label>Growth correlation, unitless<select id="calendarCorrelation"><option value="0">0</option><option value="0.5" selected>0.5</option><option value="0.9">0.9</option><option value="1">1</option></select></label><div id="jointCalendarResult" aria-live="polite"></div>');
 const selector=panel.querySelector("#futureIssue");
 function draw(){
   const r=active[selector.selectedIndex],points=r.points;
   const revision=r.revision,targets=revision?.targets??[];
   const values=points.flatMap(p=>[p.low,p.high]).concat(r.samples.flat(),targets.map(t=>t.previous));
   const min=Math.min(...values)-1,max=Math.max(...values)+1;
   const x=i=>48+460*(i+.5)/points.length,y=v=>168-148*(v-min)/(max-min);
   const line=(a,color,width)=>'<polyline fill="none" stroke="'+color+'" stroke-width="'+width+'" points="'+a.map((v,i)=>x(i)+','+y(v)).join(" ")+'"/>';
   const chart='<svg role="img" aria-label="Projected size in millimetres by pregnancy week" viewBox="0 0 540 210" style="width:100%;max-width:700px;background:#102535">'+
     points.map((p,i)=>'<path stroke="#285970" stroke-width="'+Math.min(46,350/points.length)+'" d="M'+x(i)+' '+y(p.low)+'V'+y(p.high)+'"/><text fill="white" x="'+x(i)+'" y="194" text-anchor="middle">'+p.week+'</text>').join("")+
     targets.map(t=>{
       const cx=x(points.findIndex(p=>p.week===t.week));
       return '<path stroke="#efabd1" stroke-width="2" stroke-dasharray="3 2" d="M'+cx+' '+y(t.previous)+'V'+y(t.current)+'"/><circle class="previousCenter" cx="'+cx+'" cy="'+y(t.previous)+'" r="6" stroke="#efabd1" stroke-width="2" fill="none"/>';
     }).join("")+
     r.samples.map(a=>line(a,"#76babc",1)).join("")+line(points.map(p=>p.center),"#ffce76",3)+
     points.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(p.center)+'" r="4" fill="#ffce76"/>').join("")+
     [min,max].map(v=>'<text x="4" y="'+(y(v)+5)+'" fill="white">'+v.toFixed(0)+'</text>').join("")+'</svg>';
   panel.querySelector("#futureChart").innerHTML='<p>Input weeks '+r.inputs.join(", ")+'. '+r.inside+' of 2,000 paths stayed inside every displayed pointwise 80% interval.</p>'+
     '<p>'+metric+' in millimetres by pregnancy week. Gold shows the center. Blue bars show intervals. Teal lines connect 12 sample paths when multiple weeks are available.</p>'+chart+
     '<table><thead><tr><th>Week</th><th>Center</th><th>Lower</th><th>Upper</th></tr></thead><tbody>'+points.map(p=>'<tr><td>'+p.week+'</td><td>'+p.center.toFixed(1)+'</td><td>'+p.low.toFixed(1)+'</td><td>'+p.high.toFixed(1)+'</td></tr>').join("")+'</tbody></table>';
   const signed=v=>(v>0?"+":"")+v.toFixed(2);
   const description=!revision?"First report for this synthetic history.":'Since hour '+revision.previousIssue+', new readings in millimetres arrived for '+revision.readings.map(v=>'week '+v.week+' ('+v.observed.toFixed(2)+')').join(", ")+'.';
   panel.querySelector("#futureChart").insertAdjacentHTML("beforeend",'<section id="individualRevision" aria-live="polite"><h4>What changed since the previous report?</h4><p>'+description+'</p>'+
     (!revision?'':!targets.length?'<p>No matching future weeks on the two forecast grids. No values were interpolated.</p>':
       '<p>Pink rings mark earlier centers for the same pregnancy week. Changes compare forecast centers in millimetres. The 80% interval widths also reflect sampling variation.</p>'+
       '<div style="overflow:auto"><table><caption>Forecast revisions in millimetres</caption><thead><tr><th>Week</th><th>Earlier</th><th>Current</th><th>Change</th><th>Earlier width</th><th>Current width</th></tr></thead><tbody id="individualRevisionRows">'+
       targets.map(t=>'<tr>'+[t.week,t.previous.toFixed(2),t.current.toFixed(2),signed(t.change),t.previousWidth.toFixed(2),t.currentWidth.toFixed(2)].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>')+'</section>');
   const box=panel.querySelector("#individualRevision");
   if(!scores){
     box.insertAdjacentHTML("beforeend","<p>Choose logistic histories to compare revisions with the underlying simulated curve.</p>");
     return;
   }
   const matched=scores.rows.filter(x=>x.id===r.id&&x.issued===r.issued);
   box.insertAdjacentHTML("beforeend",'<details id="curveAudit"><summary>Retrospective check against the simulated growth curve</summary>'+
     '<p>Uses synthetic future sizes without reading noise, including weeks without scans. These values are excluded from forecasting. Counts pool all profiles and report times for this measurement. Multiple targets can belong to one pregnancy.</p>'+
     '<p id="curveCounts">'+scores.rows.length+' matched targets. Of '+scores.narrower+' narrower intervals, '+scores.closer+' centers moved closer, '+scores.farther+' moved farther away and '+(scores.narrower-scores.closer-scores.farther)+' stayed equally close.</p>'+
     (!matched.length?'<p>No matched targets for this report.</p>':
       '<div style="overflow:auto"><table><caption>Selected report · absolute errors in millimetres</caption><thead><tr><th>Week</th><th>Simulated size</th><th>Earlier error</th><th>Current error</th><th>Narrower</th></tr></thead><tbody id="curveRows">'+
       matched.map(x=>'<tr>'+[x.week,x.size.toFixed(2),x.before.toFixed(2),x.after.toFixed(2),x.narrower?"Yes":"No"].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>')+'</details>');
 }
 const knob=panel.querySelector("#calendarCorrelation");
 function compare(){
   const result=projectJoint(active[selector.selectedIndex],Number(knob.value));
   const box=panel.querySelector("#jointCalendarResult");
   if(!result){box.textContent="No supported joint forecast for this issue.";return;}
   box.innerHTML='<p>Compare independent growth with the selected correlation across head circumference, abdominal circumference and femur length. Each row counts paths inside all three measurement intervals at that week, out of 2,000. Starting errors remain independent. The correlation is hypothetical.</p>'+
     '<div style="overflow:auto"><table><caption>Joint path counts and one linked example in millimetres</caption><thead><tr><th>Week</th><th>Independent</th><th>Linked</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody id="jointCalendarRows">'+
     result.linked.map((p,i)=>'<tr>'+[p.week,result.independent[i].inside,p.inside,...result.samples[0][i].map(v=>v.toFixed(1))].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 }
 knob.onchange=compare;
 selector.onchange=()=>{draw();compare();};
 compare();
 draw();
}

function drawCalendarPopulation(panel,c,series,step,publish,saveReviews){
 panel.insertAdjacentHTML("beforeend",'<h3>Joint forecasts across pregnancies</h3>'+
   '<div class="controls"><label>Review week on the first Aster calendar<select id="populationWeek">'+
   c.rows.map(r=>'<option value="'+r.now+'">'+r.week+'</option>').join("")+'</select></label>'+
   '<label>Population growth correlation, unitless<select id="populationRho"><option>0</option><option selected>0.5</option><option>0.9</option><option>1</option></select></label></div>'+
   '<p>Each pregnancy contributes its latest available forecast at the review hour. Future weeks show the share of paths inside all three modeled 80% intervals. Each contributing pregnancy supplies 2,000 paths. Counts change as forecast grids end. These are measurement projections, not appointment counts.</p>'+
   '<div id="populationResults" aria-live="polite"></div>');
 const week=panel.querySelector("#populationWeek"),rho=panel.querySelector("#populationRho"),box=panel.querySelector("#populationResults");
 week.selectedIndex=c.rows.length-1;
 function refresh(){
   publish(null);
   const p=calendarPopulation(c,series,+week.value,step,+rho.value);
   const counts=new Map();
   for(const h of p.people)counts.set(h.status,(counts.get(h.status)??0)+1);
   const pct=(n,d)=>(100*n/d).toFixed(2)+"%";
   box.innerHTML='<p id="populationCounts">'+p.people.length+' histories at calendar hour '+p.now+' &middot; '+[...counts].map(([label,count])=>label+' '+count).join(" &middot; ")+'</p>'+
     (p.groups.length?'<div style="overflow:auto"><table><caption>Joint interval coverage in simulated paths</caption><thead><tr><th>Calendar week</th><th>Pregnancies</th><th>Paths</th><th>Independent</th><th>Linked</th></tr></thead><tbody id="populationRows">'+
     p.groups.map(g=>'<tr>'+[g.week,g.people,g.paths,pct(g.independent,g.paths),pct(g.linked,g.paths)].map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>':'<p>No future points at this review.</p>');
   box.insertAdjacentHTML("beforeend",'<button type="button" id="runReviews">Compare weekly reviews through this week</button><div id="reviewChanges"></div>');
   box.querySelector("#runReviews").onclick=()=>{
     const history=populationRevisions(c,series,p.now,step,p.rho);
     saveReviews(history);
     const result=box.querySelector("#reviewChanges");
     if(!history.reviews.length){result.textContent="No earlier review.";return;}
     result.innerHTML='<p>Each count represents one pregnancy and target week. A new report can replace a forecast for the same target or shift its grid. Added and removed targets are separate from targets that elapsed. Mean absolute shifts compare centers only for matched targets with a newer report. A dash means no such comparison.</p>'+
       '<div style="overflow:auto"><table><caption>Weekly forecast changes and mean absolute shifts in millimetres</caption><thead><tr><th>Review week</th><th>Added</th><th>Removed</th><th>Elapsed</th><th>Same issue</th><th>New issue</th><th>Head circumference</th><th>Abdominal circumference</th><th>Femur length</th></tr></thead><tbody id="revisionRows">'+
       history.reviews.map(r=>'<tr>'+[r.week,r.added,r.removed,r.elapsed,r.retained,r.changes.length,...(r.meanAbsolute?.map(x=>x.toFixed(2))??["-","-","-"])].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
     const value=x=>x===null?"-":x.toFixed(2);
     result.insertAdjacentHTML("beforeend",'<h3>Did the newer forecasts get closer?</h3>'+
       '<p>Only synthetic measurements released by the selected review are scored. Grid pairs compare consecutive revisions at exactly matching visits. Scheduled pairs separately reconstruct the first and last supported predictions before each visit, regardless of grid spacing. A dash means no scored pairs.</p>'+
       '<div style="overflow:auto"><table><caption>Mean absolute error in millimetres</caption><thead><tr><th>Measurement</th><th>Pairs</th><th>Scored</th><th>Earlier</th><th>Later</th><th>Closer</th><th>Farther</th><th>Tied</th></tr></thead><tbody id="revisionScores">'+
       history.scores.flatMap(s=>["grid","scheduled"].map(k=>{
         const a=s[k];
         return '<tr>'+[s.metric,k,a.n,value(a.before),value(a.after),a.better,a.worse,a.tied].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
       })).join("")+'</tbody></table></div>'+
       '<p>Grid exclusions by measurement &middot; '+history.scores.map(s=>s.metric+' '+s.grid.noVisit+' without a visit, '+s.grid.unreleased+' without a visible reading').join(" &middot; ")+'. These paired errors describe the synthetic histories only.</p>');
   };
   publish(p);
 }
 week.onchange=rho.onchange=refresh;
 refresh();
}

function showCalendarSchedules(box,result){
 const value=n=>n===null?"-":n.toFixed(2);
 box.innerHTML='<button type="button" id="runBiasStudy">Test forecast corrections on separate histories</button><button type="button" id="runCalendarAdaptive">Compare adaptive corrections on matched visits</button><div id="calendarAdaptiveResult"></div><div id="biasResult"></div><h3>Forecast error at pregnancy week 32</h3><p>This separate experiment samples the same synthetic logistic curves at four visits, including weeks without template readings. It keeps the four visit plans in order and fixes background bookings in calendar time. Each schedule rebuilds the shared queue when enabled.</p>'+
   '<p>Eligible histories have a released target and at least two supported earlier forecasts. Error averages use only pregnancies eligible under all three schedules. The last forecast can use different input weeks across schedules. A dash means there are no matched histories. Waiting hours cover all '+result.people+' histories. These fictional schedules have no clinical interpretation.</p>'+
   '<div style="overflow:auto"><table><caption>Mean absolute error in millimetres at the last visit</caption><thead><tr><th>Measurement</th><th>Visit weeks</th><th>Eligible</th><th>Matched</th><th>First forecast</th><th>Last forecast</th><th>Extra waiting hours</th></tr></thead><tbody id="scheduleRows">'+
   result.matched.flatMap(m=>m.summaries.map((s,i)=>'<tr>'+[m.metric,result.schedules[i].weeks.join(", "),s.eligible,m.ids.length,value(s.earlier),value(s.later),result.schedules[i].wait].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>';
}

function showCalendarBias(box,study){
 const fmt=v=>v===null?"-":v.toFixed(2);
 box.innerHTML='<h3>Does a correction transfer?</h3>'+
   '<p>For each schedule and measurement, seeds 0 through 49 fit a constant offset to the last forecast using the median observed minus predicted value. Seeds 1000 through 1049 test the frozen offset. These seed ranges replace the history seed for this experiment. The simulator keeps its original forecasts.</p>'+
   '<p>The first test uses new logistic histories under the same schedules. Transfer uses the original visit templates and growth increments at week 32, changing both model and schedule. Transfer reuses the same comparison cases across offsets. Signed error is forecast minus reading. All other errors are mean absolute errors. A dash means insufficient data.</p>'+
   '<div style="overflow:auto"><table><caption>Week 32 prediction errors and offsets in millimetres</caption><thead><tr><th>Measurement</th><th>Weeks</th><th>Fit count</th><th>Offset</th><th>Test count</th><th>Signed error</th><th>Original</th><th>Adjusted</th><th>Transfer count</th><th>Original</th><th>Adjusted</th></tr></thead><tbody id="biasRows">'+
   study.results.map(r=>'<tr>'+[r.metric,r.weeks.join(", "),r.trainingCount,fmt(r.offset),r.test.n,fmt(r.test.bias),fmt(r.test.last),fmt(r.test.adjusted),r.transfer.n,fmt(r.transfer.last),fmt(r.transfer.adjusted)].map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
}

function showAdaptiveStudy(box,study){
 const fmt=n=>n===null?"-":n.toFixed(3);
 box.innerHTML='<h3>Can earlier reports improve later forecasts?</h3>'+
   '<p>This separate test uses the original Clover visits for both generators. Each week 32 prediction uses the last supported issue. The fixed offset comes from logistic seeds 0 through 49. Test seeds 2000 through 2049 use the same appointments and report times across generators.</p>'+
   '<p>Within each test seed, the adaptive offset uses only earlier week 32 errors released before that prediction. It subtracts the median error multiplied by the number of earlier reports divided by that number plus ten. With no earlier reports the prediction stays unchanged. Neither correction changes the simulator.</p>'+
   '<div style="overflow:auto"><table><caption>Week 32 mean absolute error in millimetres, all eligible predictions</caption><thead><tr><th>Measurement</th><th>Generator</th><th>Eligible</th><th>With earlier reports</th><th>Original</th><th>Fixed</th><th>Adaptive</th></tr></thead><tbody id="calendarAdaptiveRows">'+
   study.results.flatMap(r=>["logistic","increments"].map(key=>{
     const m=r[key].all;
     return "<tr>"+[r.metric,key,m.count,r[key].withHistory.count,fmt(m.original),fmt(m.fixed),fmt(m.adaptive)].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   })).join("")+'</tbody></table></div><p>A dash means no eligible observations or no fitted offset. All observations are synthetic.</p>';
 box.insertAdjacentHTML("beforeend",'<h3>When should the experiment skip a correction?</h3>'+
   '<p>On fresh seeds 3000 through 3099, the selective rule requires six earlier reports and at least 80% of all earlier errors pointing in one direction. Otherwise it keeps the original forecast. The switched experiment uses logistic curves through pair '+study.split+' and increments thereafter. Earlier reports may still reflect the old model.</p>'+
   '<label>Predictions shown<select id="correctionSubset"><option value="all">All eligible pairs</option><option value="late">Only pairs after '+study.split+'</option></select></label><div id="correctionComparison"></div>');
 const select=box.querySelector("#correctionSubset");
 function render(){
   box.querySelector("#correctionComparison").innerHTML='<div style="overflow:auto"><table><caption>Mean absolute error in millimetres over the selected predictions</caption><thead><tr><th>Measurement</th><th>Generator</th><th>Eligible</th><th>Too few reports</th><th>Mixed signs</th><th>Applied</th><th>Closer</th><th>Farther</th><th>Original</th><th>Adaptive</th><th>Selective</th></tr></thead><tbody id="correctionRows">'+
     study.results.flatMap(r=>r.comparisons.map(g=>{
       const m=g[select.value];
       return "<tr>"+[r.metric,g.key,m.count,m.tooFew,m.mixed,m.applied,m.better,m.worse,fmt(m.original),fmt(m.adaptive),fmt(m.selective)].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
     })).join("")+'</tbody></table></div><p>Closer and farther compare applied corrections with the original forecast. The overall averages include skipped corrections. No rule changes the main forecasts.</p>';
 }
 select.onchange=render;
 render();
 box.insertAdjacentHTML("beforeend",'<h3>Do recent reports help after a change?</h3>'+
   '<p>Seeds 4000 through 4099 test only pairs after pair '+study.split+'. The same sign rule decides when to adjust. An earlier report loses half its weight every one or four weeks from release. Shrink only reduces the adjustment using the remaining weight. Weighted also gives recent errors more influence over the median.</p>'+
   '<p>Feedback counts earlier released reports from the later pairs. This label is used only for evaluation. With no such feedback the correction relies entirely on earlier pairs.</p>'+
   '<label>Later pairs shown<select id="feedbackSubset"><option value="all">All later pairs</option><option value="without">No feedback</option><option value="with">At least one report</option><option value="enough">At least six reports</option></select></label><div id="feedbackResults"></div>');
 const feedback=box.querySelector("#feedbackSubset");
 function showFeedback(){
   box.querySelector("#feedbackResults").innerHTML='<div style="overflow:auto"><table><caption>Mean absolute errors in millimetres by report half-life</caption><thead><tr><th>Measurement</th><th>Generator</th><th>Eligible</th><th>Applied</th><th>Original</th><th>Selective</th><th>Shrink only 1 week</th><th>Weighted 1 week</th><th>Shrink only 4 weeks</th><th>Weighted 4 weeks</th></tr></thead><tbody id="feedbackRows">'+
     study.results.flatMap(r=>r.recency.groups.map(g=>{
       const m=g[feedback.value];
       return "<tr>"+[r.metric,g.key,m.count,m.applied,fmt(m.original),fmt(m.selective),fmt(m.shrinkOnly[0]),fmt(m.weighted[0]),fmt(m.shrinkOnly[1]),fmt(m.weighted[1])].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
     })).join("")+'</tbody></table></div><p>A dash means no eligible forecasts.</p>';
 }
 feedback.onchange=showFeedback;
 showFeedback();

 box.insertAdjacentHTML("beforeend",'<h3>Can week 24 reports fill the feedback gap?</h3>'+
   '<p>Seeds 5000 through 5099 compare week 32 predictions for later enrollment pairs. Each correction uses earlier releases from other pregnancies at one target week. Both use the same median adjustment with ten extra observations of weight toward zero. The sign filter is off. Feedback counts show predictions with a released report from another later pair. Corrections can also use earlier pairs.</p>'+
   '<label>Later pairs shown<select id="horizonSubset"><option value="all">All eligible predictions</option><option value="shortOnly">Later-pair feedback only at week 24</option><option value="neither">No later-pair feedback</option></select></label><div id="horizonResults"></div>');
 const horizon=box.querySelector("#horizonSubset");
 function showHorizon(){
   box.querySelector("#horizonResults").innerHTML='<div style="overflow:auto"><table><caption>Week 32 mean absolute prediction error in millimetres</caption><thead><tr><th>Measurement</th><th>Generator</th><th>Eligible</th><th>Week 24 feedback</th><th>Week 32 feedback</th><th>Original</th><th>Using week 24</th><th>Using week 32</th></tr></thead><tbody id="horizonRows">'+
     study.results.flatMap(r=>r.horizons.groups.map(g=>{
       const m=g[horizon.value];
       return "<tr>"+[r.metric,g.key,m.count,m.shortNew,m.longNew,fmt(m.original),fmt(m.short),fmt(m.long)].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
     })).join("")+'</tbody></table></div><p>A dash means no eligible predictions. These hypothetical adjustments leave the main forecasts unchanged.</p>';
 }
 horizon.onchange=showHorizon;
 showHorizon();
 const shift=study.shift;
 function rate(runs,key){
   const eligible=runs.filter(r=>r[key]!==null);
   return eligible.length?eligible.filter(r=>r[key]).length+" / "+eligible.length:"-";
 }
 const names=["Stable logistic","Stable increments","Logistic to increments","Increments to logistic"];
 box.insertAdjacentHTML("beforeend",'<h3>Can earlier reports reveal a change?</h3>'+
   '<p>At each eligible week 24 release before week 32, compare the last four strictly earlier reports with the preceding four. The test looks for a shift in any of the three measurement errors. It uses no generator labels. A flag never changes a prediction.</p>'+
   '<p id="shiftLimit">'+(shift.threshold===null?"Insufficient calibration histories. At least 80 evaluable runs per stable generator are required.":"Threshold "+shift.threshold.toFixed(4)+" from 100 calibration seeds per stable generator. Test seeds 7000 through 7099.")+'</p>'+
   '<div style="overflow:auto"><table><caption>Runs with a flag / evaluable runs</caption><thead><tr><th>Generator</th><th>Any flag</th><th>Later pairs with feedback</th></tr></thead><tbody id="calendarShiftRows">'+
   shift.groups.map((g,i)=>'<tr><td>'+names[i]+'</td><td>'+rate(g.runs,"any")+'</td><td>'+rate(g.runs,"after")+'</td></tr>').join("")+'</tbody></table></div>'+
   '<p>Later pairs with feedback counts flags at later predictions with at least one report from the later group in the comparison. Stable rows show false alarms. A dash means unavailable. These simulated changes occur after pair '+shift.split+'.</p>');
 const paired=shift.comparison;
 box.insertAdjacentHTML("beforeend",'<h3>Does accumulating evidence help?</h3>'+
   '<p>The rolling comparison uses eight reports. The cumulative comparison uses all earlier reports, testing splits with at least four reports on each side. It combines standardized changes across all three measurements. Both use the same eligible review hours. The cumulative method keeps simultaneous releases together.</p>'+
   '<p>Thresholds from stable seeds 8000 through 8099 &middot; rolling '+fmt(paired.thresholds[0])+' &middot; cumulative '+fmt(paired.thresholds[1])+'. Test seeds 9000 through 9099. Stable rows measure false alarms. A dash means insufficient evidence.</p>'+
   '<div style="overflow:auto"><table><caption>Flagged runs / evaluable runs on matched histories</caption><thead><tr><th>Generator</th><th>Rolling, any</th><th>Cumulative, any</th><th>Rolling, later</th><th>Cumulative, later</th></tr></thead><tbody id="pairedShiftRows">'+
   paired.groups.map((g,i)=>'<tr><td>'+names[i]+'</td>'+["any","after"].flatMap(k=>[0,1].map(j=>'<td>'+rate(g.runs.map(r=>r.flags[j]),k)+'</td>')).join("")+'</tr>').join("")+'</tbody></table></div>');
 const plan=paired.planning;
 box.insertAdjacentHTML("beforeend",'<h3>How much warning preceded week 32 visits?</h3>'+
   '<p>Timing starts at the first scored week 24 report from a later pair. Only the first flag at a later check with later-group feedback counts. Median delays include flagged runs only. The final two columns include all runs and all scheduled later-group week 32 visits, including unassigned visits. Stable scenarios show false alarms.</p>'+
   '<label>Required advance warning<select id="planningLead">'+plan.leads.map(h=>'<option value="'+h+'" '+(h===168?'selected':'')+'>'+(h?h+' hours':'Any time before the visit')+'</option>').join("")+'</select></label><div id="planningResult" aria-live="polite"></div>');
 const lead=box.querySelector("#planningLead");
 function drawPlanning(){
   const ratio=(a,b)=>a===null||!b?"-":a+" / "+b;
   box.querySelector("#planningResult").innerHTML='<div style="overflow:auto"><table><caption>Warning times for hypothetical planning windows</caption><thead><tr><th>Generator</th><th>Detector</th><th>Runs with a check</th><th>Flagged runs</th><th>Median hours from report</th><th>Median hours from first check</th><th>Before first visit</th><th>Visits with warning</th></tr></thead><tbody id="planningRows">'+
     plan.rows.map(r=>{
       const w=r.windows.find(x=>x.hours===Number(lead.value));
       return '<tr>'+[names[paired.groups.findIndex(g=>g.key===r.key)],r.method,ratio(r.opportunities,r.runs),ratio(r.flagged,r.runs),r.medianDelay??"-",r.medianAfterCheck??"-",ratio(w.first,r.runs),ratio(w.visits,r.totalVisits)].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
     }).join("")+'</tbody></table></div><p>Warning counts use scheduled visit times, without adding queue delays. A dash indicates unavailable results. These windows do not establish whether a delivery could be completed.</p>';
 }
 lead.onchange=drawPlanning;
 drawPlanning();
}

function showWarningSupply(box,comparison,supply,settings,publish,calendar,spread,noise){
 publish(null);
 if(!supply||!settings)return;
 box.insertAdjacentHTML("beforeend",'<h3>Could a reserve shipment arrive before the visit?</h3>'+
   '<p>One fictional pack per later week 32 visit at its assigned scan site. Each run starts with a separate copy of the supply panel opening stock, depot stock, route limits and travel times. The dispatch hour is a delay after the first qualifying flag. Opening packs are available without a flag. No expiry or competing demand is modeled.</p>'+
   '<div class="controls"><label>Extra preparation hours<select id="reservePrep"><option>0</option><option>24</option><option selected>168</option><option>336</option><option>672</option></select></label>'+
   '<label>Receiving limit per site in packs<select id="reserveDock"><option>0</option><option>1</option><option>3</option><option selected>10</option><option>1000</option></select></label></div><div id="reserveResult"></div>'+
   '<h3>How long can the same depot cover visits?</h3><p>This separate planning experiment assumes known demand. Opening stock starts aging at the first scheduled visit. Each assigned visit also brings competing requests at the same site, served first. The depot releases fresh packs only for requests they can cover.</p>'+
   '<div class="controls"><label>Pack life after receipt in hours<select id="reserveLife"><option>168</option><option selected>336</option><option>672</option><option>1680</option></select></label>'+
   '<label>Competing packs per assigned visit<select id="reserveExtra"><option>0</option><option selected>1</option><option>2</option></select></label>'+
   '<label>Replenishment interval in hours<select id="reserveInterval"><option>168</option><option>336</option><option>672</option></select></label></div><div id="inventoryComparison"></div>'+
   '<h3>What if competing requests are uncertain?</h3><p>Appointments remain known. Each assigned visit independently adds the competing packs above with the simulated chance below. A fixed plan uses the assumed chance throughout. An adaptive plan updates that assumption from all strictly earlier visits, starting with two visits of weight. Both see the same requests.</p>'+
   '<div class="controls"><label>Simulated chance (%)<select id="reserveChance"><option>0</option><option>25</option><option>50</option><option selected>75</option><option>100</option></select></label><label>Assumed chance (%)<select id="reserveForecast"><option>0</option><option selected>25</option><option>50</option><option>75</option><option>100</option></select></label><label>Adaptive share of blend (%)<select id="reserveWeight"><option>0</option><option>25</option><option selected>50</option><option>75</option><option>100</option></select></label></div><div id="uncertainResult"></div>');
 const weight=box.querySelector("#reserveWeight"),chance=box.querySelector("#reserveChance"),forecast=box.querySelector("#reserveForecast");
 const life=box.querySelector("#reserveLife"),extra=box.querySelector("#reserveExtra"),interval=box.querySelector("#reserveInterval");
 const prep=box.querySelector("#reservePrep"),dock=box.querySelector("#reserveDock");
 let selectedPair="0";
 function update(){
   const stressSettings={life:+life.value,extra:+extra.value,interval:+interval.value,chance:+chance.value,forecast:+forecast.value,adaptivePercent:+weight.value};
   const data=warningSupplyReplay(comparison,supply.ledger,settings.depot,+dock.value,+prep.value,stressSettings);
   publish(data);
   box.querySelector("#reserveResult").innerHTML='<p>One shipment per site, earliest visits first. Arrival at the visit hour counts. Stable cases show shipment use following false alarms. Counts are visits across all runs. A dash means no calibrated threshold.</p>'+
    '<div style="overflow:auto"><table><caption>Supply coverage and first unmet constraint</caption><thead><tr><th>Generator</th><th>Detector</th><th>Visits</th><th>Local</th><th>Delivered</th><th>No site</th><th>No flag</th><th>Too late</th><th>Depot empty</th><th>Route full</th><th>Receiving full</th></tr></thead><tbody id="reserveRows">'+
    data.rows.map(r=>'<tr>'+[r.key,r.method,r.total,...["local","delivered","unassigned","noWarning","late","empty","routeFull","dockFull"].map(k=>r.counts?.[k]??"-")].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
   box.querySelector("#inventoryComparison").innerHTML='<p>One round and repeated rounds start with the same stock. Route and receiving limits reset each round. Repeated rounds use the latest feasible arrival for each request. A pack expires at its lifetime boundary. A dash means no calibrated threshold.</p>'+
    '<div style="overflow:auto"><table><caption>Visits covered and fictional pack use across runs</caption><thead><tr><th>Generator</th><th>Detector</th><th>Rounds</th><th>Local</th><th>Shipped</th><th>Missed</th><th>No site</th><th>Competing filled</th><th>Competing missed</th><th>Expired</th><th>Unused local</th><th>Depot left</th><th>Site shipments</th></tr></thead><tbody id="inventoryRows">'+
    data.inventory.rows.flatMap(r=>["once","repeat"].map(mode=>'<tr>'+[r.key,r.method,mode,...["local","shipped","missed","unassigned","competing","competingMissed","expired","unused","depotLeft","departures"].map(k=>r[mode]?.[k]??"-")].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>';
   box.querySelector("#uncertainResult").innerHTML='<p>Each round commits before same-hour requests are revealed. Shipments cover projected shortfalls until the next arrival or expiry. Unused packs can expire. An adaptive plan can serve more competing requests while leaving fewer packs for scheduled visits.</p>'+
     '<div style="overflow:auto"><table><caption>Repeated shipments with uncertain demand across all runs</caption><thead><tr><th>Generator</th><th>Detector</th><th>Plan</th><th>Visits covered</th><th>Missed</th><th>No site</th><th>Competing filled</th><th>Competing missed</th><th>Sent</th><th>Expired</th><th>Unused on site</th><th>Depot left</th></tr></thead><tbody id="uncertainRows">'+
     data.uncertain.rows.flatMap(r=>["fixed","adaptive"].map(mode=>'<tr>'+[r.key,r.method,mode,...["covered","missed","unassigned","other","otherMissed","sent","expired","unused","depotLeft"].map(k=>r[mode]?.[k]??"-")].map(v=>'<td>'+v+'</td>').join("")+'</tr>')).join("")+'</tbody></table></div>';
   const result=box.querySelector("#uncertainResult");
   result.insertAdjacentHTML("beforeend",'<h3>Which requests gained or lost coverage?</h3><label>Scenario and detector<select id="reservePairChoice">'+
     data.uncertain.rows.map((r,i)=>'<option value="'+i+'">'+r.key+' / '+r.method+'</option>').join("")+'</select></label><div id="reservePairDetails" aria-live="polite"></div>');
   const choice=result.querySelector("#reservePairChoice");
   choice.value=selectedPair;
   function showPairs(){
     selectedPair=choice.value;
     delete data.uncertain.stress;
     const {audit,strategies,sensitivity}=data.uncertain.rows[Number(selectedPair)];
     const details=result.querySelector("#reservePairDetails");
     if(!audit){details.textContent="No calibrated threshold for this detector.";return;}
     const percent=(n,d)=>d?(100*n/d).toFixed(1)+"%":"-";
     details.innerHTML='<p>Blend uses '+weight.value+'% adaptive and '+(100-weight.value)+'% fixed forecast. Worst site uses the highest missed fraction across all runs and request types combined. Sites without requests are excluded.</p>'+
       '<div style="overflow:auto"><table><caption>Same assigned demand under three reserve policies</caption><thead><tr><th>Policy</th><th>Filled / requested</th><th>Lost vs fixed</th><th>Worst site · missed</th></tr></thead><tbody id="reserveStrategies">'+
       strategies.map(x=>'<tr><td>'+x.mode+'</td><td>'+x.served+' / '+x.requests+'</td><td>'+x.lost+'</td><td>'+(x.worst?x.worst.site+' '+percent(x.worst.missed,x.worst.requests):'-')+'</td></tr>').join("")+'</tbody></table></div>'+
       '<div style="overflow:auto"><table><caption>Forecast sensitivity · identical demand</caption><thead><tr><th>Adaptive share</th><th>Filled</th><th>Gained vs fixed</th><th>Lost vs fixed</th><th>Worst site · missed</th></tr></thead><tbody id="reserveSweep">'+
       sensitivity.map(x=>'<tr><td>'+x.adaptivePercent+'%'+(x.adaptivePercent===+weight.value?' (selected)':'')+'</td><td>'+x.served+'</td><td>'+(x.served-strategies[0].served+x.lost)+'</td><td>'+x.lost+'</td><td>'+(x.worst?x.worst.site+' '+percent(x.worst.missed,x.worst.requests):'-')+'</td></tr>').join("")+'</tbody></table></div>'+
       '<h4>Fully adaptive versus fixed</h4><p id="pairedShortages">Adaptive replenishment covered more requests overall in '+audit.improved+' of '+audit.runs+' runs. In '+audit.improvedWithLoss+' of those runs at least one request lost coverage. Across all runs, '+audit.lossRuns+' had losses. Unassigned visits excluded from site rates &middot; '+audit.unassigned+'.</p>'+
       '<div style="overflow:auto"><table><caption>Paired coverage by hospital and request type</caption><thead><tr><th>Site</th><th>Type</th><th>Requests</th><th>Fixed</th><th>Adaptive</th><th>Both</th><th>Gained</th><th>Lost</th><th>Neither</th></tr></thead><tbody id="reservePairRows">'+
       audit.groups.map(g=>'<tr>'+[g.site,g.type,g.requests,percent(g.both+g.lost,g.requests),percent(g.both+g.gained,g.requests),g.both,g.gained,g.lost,g.neither].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'+
       '<p>Gained means only the adaptive plan filled the request. Lost means only the fixed plan filled it. A dash means no requests. Counts describe service coverage without ranking the importance of requests.</p>';
     details.insertAdjacentHTML("beforeend",'<h4>Does the tradeoff hold across hospitals?</h4><p>Compare scheduled locations with assigned visits rotated through hospitals in time order. Times, warnings and stock stay fixed. Only pack demand moves. Each row compares against fixed replenishment in its own scenario.</p><button type="button" id="stressReserve">Compare hospital layouts</button><div id="stressReport" aria-live="polite"></div>');
     details.querySelector("#stressReserve").onclick=()=>{
       const study=reserveStress(comparison,data,stressSettings,Number(selectedPair));
       data.uncertain.stress=study;
       publish(data);
       details.querySelector("#stressReport").innerHTML='<div style="overflow:auto"><table><caption>Demand sensitivity over '+study.runs+' runs per case</caption><thead><tr><th>Layout</th><th>Sites with visits</th><th>Demand chance</th><th>Adaptive share</th><th>Filled / requests</th><th>Net change</th><th>Lost</th><th>Worst site · missed</th></tr></thead><tbody id="stressRows">'+
         study.cases.map(c=>c.sensitivity.map(x=>'<tr>'+[c.layout,c.sites.filter(r=>r.visits).length,c.chance+'%',x.adaptivePercent+'%',x.served+' / '+x.requests,x.served-c.sensitivity[0].served,x.lost,x.worst?x.worst.site+' '+percent(x.worst.missed,x.worst.requests):'-'].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")).join("")+'</tbody></table></div>';
       const report=details.querySelector("#stressReport");
       report.insertAdjacentHTML("beforeend",'<h4>How often did coverage change?</h4><label>Higher versus lower adaptive share <select id="pairedWeights">'+
         study.cases[0].comparisons.map((p,i)=>'<option value="'+i+'">'+p.higher+'% versus '+p.lower+'%</option>').join("")+'</select></label>'+
         '<p>Each history counts once. More and fewer refer to total requests filled at the higher weight. Equal totals can serve different requests. The range shows the net change after dropping any one history. It is a sensitivity check, not a confidence interval.</p>'+
         '<div style="overflow:auto"><table><thead><tr><th>Layout</th><th>Chance</th><th>More</th><th>Equal</th><th>Fewer</th><th>Net change</th><th>Omit one · range</th></tr></thead><tbody id="historyPairs"></tbody></table></div>');
       const weights=report.querySelector("#pairedWeights");
       weights.selectedIndex=weights.options.length-1;
       report.insertAdjacentHTML("beforeend",'<button type="button" id="repeatReserve">Replay two fresh samples</button><div id="repeatReport" aria-live="polite"></div>');
       report.querySelector("#repeatReserve").onclick=()=>{
         delete study.crossed;
         study.repeats=replicateReserve(calendar,spread,noise,comparison,data,stressSettings,Number(selectedPair));
         publish(data);
         weights.onchange();
       };
       weights.onchange=()=>{
         report.querySelector("#historyPairs").innerHTML=study.cases.map(c=>{
           const p=c.comparisons[weights.selectedIndex];
           return '<tr>'+[c.layout,c.chance+'%',p.more,p.same,p.less,p.net,p.omitOne?p.omitOne.join(' to '):'-'].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
         }).join("");
         if(study.repeats)report.querySelector("#repeatReport").innerHTML='<p>Net requests filled at the higher weight minus the lower weight. Each column uses 100 histories. New seeds change simulated growth, readings and competing demand together. The calendar and warning threshold stay fixed.</p>'+
           '<div style="overflow:auto"><table><thead><tr><th>Layout</th><th>Chance</th><th>Original</th><th>Seeds 10000–10099</th><th>Seeds 10100–10199</th></tr></thead><tbody id="repeatRows">'+
           study.cases.map((c,i)=>'<tr>'+[c.layout,c.chance+'%',...[c,...study.repeats.map(r=>r.study.cases[i])].map(x=>x.comparisons[weights.selectedIndex].net)].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
         if(!study.repeats)return;
         const repeats=report.querySelector("#repeatReport");
         repeats.insertAdjacentHTML("beforeend",'<h4>Separate warning timing from demand</h4><p>Each row holds the warning sample fixed. Each column holds competing demand fixed. Sample labels show the first seed. Histories are paired by position. Cells show the higher weight’s change in filled requests over 100 histories.</p><button type="button" id="crossReserve">Cross all three samples</button><div id="crossReport" aria-live="polite"></div>');
         const draw=()=>{
           const x=study.crossed,p=study.cases[0].comparisons[weights.selectedIndex];
           const labels=x.seeds.map(a=>a[0]);
           repeats.querySelector("#crossReport").innerHTML='<div style="overflow:auto"><table><thead><tr><th>Layout</th><th>Chance</th><th>Warnings</th>'+labels.map(n=>'<th>Demand '+n+'</th>').join("")+'</tr></thead><tbody id="crossRows">'+
             study.cases.map((c,i)=>labels.map((label,w)=>'<tr><td>'+c.layout+'</td><td>'+c.chance+'%</td><td>'+label+'</td>'+x.cells.filter(cell=>cell.warning===w).map(cell=>{
               const counts=cell.cases[i].served;
               return '<td>'+ (counts[x.weights.indexOf(p.higher)]-counts[x.weights.indexOf(p.lower)])+'</td>';
             }).join("")+'</tr>').join("")).join("")+'</tbody></table></div>';
           repeats.querySelector("#crossReserve").hidden=true;
         };
         repeats.querySelector("#crossReserve").onclick=()=>{
           study.crossed=crossReserveSamples(comparison,data,stressSettings,study);
           publish(data);
           draw();
         };
         if(study.crossed)draw();
       };
       weights.onchange();
     };
   }
   choice.onchange=showPairs;
   showPairs();
 }
 weight.onchange=chance.onchange=forecast.onchange=life.onchange=extra.onchange=interval.onchange=prep.onchange=dock.onchange=update;
 update();
}
