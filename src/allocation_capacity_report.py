from pathlib import Path
import hashlib,json
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_capacity.json").read_text())
for name,digest in data["sources"].items():
    if hashlib.sha256((root/"src"/name).read_bytes()).hexdigest()!=digest:
        raise ValueError("Source changed "+name)
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Repeat capacity | Open Embryology Sim</title>
<style>
body{margin:auto;max-width:1080px;padding:4vw;background:#f2f6f4;color:#173937;font:16px/1.55 system-ui}
h1{font:clamp(2rem,5vw,3.4rem) Georgia;margin:.4em 0}p{max-width:83ch}
small{letter-spacing:.1em;color:#16655b;font-weight:bold}
section{background:white;border:1px solid #c9d8d4;border-radius:12px;overflow:auto;max-height:65vh}
table{border-collapse:collapse;width:100%;text-align:right;font-variant-numeric:tabular-nums}
td,th{padding:.6rem .9rem;border-bottom:1px solid #dae5e2;white-space:nowrap}
th{position:sticky;top:0;background:#164d4e;color:white;font-weight:500}
th:first-child,td:first-child{text-align:left}tr:hover{background:#edf6f3}
select,button{font:inherit;padding:.4rem}button{background:#164d4e;color:white;border:none;border-radius:5px}
input{accent-color:#16655b;vertical-align:middle}
</style>
<small>OPEN EMBRYOLOGY SIM · SYNTHETIC LOGISTICS</small>
<h1>What does a repeat scan buy?</h1>
<p>Ten batches of eight simulated cases share a fixed allowance per batch. One slot buys a repeat of all three measurements. Unused slots expire. Cases already flagged by the earlier forecast keep their warning and use no repeat.</p>
<label>Slots per batch <input id="budget" type="range" min="0" max="8" value="2"> <output id="amount"></output></label>
<label>Priority <select id="policy"><option value="nearest">Closest to warning threshold</option><option value="order">Original case order</option></select></label>
<p>Each row reuses 80 cases. A pair shows <b>missed failures / false alarms</b>. Separate means only the original reading carries the added shift. Shared means the repeat also carries it. Both conditions use the same slots.</p>
<section><table><thead><tr><th>Shift in millimetres</th><th>Failures</th><th>Slots used</th><th>No repeats</th><th>Separate</th><th>Shared</th></tr></thead><tbody id="summary"></tbody></table></section>
<h2>Trace one batch</h2>
<label>Shift <select id="shift"></select></label>
<label>Batch <select id="batch"></select></label>
<p>The screen returns UNKNOWN when the magnitude of the middle signed difference exceeds three millimetres. The first comparison uses the earlier forecast. A repeat can add a warning by comparison with the original second scan. Ties in priority follow case order.</p>
<section><table><thead><tr><th>Case</th><th>Initial difference</th><th>Slot order</th><th>Separate</th><th>Shared</th><th>Coverage target</th></tr></thead><tbody id="detail"></tbody></table></section>
<p>A failure means fewer than 820 of 1,024 simulated paths fit at every future visit. Warnings leave forecasts unchanged. The slot count excludes staffing, delays, prices and competing demand. The experiment has no clinical validation. <a href="allocation_repeat.html">Repeat comparison</a></p>
<script>
const data=PAYLOAD,el=id=>document.getElementById(id);
function row(id,values){
 const tr=el(id).insertRow();
 for(const v of values)tr.insertCell().textContent=v;
}
for(const shift of data.shifts)el("shift").add(new Option(shift,shift));
el("shift").value=5;
data.groups.filter(g=>g.shift===0).forEach((g,i)=>el("batch").add(new Option(g.block+" / "+g.batch,i)));
function render(){
 const budget=+el("budget").value,policy=el("policy").value;
 el("amount").value=budget;
 const result=(shift,mode,b=budget)=>data.results.find(r=>r.shift===shift&&r.policy===policy&&r.mode===mode&&r.budget===b);
 const pair=r=>r.misses+" / "+r.alarms;
 el("summary").replaceChildren();
 for(const shift of data.shifts){
   const separate=result(shift,"separate");
   const failed=data.groups.filter(g=>g.shift===shift).flatMap(g=>g.rows).filter(r=>r.hits<820).length;
   row("summary",[shift,failed,separate.used+" / "+budget*10,pair(result(shift,"separate",0)),pair(separate),pair(result(shift,"shared"))]);
 }
 const shift=+el("shift").value,batch=+el("batch").value;
 const selected=result(shift,"separate").selected[batch];
 el("detail").replaceChildren();
 data.groups.filter(g=>g.shift===shift)[batch].rows.forEach((r,i)=>{
   const score=a=>Math.abs(r.observed.map((x,j)=>x-a[j]).sort((a,b)=>a-b)[1]);
   const initial=score(r.predicted),order=selected.indexOf(i)+1;
   const state=a=>initial>3||(order&&score(a)>3)?"UNKNOWN":"Unflagged";
   row("detail",[r.name,initial.toFixed(3),order||"—",state(r.separate),state(r.shared),r.hits>=820?"Reached":"Below"]);
 });
}
for(const id of ["budget","policy","shift","batch"])el(id).oninput=render;
render();
</script></html>"""
(root/"pages/allocation_capacity.html").write_text(html.replace("PAYLOAD",json.dumps(data).replace("<","\\u003c")),encoding="utf-8")
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_capacity.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
