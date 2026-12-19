from pathlib import Path
import hashlib,json
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_repeat.json").read_text())
for name,digest in data["sources"].items():
    if hashlib.sha256((root/"src"/name).read_bytes()).hexdigest()!=digest:
        raise ValueError("Source changed "+name)
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Repeat scan experiment | Open Embryology Sim</title>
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
<small>OPEN EMBRYOLOGY SIM · SYNTHETIC RESEARCH</small>
<h1>Does a repeat scan catch missed failures?</h1>
<p>Each row reuses 80 simulated cases. The earlier forecast uses the first scan to predict the second. The two repeat screens compare the second scan with another reading at the same visit, using a different simulated noise stream.</p>
<p>In the separate-shift experiment, only the original second scan carries the added shift. In the shared-shift experiment, the repeat carries it too. The forecasts and outcomes remain fixed. The extra reading changes only the warning.</p>
<p>Each pair shows <b>missed failures / false alarms</b>. Failure means fewer than 820 of 1,024 paths stayed within the buffered ranges across all projected visits. A false alarm flags a case that reached this target.</p>
<section><table><thead><tr><th>Shift in millimetres</th><th>Failures</th><th>Earlier forecast</th><th>Repeat, separate shift</th><th>Repeat, shared shift</th></tr></thead><tbody id="summary"></tbody></table></section>
<h2>Compare individual warnings</h2>
<label>Shift in millimetres <select id="shift"></select></label>
<p>The same rule applies to each comparison. Take the middle signed difference across head circumference, abdominal circumference and femur length. Flag UNKNOWN if its magnitude exceeds three millimetres. The table shows that magnitude in millimetres. Unflagged cases can still fail.</p>
<section><table><thead><tr><th>Block / batch</th><th>Case</th><th>Earlier forecast</th><th>Separate</th><th>Shared</th><th>Paths covered</th></tr></thead><tbody id="detail"></tbody></table></section>
<p>The two blocks reuse eight templates. The repeat is a paired synthetic measurement, with no simulated resource cost. Results use the original unshifted additive outcome model and provide no clinical validation. <a href="allocation_abstain.html">Previous screening experiment</a></p>
<script>
const data=PAYLOAD,el=id=>document.getElementById(id),methods=["prior","repeat","common"];
function row(id,values){
 const tr=el(id).insertRow();
 for(const v of values)tr.insertCell().textContent=v;
 return tr;
}
for(const s of data.summary){
 el("shift").add(new Option(s.shift,s.shift));
 row("summary",[s.shift,s.failed,...methods.map(m=>s[m].join(" / "))]);
}
function render(){
 el("detail").replaceChildren();
 for(const r of data.rows.filter(r=>r.shift===Number(el("shift").value))){
   const cells=methods.map(m=>r[m].score.toFixed(2)+" · "+(r[m].status==="UNKNOWN"?"UNKNOWN":"Unflagged"));
   const tr=row("detail",[r.block+" / "+r.batch,r.name,...cells,r.hits+" / 1024"]);
   if(r.hits<820)tr.lastChild.style.color="#9a410e";
 }
}
el("shift").onchange=render;
render();
</script></html>"""
(root/"pages/allocation_repeat.html").write_text(html.replace("PAYLOAD",json.dumps(data).replace("<","\\u003c")),encoding="utf-8")
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_repeat.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
