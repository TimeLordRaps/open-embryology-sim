from pathlib import Path
import json
root=Path(__file__).parent.parent
rows=json.loads((root/'src/allocation_mixed_access.json').read_text())
assert len(rows)==1080
repeats=json.loads((root/'src/allocation_access_repeats.json').read_text())
assert len(repeats)==216
fresh=json.loads((root/'src/allocation_access_holdout.json').read_text())['rows']
assert len(fresh)==216
cal=json.loads((root/'src/allocation_mixed_calibration.json').read_text())
assert len(cal['rows'])==1080
adaptive=json.loads((root/'src/allocation_adaptive_width.json').read_text())['rows']
guard=json.loads((root/'src/allocation_guarded_width.json').read_text())
assert len(adaptive)==len(guard['replay'])==len(guard['fresh']['rows'])==2160
assert adaptive==[{k:v for k,v in r.items() if k not in ('guarded','widened')} for r in guard['replay']]
style=(root/'pages/allocation_growth_mixture.html').read_text(encoding='utf8').split('<style>')[1].split('</style>')[0]
switch=json.loads((root/'src/allocation_repeat_switch.json').read_text())['rows']
assert len(switch)==2160
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mixed populations | Open Embryology Sim</title><style>STYLE</style>
<a href="allocation_growth_mixture.html">← Single-rule experiments</a>
<h1>Different growth patterns in one cohort</h1>
<p>Each fictional pregnancy follows one of five growth rules after scan three. The forecasters see earlier reports as they arrive. The simulator uses assigned rules to generate outcomes, vary access and score subgroups. Forecasters never receive the labels. The same 1,440 synthetic cases recur across experiments.</p>
<nav>
<label>Population<select id="pattern"><option value="even">Equal shares</option><option value="majority">60% original growth</option><option value="change">Majority changes halfway</option></select></label>
<label>Third scan error<select id="factor"><option value="1">Original</option><option value="2">Doubled</option></select></label>
<label>Cases scored<select id="phase"><option value="all">All cases</option><option value="0">First 60 per cohort</option><option value="1">Last 60 per cohort</option></select></label>
<label>Measurement<select id="metric"><option value="">All three</option></select></label>
<label>Fourth reports<select id="access"><option value="standard">Standard timing</option><option value="late">Wider growth · 21 extra days</option><option value="matchedLate">Shuffled · 21 extra days</option><option value="missing">Wider growth · missing</option><option value="matchedMissing">Shuffled · missing</option></select></label>
</nav>
<p>Access stress changes which reports reach the learners. The simulator can delay or withhold every wider-growth report. Shuffled controls affect the same number of reports within each original 15-day arrival window, selected by seeded shuffle. Exact days can differ. Every case stays in the evaluation.</p>
<section><small>PAIRED FORECASTS</small><h2>Which approach fits this population?</h2>
<p id="finding" aria-live="polite"></p>
<table><thead><tr><th>Approach</th><th>Mean error magnitude</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean interval score</th></tr></thead><tbody id="scores"></tbody></table>
<p>All lengths and scores are in millimetres. Lower interval scores are better. The score adds ten times the distance outside the interval to its width. Both adaptive methods receive the same reports. The fixed and equal methods ignore other cases’ reports.</p></section>
<section><small>RETROSPECTIVE ONLY</small><h2>Coverage by assigned growth rule</h2>
<p>Each cell shows the percentage of simulated measurements inside the forecast interval. The phase selector changes which cases are scored, leaving earlier learning intact.</p>
<table><thead><tr><th>Rule</th><th>Cases</th><th>Fixed</th><th>Equal</th><th>Shared rule</th><th>Population</th></tr></thead><tbody id="subgroups"></tbody></table></section>
<section><small>100 MATCHED SHUFFLES</small><h2>How sensitive is wider-growth coverage to access?</h2>
<p>Population method only. Both disruptions are shown for the selected population, scan error, phase and measurement. The access selector above changes the single-run tables only.</p>
<table><thead><tr><th>Disruption</th><th>Selective coverage</th><th>Shuffled median</th><th>Shuffled range</th><th>Selective lower / tied / higher</th></tr></thead><tbody id="repeats"></tbody></table>
<p>Counts compare coverage with each of 100 shuffled schedules. The range shows the minimum and maximum on the same simulated pregnancies. It measures sensitivity to report assignment alone.</p></section>
<section><small>FRESH SYNTHETIC CASES</small><h2>Does the comparison survive new growth paths?</h2>
<p>This table and the calibration comparison use the second set of 1,440 simulated pregnancies. Growth and measurement noise seeds change. The calendars, assigned rules, access schedules and model family stay fixed. The same filters apply as in the shuffle table.</p>
<table><thead><tr><th>Disruption</th><th>Standard coverage</th><th>Selective coverage</th><th>Shuffled median</th><th>Selective lower / tied / higher</th></tr></thead><tbody id="fresh"></tbody></table>
<p id="sample"></p></section>
<section><small>INTERVAL CALIBRATION · SECOND SET</small><h2>What does higher coverage cost?</h2>
<p>All five filters apply. Each method keeps the same forecast mean. Pooled scales both sides of the interval using errors from all original equal-share cases with standard timing. Worst group uses the largest of five rule-specific scales for every new case. It needs no individual rule label at prediction time.</p>
<table><thead><tr><th>Method</th><th>All covered</th><th>Wider growth covered</th><th>Mean width</th><th>Mean interval score</th></tr></thead><tbody id="calibration"></tbody></table>
<p>Widths and scores are in millimetres across all selected cases. Lower scores are better. Each scale targets 80% coverage separately by measurement and scan error. Training uses synthetic outcomes, including hidden rule labels for the worst-group method. The second set was examined before this comparison was designed. Results are exploratory.</p></section>
<section><small>ADAPTIVE WIDTH · PAIRED COMPARISON</small><h2>Can earlier reports reveal extra uncertainty?</h2>
<p>All five filters apply to each set of 1,440 synthetic cases. The adaptive method compares each released fourth reading with its earlier forecast, subtracts expected reading noise from squared error and divides by forecast variance. It starts with the equivalent of 30 reports at the original scale. Width can increase by up to 50%. The method receives no scan error setting or growth label.</p>
<p>Guarded subtracts a margin for random fluctuation before widening. The margin uses a normal approximation and carries no formal guarantee. The third set informed this rule. The fourth uses fresh growth and noise seeds with the same calendars and access masks.</p>
<label>Cases for this table <select id="widthSet"><option value="third">Third set · replay</option><option value="fourth">Fourth set · fresh</option></select></label>
<table><thead><tr><th>Method</th><th>All covered</th><th>Wider growth covered</th><th>Mean width</th><th>Mean interval score</th></tr></thead><tbody id="adaptive"></tbody></table>
<p id="delta"></p></section>
<section><small>REPEAT READINGS · FIFTH SET</small><h2>Can earlier scan pairs guide widening?</h2>
<p>On 1,440 additional synthetic cases, repeat the third reading for every tenth or fifth case. After two earlier pairs, use adaptive widening when estimated reading variance exceeds twice the nominal value. Otherwise use guarded widening. No case uses its own repeat. The five main filters apply here.</p>
<table><thead><tr><th>Method</th><th>Adaptive selected</th><th>All covered</th><th>Wider growth covered</th><th>Mean width</th><th>Mean interval score</th></tr></thead><tbody id="switches"></tbody></table>
<p id="cost"></p>
<p>Width and score are in millimetres. Lower scores are better. Selection does not guarantee a wider interval. Each cohort shares one simulated error setting throughout. Repeat availability and timing are assumed.</p></section>
<section><small>REPORT TIMING</small><h2>How fast do the weights move?</h2>
<p>Mean weight on the reversal rule across cohorts and selected measurements. Each cohort begins at 20%. In the changing population, reversal becomes the majority on day 61. Reports from those cases take at least 30 more days to arrive.</p>
<table><thead><tr><th>Day</th><th>Mean reports per cohort</th><th>Shared rule</th><th>Population</th></tr></thead><tbody id="weights"></tbody></table></section>
<h2>What the rules mean</h2>
<p>One case enters each cohort per day at scan three. By default, fourth readings arrive two days after the next visit. The fixed model assumes the original growth rule. Equal gives each rule 20%. Shared assumes all cases follow one rule. Population starts with one count per rule and distributes one more count across rules per report in proportion to how well each rule predicted the reading, weighted by its current share.</p>
<p>The majority setting assigns 60% to original growth and 10% to each other rule. In the changing setting the 60% share moves to reversal for the second half. These are stress settings within one synthetic model family. Weights do not diagnose a condition or establish an individual pregnancy’s growth rule.</p>
<script>
const calibration=CALROWS,third=THIRDROWS,fourth=FOURTHROWS,fifth=SWITCHROWS;
const trials=TRIALS,holdout=FRESH;
const rows=DATA,el=id=>document.getElementById(id);
for(const m of new Set(rows.map(r=>r.metric)))el("metric").add(new Option(m,m));
const keys=["fixed","equal","shared","population"];
const pct=x=>(100*x).toFixed(2)+"%";
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const row=(id,values)=>{const tr=el(id).insertRow();for(const v of values)tr.insertCell().textContent=v;};
function render(){
 const list=rows.filter(r=>r.access===el("access").value&&r.pattern===el("pattern").value&&r.factor===+el("factor").value&&(!el("metric").value||r.metric===el("metric").value));
 const groups=list.flatMap(r=>r.groups).filter(g=>el("phase").value==="all"||g.phase===+el("phase").value);
 const n=a=>sum(a,g=>g.n),avg=(a,k,f)=>sum(a,g=>g.scores[k][f])/n(a);
 for(const id of ["scores","subgroups","weights","repeats","fresh","calibration","adaptive","switches"])el(id).replaceChildren();
 el("finding").textContent=n(groups)+" paired measurements · population minus shared interval score · "+(avg(groups,"population","interval")-avg(groups,"shared","interval")).toFixed(3)+" millimetres";
 keys.forEach((k,i)=>row("scores",[["Fixed","Equal","Shared rule","Population"][i],avg(groups,k,"absolute").toFixed(2),pct(avg(groups,k,"covered")),avg(groups,k,"width").toFixed(2),avg(groups,k,"interval").toFixed(2)]));
 for(const [rule,label] of Object.entries({reference:"Original",reversal:"Reversal",independent:"Independent",persistent:"Persistent",wide:"Wider growth"})){
   const part=groups.filter(g=>g.rule===rule);
   row("subgroups",[label,n(part)/(el("metric").value?1:3),...keys.map(k=>pct(avg(part,k,"covered")))]);
 }
 const metrics=[...new Set(rows.map(r=>r.metric))];
 const selected=r=>r.pattern===el("pattern").value&&r.factor===+el("factor").value&&(!el("metric").value||(r.metric??metrics[r.j])===el("metric").value);
 const phases=el("phase").value==="all"?[0,1]:[+el("phase").value];
 const trialRows=trials.filter(selected);
 const subset=(el("widthSet").value==="third"?third:fourth).filter(r=>selected(r)&&r.access===el("access").value&&phases.includes(r.phase));
 const average=(method,field)=>sum(subset,r=>r[method][field])/(field==="wide"?sum(subset,r=>r.wide):60*subset.length);
 for(const k of ["base","adaptive","guarded"]){
   row("adaptive",[({base:"Original",adaptive:"Adaptive",guarded:"Guarded"})[k],pct(average(k,"covered")),pct(average(k,"wide")),average(k,"width").toFixed(2),average(k,"interval").toFixed(2)]);
 }
 el("delta").textContent="Guarded widened "+pct(sum(subset,r=>r.widened)/(60*subset.length))+" of forecasts. Guarded minus original score · "+(average("guarded","interval")-average("base","interval")).toFixed(3)+" millimetres. Adaptive minus original score · "+(average("adaptive","interval")-average("base","interval")).toFixed(3)+" millimetres. Negative values favor adaptation. Width and score are in millimetres.";
 const paired=fifth.filter(r=>selected(r)&&r.access===el("access").value&&phases.includes(r.phase));
 const count=paired.length*60;
 for(const [k,name] of Object.entries({base:"Original",guarded:"Guarded",adaptive:"Adaptive",tenth:"Every tenth",fifth:"Every fifth"})){
   const value=f=>sum(paired,r=>r[k][f])/(f==="wide"?sum(paired,r=>r.wide):count);
   row("switches",[name,["tenth","fifth"].includes(k)?pct(value("switches")):"—",pct(value("covered")),pct(value("wide")),value("width").toFixed(2),value("interval").toFixed(3)]);
 }
 el("cost").textContent="Per 120-case cohort, every tenth requires 12 repeat readings and every fifth requires 24. Earlier pairs remain available when filtering to the second half.";
 const sample=calibration.filter(r=>selected(r)&&r.access===el("access").value).flatMap(r=>r.groups).filter(g=>phases.includes(g.phase));
 const wideCases=sample.filter(g=>g.rule==="wide");
 for(const [k,name] of [["base","Original"],["pooled","Pooled"],["guard","Worst group"]]){
   const mean=(a,f)=>sum(a,g=>g[k][f])/n(a);
   row("calibration",[name,pct(mean(sample,"covered")),pct(mean(wideCases,"covered")),mean(sample,"width").toFixed(2),mean(sample,"interval").toFixed(2)]);
 }
 const fresh=holdout.filter(selected);
 const total=f=>sum(fresh,r=>sum(phases,p=>f(r,p)));
 const size=total((r,p)=>r.n[p]);
 el("sample").textContent=size+" wider-growth measurements. Multiple measurements from a single case are correlated. These are synthetic replications within one simulator.";
 for(const k of ["late","missing"]){
   const actual=total((r,p)=>r.selective[k][p]);
   const counts=Array.from({length:100},(_,i)=>total((r,p)=>r[k][i][p])).sort((a,b)=>a-b);
   row("fresh",[k==="late"?"21 days late":"Missing",pct(total((r,p)=>r.selective.standard[p])/size),pct(actual/size),pct((counts[49]+counts[50])/(2*size)),[counts.filter(x=>x>actual).length,counts.filter(x=>x===actual).length,counts.filter(x=>x<actual).length].join(" / ")]);
 }
 for(const key of ["late","missing"]){
   const wide=rows.filter(r=>selected(r)&&r.access===key).flatMap(r=>r.groups).filter(g=>g.rule==="wide"&&phases.includes(g.phase));
   const actual=sum(wide,g=>g.scores.population.covered);
   const hits=Array.from({length:100},(_,i)=>sum(trialRows,r=>sum(phases,p=>r[key][i][p]))).sort((a,b)=>a-b);
   const rate=x=>pct(x/n(wide));
   row("repeats",[key==="late"?"21 days late":"Missing",rate(actual),rate((hits[49]+hits[50])/2),rate(hits[0])+" to "+rate(hits[99]),[hits.filter(x=>actual<x).length,hits.filter(x=>actual===x).length,hits.filter(x=>actual>x).length].join(" / ")]);
 }
 list[0].checkpoints.forEach((c,i)=>row("weights",[c.day+1,(sum(list,r=>r.checkpoints[i].used)/list.length).toFixed(2),...["shared","population"].map(k=>pct(sum(list,r=>r.checkpoints[i][k][1])/list.length))]));
}
document.oninput=render;render();
</script></html>"""
(root/'pages/allocation_mixed_growth.html').write_text(html.replace('STYLE',style).replace('FRESH;',json.dumps(fresh)+';').replace('THIRDROWS',json.dumps(guard['replay'],allow_nan=False)).replace('FOURTHROWS',json.dumps(guard['fresh']['rows'],allow_nan=False)).replace('SWITCHROWS',json.dumps(switch,allow_nan=False)).replace('CALROWS',json.dumps(cal['rows'],allow_nan=False)).replace('TRIALS',json.dumps(repeats)).replace('DATA',json.dumps(rows,allow_nan=False)),encoding='utf8')
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_mixed_growth.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
