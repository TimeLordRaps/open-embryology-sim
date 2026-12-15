"use strict";
(()=>{
 const el=id=>document.getElementById(id);
 const fmt=x=>x.toFixed(2);
 const percent=x=>(100*x).toFixed(1)+"%";
 let report=null,calibration=null;
 function card(label,data){
   function method(key,name){
     const m=data[key];
     return '<div class="row"><b>'+name+'</b><span>'+percent(m.coverage)+'</span></div>'+
       '<div class="bar '+key+'"><div style="width:'+percent(m.coverage)+'"></div></div>'+
       '<p>Error '+fmt(m.absolute)+' · range width '+fmt(m.width)+'<br>'+m.inside+' readings inside</p>';
   }
   return '<article><h3>'+label+'</h3>'+method("combined","Independent")+method("persistent","Persistent")+method("fitted","Fitted")+method("latest","Latest only")+
     '<strong>Fitted minus persistent · '+fmt(data.fittedDifference)+' millimetres</strong><br>Standard error '+fmt(data.fittedStandardError)+' millimetres<br><br>'+
     '<strong>Persistent minus independent · '+fmt(data.persistentDifference)+' millimetres</strong><br>Standard error '+fmt(data.persistentStandardError)+' millimetres<br><br>'+
     '<strong>Independent minus latest · '+fmt(data.difference)+' millimetres</strong><br>Standard error '+fmt(data.standardError)+
     ' millimetres<p>Independent updates helped '+data.better+', hurt '+data.worse+' and tied '+data.tied+'.</p></article>';
 }
 function trace({scans,score}){
   const point=p=>fmt(p.mean)+" ("+fmt(p.low)+"–"+fmt(p.high)+")";
   return '<table><caption>Measurements in millimetres</caption><thead><tr><th>Week</th><th>Simulated size</th><th>Reading</th><th>Use</th></tr></thead><tbody>'+
     scans.map(s=>'<tr><td>'+s.week+'</td><td>'+fmt(s.latent)+'</td><td>'+fmt(s.observed)+'</td><td>'+
       (s.week===32?"Withheld":score.estimate.inputs.includes(s.week)?"Included":"Late")+'</td></tr>').join("")+
     '</tbody></table><p>Independent · '+point(score.estimate.combined)+'<br>Persistent · '+point(score.estimate.persistent)+'<br>Frozen historical fit · '+point(score.estimate.frozen)+'<br>Fitted · '+point(score.estimate.fitted)+'<br>Latest only · '+point(score.estimate.latest)+'</p><p>Estimated growth deviation in standard deviations of the interval rate · '+
     score.estimate.persistent.trace.slice(1).map(t=>'week '+t.week+' '+fmt(t.rate)+(t.used?'':' (projected)')).join(' · ')+'</p>';
 }
 function comparison(s){
   return ["combined","persistent","fitted","latest"].map(key=>'<td>'+fmt(s[key].absolute)+'<br>'+percent(s[key].coverage)+'</td>').join("");
 }
 function resetCalibration(){
   calibration=null;
   el("saveCalibration").disabled=true;
   el("thresholdResult").replaceChildren();
   el("calibrate").disabled=false;
 }
 let sequence=null;
 let resources=null;
 const strategies={rotate:"Rotation",queue:"Queue",current:"Current",rolling:"Rolling",confirmed:"Confirmed",adaptive:"Adaptive",hybrid:"Hybrid",target:"Access target"};
 let budgetReport=null,budgetGeneration=0;
 let outageReport=null,outageGeneration=0;
 let localReport=null,localGeneration=0;
 function resetLocal(){
   localGeneration++;
   localReport=null;
   el("localOutput").replaceChildren();
   el("saveLocal").disabled=true;
   el("runLocal").disabled=!outageReport;
 }
 el("localFields").oninput=resetLocal;
 el("saveLocal").onclick=()=>{if(localReport)download(localReport,"queue-recovery.json");};
 el("runLocal").onclick=async()=>{
   resetLocal();
   const id=localGeneration,output=el("localOutput");
   el("runLocal").disabled=true;
   const number=id=>el(id).valueAsNumber;
   try{
     const g=recoveryStudy(sequence,outageReport,{sites:number("localSites"),slotLoss:number("localSlots"),
       packLoss:number("localPacks"),seed:number("localSeed"),limit:number("localLimit"),buffer:number("localBuffer"),
       travel:number("localTravel"),cutoffGuard:el("localGuard").value==="keep",repeat:el("localSample").value==="repeat"});
     let r;
     while(!(r=g.next()).done){
       output.textContent="Replaying budget "+r.value.tested+" of "+r.value.total;
       await new Promise(resolve=>setTimeout(resolve,0));
       if(id!==localGeneration)return;
     }
     const {results,count,required,controls}=r.value;
     function changedDispatch(x){
       const a=x.aware;
       const example=x.trials.find(t=>t.aware.firstChange);
       const change=example?.aware.firstChange;
       const trace=change?'<details><summary>First changed dispatch</summary><p>Workload seed '+example.demandSeed+
         ' · period '+change.period+' · reports through period '+change.source+
         '</p><p>Positive counts go to the hospital. Negative counts leave it.</p>'+
         change.sites.map(h=>'<p>Hospital '+h.site+' · '+h.credit+' counted<br>Transfer allocation '+h.before+' → '+h.after+'</p>').join("")+'</details>':'';
       return '<h3>Counting incoming pairs</h3><strong>'+a.both+' of '+count+' passed both</strong>'+
         '<p>Projected shortages reduced · '+a.credited+' scenarios<br>Dispatches changed · '+a.changed+' scenarios</p>'+
         '<p>Compared with the same transfer delay<br>Pairs sent · '+x.delayed.sentPairs+' → '+a.sentPairs+
         '<br>Passes gained · '+a.gainedVsDelayed+'<br>Passes lost · '+a.lostVsDelayed+
         '<br>Fewer pending · '+a.fewerPendingVsDelayed+'<br>More pending · '+a.morePendingVsDelayed+
         '<br>Fewer misses · '+a.fewerMissesVsDelayed+'<br>More misses · '+a.moreMissesVsDelayed+
         '</p><p>At least one hospital had more on-time starts in '+a.betterVsDelayed+' scenarios and fewer in '+
         a.worseVsDelayed+'. A scenario can count in both groups.</p>'+trace;
     }
     output.innerHTML='<p>Counts across '+count+' scenarios · '+required+'% required to meet the access target in both runs.</p><div class="grid">'+
       results.map(x=>'<article><h3>'+x.slots+' slots · '+x.packs+' packs</h3><strong>'+x.both+' of '+count+' passed both</strong>'+
         '<p>'+(x.meets?"Requirement met":"Requirement missed")+' · '+percent(x.both/count)+'</p><p>Normal passes · '+x.normal+'<br>Local loss passes · '+x.shock+
         '</p><p>No excess queue · '+x.unaffected+'<br>Recovered · '+x.recovered+'<br>Unresolved at cutoff · '+x.unresolved+
         '</p><p class="warn">More missed requests · '+x.moreMissed+'<br>Recovered with more misses · '+x.recoveredWithMoreMissed+
         '</p><h3>Immediate transfers</h3><strong>'+x.adaptive.both+' of '+count+' passed both</strong>'+
         '<p>Scenarios with transfers · '+x.adaptive.moved+'<br>Passes gained · '+x.adaptive.gained+'<br>Passes lost · '+x.adaptive.lost+
         '<br>Unresolved at cutoff · '+x.adaptive.unresolved+'</p><p>Compared with ordinary disrupted dispatch</p>'+
         '<p>Fewer pending · '+x.adaptive.fewerPending+'<br>More pending · '+x.adaptive.morePending+
         '<br>Fewer misses · '+x.adaptive.fewerMisses+'<br>More misses · '+x.adaptive.moreMisses+
         '</p><p class="warn">At least one hospital had fewer on-time starts in '+x.adaptive.worseSites+' scenarios.</p>'+
         '<h3>Transfer delay · '+controls.travel+(controls.travel===1?' period':' periods')+'</h3><strong>'+x.delayed.both+' of '+count+' passed both</strong>'+
         '<p>Compared with immediate transfers<br>Passes gained · '+x.delayed.gainedVsImmediate+'<br>Passes lost · '+x.delayed.lostVsImmediate+
         '</p><p>At cutoff · '+x.delayed.transitPairs+' of '+x.delayed.sentPairs+' redirected pairs in transit across '+x.delayed.outstanding+' scenarios.</p>'+
         '<p>Compared with ordinary disrupted dispatch<br>Fewer pending · '+x.delayed.fewerPending+'<br>More pending · '+x.delayed.morePending+
         '<br>Fewer misses · '+x.delayed.fewerMisses+'<br>More misses · '+x.delayed.moreMisses+
         '</p><p class="warn">At least one hospital had fewer on-time starts in '+x.delayed.worseSites+' scenarios.</p>'+
         changedDispatch(x)+'<h3>Only arrivals before expiry</h3><strong>'+x.deadline.both+' of '+count+' passed both</strong>'+
         '<p>Scheduled pairs counted in '+x.deadline.credited+' scenarios. Compared with counting all incoming pairs, dispatch changed in '+x.deadline.changed+'.</p>'+
         '<p>Pairs sent · '+x.deadline.sentPairs+'<br>Fewer misses · '+x.deadline.fewerMissesVsAware+'<br>More misses · '+x.deadline.moreMissesVsAware+
         '<br>Fewer pending · '+x.deadline.fewerPendingVsAware+'<br>More pending · '+x.deadline.morePendingVsAware+'</p><details><summary>Ordinary dispatch · scenarios with excess queues</summary>'+x.excessByPeriod.map((v,i)=>
           '<p>Period '+(i+1)+' · '+v+'</p><div class="bar fitted"><div style="width:'+percent(v/count)+'"></div></div>').join("")+'</details></article>').join("")+'</div>';
     localReport=r.value;
     el("saveLocal").disabled=false;
   }catch(e){output.textContent=e.message;}
   finally{if(id===localGeneration)el("runLocal").disabled=false;}
 };
 function resetOutage(){
   outageGeneration++;
   outageReport=null;
   resetLocal();
   el("saveOutage").disabled=true;
   el("runOutage").disabled=false;
   el("outageOutput").replaceChildren();
 }
 function resetBudget(){
   resetOutage();
   budgetGeneration++;
   budgetReport=null;
   el("budgetResults").replaceChildren();
   el("saveBudget").disabled=true;
   el("runBudget").disabled=false;
 }
 let reviewReport=null;
 const pairFields=["pairPeriod","pairSite","pairCase"];
 function displayPair(){
   if(!reviewReport)return;
   const out=el("pairDetail");
   try{
     const [period,site,index]=pairFields.map(id=>el(id).valueAsNumber);
     const row=reviewReport.periods[period-1]?.[site-1];
     el("pairCase").max=row?.cases??1;
     const p=inspectDelayPair(reviewReport,period,site,index);
     const a=p.available,b=p.late;
     const lo=Math.min(p.observed,a.persistent-a.deviation,b.persistent-b.deviation)-1;
     const hi=Math.max(p.observed,a.persistent+a.deviation,b.persistent+b.deviation)+1;
     const pos=x=>percent((x-lo)/(hi-lo));
     function card(name,h){
       return '<article><h3>'+name+'</h3><p>Weeks used · '+h.inputs.join(", ")+'</p>'+
         '<div aria-hidden="true" style="position:relative;height:14px;background:#081b22;margin:18px 0">'+
         '<div style="position:absolute;height:100%;background:#397679;left:'+pos(h.persistent-h.deviation)+';width:'+percent(2*h.deviation/(hi-lo))+'"></div>'+
         '<div style="position:absolute;top:-3px;height:20px;width:3px;background:#94ffdc;left:'+pos(h.persistent)+'"></div>'+
         '<div style="position:absolute;top:-5px;height:24px;border-left:2px dashed #ffca86;left:'+pos(p.observed)+'"></div></div>'+
         '<p>Correlated · '+fmt(h.persistent)+'<br>Independent · '+fmt(h.independent)+'<br>Standard deviation · '+fmt(h.deviation)+
         '<br>Prediction gap · '+fmt(h.gap)+'<br>Absolute error · '+fmt(h.error)+'</p><b>Ratio · '+h.ratio.toFixed(4)+' · '+(h.review?'Review':'No review')+'</b></article>';
     }
     out.innerHTML='<p>Withheld reading · '+fmt(p.observed)+' millimetres. Both plots use the same scale from '+fmt(lo)+' to '+fmt(hi)+
       ' millimetres. The solid line marks the correlated forecast, the band spans one standard deviation on each side, and the dashed line marks the withheld reading. The ratio has no units.</p>'+
       '<div class="grid">'+card("Available",a)+card("Late",b)+'</div>';
   }catch(e){out.textContent=e.message;}
 }
 for(const id of pairFields)el(id).oninput=displayPair;
 function choosePair(p){
   [p.period,p.site,p.caseAtSite].forEach((x,i)=>el(pairFields[i]).value=x);
   displayPair();
 }
 function showPairs(report){
   const {all,groups,widerSmallerGap:gap,widerSmallerRatio:ratio,available,late}=report.paired;
   const labels={lost:"Review removed",gained:"Review added",both:"Always reviewed",neither:"Never reviewed"};
   const a=available.totals,b=late.totals;
   el("pairedSummary").innerHTML='<p>'+all.count+' matched pregnancies · mean error '+fmt(all.availableError)+' → '+fmt(all.lateError)+
     '</p><p>Forecast standard deviation rose while the raw gap fell in '+gap.count+' cases. It rose while the ratio fell in '+ratio.count+
     ' cases. The groups may overlap.</p><p>Simulated network · missed requests '+a.missed+' → '+b.missed+' · pending '+a.pending+' → '+b.pending+
     '</p><div class="grid">'+Object.entries(groups).map(([key,g])=>'<article><h3>'+labels[key]+' · '+g.count+'</h3>'+
       (g.count?'<p>Mean error · '+fmt(g.availableError)+' → '+fmt(g.lateError)+'<br>Higher error · '+g.worse+'<br>Lower error · '+g.better+
       '<br>Unchanged · '+g.tied+'</p><button data-pair="'+key+'">Inspect first case</button>':'<p>No cases</p>')+'</article>').join("")+'</div>';
   for(const btn of el("pairedSummary").querySelectorAll("button"))btn.onclick=()=>{
     choosePair(groups[btn.dataset.pair].example);
     el("pairPeriod").focus();
   };
   el("pairedPanel").hidden=false;
   el("pairSite").max=report.periods[0].length;
   choosePair(groups.lost.example??all.example);
 }
 let mixedReport=null,mixRepeat=null,mixGeneration=0;
 const mixLabels={ratio:"Disagreement ratio",gap:"Raw gap",uncertainty:"Forecast uncertainty",combined:"Combined ranks",protected:"Protected ranks"};
 el("saveMixRepeat").onclick=()=>{if(mixRepeat)download(mixRepeat,"mixed-cohorts.json");};
 el("repeatMix").onclick=async()=>{
   if(!mixedReport)return;
   const generation=++mixGeneration,out=el("mixRepeatOutput");
   el("repeatMix").disabled=el("saveMixRepeat").disabled=true;
   mixRepeat=null;
   try{
     const g=repeatMixedReviews(mixedReport);
     let r;
     while(!(r=g.next()).done){
       out.textContent="Generated "+r.value+" of 16 cohorts";
       await new Promise(resolve=>setTimeout(resolve,0));
       if(generation!==mixGeneration)return;
     }
     const rows=r.value.rows;
     out.innerHTML='<p>Counts across 16 runs. Higher selected error means the chosen cases had larger forecast errors before review. It gives no evidence of a benefit from review.</p><div class="grid">'+
       Object.keys(mixLabels).filter(k=>k!=="ratio").map(k=>{
         const count=fn=>rows.filter(x=>fn(x.policies[k],x.policies.ratio)).length;
         const fewer=count((a,b)=>a.missed<b.missed),more=count((a,b)=>a.missed>b.missed);
         return '<article><h3>'+mixLabels[k]+'</h3><p>Fewer misses · '+fewer+'<br>Same misses · '+(rows.length-fewer-more)+
           '<br>More misses · '+more+'<br>More pending · '+count((a,b)=>a.pending>b.pending)+
           '</p><p>Higher selected error · '+count((a,b)=>a.selectedError>b.selectedError)+' of '+count(a=>a.reviews>0)+
           '<br>Only late reports selected · '+count(a=>a.reviews>0&&a.lateReviews===a.reviews)+'</p></article>';
       }).join("")+'</div><p>Runs with insufficient cases to fill a reservation · '+rows.filter(x=>x.unavailable>0).length+'</p>';
     if(r.value.controls.projected){
       out.innerHTML+='<h3>Projected dispatch versus request counts</h3><p>Each comparison keeps the review rule and selected cases fixed.</p><div class="grid">'+
         Object.keys(mixLabels).map(k=>{
           const pairs=rows.map(x=>x.policies[k]);
           const fewer=pairs.filter(p=>p.missed<p.countTotals.missed).length;
           const more=pairs.filter(p=>p.missed>p.countTotals.missed).length;
           return '<article><h3>'+mixLabels[k]+'</h3><p>Fewer misses · '+fewer+'<br>Same misses · '+(16-fewer-more)+
             '<br>More misses · '+more+'<br>More pending · '+pairs.filter(p=>p.pending>p.countTotals.pending).length+'</p></article>';
         }).join("")+'</div>';
     }
     if(r.value.controls.percentile!=null){
       out.innerHTML+='<h3>Historical changes versus last report</h3><div class="grid">'+Object.keys(mixLabels).map(k=>{
         const pairs=rows.map(x=>x.policies[k]);
         const fewer=pairs.filter(p=>p.missed<p.lastTotals.missed).length;
         const more=pairs.filter(p=>p.missed>p.lastTotals.missed).length;
         const lower=key=>pairs.filter(p=>p.forecastScore[key].loss<p.forecastScore[key].lastLoss).length;
         return '<article><h3>'+mixLabels[k]+'</h3><p>Fewer misses · '+fewer+'<br>Same misses · '+(16-fewer-more)+
           '<br>More misses · '+more+'</p><p>'+(pairs[0].forecastScore.slots.count?
             'Lower slot loss · '+lower("slots")+' of 16<br>Lower pack loss · '+lower("packs")+' of 16':'No eligible forecasts')+'</p></article>';
       }).join("")+'</div>';
     }
     mixRepeat=r.value;
     el("saveMixRepeat").disabled=false;
   }catch(e){out.textContent=e.message;}
   finally{if(generation===mixGeneration)el("repeatMix").disabled=false;}
 };
 let tradeGeneration=0,trade=null,chosen=0;
 function resetTrade(){
   tradeGeneration++;
   trade=null;
   el("tradePanel").hidden=true;
   el("tradeStatus").textContent="";
   el("stopTrade").disabled=el("saveTrade").disabled=true;
   el("runTrade").disabled=!mixedReport;
   el("tradeMap").replaceChildren();
   el("tradeDetail").replaceChildren();
 }
 function signed(x){return x===null?"—":(x>0?"+":"")+fmt(x);}
 function tradeDetail(index){
   chosen=index;
   const cell=trade.cells[index];
   for(const b of el("tradeMap").querySelectorAll("button"))b.setAttribute("aria-pressed",String(Number(b.dataset.cell)===index));
   el("tradeDetail").innerHTML='<h3>Weight '+cell.weight+'% · minimum '+cell.minimum+'%</h3><div class="grid">'+
    [cell.initial,cell.repeat].map((v,i)=>'<article><h3>'+(i?"Second":"First")+' 16 cohorts</h3>'+
      '<p>Misses versus ratio · '+v.fewer+' fewer, '+(16-v.fewer-v.more)+' tied, '+v.more+' more</p>'+
      '<p>Mean changes per cohort<br>Missed · '+signed(v.missed)+'<br>Pending · '+signed(v.pending)+'<br>On time · '+signed(v.onTime)+
      '</p><p>Late share · '+(v.lateShare===null?"No selections":percent(v.lateShare))+
      '<br>Selected error change · '+signed(v.error)+' millimetres<br>Unfilled reservations · '+v.unavailable+'</p></article>').join("")+'</div>';
 }
 function renderTrade(){
   if(!trade)return;
   const key=el("tradeMetric").value,sample=el("tradeSample").value;
   const values=trade.cells.map(c=>c[sample][key]);
   const abs=key==="lateShare"||key==="unavailable";
   const scale=Math.max(0.000001,...values.map(Math.abs));
   const legend={lateShare:"Share of all selected cases with late reports.",unavailable:"Total unfilled reservations.",error:"Change in mean absolute error among selected cases in millimetres, weighted by review count. Reviews do not change forecasts."};
   el("tradeLegend").textContent=(legend[key]||"Mean change in requests per cohort.")+
     (abs?"":" Changes compare against the ratio rule. Teal marks decreases and amber marks increases.")+
     " Shading scales within this table. A dash means no selections. Select a cell to compare both samples.";
   el("tradeMap").innerHTML='<table><caption>Rows show uncertainty weight. Columns show minimum share per group.</caption><thead><tr><th>Weight</th>'+
     trade.minimums.map(m=>'<th scope="col">'+m+'%</th>').join("")+'</tr></thead><tbody>'+
     trade.weights.map((w,i)=>'<tr><th scope="row">'+w+'%</th>'+trade.minimums.map((m,j)=>{
       const idx=i*trade.minimums.length+j,x=values[idx];
       const text=x===null?"—":key==="lateShare"?percent(x):abs?String(x):signed(x);
       const color=abs?"104,140,220":x<0?"32,170,148":"205,116,43";
       return '<td><button data-cell="'+idx+'" aria-label="Weight '+w+'%, minimum '+m+'%, '+text+'" style="background:rgba('+color+','+(.04+.52*Math.abs(x)/scale)+')">'+text+'</button></td>';
     }).join("")+'</tr>').join("")+'</tbody></table>';
   for(const b of el("tradeMap").querySelectorAll("button"))b.onclick=()=>tradeDetail(Number(b.dataset.cell));
   tradeDetail(chosen);
 }
 el("tradeMetric").onchange=el("tradeSample").onchange=renderTrade;
 el("saveTrade").onclick=()=>{if(trade)download(trade,"review-tradeoffs.json");};
 el("stopTrade").onclick=()=>{resetTrade();el("tradeStatus").textContent="Stopped. No partial results saved.";};
 el("runTrade").onclick=async()=>{
   if(!mixedReport)return;
   resetTrade();
   const id=tradeGeneration;
   el("runTrade").disabled=true;
   el("stopTrade").disabled=false;
   try{
     const g=reviewTradeoffs(mixedReport);
     let r;
     while(!(r=g.next()).done){
       el("tradeStatus").textContent="Mapped "+r.value+" of 32 cohorts";
       await new Promise(resolve=>setTimeout(resolve,0));
       if(id!==tradeGeneration)return;
     }
     trade=r.value;
     const b=trade.controls.blend;
     chosen=trade.cells.findIndex(c=>c.weight===b.weight&&c.minimum===b.minimum);
     renderTrade();
     el("tradeStatus").textContent=trade.cells.length+" settings across 32 cohorts";
     el("tradePanel").hidden=el("saveTrade").disabled=false;
   }catch(e){resetTrade();el("tradeStatus").textContent=e.message;}
   finally{if(id===tradeGeneration){el("runTrade").disabled=false;el("stopTrade").disabled=true;}}
 };
 function renderArrivals(){
   if(!mixedReport?.controls.percentile)return;
   const policy=mixedReport.policies[el("arrivalRule").value];
   const rows=policy.resources.rounds.map(r=>r.hospitals[Number(el("arrivalSite").value)-1]);
   el("arrivalTrace").innerHTML='<div class="grid">'+["slots","packs"].map(key=>{
     const field=key==="slots"?"arrivalSlots":"arrivalPacks";
     const max=Math.max(...rows.map(h=>Math.max(h[field],h.forecast?.[key].high??0)))+1;
     const pos=x=>percent(x/max);
     return '<article><h3>New demand in '+key+'</h3>'+rows.map((h,i)=>{
       const f=h.forecast?.[key];
       const title='<b>Period '+(i+1)+' · actual '+h[field]+'</b>';
       if(!f)return title+'<p>'+(h.projectedShortage?"Last report only":"No released report")+'</p>';
       return title+'<div aria-hidden="true" style="position:relative;height:14px;background:#071d22;margin:10px 0">'+
         '<div style="position:absolute;height:100%;background:#397679;left:'+pos(f.low)+';width:'+pos(f.high-f.low)+'"></div>'+
         '<div style="position:absolute;top:-3px;height:20px;width:3px;background:#94ffdc;left:'+pos(f.plan)+'"></div>'+
         '<div style="position:absolute;top:-5px;height:24px;border-left:2px dashed #ffca86;left:'+pos(h[field])+'"></div></div>'+
         '<p>Plan '+f.plan+' · range '+f.low+'–'+f.high+'<br>'+h.forecast.samples+' past changes</p>';
     }).join("")+'</article>';
   }).join("")+'</div>';
 }
 let arrivalCheck=null,arrivalGeneration=0;
 function clearArrivalCheck(){
   arrivalGeneration++;
   arrivalCheck=null;
   el("fitArrivals").disabled=false;
   el("saveArrivals").disabled=el("cancelArrivals").disabled=true;
   el("arrivalResults").replaceChildren();
   el("stressResults").replaceChildren();
   el("arrivalStatus").replaceChildren();
 }
 function showArrivalCheck(){
   if(!arrivalCheck)return;
   const key=el("arrivalRule").value;
   const s=arrivalCheck.summary[key];
   const display=(label,v)=>'<p>'+label+' · fewer in '+v.fewer+' runs, unchanged in '+(16-v.more-v.fewer)+
     ', more in '+v.more+'. Total change · '+v.change+'</p>';
   el("arrivalResults").innerHTML='<h3>'+mixLabels[key]+' · original demand, before → pooled adjustment</h3>'+
     '<p>Coverage is the share of observed requirements inside the range. The interval score adds the range width to ten times the distance outside it. Lower scores and lower planning losses are better.</p>'+
     '<div class="grid">'+["slots","packs"].map(k=>{
       const c=arrivalCheck.corrections[key][k],a=s[k].raw,b=s[k].adjusted;
       return '<article><h3>'+(k==="slots"?"Appointment slots":"Consumable packs")+'</h3>'+
         '<strong>'+percent(a.inside/a.count)+' → '+percent(b.inside/b.count)+'</strong><p>'+a.inside+' → '+b.inside+' inside, out of '+b.count+
         '</p><p>Mean width · '+fmt(a.width)+' → '+fmt(b.width)+'<br>Interval score · '+fmt(a.intervalScore)+' → '+fmt(b.intervalScore)+
         '<br>Planning loss · '+fmt(a.loss)+' → '+fmt(b.loss)+'</p><p>Range padding · '+c.pad+'<br>Planning shift · '+c.shift+'<br>Fitting observations · '+c.count+'</p></article>';
     }).join("")+'</div><h3>Service outcomes across 16 test runs</h3>'+display("Missed requests",s.missed)+display("Pending requests",s.pending)+display("On-time starts",s.onTime);
 }
 function showStress(){
   if(!arrivalCheck)return;
   const key=el("arrivalRule").value,site=Number(el("arrivalSite").value);
   const {settings,stress,comparisons,bySite}=arrivalCheck;
   const labels={raw:"Original forecast",pooled:"Network correction",local:"Hospital correction",adaptive:"Hospital with feedback"};
   const cards=(group,i)=>'<div class="grid">'+Object.entries(labels).map(([method,label])=>{
     const h=group[method][i],baseline=group.local[i];
     const delta=x=>x>0?"+"+fmt(x):fmt(x);
     const stats=["slots","packs"].map(k=>{
       const a=h[k];
       return '<b>'+k+' · '+a.inside+' of '+a.count+' inside ('+percent(a.inside/a.count)+')</b>'+
         '<div class="bar"><div style="width:'+percent(a.inside/a.count)+'"></div></div>'+
         '<p>Mean width · '+fmt(a.width)+'<br>Interval score · '+fmt(a.intervalScore)+'<br>Planning loss · '+fmt(a.loss)+
         (method==="adaptive"?'<br>Prior reports available · '+a.available+' of '+a.count+'<br>Forecasts shifted · '+a.shifted+
           '<br>Score change vs frozen hospital · '+delta(a.intervalScore-baseline[k].intervalScore):'')+'</p>';
     }).join("");
     return '<article><h3>'+label+'</h3>'+stats+'<p>Missed · '+h.missed+'<br>Pending · '+h.pending+'<br>On time · '+h.onTime+
       (method==="adaptive"?'<br>Change in misses vs frozen hospital · '+delta(h.missed-baseline.missed):'')+'</p></article>';
   }).join("")+'</div>';
   const c=bySite[key][site-1];
   el("stressResults").innerHTML='<h3>Hospital '+site+' and the whole network</h3>'+
     '<p>Local fit · '+c.slots.count+' observations per resource. Slot padding and planning shift · '+c.slots.pad+' and '+c.slots.shift+
     '. Pack padding and planning shift · '+c.packs.pad+' and '+c.packs.shift+'. The line marks 80% coverage. Service counts sum all 16 test runs. Lower scores and fewer misses are better. Feedback is experimental and can worsen both.</p>'+
     Object.entries(comparisons).map(([scenario,result])=>{
       const original=scenario==="original",input=original?settings:stress;
       return '<h3>'+(original?"Original":"Second")+' surge · hospital '+input.first+' first, '+input.extra+' extra requests</h3>'+
         '<p>Hospital '+site+'</p>'+cards(result[key],site)+'<p>Whole network</p>'+cards(result[key],0);
     }).join("");
 }
 el("arrivalRule").onchange=()=>{renderArrivals();showArrivalCheck();showStress();};
 el("arrivalSite").onchange=()=>{renderArrivals();showStress();};
 el("stressInputs").oninput=clearArrivalCheck;
 el("cancelArrivals").onclick=()=>{clearArrivalCheck();el("arrivalStatus").textContent="Stopped. No partial results saved.";};
 el("saveArrivals").onclick=()=>{if(arrivalCheck)download(arrivalCheck,"arrival-calibration.json");};
 el("fitArrivals").onclick=async()=>{
   if(!mixedReport)return;
   clearArrivalCheck();
   const id=arrivalGeneration,status=el("arrivalStatus");
   el("fitArrivals").disabled=true;
   el("cancelArrivals").disabled=false;
   try{
     const g=calibrateArrivals(mixedReport,{first:el("stressFirst").valueAsNumber,extra:el("stressExtra").valueAsNumber,feedbackWindow:Number(el("feedbackWindow").value)});
     let next;
     while(!(next=g.next()).done){
       status.textContent=next.value.phase+" cohort "+next.value.completed+" of 16";
       await new Promise(resolve=>setTimeout(resolve,0));
       if(id!==arrivalGeneration)return;
     }
     arrivalCheck=next.value;
     showArrivalCheck();
     showStress();
     status.textContent="16 fitting cohorts · 16 test cohorts";
     el("saveArrivals").disabled=false;
   }catch(e){status.textContent=e.message;}
   finally{if(id===arrivalGeneration){el("fitArrivals").disabled=false;el("cancelArrivals").disabled=true;}}
 };
 el("mixDispatch").onchange=()=>{el("mixPercentile").disabled=el("mixDispatch").value!=="bands";};
 function resetMix(){
   clearArrivalCheck();
   el("arrivalPanel").hidden=true;
   el("arrivalTrace").replaceChildren();
   mixGeneration++;
   mixRepeat=null;
   el("repeatMix").disabled=el("saveMixRepeat").disabled=true;
   el("mixRepeatOutput").replaceChildren();
   mixedReport=null;
   resetTrade();
   el("saveMix").disabled=true;
   el("mixOutput").replaceChildren();
 }
 el("mixFields").oninput=resetMix;
 el("saveMix").onclick=()=>{if(mixedReport)download(mixedReport,"mixed-reporting-delays.json");};
 el("runMix").onclick=()=>{
   resetMix();
   if(!resources)el("runResources").click();
   const out=el("mixOutput");
   if(!resources){out.textContent="Check resource settings above.";return;}
   try{
     const num=id=>el(id).valueAsNumber;
     const r=mixedReviewStudy(sequence,resources.settings,num("reviewThreshold"),{
       firstSites:num("mixSites"),firstRate:num("mixFirst"),otherRate:num("mixOther"),
       projected:el("mixDispatch").value!=="count",
       percentile:el("mixDispatch").value==="bands"?num("mixPercentile"):null,
       costs:{timelySlots:num("timelySlots"),timelyPacks:num("timelyPacks"),delayedSlots:num("delayedSlots"),
         delayedPacks:num("delayedPacks"),first:el("reviewOrder").value==="reviews"},
       seed:num("mixSeed"),blend:{weight:num("mixWeight"),minimum:num("mixMinimum")},local:el("mixScope").value==="local"});
     const labels=mixLabels;
     const limits=r.periods.flatMap(x=>x.limits);
     const error=x=>x===null?"No cases":fmt(x);
     const policies=Object.values(r.policies);
     out.innerHTML='<strong>'+r.late+' of '+r.cases+' reports late · '+r.policies.ratio.reviews+' reviews per rule</strong>'+
       '<p>Unfilled reservations · '+limits.reduce((s,x)=>s+x.unavailable,0)+'<br>Quotas with only one review · '+limits.filter(x=>x.count===1).length+'</p>'+
       (r.controls.percentile?'<p>Range coverage counts hospital periods with enough history. Forecast loss weights underestimates by '+r.controls.percentile+'% and overestimates by '+(100-r.controls.percentile)+'%. Lower loss is better. Arrows compare last report with historical changes.</p>':'')+
       '<p>Bars show the share of selected cases with late reports. Errors are mean absolute differences from withheld readings in millimetres. Missed and pending counts cover all requests.</p>'+
       '<div class="grid">'+Object.entries(r.policies).map(([key,p])=>{
         const t=p.resources.totals;
         const classes=p.resources.classes;
         const base=p.countDispatch?.totals;
         const comparison=base?'<h3>Counts → projected</h3><p>Missed · '+base.missed+' → '+t.missed+
           '<br>Pending · '+base.pending+' → '+t.pending+'<br>On time · '+base.onTime+' → '+t.onTime+
           '<br>Ordinary misses · '+p.countDispatch.classes.ordinary.missed+' → '+classes.ordinary.missed+
           '<br>Unused slots · '+base.unusedSlots+' → '+t.unusedSlots+'<br>Expired packs · '+base.expired+' → '+t.expired+'</p>':'';
         const scores=p.forecastScore?'<h3>Historical changes</h3><p>Misses · '+p.lastDispatch.totals.missed+' → '+t.missed+
           '<br>Pending · '+p.lastDispatch.totals.pending+' → '+t.pending+'</p>'+
           Object.entries(p.forecastScore).map(([key,x])=>x.count?'<p>'+key+' · '+x.inside+' of '+x.count+' inside range<br>Mean width · '+fmt(x.width)+
             '<br>Loss · '+fmt(x.lastLoss)+' → '+fmt(x.loss)+'</p>':'<p>'+key+' · No eligible forecasts</p>').join(""):'';
         const details=classes?'<p>Review demand · '+p.requiredSlots+' slots and '+p.requiredPacks+' packs</p>'+
           '<p>Missed by request type<br>Ordinary · '+classes.ordinary.missed+'<br>Timely-report review · '+classes.timely.missed+
           '<br>Delayed-report review · '+classes.delayed.missed+'</p><p>Same selections at one slot and one pack each · '+p.unitTotals.missed+
           ' missed and '+p.unitTotals.pending+' pending</p>':'';
         const share=p.reviews?percent(p.lateReviews/p.reviews):null;
         return '<article><h3>'+labels[key]+'</h3><b>Late · '+p.lateReviews+' of '+p.reviews+(share?' ('+share+')':'')+'</b>'+
           '<div class="bar"><div style="width:'+(share||"0%")+'"></div></div>'+
           '<p>New selections versus ratio · '+p.replaced+'<br>Selected error · '+error(p.selectedError)+'<br>Other error · '+error(p.otherError)+
           '</p><p>On time · '+t.onTime+'<br>Late starts · '+t.late+'<br>Missed · '+t.missed+'<br>Pending · '+t.pending+'</p>'+comparison+scores+details+'</article>';
       }).join("")+'</div><details><summary>Hospital review counts over six periods</summary><div style="overflow:auto"><table><thead><tr><th>Hospital</th><th>Late reports</th><th>Ratio</th><th>Gap</th><th>Uncertainty</th><th>Combined</th><th>Protected</th></tr></thead><tbody>'+
       r.sites.map((h,i)=>'<tr><th>'+h.site+'</th><td>'+h.late+' of '+h.cases+'</td>'+policies.map(p=>'<td>'+p.grid.reduce((s,g)=>s+g[i],0)+'</td>').join("")+'</tr>').join("")+
       '</tbody></table></div></details>';
     mixedReport=r;
     if(r.controls.percentile){
       el("arrivalRule").innerHTML=Object.entries(mixLabels).map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join("");
       el("arrivalSite").innerHTML=r.sites.map(h=>'<option>'+h.site+'</option>').join("");
       el("arrivalPanel").hidden=false;
       renderArrivals();
     }
     resetTrade();
     el("repeatMix").disabled=false;
     el("saveMix").disabled=false;
   }catch(e){out.textContent=e.message;}
 };
 function resetReview(){
   resetMix();
   reviewReport=null;
   el("pairedPanel").hidden=true;
   el("pairDetail").replaceChildren();
   el("pairedSummary").replaceChildren();
   el("saveReview").disabled=true;
   el("reviewOutput").replaceChildren();
 }
 el("reviewThreshold").oninput=resetReview;
 el("saveReview").onclick=()=>{if(reviewReport)download(reviewReport,"forecast-workload.json");};
 el("runReview").onclick=()=>{
   resetReview();
   if(!resources)el("runResources").click();
   const output=el("reviewOutput");
   if(!resources){output.textContent="Check resource settings above.";return;}
   try{
     const r=forecastWorkload(sequence,resources.settings,el("reviewThreshold").valueAsNumber);
     const a=r.baseline.totals,b=r.expanded.totals;
     const error=x=>x===null?"No cases":fmt(x)+" millimetres";
     const examples=r.periods.map(sites=>sites.reduce((x,y)=>x.example.ratio>=y.example.ratio?x:y));
     output.innerHTML='<strong>'+r.reviews+' added reviews across '+(6*r.options.count)+' fictional pregnancies</strong>'+
       '<p>Baseline → with reviews<br>Requests · '+a.demand+' → '+b.demand+'<br>On-time share · '+percent(a.onTime/a.demand)+' → '+percent(b.onTime/b.demand)+
       '<br>Missed · '+a.missed+' → '+b.missed+'<br>Pending · '+a.pending+' → '+b.pending+'</p>'+
       '<p>Mean absolute error against withheld week 32 readings, correlated model<br>Review group · '+error(r.heldOut.review)+'<br>Other cases · '+error(r.heldOut.other)+'</p>'+
       '<p>Each period shows the individual with the largest disagreement. Case numbers are local to that hospital and period.</p><div class="grid">'+
       examples.map(({site,example:h},i)=>'<article><h3>Period '+(i+1)+' · '+r.periods[i].reduce((s,x)=>s+x.count,0)+' reviews</h3>'+
         '<p>Hospital '+site+' · case '+h.caseAtSite+'<br>Scan weeks · '+h.inputs.join(", ")+'</p><p>Week 32 predictions in millimetres<br>Independent · '+fmt(h.independent)+
         '<br>Correlated · '+fmt(h.persistent)+'<br>Standard deviation · '+fmt(h.deviation)+'</p><b>Ratio · '+fmt(h.ratio)+' · '+(h.review?'Review':'No review')+'</b></article>').join("")+'</div>';
     reviewReport=r;
     showPairs(r);
     el("saveReview").disabled=false;
   }catch(e){output.textContent=e.message;}
 };
 function clearResources(){
   resetReview();
   resetBudget();
   resources=null;
   el("resourceResult").replaceChildren();
   el("saveResources").disabled=true;
   el("resourceDetail").hidden=true;
 }
 function resetPeriods(){
   clearResources();
   sequence=null;
   el("savePeriods").disabled=true;
   el("periodOutput").replaceChildren();
 }
 function invalidate(){
   resetPeriods();
   resetCalibration();
   report=null;el("savePool").disabled=el("save").disabled=true;el("results").hidden=true;
   el("message").textContent="Settings changed. Run the comparison again.";
 }
 function run(){
   invalidate();
   try{
     const options={metric:el("metric").value,late:el("late").checked};
     for(const key of ["siteCount","changedSites","priorSpread","priorCorrelation","trainingCount","count","seed","assumed","actual","persistence","forecastCorrelation"])options[key]=el(key).valueAsNumber;
     const result=forecastCohort(options,el("inspect").valueAsNumber);
     el("summary").innerHTML=card("Independent growth",result.matched)+card("Test assumptions",result.experiment);
     const rows=[["Independent growth, assumed spread",result.matched],["Scan spread only",result.noiseOnly],
       ["Growth correlation only",result.correlationOnly],["Both",result.experiment]];
     const {local,pooled,review}=result.network;
     const display=m=>m.status==="Unknown"?"Unknown":m.status+" ("+fmt(m.distance)+")";
     function poolCard(key,label){
       const flags=local.filter(p=>p[key].status==="Flagged").length;
       const assessed=local.filter(p=>p[key].status!=="Unknown").length;
       const r=review[key];
       const sites=r.flags.map(f=>f.site+(f.distance>0?" ↑":" ↓")).join(", ");
       return '<article><h3>'+label+'</h3><b class="warn">'+r.status+'</b>'+
         (sites?'<p>Flagged hospitals · '+sites+'</p>':'<br>')+
         (r.opposing?'<p class="warn">Flags point in opposite directions.</p>':'')+
         '<strong>Pooled · '+display(pooled[key])+'</strong><p>'+
         pooled[key].currentCount+' usable evaluation histories</p>'+flags+' of '+assessed+' assessed hospitals flagged · '+(local.length-assessed)+' unknown'+
         (r.unknown.length?'<p>Unassessed hospitals · '+r.unknown.join(", ")+'</p>':'')+'</article>';
     }
     el("poolCards").innerHTML=poolCard("noise","Scan variance")+poolCard("growth","Growth correlation");
     const flagged=Object.entries(review).flatMap(([key,r])=>r.flags.map(f=>
       '<tr><th>'+f.site+'</th><td>'+(key==="noise"?"Scan variance":"Growth correlation")+
       '</td><td>'+fmt(f.distance)+'</td><td>'+display({status:f.peerStatus,distance:f.peerDistance})+
       '<br>'+f.peerCount+' usable histories</td></tr>'));
     el("peerRows").innerHTML=flagged.join("");
     el("peerTable").hidden=!flagged.length;
     el("poolRows").innerHTML=local.map((p,i)=>'<tr><th>'+(i+1)+'</th><td>'+(i<options.changedSites?"Test":"Historical")+
       '</td><td>'+display(p.noise)+'</td><td>'+display(p.growth)+'</td></tr>').join("");
     const frozen=result.frozenFit;
     el("frozenFit").textContent="Frozen for all scenarios · fitted spread "+fmt(frozen.spread)+
       " millimetres · correlation "+frozen.rho.toFixed(3)+(frozen.limited?" · parameter bound reached":"");
     function signal(label,m){
       return '<p>'+label+' · <b class="'+(m.status==="Flagged"?"warn":"")+'">'+m.status+'</b>'+
         (m.distance==null?"":" ("+fmt(m.distance)+")")+'<br>'+m.currentCount+' usable evaluation histories</p>';
     }
     el("monitor").innerHTML=rows.map(([label,s])=>'<article><h3>'+label+'</h3>'+
       signal("Scan variance",s.monitor.noise)+signal("Growth correlation",s.monitor.growth)+
       '<b>Week 32 · error and coverage</b><p>Frozen · '+fmt(s.frozen.absolute)+' millimetres · '+percent(s.frozen.coverage)+
       '<br>Fitted · '+fmt(s.fitted.absolute)+' millimetres · '+percent(s.fitted.coverage)+'</p>'+
       'Frozen minus fitted error · '+fmt(s.frozenDifference)+' millimetres<br>Standard error · '+fmt(s.frozenStandardError)+' millimetres</article>').join("");
     el("fits").innerHTML=rows.map(([label,{fit}])=>'<article><h3>'+label+'</h3>'+
       '<strong>Spread '+fmt(fit.spread)+' · correlation '+fit.rho.toFixed(3)+'</strong>'+
       '<p>Raw variance '+fmt(fit.variance.raw)+' square millimetres · standard error '+fmt(fit.variance.standardError)+
       '<br>Raw correlation '+fit.correlation.raw.toFixed(3)+' · standard error '+fit.correlation.standardError.toFixed(3)+'</p>'+
       (fit.limited?'<b class="warn">Fit limited to a spread of 0–10 and a correlation of −0.999 to 0.999.</b>':'')+'</article>').join("");
     el("contrast").innerHTML=rows.map(([label,s])=>
       '<tr><th>'+label+'</th>'+comparison(s)+'</tr>').join("");
     el("trace").innerHTML=trace(result.experiment.example);
     el("periodSite").replaceChildren(...Array.from({length:options.siteCount+1},(_,i)=>
       new Option(i?"Hospital "+i:"Pooled network",i)));
     el("periodSite").value="1";
     el("inspect").max=options.count;
     el("message").textContent=options.trainingCount+" training histories · "+options.count+" matched pairs · case "+result.inspect+" shown below";
     report=result;el("savePool").disabled=el("save").disabled=false;el("results").hidden=false;
   }catch(e){
     if(!(e instanceof RangeError))throw e;
     el("message").textContent=e.message;
     el("inspect").value=1;
   }
 }
 el("settings").oninput=()=>{el("inspect").value=1;invalidate();};
 el("run").onclick=run;
 el("inspect").oninput=()=>{el("savePool").disabled=el("save").disabled=true;el("trace").replaceChildren();};
 el("inspect").onchange=run;
 function showPeriods(){
   if(!sequence)return;
   const key=el("periodSignal").value,site=Number(el("periodSite").value);
   const rows=sequence.rounds.map(r=>({period:r.period,changed:r.changedSites,
     current:r.current[site][key],rolling:r.rolling[site][key],confirmed:r.confirmed[site][key],adaptive:r.adaptive[site][key]}));
   const scale=Math.max(4,...rows.flatMap(r=>[Math.abs(r.current.distance||0),Math.abs(r.rolling.distance||0)]));
   const x=i=>54+70*i,y=d=>117-91*d/scale;
   function plot(field,color){
     return rows.map((r,i)=>{
       const v=r[field].distance,prev=rows[i-1]?.[field].distance;
       if(!Number.isFinite(v))return "";
       return (Number.isFinite(prev)?'<line stroke="'+color+'" stroke-width="2" x1="'+x(i-1)+'" y1="'+y(prev)+'" x2="'+x(i)+'" y2="'+y(v)+'"/>':"")+
         '<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4" fill="'+color+'"/>';
     }).join("");
   }
   const signal=m=>m.status==="Unknown"?"Unknown":fmt(m.distance)+(m.status==="Flagged"?" · flag":"");
   const graph='<svg viewBox="0 0 440 248" role="img" aria-label="Signed change over six periods. Gold is current and blue is rolling. Dashed lines show thresholds.">'+
     [-3,0,3].map(d=>'<text x="10" y="'+(y(d)+5)+'" fill="#bed0cf">'+d+'</text><path d="M35 '+y(d)+'h388" stroke="#69888a" stroke-dasharray="'+(d?'5 4':'none')+'"/>').join("")+
     rows.map((r,i)=>'<text x="'+x(i)+'" y="234" text-anchor="middle" fill="#bed0cf">'+r.period+'</text>').join("")+
     plot("current","#ffc289")+plot("rolling","#8acdf4")+'</svg>';
   const delays=Object.entries(sequence.timing[site][key]).map(([method,t])=>{
     const label=method[0].toUpperCase()+method.slice(1);
     const outcome=t.delay===null?t.status:t.delay===0?"At onset":"Delay · "+t.delay+(t.delay===1?" period":" periods");
     return '<article><h3>'+label+'</h3><strong>'+outcome+'</strong><p>Flags outside change · '+(t.outside.join(", ")||"none")+
       '<br>Opposite direction during change · '+(t.opposite.join(", ")||"none")+'</p></article>';
   }).join("");
   el("periodOutput").innerHTML='<div class="grid"><div><p>Change in standard errors · gold current · blue rolling</p>'+
     (rows.some(r=>Number.isFinite(r.current.distance))?graph:"No usable signal in these periods.")+'</div>'+
     '<div style="overflow:auto"><table><thead><tr><th>Period</th><th>Conditions</th><th>Current</th><th>Rolling</th><th>Confirmed</th><th>Adaptive · accumulated score</th></tr></thead><tbody>'+
     rows.map(r=>'<tr><th>'+r.period+'</th><td>'+(site?(site<=r.changed?"Test":"Historical"):r.changed+(r.changed===1?" test site":" test sites"))+'</td><td>'+signal(r.current)+'</td><td>'+signal(r.rolling)+'</td><td>'+r.confirmed.status+'</td><td>'+(r.adaptive.status==="Unknown"?"Unknown":(r.adaptive.route||"No flag")+" · "+fmt(r.adaptive.evidence))+'</td></tr>').join("")+
     '</tbody></table></div></div><h3>First flag in the direction of the simulated change</h3><div class="grid" id="delays">'+delays+'</div>'+
     '<p>Delay counts periods from onset. Only flags during the change count. An incomplete comparison has missing evidence. Period numbers outside the change are listed separately.</p>';
 }
 el("periodSignal").onchange=el("periodSite").onchange=showPeriods;
 el("adaptiveCutoff").oninput=el("duration").oninput=el("windowSize").oninput=resetPeriods;
 el("runPeriods").onclick=()=>{
   resetPeriods();
   if(!report)return;
   try{
     sequence=periodStudy(report.options,el("duration").valueAsNumber,el("windowSize").valueAsNumber,el("adaptiveCutoff").valueAsNumber);
     showPeriods();
     el("savePeriods").disabled=false;
   }catch(e){el("periodOutput").textContent=e.message;}
 };
 el("savePeriods").onclick=()=>{if(sequence)download(sequence,"six-period-comparison.json");};
 function resourceTrace(){
   if(!resources)return;
   const method=resources.methods[el("resMethod").value];
   const i=Number(el("resHospital").value)-1;
   const summary=method.access[i];
   el("accessBars").innerHTML=method.access.map(s=>'<div style="display:grid;grid-template-columns:4em 1fr 5em;align-items:center;gap:8px">'+
     '<span>Site '+s.site+'</span><div style="position:relative;background:#0d2023;height:12px;border-radius:4px">'+
     '<div style="background:'+(s.shortfall?"#ffc289":"#93e4c2")+';height:100%;width:'+100*s.onTimeRate+'%"></div>'+
     '<div style="position:absolute;top:-3px;height:18px;border-left:2px solid white;left:'+resources.settings.target+'%"></div></div>'+
     '<span>'+percent(s.onTimeRate)+'</span></div>').join("");
   el("resourceTrace").innerHTML='<p>Hospital '+summary.site+' · '+summary.onTime+' of '+summary.demand+' started on time ('+percent(summary.onTimeRate)+') · target shortfall '+summary.shortfall+'</p>'+'<table><caption>Hospital ledger · source is the earlier decision input period</caption><thead><tr>'+
     ["Period","Source","Priority","Reserved pairs","New requests","Waiting at start","Slots","New packs","Carried","On time","Late","Missed","Waiting at end","Expired","Packs left"].map(x=>'<th>'+x+'</th>').join("")+
     '</tr></thead><tbody>'+method.rounds.map(r=>{
       const h=r.hospitals[i];
       return '<tr>'+[r.period,r.source??"—",h.queued===undefined?(h.priority?"Yes":"No"):[h.queued?"Queue":"",h.flagged?"Flag":"",h.reserved?"Target":""].filter(Boolean).join(" + ")||"None",h.reserved??"—",h.demand,h.due,h.capacity,h.fresh,h.carry,h.onTime,h.late,h.missed,h.waiting,h.expired,h.remaining].map(x=>'<td>'+x+'</td>').join("")+'</tr>';
     }).join("")+'</tbody></table>';
 }
 el("resMethod").onchange=el("resHospital").onchange=resourceTrace;
 el("resourceFields").oninput=clearResources;
 el("runResources").onclick=()=>{
   clearResources();
   if(!report)return;
   if(!sequence)el("runPeriods").click();
   if(!sequence){el("resourceResult").textContent="Check the six-period settings above.";return;}
   const settings={signal:el("resSignal").value};
   settings.target=el("resTarget").valueAsNumber;
   settings.variation=el("resVariation").valueAsNumber;
   settings.demandSeed=el("resDemandSeed").valueAsNumber;
   settings.queueShare=el("resQueueShare").valueAsNumber;
   for(const field of ["Lag","First","Sites","Start","Duration","Extra","Slots","Packs"])
     settings[field.toLowerCase()]=el("res"+field).valueAsNumber;
   try{
     resources=resourceStudy(sequence,settings);
     el("resourceResult").innerHTML='<div style="overflow:auto"><table><caption>Network totals · '+resources.methods.rotate.totals.demand+' requests</caption>'+
       '<thead><tr><th>Allocation</th><th>On time</th><th>Late</th><th>Missed</th><th>Pending</th><th>Unused slots</th><th>Expired packs</th><th>Packs left</th><th>Lowest hospital on-time rate</th><th>Highest minus lowest in percentage points</th><th>Hospitals below target</th><th>Shortfall</th></tr></thead><tbody>'+
       Object.entries(strategies).map(([key,name])=>{
         const t=resources.methods[key].totals;
         return '<tr><th>'+name+'</th>'+[t.onTime,t.late,t.missed,t.pending,t.unusedSlots,t.expired,t.remaining,percent(resources.methods[key].worstRate),fmt(100*resources.methods[key].rateGap),resources.methods[key].below.length,resources.methods[key].shortfall].map(v=>'<td>'+v+'</td>').join("")+'</tr>';
       }).join("")+'</tbody></table></div>';
     const b=resources.bound;
     const message=b?"Target impossible under these budgets. Hospitals "+b.sites.join(", ")+" need "+b.required+
       " on-time starts together. Even assigning them all extras allows at most "+b.ceiling+" (slot limit "+b.slotLimit+
       ", pack limit "+b.packLimit+"). Minimum shortfall · "+b.deficit+".":
       resources.methods.target.below.length?"The allocation missed the target. The capacity check leaves feasibility unknown.":
       "The target allocation met the requested rate at every hospital in this simulation.";
     el("resourceResult").insertAdjacentHTML("afterbegin",'<p id="accessBound">'+message+'</p>');
     el("resMethod").replaceChildren(...Object.entries(strategies).map(([key,name])=>new Option(name,key)));
     el("resMethod").value="hybrid";
     el("resHospital").replaceChildren(...Array.from({length:report.options.siteCount},(_,i)=>new Option(i+1,i+1)));
     el("resHospital").value=settings.first;
     el("resourceDetail").hidden=false;
     resourceTrace();
     el("saveResources").disabled=false;
   }catch(e){clearResources();el("resourceResult").textContent=e.message;}
 };
 el("saveResources").onclick=()=>{if(resources)download(resources,"resource-comparison.json");};
 function renderBudgets(b){
   const fraction=m=>m.successes+" of "+m.count;
   const line=(v,label)=>{
     const check=v.validation??v.screen;
     return '<article><h3>'+label+'</h3><strong>'+v.slots+' slots · '+v.packs+' packs</strong>'+
       '<p>Increase per period · '+v.extraSlots+' slots and '+v.extraPacks+' packs</p>'+
       (b.fixed?"Fixed workload":'Screen · '+fraction(v.screen)+'<br>Fresh draws · '+fraction(check))+
       (v.repeat?'<p>Repeat check · '+fraction(v.repeat)+' ('+percent(v.repeat.successes/512)+')<br>Passes per 128 · '+v.repeat.batches.join(' / ')+
       '<br><b class="warn">'+(v.repeat.meets?"Repeat target met":"Repeat target missed")+'</b></p>':'')+
       '<p>'+(b.fixed?'Fixed workload':'First check')+' · '+(check.meets?"Target met":"Target missed")+' · average shortfall '+fmt(check.averageShortfall)+
       '<br>Average missed '+fmt(check.averageMissed)+' · pending '+fmt(check.averagePending)+'</p></article>';
   };
   const table=b.slots.map((s,i)=>'<tr><th>'+s+'</th>'+b.packs.map((p,j)=>{
     const v=b.grid[i*b.packs.length+j];
     return '<td style="text-align:center;padding:8px;background:rgba(78,196,154,'+(v.screen.successes/v.screen.count*.42)+');'+
       (b.frontier.includes(v)?'outline:2px solid #ffc289;outline-offset:-2px;':'')+'">'+v.screen.successes+'</td>';
   }).join("")+'</tr>').join("");
   el("budgetResults").innerHTML='<p>Minimum hospital rate · '+b.settings.target+'%. Required workload pass rate · '+b.required+'%.</p>'+
     (b.fixed?'<p>Demand is fixed. One workload was evaluated with no separate validation.</p>':
      '<p>Screening used 64 workloads. The first check used 128 more, followed by four batches of 128. Each budget received the same draws within each stage.</p>')+
     '<div class="grid">'+line(b.grid[0],"Starting budget")+
     b.frontier.filter(x=>x!==b.grid[0]).map((v,i)=>line(v,"Candidate "+(i+1))).join("")+'</div>'+
     (!b.frontier.length?'<p>No tested budget met the screening requirement. Other allocations or untested budgets may still work.</p>':'')+
     '<div style="overflow:auto"><table><caption>Passing workloads out of '+b.grid[0].screen.count+' · rows are extra network slots, columns are extra packs. Outlines mark screening finalists.</caption>'+
     '<thead><tr><th>Slots / packs</th>'+b.packs.map(p=>'<th style="text-align:center">'+p+'</th>').join("")+'</tr></thead><tbody>'+table+'</tbody></table></div>';
 }
 el("budgetControls").oninput=resetBudget;
 el("runBudget").onclick=async()=>{
   resetBudget();
   if(!resources)el("runResources").click();
   const output=el("budgetResults");
   if(!resources){output.textContent="Check the resource and period settings above.";return;}
   const id=budgetGeneration;
   el("runBudget").disabled=true;
   try{
     const search=accessBudgets(sequence,resources.settings,el("budgetStep").valueAsNumber,el("budgetRequired").valueAsNumber);
     while(true){
       const {value,done}=search.next();
       if(done){
         renderBudgets(value);budgetReport=value;el("saveBudget").disabled=false;
         break;
       }
       if(value.tested%3===1){
         output.textContent="Testing budgets · "+value.tested+" of "+value.total;
         await new Promise(resolve=>setTimeout(resolve,0));
         if(id!==budgetGeneration)return;
       }
     }
   }catch(e){output.textContent=e.message;}
   finally{if(id===budgetGeneration)el("runBudget").disabled=false;}
 };
 el("saveBudget").onclick=()=>{if(budgetReport)download(budgetReport,"access-budgets.json");};
 el("outageFields").oninput=resetOutage;
 el("runOutage").onclick=async()=>{
   resetOutage();
   if(!resources)el("runResources").click();
   const output=el("outageOutput");
   if(!resources){output.textContent="Check resource settings above.";return;}
   const id=outageGeneration;
   el("runOutage").disabled=true;
   const number=id=>el(id).valueAsNumber;
   try{
     const iterator=disruptionSearch(sequence,resources.settings,number("budgetStep"),number("budgetRequired"),
       {slotCost:number("slotCost"),packCost:number("packCost")},
       {start:number("outStart"),duration:number("outDuration"),slotLoss:number("outSlots"),packLoss:number("outPacks")});
     let r;
     while(!(r=iterator.next()).done){
       const {phase,tested,total}=r.value;
       if(tested%4===1||phase==="Checking candidates"){
         output.textContent=(phase||"Normal delivery")+" · "+tested+" of "+total;
         await new Promise(resolve=>setTimeout(resolve,0));
         if(id!==outageGeneration)return;
       }
     }
     const report=r.value;
     const cards=report.selected.map((x,i)=>{
       const check=x.validation??x.screen;
       const label=x.lowestCost?"Lowest screening cost":i===0?"Starting budget":"Normal delivery finalist";
       return '<article><h3>'+label+'</h3><strong>'+x.slots+' slots · '+x.packs+' packs</strong><p>'+x.cost+
         ' credits for six periods</p><p>Passed both · '+check.both+' of '+check.count+' ('+percent(check.both/check.count)+
         ')</p><p>Normal only · '+check.normalOnly+'<br>Interruption only · '+check.disruptedOnly+'<br>Neither · '+check.neither+
         '</p><b class="warn">'+(check.meets?"Requirement met":"Requirement missed")+'</b></article>';
     }).join("");
     output.innerHTML='<p>'+report.grid.length+' budgets screened · '+report.settings.target+'% hospital target · '+report.required+
       '% required workload pass rate.</p><p>'+(report.fixed?"One fixed workload. No separate check.":"64 screening workloads. Results below use 512 separate paired workloads.")+
       '</p>'+(report.selected.some(x=>x.lowestCost)?"":"<p>No budget on this grid passed both conditions often enough during screening.</p>")+
       '<div class="grid">'+cards+'</div><p>Lowest cost refers to screening on this grid. A failed check remains visible. Untested budgets may be cheaper.</p>';
     outageReport=report;
     resetLocal();
     el("saveOutage").disabled=false;
   }catch(e){output.textContent=e.message;}
   finally{if(id===outageGeneration)el("runOutage").disabled=false;}
 };
 el("saveOutage").onclick=()=>{if(outageReport)download(outageReport,"interruption-comparison.json");};
 el("calibrate").onclick=async()=>{
   const current=report;
   if(!current)return;
   resetCalibration();
   el("calibrate").disabled=true;
   const output=el("thresholdResult"),trials=[];
   try{
     for(const seed of calibrationSeeds(current.options.seed)){
       if(trials.length%10===0){
         output.textContent="Simulating unchanged networks · "+trials.length+" of 199";
         await new Promise(resolve=>setTimeout(resolve,0));
         if(report!==current)return;
       }
       trials.push(thresholdTrial(current.options,seed));
     }
     const result=finishCalibration(current,trials);
     const line=(name,c)=>'<article><h3>'+name+'</h3>'+c.before+' → '+c.after+
       '<p>Pooled · '+c.pooledBefore+' → '+c.pooledAfter+'</p>Hospitals losing a flag · '+(c.removed.join(", ")||"none")+'</article>';
     output.innerHTML='<strong>Cutoff · 3.00 → '+fmt(result.threshold)+' standard errors</strong><p>'+
       result.observed.assessed+' checks per network. Networks with a flag during calibration · '+
       result.originalCount+' → '+result.adjustedCount+' of 199.</p><div class="grid">'+
       line("Scan variance",result.changes.noise)+line("Growth correlation",result.changes.growth)+'</div>';
     calibration=result;
     el("saveCalibration").disabled=false;
   }catch(e){
     output.textContent=e.message;
   }finally{
     if(report===current)el("calibrate").disabled=false;
   }
 };
 el("saveCalibration").onclick=()=>{if(calibration)download(calibration,"threshold-comparison.json");};
 el("savePool").onclick=()=>{if(report)download(report.network.packets,"hospital-summaries.json");};
 el("save").onclick=()=>{if(report)download(report,"forecast-cohort.json");};
 function download(data,name){
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
   a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 run();
})();
