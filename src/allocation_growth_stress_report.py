from pathlib import Path
import json
root=Path(__file__).parent.parent
rows=json.loads((root/'src/allocation_growth_stress.json').read_text())
assert len(rows)==120
assert len({(r['factor'],r['cohort'],r['world']) for r in rows})==120
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Growth sensitivity | Open Embryology Sim</title>
<style>
body{margin:auto;max-width:1040px;padding:4vw;background:#f1f6f4;color:#193635;font:16px/1.55 system-ui}
h1,h2{font:normal clamp(2.1rem,5vw,3.6rem)/1.1 Georgia;margin:.6em 0}h2{font-size:1.6rem}
section{background:white;border-radius:15px;border:1px solid #cadbd8;padding:1.2rem;margin:1rem 0;overflow:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.65em;border-bottom:1px solid #d6e2df}
th:first-child,td:first-child{text-align:left}a,small{color:#096254}p{max-width:80ch}
label{display:grid;gap:.4rem}select{font:inherit;padding:.45rem;border:1px solid #8ba9a1;border-radius:.5rem;background:white;color:inherit}
nav{display:flex;flex-wrap:wrap;gap:1rem}#chart{min-width:480px}
.line{display:grid;grid-template-columns:145px 1fr 75px;align-items:center;gap:.7em;margin:.8em 0}
.track{background:#edf2f1;border-radius:4px;position:relative;height:1.4em}
.track:after{content:"";position:absolute;top:-3px;bottom:-3px;left:80%;border-left:2px dashed #743c19}
.bar{background:#118179;height:100%;border-radius:4px}.line:first-child .bar{background:#344f6d}
</style>
<a href="allocation_cohort_replay.html">← Sampling across cohorts</a>
<h1>When growth changes after a scan</h1>
<p>All scenarios share the same first three simulated visits. After visit three, the growth rule changes for one interval while the forecast stays fixed. Each case contributes three measurements at the next visit. Synthetic research only.</p>
<nav><label>Third scan error<select id="factor"><option value="1">Original</option><option value="2">Doubled</option></select></label>
<label>Cases<select id="cohort"><option value="0">All 1,440 cases</option></select></label>
<label>Interval method<select id="method"><option>Unadjusted</option><option>Fixed sampling</option><option>Balanced sampling</option></select></label></nav>
<section><h2>Measurements inside the forecast interval</h2>
<p>The dashed mark represents the model’s 80% target. The blue bar uses the original growth assumptions.</p>
<div id="chart"></div><p id="finding" aria-live="polite"></p></section>
<section><h2>Accuracy at the next visit</h2>
<table><thead><tr><th>Growth rule</th><th>Mean absolute error</th><th>Unadjusted score</th><th>Fixed score</th><th>Balanced score</th></tr></thead><tbody id="scores"></tbody></table>
<p>Errors and interval scores are in millimetres. Lower scores are better. Sampling adjusts width only, so all three methods have the same mean absolute error.</p></section>
<h2>What changes?</h2>
<p>Persistence is the dimensionless correlation between standardized growth-rate deviations in consecutive intervals. The original value is 0.5. Reversal uses −0.8, independent uses 0 and persistent uses 0.8. Wider growth retains 0.5 and multiplies the next rate deviation by 1.5. These are hypothetical settings.</p>
<p>Fixed and balanced sampling use the same daily slots and report dates across 432 weighted schedules, in original case order. Counts repeat the same cases across schedules. This experiment varies a single model family and cannot establish clinical performance.</p>
<script>
const rows=DATA,find=id=>document.getElementById(id);
for(let i=1;i<=12;i++)find("cohort").add(new Option("Cohort "+i,i));
function render(){
 const cohort=+find("cohort").value,method=find("method").selectedIndex;
 const set=rows.filter(r=>r.factor===+find("factor").value&&(!cohort||r.cohort===cohort));
 find("scores").replaceChildren();find("chart").replaceChildren();
 let ref;
 for(const [key,label] of Object.entries({reference:"Original",reversal:"Reversal",independent:"Independent",persistent:"Persistent",wide:"Wider growth"})){
   const group=set.filter(r=>r.world===key);
   const avg=f=>group.reduce((s,r)=>s+f(r),0)/group.length;
   const pct=100*avg(r=>method?r.covered[method-1]/r.n:r.raw.covered/r.raw.n);
   const line=document.createElement("div");line.className="line";
   line.innerHTML='<span>'+label+'</span><div class="track"><div class="bar" style="width:'+pct+'%"></div></div><b>'+pct.toFixed(2)+'%</b>';
   find("chart").append(line);
   const tr=find("scores").insertRow();
   for(const v of [label,avg(r=>r.absolute),avg(r=>r.raw.interval/r.raw.n),avg(r=>r.scores[0]/r.n),avg(r=>r.scores[1]/r.n)])
     tr.insertCell().textContent=typeof v==="number"?v.toFixed(3):v;
   if(key==="reference")ref=pct;
   if(key==="wide")find("finding").textContent="Wider growth changes coverage by "+(pct-ref).toFixed(2)+" percentage points relative to original growth.";
 }
}
document.oninput=render;render();
</script></html>"""
(root/'pages/allocation_growth_stress.html').write_text(html.replace('DATA',json.dumps(rows,allow_nan=False)),encoding='utf8')
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_growth_stress.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
