from pathlib import Path
import json
root=Path(__file__).parent.parent
rows=json.loads((root/'src/allocation_growth_mixture.json').read_text())
assert len(rows)==360
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Learning growth patterns | Open Embryology Sim</title>
<style>
body{margin:auto;max-width:1060px;padding:4vw;background:#f1f6f4;color:#193635;font:16px/1.55 system-ui}
h1,h2{font:normal clamp(2rem,5vw,3.6rem)/1.12 Georgia;margin:.65em 0}h2{font-size:1.6rem}
section{background:white;border-radius:15px;border:1px solid #cadbd8;padding:1.2rem;margin:1rem 0;overflow:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.65em;border-bottom:1px solid #dae5df}
th:first-child,td:first-child{text-align:left}a,small{color:#096254}p{max-width:82ch}
label{display:grid;gap:.4rem}select{font:inherit;padding:.45rem;border:1px solid #8ba9a1;border-radius:.5rem;background:white;color:inherit;max-width:100%}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem}
#finding{font-weight:600;color:#12544d}small{font-weight:bold;letter-spacing:.12em}
</style>
<a href="allocation_growth_stress.html">← Growth sensitivity</a>
<h1>Can earlier reports improve the next forecast?</h1>
<p>One fictional case enters each day at its third scan. Five growth rules share the same early history. Their weights start equal. A fourth scan from an earlier case updates the weights two days after that scan occurs. Each cohort starts over.</p>
<nav>
<label>Simulated growth after scan three<select id="world"><option value="reference">Original</option><option value="reversal">Reversal</option><option value="independent">Independent</option><option value="persistent">Persistent</option><option value="wide">Wider growth</option></select></label>
<label>Third scan error<select id="factor"><option value="1">Original</option><option value="2">Doubled</option></select></label>
<label>Cases<select id="cohort"><option value="0">All 12 cohorts</option></select></label>
<label>Measurement<select id="metric"><option value="">All three</option></select></label>
</nav>
<section><small>FOURTH VISIT</small><h2>Accuracy at the next scan</h2>
<p id="finding" aria-live="polite"></p>
<table><thead><tr><th>Forecast</th><th>Mean absolute error</th><th>Inside 80% interval</th><th>Mean width</th><th>Mean interval score</th></tr></thead><tbody id="scores"></tbody></table>
<p>Errors, widths and scores are in millimetres. Lower scores are better. The interval score adds ten times the distance outside the interval to its width. The outcome is simulated size before reading error.</p></section>
<section><small>REPORT HISTORY</small><h2>How the adaptive weights change</h2>
<p>Values average over the selected cohorts and measurements. Darker cells indicate greater weight. Report counts are per cohort. Day one is the first case’s third scan.</p>
<table><thead><tr><th>Day</th><th>Reports</th><th>Original</th><th>Reversal</th><th>Independent</th><th>Persistent</th><th>Wider</th></tr></thead><tbody id="weights"></tbody></table></section>
<h2>Reading the experiment</h2>
<p>Each cohort shares one simulated growth rule. Each measurement learns separately from earlier noisy reports. The fixed model uses the original rule. The equal mixture leaves all weights at 20%. The adaptive mixture uses the likelihood of each newly available reading, including its simulated measurement noise. Bounds are the 10th and 90th percentiles of the mixture.</p>
<p>Reports are assumed available after two days with no capacity restrictions. The generator uses the same rules as the candidate models. Weights describe this experiment only. They are not individual disease probabilities. Clinical validity is unknown.</p>
<script>
const rows=DATA,el=id=>document.getElementById(id);
for(let i=1;i<=12;i++)el("cohort").add(new Option("Cohort "+i,i));
for(const m of new Set(rows.map(r=>r.metric)))el("metric").add(new Option(m,m));
function render(){
 const list=rows.filter(r=>r.factor===+el("factor").value&&r.world===el("world").value&&
 (!+el("cohort").value||r.cohort===+el("cohort").value)&&(!el("metric").value||el("metric").value===r.metric));
 const n=list.reduce((a,r)=>a+r.n,0);
 const avg=(key,f)=>list.reduce((a,r)=>a+r[key][f],0)/n;
 el("scores").replaceChildren();el("weights").replaceChildren();
 for(const [key,label] of Object.entries({original:"Fixed",equal:"Equal mixture",adaptive:"Adaptive mixture"})){
   const tr=el("scores").insertRow();
   for(const v of [label,avg(key,"absolute").toFixed(2),(100*avg(key,"covered")).toFixed(2)+"%",avg(key,"width").toFixed(2),avg(key,"interval").toFixed(2)])tr.insertCell().textContent=v;
 }
 const delta=avg("adaptive","interval")-avg("original","interval");
 el("finding").textContent=n+" paired measurements · adaptive score minus fixed score is "+delta.toFixed(2)+" millimetres.";
 list[0].checkpoints.forEach((c,k)=>{
   const tr=el("weights").insertRow();
   tr.insertCell().textContent=c.day+1;
   tr.insertCell().textContent=c.used;
   c.weights.forEach((_,j)=>{
     const weight=list.reduce((s,r)=>s+r.checkpoints[k].weights[j],0)/list.length;
     const cell=tr.insertCell();
     cell.textContent=(100*weight).toFixed(1)+"%";
     cell.style.backgroundColor="rgba(17,129,121,"+(weight*.55)+")";
   });
 });
}
document.oninput=render;render();
</script></html>"""
for i in range(5):
    assert len({r['checkpoints'][i]['used'] for r in rows})==1
(root/'pages/allocation_growth_mixture.html').write_text(html.replace('DATA',json.dumps(rows,allow_nan=False)),encoding='utf8')
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_growth_mixture.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
