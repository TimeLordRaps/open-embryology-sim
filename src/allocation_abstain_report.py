from pathlib import Path
import hashlib,json
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_abstain.json").read_text())
for name,digest in data["sources"].items():
    if hashlib.sha256((root/"src"/name).read_bytes()).hexdigest()!=digest:
        raise ValueError("Source changed "+name)
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scan uncertainty | Open Embryology Sim</title>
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
<h1>Can the scan flag a missed forecast?</h1>
<p>For each measurement, subtract the prediction made before the second scan from its observed reading. The screen reports UNKNOWN if the absolute value of the middle signed difference exceeds the threshold. An unflagged case can still fail.</p>
<p>Failure means fewer than 820 of 1,024 simulated paths fit inside the buffered ranges at every projected visit. Missed failures went unflagged. False alarms flagged cases that reached the target.</p>
<label>Threshold <input id="cut" type="range" min="0" max="12" step=".5" value="3"> <output id="amount"></output> millimetres</label> <button id="reset">Reset to 3</button>
<p id="mode"></p>
<section><table><thead><tr><th>Added shift</th><th>Failed</th><th>UNKNOWN</th><th>Missed failures</th><th>False alarms</th><th>Unflagged</th></tr></thead><tbody id="summary"></tbody></table></section>
<p>Shifts in millimetres follow head circumference, abdominal circumference and femur length. Each row reuses the same 80 synthetic cases. The screen cannot see the injected shift or the future paths.</p>
<h2>Inspect individual cases</h2>
<label>Added shift <select id="choice"></select></label>
<section><table><thead><tr><th>Block / batch</th><th>Case</th><th>Signed differences</th><th>Screen</th><th>Paths covered</th><th>Result</th></tr></thead><tbody id="detail"></tbody></table></section>
<p>Eight templates repeat across two seed blocks. Outcomes use the unshifted additive fit. This retrospective experiment has no clinical validation. <a href="allocation_replication.html">View the previous replication</a></p>
<script>
const data=PAYLOAD,el=id=>document.getElementById(id);
function add(id,values){
 const tr=el(id).insertRow();
 for(const v of values)tr.insertCell().textContent=v;
}
const groups=data.vectors.map((v,i)=>{
 el("choice").add(new Option(v.join(" / "),i));
 return data.rows.filter(r=>String(r.offset)===String(v));
});
function render(){
 const threshold=Number(el("cut").value);
 el("amount").value=threshold;
 el("mode").textContent=threshold===3?"Original threshold, fixed before the run.":"Exploratory threshold. Any choice made here needs new evaluation cases.";
 el("summary").replaceChildren();
 el("detail").replaceChildren();
 groups.forEach((group,i)=>{
   let failures=0,flags=0,misses=0,alarms=0;
   for(const r of group){
     const flag=r.decision.score===null||r.decision.score>threshold,failed=r.hits<820;
     failures+=Number(failed); flags+=Number(flag); misses+=Number(failed&&!flag);alarms+=Number(flag&&!failed);
     if(i===el("choice").selectedIndex)add("detail",[r.block+" / "+r.batch,r.name,r.decision.residuals.map(x=>x.toFixed(2)).join(" / "),flag?"UNKNOWN":"Unflagged",r.hits+" / 1024",failed?(flag?"Flagged failure":"Missed failure"):(flag?"False alarm":"Reached target")]);
   }
   add("summary",[data.vectors[i].join(" / "),failures,flags,misses,alarms,group.length-flags]);
 });
}
el("cut").oninput=el("choice").onchange=render;
el("reset").onclick=()=>{el("cut").value=3;render()};
render();
</script></html>"""
(root/"pages/allocation_abstain.html").write_text(html.replace("PAYLOAD",json.dumps(data).replace("<","\\u003c")),encoding="utf-8")
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_abstain.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
