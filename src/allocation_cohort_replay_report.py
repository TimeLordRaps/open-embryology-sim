from pathlib import Path
from collections import Counter
import json,math,statistics
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_cohort_replay.json").read_text())
manifest=data["manifest"]
assert len(manifest)==1440
assert len(set(x[k] for x in manifest for k in ("seed","noise")))==2880
assert sum(data["weights"])==432
assert len(data["results"])==72
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sampling across cohorts | Open Embryology Sim</title>
<style>
body{font:16px/1.55 system-ui;color:#193635;background:#f3f7f5;max-width:1020px;margin:auto;padding:4vw}
h1,h2{font:normal clamp(1.8rem,4vw,3rem) Georgia;line-height:1.2}h2{font-size:1.6rem}
section{background:white;border:1px solid #ccdcd7;border-radius:12px;padding:1rem;margin:1rem 0;overflow:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:.6rem;border-bottom:1px solid #dae6e1}
th:first-child,td:first-child{text-align:left}a,small{color:#076156}p{max-width:85ch}summary{cursor:pointer;color:#076156;font-weight:bold;padding:1rem 0}
</style><a href="allocation_queue.html">← Shared scan queue</a>
<h1>Does balanced sampling travel across cohorts?</h1>
<p>12 synthetic cohorts · 120 cases each · 432 disruption schedules. Both rules use identical daily capacity and report dates. The balanced rule favors less sampled template positions. The fixed rule samples every eighth case and uses idle slots for missed samples.</p>
<p>Lower mean interval scores are better. The difference is balanced minus fixed in millimetres. Negative values favor balancing. Wins count cohorts after averaging across schedules and orderings. Coverage counts measurements inside the nominal 80% interval.</p>"""
for factor in (1,2):
    html+=f'<section><h2>{"Original" if factor==1 else "Doubled"} third-scan reading error</h2><table><tr><th>Order</th><th>Fixed</th><th>Balanced</th><th>Difference</th><th>Balanced wins</th><th>Coverage · fixed → balanced</th></tr>'
    details=""
    for scope,title in (("original","Generator order"),("day","Within day"),("all","Full shuffle")):
        rows=[r for r in data["results"] if r["factor"]==factor and r["scope"]==scope]
        assert [r["cohort"] for r in rows]==list(range(1,13))
        def means(r,k):
            trials=r["trials"]
            assert [t["seed"] for t in trials]==([None] if scope=="original" else list(range(1,33)))
            assert all(t["n"]==432*360 for t in trials)
            return [statistics.mean(t[k][i]/t["n"] for t in trials) for i in range(2)]
        pairs=[means(r,"scores") for r in rows]
        cover=[means(r,"covered") for r in rows]
        a,b=map(statistics.mean,zip(*pairs))
        c,d=map(statistics.mean,zip(*cover))
        diff=[y-x for x,y in pairs]
        assert all(math.isfinite(x) for x in diff)
        wins=sum(x<=-1e-9 for x in diff)
        print(factor,scope,wins,round(b-a,5),round(min(diff),4),round(max(diff),4))
        html+=f'<tr><td>{title}</td><td>{a:.4f}</td><td>{b:.4f}</td><td>{b-a:+.5f}</td><td>{wins} / 12</td><td>{c:.2%} → {d:.2%}</td></tr>'
        details+=f'<details><summary>{title} · cohort differences</summary><table><tr><th>Cohort</th><th>Fixed</th><th>Balanced</th><th>Difference</th></tr>'
        for i,(x,y) in enumerate(pairs,1):
            details+=f'<tr><td>{i}</td><td>{x:.5f}</td><td>{y:.5f}</td><td>{y-x:+.5f}</td></tr>'
        details+='</table></details>'
    html+='</table>'+details+'</section>'
html+='''<p>Each shuffle uses 32 orderings. Within-day permutations preserve arrival days. Full permutations move cases across days. Each cohort reuses the same 72 booking patterns weighted by their frequencies in the 432 schedules. The error settings reuse cases. All runs omit systematic scan shifts and use a one-day report lag.</p><p>Separate seeds test reproducibility within one synthetic model family. These results cannot establish clinical performance or represent independent patients.</p></html>'''
(root/"pages/allocation_cohort_replay.html").write_text(html,encoding="utf8")
# Report pages are written whole, so put the shared not-for-clinical-use notice
# (tools/notice.html) back on, as python -B tools/apply_notice.py does.
import sys as _sys
_sys.path.insert(0,str(root/"tools"))
from apply_notice import with_notice as _with_notice
_page=root/"pages/allocation_cohort_replay.html"
_page.write_bytes(_with_notice(_page.read_bytes().decode("utf-8")).encode("utf-8"))
