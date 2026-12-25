"""Independent parent-chain traversal for regional diagnostics in the browser engine."""
import itertools,json,subprocess
from statistics import median,mean
from pathlib import Path

js="""
const {kidneyTree,regionalDepths}=require('./src/kidney_tree');
const rows=require("node:vm").runInNewContext(require('node:fs').readFileSync('src/kidney_data.js','utf8')+';kidneyRows');
const plans=require("node:vm").runInNewContext(require("node:fs").readFileSync("src/kidney_plans.js","utf8")+";kidneyPlans");
const balanced=require("node:vm").runInNewContext(require("node:fs").readFileSync("src/kidney_balanced.js","utf8")+";kidneyBalanced");
const out=[];
for(const r of rows)for(const v of [0,1])for(const fitted of [0,1,2]){
 const t=kidneyTree(Math.round(r.observedTips),v,r.observedDepth,fitted===2?balanced[r.stage]:fitted?plans[r.stage]:null);
 out.push([r.stage,v,fitted,r.observedRegion,t,regionalDepths(t).pairs]);
}
console.log(JSON.stringify(out));
"""
runs=json.loads(subprocess.check_output(["node","-e",js],cwd=Path(__file__).parent.parent))
assert len(runs)==36
for k,v,fitted,ref,tree,pairs in runs:
    assert ref==[[4,2],[5,3],[6,4],[6.5,5],[8,5],[8,6.5]][k-18]
    parents={r["parent"] for r in tree}
    groups={}
    for i,s in enumerate(tree):
        if i in parents:continue
        path=[]
        while i!=-1:
            path.append(i)
            i=tree[i]["parent"]
        groups.setdefault(path[-3],[]).append((len(path)-1,s["end"][1]))
    ordered=sorted(groups.values(),key=lambda g:mean(y for _,y in g))
    assert len(ordered)==4 and len(pairs)==6
    assert sorted(tuple(p["pair"]) for p in pairs)==list(itertools.combinations(range(4),2))
    for p in pairs:
        bins=[[d for i,g in enumerate(ordered) if (i in p["pair"])==polar for d,y in g] for polar in (True,False)]
        assert list(map(median,bins))==p["medians"]
        assert list(map(len,bins))==p["counts"]
        for j,polar in enumerate((True,False)):
            a,b=[[d for d,y in g] for i,g in enumerate(ordered) if (i in p["pair"])==polar]
            assert p["weighting"][j]==dict(equal=median(a*len(b)+b*len(a)),
                lobes=[median(a),median(b)],range=[min(a+b),max(a+b)])
    gaps=[r["medians"][0]-r["medians"][1] for r in pairs]
    if fitted:
        assert pairs[0]["medians"]==[[3.5,3],[5,4],[6,5],[6.5,6],[8,5],[8,6.5]][k-18]
        depths=[d for group in ordered for d,y in group]
        assert len(depths)==[8,20,42,74,125,211][k-18]
        assert max(depths)==[4,7,8,9,10,11][k-18]
        assert abs(mean(depths)-[3.1,4.6,5.5,6.3,7.5,8.7][k-18])<=.07
    print(k,v,fitted,"default",gaps[0],"possible",sorted(set(gaps)),"published",ref[0]-ref[1])
print("PASS 216 subtree assignments")
