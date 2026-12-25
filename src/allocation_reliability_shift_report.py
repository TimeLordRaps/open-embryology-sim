from pathlib import Path
import json
root=Path(__file__).parent.parent
rows=json.loads((root/'src/allocation_reliability_shift.json').read_text())
expiry=json.loads((root/'src/allocation_width_expiry.json').read_text())
controls=json.loads((root/'src/allocation_recency_controls.json').read_text())
assert len(rows)==len(expiry)==len(controls)==5184
for r,c in zip(rows,controls):
    assert all(r[k]==c[k] for k in ('cohort','pattern','direction','every','outage','j','start'))
    for age in ('spread','weekScaled','spreadScaled'):
        r[age]=c[age]
for r,w in zip(rows,expiry):
    assert all(r[k]==w[k] for k in ('cohort','pattern','direction','every','outage','j','start'))
    r['used']=w['used']
    for age in ('origin','released','week'):
        r[age]=w[age]
timing=json.loads((root/'src/allocation_switch_timing.json').read_text())
assert len(timing)==480
fresh=json.loads((root/'src/allocation_retention_trend.json').read_text())['rows']
assert len(fresh)==2592
audit=json.loads((root/'src/allocation_repeat_access_audit.json').read_text())
assert [p['id'] for p in audit]==[15,16,17,18]
reset=json.loads((root/'src/allocation_recovery_reset.json').read_text())
assert [p['id'] for p in reset]==list(range(7,19))
reset=[dict(id=p['id'],groups=p['groups']) for p in reset]
assert all(len(p['groups'])==24 for p in reset)
replicas=json.loads((root/'src/allocation_retention_replication.json').read_text())
assert [p['id'] for p in replicas]==list(range(7,15))
replicas=[dict(id=p['id'],groups=p['groups']) for p in replicas]
assert all(len(p['groups'])==24 for p in replicas)
style=(root/'pages/allocation_growth_mixture.html').read_text(encoding='utf8').split('<style>')[1].split('</style>')[0]
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Changing scan reliability | Open Embryology Sim</title><style>STYLE
tr.change td{border-top:3px solid #398b82} .bar{display:block;height:5px;background:#398b82;margin-top:5px}</style>
<a href="allocation_mixed_growth.html">← Mixed populations</a>
<h1>When scan reliability changes</h1>
<p>On day 61, the size of third-scan measurement errors changes for incoming cases. Follow 12 synthetic cohorts of 120 pregnancies, one arrival per day in each. These are the fifth experiment’s cases with standard fourth-report timing.</p>
<nav>
<label>Scan error<select id="direction"><option value="rise">Original to doubled</option><option value="fall">Doubled to original</option></select></label>
<label>Repeat schedule<select id="every"><option value="10">Every tenth case</option><option value="5">Every fifth case</option></select></label>
<label>Availability<select id="outage"><option value="0">All scheduled repeats</option><option value="1">Unavailable days 61–80</option></select></label>
<label>Growth patterns<select id="pattern"><option value="even">Equal shares</option><option value="majority">60% original growth</option><option value="change">Majority changes on day 61</option></select></label>
</nav>
<section><small>DAYS 61–120</small><h2>After the change</h2><p>Confirm rise waits for two consecutive updates before choosing adaptive widening. Confirm fall waits only before returning to guarded widening. Confirm both waits in either direction. All three use the last four completed pairs and the same repeat schedule.</p><p id="work" aria-live="polite"></p>
<table><thead><tr><th>Method</th><th>Adaptive selected</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="summary"></tbody></table>
<p>Width and interval score are in millimetres. Lower scores are better. Each row covers 2,160 measurements from 720 cases. Measurements within cases are correlated.</p></section>
<section><small>REPORT AGE · DAYS 61–120</small><h2>Does older evidence slow recovery?</h2>
<label>Widening selector<select id="strategy"><option value="recent">Last four</option><option value="all">All pairs</option><option value="confirmed">Confirm both</option><option value="confirmHigh">Confirm rise</option><option value="confirmLow">Confirm fall</option></select></label>
<p>Compare keeping every released error with three age limits. The release clock starts when the fourth report arrives. The scan clock starts at the third scan that produced the forecast. A report is excluded when its age reaches the limit.</p>
<table><thead><tr><th>Window</th><th>Mean reports used</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="expiry"></tbody></table>
<p id="effect"></p><p>The limits affect interval widening only. Growth estimates, the repeat schedule and method selection remain identical. The same prior weight of 30 reports applies, so retaining fewer reports also pulls widths toward the original forecast. Scores and widths are in millimetres.</p></section>
<section><small>MATCHED REPORT COUNTS · DAYS 61–120</small><h2>Does recency help at the same sample size?</h2>
<p>The selector above applies here too. For each forecast, compare the last seven days of releases with the same number of reports spaced across all released history. Fixed gives the original width the weight of 30 reports. Scaled reduces that weight to preserve its share in the full-history calculation.</p>
<table><thead><tr><th>Reports</th><th>Prior</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="matched"></tbody></table>
<p id="contrast"></p><p>Negative differences favor recent reports. Width and score are in millimetres. This comparison uses one deterministic spacing rule. The guarded margin still depends on the selected reports.</p></section>
<section><small>FRESH CASES · DAYS 61–120</small><h2>Can scan pairs guide report selection?</h2>
<p>This table uses a sixth set of 1,440 synthetic pregnancies. The four main filters apply. Widening always uses the last-four selector here. Recent and spaced use equal report counts and the fixed prior. The original forecast uses no widening.</p>
<p>Trend compares variance from the last two completed repeat pairs with the previous two. It chooses spaced reports on an increase and recent reports otherwise. Before four pairs arrive it uses recent reports. The selection rule sees no future readings or simulated change label.</p>
<table><thead><tr><th>Method</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="trend"></tbody></table>
<p id="trendResult"></p><p id="replication"></p><p>Scores and widths are in millimetres. Lower scores are better. Growth paths and noise seeds change here. Calendars, access schedules and model assumptions stay the same.</p></section>
<section><small>REPLICATION · SETS 7–14</small><h2>Does the result hold across populations?</h2>
<p>Eight additional sets of 1,440 synthetic pregnancies repeat the same experiment. Each set contributes one paired difference per comparison. The simulated calendars and growth rules are shared. Only the growth and measurement noise seeds change.</p>
<label>Settings per population<select id="scope"><option value="all">Average all 12 for this error direction</option><option value="one">Use the selected schedule, availability and growth pattern</option></select></label>
<p id="replicaSummary" aria-live="polite"></p>
<table><thead><tr><th>Set</th><th>Recent minus spaced</th><th>Trend minus recent</th><th>Trend minus original</th></tr></thead><tbody id="replicas"></tbody></table>
<p>Differences are mean interval scores in millimetres. Negative values favor the first method. The all-settings view averages within each population before comparing populations. The range describes these simulations only.</p></section>
<section><small>RECOVERY EXPERIMENT · DAYS 61–120</small><h2>When should widening stop?</h2>
<p>Reset uses the original interval when the last two completed repeat pairs estimate reading variance at or below twice its nominal value. Otherwise it uses Trend. This decision is reversible and uses no additional repeats. Earlier reports remain available.</p>
<label>Evaluation cases<select id="resetSet"><option value="new">Fresh sets 15–18</option><option value="old">Replay sets 7–14</option></select></label>
<p>The error direction and settings selector in the replication section apply here. The fresh sets use new growth and noise seeds. The replay sets informed the rule.</p>
<table><thead><tr><th>Method</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean score</th></tr></thead><tbody id="resetScores"></tbody></table>
<p id="resetSummary" aria-live="polite"></p>
<table><thead><tr><th>Set</th><th>Original selected by reset</th><th>Reset minus trend</th><th>Reset minus original</th></tr></thead><tbody id="resetResults"></tbody></table>
<p>Widths and interval scores are in millimetres. Negative differences favor reset. Selection counts include cases where Trend already gave the original width. All sets share simulator assumptions.</p></section>
<section><small>REPEAT ACCESS · SETS 15–18</small><h2>When does reset still widen forecasts?</h2>
<p>Each row counts earlier repeat pairs completed since day 61. Once two have arrived, both pairs used by reset reflect the new error setting. This is a retrospective breakdown. The rule itself never sees the change date. The four main filters apply here.</p>
<table><thead><tr><th>New pairs</th><th>Days per cohort</th><th>Widened</th><th>Score change</th><th>Contribution</th></tr></thead><tbody id="audit"></tbody></table>
<p>Score change is reset minus original within each row. Contribution weights that difference by the share of forecasts in the row. Both are in millimetres. Negative values favor reset. Widened counts only intervals wider than the original.</p>
<h2>What do additional repeats change?</h2>
<p>The same cases and growth patterns are scored under all four schedules. Repeat counts cover days 61–120 per cohort. Coverage gains are percentage points over the original interval.</p>
<table><thead><tr><th>Schedule</th><th>Completed</th><th>Days before two pairs</th><th>Coverage gain</th><th>Score change</th></tr></thead><tbody id="accessCosts"></tbody></table>
<p>Each cohort has one arrival per day. A pair completed today first informs tomorrow’s forecast. The outage skips repeats on days 61–80. One repeat contains three measurements.</p></section>
<section><small>DAYS 1–120</small><h2>When does the choice change?</h2>
<p>Bars show the share of forecasts using adaptive widening. The line marks the error change. Repeat counts are per cohort.</p>
<label>Timeline comparison<select id="policy"><option value="confirmed">Confirm both</option><option value="confirmHigh">Confirm rise</option><option value="confirmLow">Confirm fall</option></select></label>
<table><thead><tr><th>Days</th><th>Repeats</th><th>All pairs</th><th>Last four</th><th id="policyTitle">Confirm both</th></tr></thead><tbody id="timeline"></tbody></table>
<p>Only a new completed repeat can confirm a proposal. The windows overlap. An opposing update cancels the proposal. Missed repeats leave it pending. Decisions change on the next day.</p></section>
<section><small>SWITCH TIMING · 12 COHORTS</small><h2>How often does the selector switch?</h2>
<p id="target"></p>
<table><thead><tr><th>Method</th><th>Already there</th><th>Switched</th><th>Never reached</th><th>Median delay</th><th>Mean days off target</th></tr></thead><tbody id="timing"></tbody></table>
<p>Day 61 decisions use only earlier readings. Median days to first switch exclude cohorts already at target and those that never reached it. Days off target include every cohort and all reversals through day 120.</p>
<h2>What if scan error stays constant?</h2>
<p id="control"></p>
<table><thead><tr><th>Method</th><th>Initially off target</th><th>Left target at least once</th><th>Mean days off target</th></tr></thead><tbody id="stable"></tbody></table>
<p>These are method choices, not diagnoses or proof that one method fits a case better. Growth pattern does not affect the repeat pairs, so these counts use each cohort once.</p></section>
<h2>What the forecaster knows</h2><p>All five selectors start with guarded widening. After two completed pairs they propose adaptive widening when estimated reading variance exceeds twice the nominal variance. They exclude the current case’s repeat. The last-four and confirmed selectors drop older pairs when estimating variance. Both widening methods still learn from earlier fourth readings as they arrive, including reports pending at the change. Missed repeats are skipped. The original forecast uses no repeats. These synthetic comparisons do not establish clinical benefit.</p>
<script>
const audits=AUDITROWS;
const populations=REPLICAS,resetSets=RESETSETS;
const trials=TIMINGDATA,fresh=FRESHROWS;
const rows=DATA,el=id=>document.getElementById(id),sum=(a,f)=>a.reduce((s,r)=>s+f(r),0);
function line(id,values){
 const tr=el(id).insertRow();
 for(const v of values)tr.insertCell().textContent=v;
 return tr;
}
function render(){
 const a=rows.filter(r=>r.direction===el("direction").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value)&&r.pattern===el("pattern").value);
 const t=trials.filter(r=>r.direction===el("direction").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value));
 const rising=el("direction").value==="rise";
 el("target").textContent="The target from day 61 is "+(rising?"adaptive widening for doubled error.":"guarded widening for original error.");
 el("control").textContent="Matched controls keep "+(rising?"original error and a guarded target":"doubled error and an adaptive target")+" throughout. The same repeat schedule and outage apply.";
 el("timing").replaceChildren();el("stable").replaceChildren();
 for(const [k,name] of Object.entries({all:"All pairs",recent:"Last four",confirmed:"Confirm both",confirmHigh:"Confirm rise",confirmLow:"Confirm fall"})){
   const group=t.filter(r=>r.key===k);
   const delays=group.filter(r=>r.delay!==null).map(r=>r.delay).sort((a,b)=>a-b);
   const n=delays.length,initial=group.filter(r=>r.initial).length;
   const median=n?(delays[Math.floor((n-1)/2)]+delays[Math.floor(n/2)])/2:"—";
   line("timing",[name,initial,n,group.length-n-initial,median,(sum(group,r=>r.away)/group.length).toFixed(1)]);
   line("stable",[name,group.filter(r=>!r.control.initial).length,group.filter(r=>r.control.exits>0).length,(sum(group,r=>r.control.away)/group.length).toFixed(1)]);
 }
 el("audit").replaceChildren();el("accessCosts").replaceChildren();
 const bins=audits.flatMap(p=>p.bins).filter(b=>b.direction===el("direction").value&&b.pattern===el("pattern").value);
 const countBins=list=>sum(list,b=>b.n);
 const schedule=(every,outage)=>bins.filter(b=>b.every===every&&b.outage===outage);
 const selectedBins=schedule(+el("every").value,Boolean(+el("outage").value));
 const cases=countBins(selectedBins);
 for(const [i,label] of ["None","One","Two or more","Total"].entries()){
   const group=selectedBins.filter(b=>i===3||b.stage===i),n=countBins(group),change=sum(group,b=>b.delta);
   line("audit",[label,60*n/cases,(100*sum(group,b=>b.widened)/n).toFixed(1)+"%",(change/n).toFixed(4),(change/cases).toFixed(4)]);
 }
 for(const every of [10,5])for(const outage of [false,true]){
   const group=schedule(every,outage),n=countBins(group);
   line("accessCosts",["Every "+every+(outage?" · outage":" · full"),(outage?40:60)/every,60*countBins(group.filter(b=>b.stage<2))/n,(100*sum(group,b=>b.addedCoverage)/n).toFixed(2),(sum(group,b=>b.delta)/n).toFixed(4)]);
 }
 const post=a.filter(r=>r.start>=60);
 const mean=(list,k,f)=>sum(list,r=>r[k][f])/(list.length*20);
 el("trend").replaceChildren();
 const matchedCases=fresh.filter(r=>r.direction===el("direction").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value)&&r.pattern===el("pattern").value);
 for(const [key,name] of Object.entries({base:"Original",week:"Recent",spread:"Spaced",trend:"Trend"})){
   line("trend",[name,(100*mean(matchedCases,key,"covered")).toFixed(2)+"%",mean(matchedCases,key,"width").toFixed(2),mean(matchedCases,key,"interval").toFixed(3)]);
 }
 el("trendResult").textContent="Trend selected spaced reports for "+(100*sum(matchedCases,r=>r.spaced)/(20*matchedCases.length)).toFixed(1)+"% of forecasts.";
 function wins(data,read){
   const totals=new Map();
   for(const r of data){
     if(r.direction!==el("direction").value||r.start<60)continue;
     const id=[r.pattern,r.every,r.outage].join("/");
     totals.set(id,(totals.get(id)||0)+read(r));
   }
   return [...totals.values()].filter(x=>x<0).length;
 }
 const previousWins=wins(rows,r=>r.week.recent.interval-r.spread.recent.interval);
 const freshWins=wins(fresh,r=>r.week.interval-r.spread.interval);
 el("replication").textContent="Across all 12 settings for this error direction, recent scored better than spaced in "+previousWins+" on the fifth set and "+freshWins+" on the sixth. Settings reuse cases within each set.";
 el("resetScores").replaceChildren();
 el("resetResults").replaceChildren();
 const results=resetSets.filter(p=>(p.id>=15)===(el("resetSet").value==="new")).map(p=>{
   const groups=p.groups.filter(r=>r.direction===el("direction").value&&(el("scope").value==="all"||(r.pattern===el("pattern").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value))));
   const avg=(k,f)=>sum(groups,r=>r[k][f])/sum(groups,r=>r.n);
   const delta=k=>avg("reset","interval")-avg(k,"interval");
   line("resetResults",[p.id,(100*avg("reset","reverted")).toFixed(1)+"%",delta("trend").toFixed(4),delta("base").toFixed(4)]);
   return {avg,delta};
 });
 for(const [k,name] of Object.entries({base:"Original",trend:"Trend",reset:"Reset"})){
   const average=f=>sum(results,r=>r.avg(k,f))/results.length;
   line("resetScores",[name,(100*average("covered")).toFixed(2)+"%",average("width").toFixed(3),average("interval").toFixed(4)]);
 }
 const better=k=>results.filter(r=>r.delta(k)<0).length;
 el("resetSummary").textContent="Across "+results.length+" populations, reset scored lower than trend in "+better("trend")+" and lower than original in "+better("base")+".";
 el("replicas").replaceChildren();
 const differences=populations.map(p=>{
   const groups=p.groups.filter(r=>r.direction===el("direction").value&&(el("scope").value==="all"||(r.pattern===el("pattern").value&&r.every===+el("every").value&&r.outage===Boolean(+el("outage").value))));
   const delta=(left,right)=>sum(groups,r=>(r[left].interval-r[right].interval)/r.n)/groups.length;
   const values=[delta("week","spread"),delta("trend","week"),delta("trend","base")];
   line("replicas",[p.id,...values.map(x=>x.toFixed(4))]);
   return values;
 });
 const averages=[0,1,2].map(i=>sum(differences,d=>d[i])/differences.length);
 line("replicas",["Mean",...averages.map(x=>x.toFixed(4))]);
 const diffs=differences.map(d=>d[0]);
 el("replicaSummary").textContent="Recent scored lower than spaced in "+diffs.filter(x=>x<0).length+" of 8 populations. Differences ranged from "+Math.min(...diffs).toFixed(4)+" to "+Math.max(...diffs).toFixed(4)+" millimetres.";
 el("expiry").replaceChildren();
 const strategy=el("strategy").value;
 const scores=[];
 for(const [key,name] of Object.entries({full:"All released",released:"15 days from release",origin:"45 days from scan",week:"7 days from release"})){
   const group=key==="full"?post:post.map(r=>r[key]);
   const score=mean(group,strategy,"interval");
   scores.push(score);
   line("expiry",[name,(sum(group,r=>r.used)/(20*group.length)).toFixed(1),(100*mean(group,strategy,"covered")).toFixed(2)+"%",mean(group,strategy,"width").toFixed(2),score.toFixed(3)]);
 }
 el("matched").replaceChildren();
 const matched=[];
 for(const [key,name,weight] of [["week","Recent","Fixed"],["spread","Spaced","Fixed"],["weekScaled","Recent","Scaled"],["spreadScaled","Spaced","Scaled"]]){
   const sample=post.map(r=>r[key]);
   const score=mean(sample,strategy,"interval");
   matched.push(score);
   line("matched",[name,weight,(100*mean(sample,strategy,"covered")).toFixed(2)+"%",mean(sample,strategy,"width").toFixed(2),score.toFixed(3)]);
 }
 el("contrast").textContent="Recent minus spaced score · fixed "+(matched[0]-matched[1]).toFixed(3)+" · scaled "+(matched[2]-matched[3]).toFixed(3)+".";
 const same=post.every(r=>JSON.stringify(r.origin)===JSON.stringify(r.released));
 el("effect").textContent=(same?"The 15-day and 45-day windows give identical results here. ":"")+"Seven-day score minus full history · "+(scores[3]-scores[0]).toFixed(3)+" millimetres. Negative values favor expiration.";
 const pct=x=>(100*x).toFixed(2)+"%";
 const per=(list,f)=>sum(list,r=>r[f])/36;
 el("work").textContent=per(post,"available")+" of "+per(post,"booked")+" scheduled repeats completed per cohort after the change. "+per(a,"available")+" completed over all 120 days.";
 el("policyTitle").textContent=el("policy").selectedOptions[0].textContent;
 el("summary").replaceChildren();el("timeline").replaceChildren();
 for(const [k,name] of Object.entries({base:"Original",all:"All pairs",recent:"Last four",confirmed:"Confirm both",confirmHigh:"Confirm rise",confirmLow:"Confirm fall"}))
 line("summary",[name,k==="base"?"—":pct(mean(post,k,"selected")),pct(mean(post,k,"covered")),mean(post,k,"width").toFixed(2),mean(post,k,"interval").toFixed(3)]);
 for(let start=0;start<120;start+=20){
   const b=a.filter(r=>r.start===start),rates=["all","recent",el("policy").value].map(k=>mean(b,k,"selected"));
   const tr=line("timeline",[(start+1)+"–"+(start+20),per(b,"available"),...rates.map(pct)]);
   if(start===60)tr.className="change";
   rates.forEach((v,i)=>{const bar=document.createElement("span");bar.className="bar";bar.style.width=100*v+"%";tr.cells[2+i].append(bar)});
 }
}
document.oninput=render;render();
</script></html>"""
(root/'pages/allocation_reliability_shift.html').write_text(html.replace('STYLE',style).replace('AUDITROWS',json.dumps(audit,allow_nan=False)).replace('RESETSETS',json.dumps(reset,allow_nan=False)).replace('REPLICAS',json.dumps(replicas,allow_nan=False)).replace('FRESHROWS',json.dumps(fresh,allow_nan=False)).replace('TIMINGDATA',json.dumps(timing)).replace('DATA',json.dumps(rows,allow_nan=False,separators=(',',':'))),encoding='utf8')
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_reliability_shift.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
