from pathlib import Path
import json, hashlib
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_replication.json").read_text())
for name,digest in data["sources"].items():
    if hashlib.sha256((root/"src"/name).read_bytes()).hexdigest()!=digest:
        raise ValueError("Changed source "+name)
cases=data["cases"]
assert len(cases)==120
for i in range(8):
    group=[c for c in cases if c["slot"]==i]
    for field in ("seed","noiseSeed","checkSeed"):
        assert len({r[field] for r in group})==15
results=[]
for k,s in enumerate(data["summary"]):
    label=" / ".join(map(str,s["offset"]))
    rows=[]
    for case in cases:
        scan=case["scans"][k]
        assert scan["offset"]==s["offset"]
        b=scan["buffered"]
        assert len(b["calibration"])==3 and min(b["calibration"])>=872
        rows.append([case["block"],case["batch"],case["name"],scan["symmetric"]["hits"],b["hits"],round(b["width"],3)])
    rows.sort(key=lambda x:x[4])
    assert s["passed"]==sum(r[4]>=820 for r in rows)
    assert s["symmetric"]==sum(r[3]>=820 for r in rows)
    assert s["minimum"]==rows[0][4]/1024
    assert s["coverage"]==sum(r[4] for r in rows)/122880
    results.append([label,rows])
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Whole-path coverage | Open Embryology Sim</title>
<style>
body{background:#f4f7f5;color:#153337;font:16px/1.55 system-ui;margin:auto;max-width:1080px;padding:4vw}
h1{font:clamp(2rem,5vw,3.6rem) Georgia;margin:.4em 0}h2{margin-top:2rem}
p{max-width:78ch}small{color:#16655b;letter-spacing:.1em;font-weight:bold}
section{overflow:auto;background:white;border:1px solid #c9d8d4;border-radius:12px;max-height:65vh}
table{border-collapse:collapse;width:100%;text-align:right;font-variant-numeric:tabular-nums}
th,td{padding:.6rem .9rem;border-bottom:1px solid #dae5e2;white-space:nowrap}
th{position:sticky;top:0;background:#164d4e;color:white;font-weight:500}
th:first-child,td:first-child{text-align:left}tr:hover{background:#edf6f3}
select{padding:.5rem;font:inherit}strong{color:#9a410e}
</style>
<small>OPEN EMBRYOLOGY SIM · SYNTHETIC RESEARCH</small>
<h1>How often does the whole path fit?</h1>
<p>Each row tests the same 120 simulated cases. Shifts apply at the second scan to head circumference, abdominal circumference and femur length, in that order. Shifts and mean widths are in millimetres.</p>
<p>A case reaches the 80% target when at least 820 of 1,024 evaluation paths stay inside every range at every projected visit. Both methods use the same outcomes. Buffered ranges require at least 872 calibration paths per correction before minimizing width.</p>
<section><table><thead><tr><th>Shift</th><th>Symmetric passes</th><th>Buffered passes</th><th>Mean coverage</th><th>Lowest coverage</th><th>Mean width</th></tr></thead><tbody id="summary"></tbody></table></section>
<h2>Individual cases</h2>
<label>Second scan shift <select id="choice"></select></label>
<p id="counts"></p>
<section><table><thead><tr><th>Seed block</th><th>Batch</th><th>Case</th><th>Symmetric</th><th>Buffered</th><th>Buffered width</th><th>Target</th></tr></thead><tbody id="detail"></tbody></table></section>
<p>Rows are sorted by buffered coverage. The three blocks reuse eight templates and alternate earlier and later starts. Each shift reuses the same case paths. Outcomes follow the unshifted additive fit. These stress tests provide no clinical validation.</p>
<script>
const data=DATA,summary=document.querySelector("#summary"),choice=document.querySelector("#choice"),detail=document.querySelector("#detail");
const pct=n=>(100*n/1024).toFixed(2)+"%";
function add(body,values){
 const row=body.insertRow();
 for(const v of values)row.insertCell().textContent=v;
}
data.forEach(([label,rows],k)=>{
 choice.add(new Option(label,k));
 add(summary,[label,...[3,4].map(j=>rows.filter(r=>r[j]>=820).length+" / 120"),pct(rows.reduce((n,r)=>n+r[4],0)/120),pct(rows[0][4]),(rows.reduce((n,r)=>n+r[5],0)/120).toFixed(2)]);
});
choice.onchange=()=>{
 const rows=data[choice.selectedIndex][1];
 detail.replaceChildren();
 document.querySelector("#counts").textContent=rows.filter(r=>r[4]<820).length+" cases below target with the buffer.";
 for(const [block,batch,name,a,b,w] of rows){
   add(detail,[block,batch,name,pct(a),pct(b),w.toFixed(2),b>=820?"Reached":"Below"]);
   if(b<820)detail.lastChild.lastChild.style.color="#9a410e";
 }
};
choice.onchange();
</script></html>"""
(root/"pages/allocation_replication.html").write_text(html.replace("DATA",json.dumps(results).replace("<","\\u003c")),encoding="utf-8")
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_replication.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
