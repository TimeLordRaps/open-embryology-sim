"""Recompute summaries from actual rendered leaf paths in both layouts."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
from pathlib import Path
from statistics import mean,median,stdev
from subprocess import check_output
from kidney_reference import load

js="""
const {kidneyTree,regionalDepths}=require('./src/kidney_tree');
const data=require('vm').runInNewContext(require('fs').readFileSync('src/kidney_cohort.js','utf8')+';kidneyCohort');
for(const fit of Object.values(data)){
 fit.actual=fit.trees.map(l=>{
   const t=l.flat(),stats=[t.reduce((a,b)=>a+b)/t.length,Math.max(...t)];
   return [0,1].map(v=>{
     const tree=kidneyTree(t.length,v,stats,l),r=regionalDepths(tree);
     return tree.flatMap((s,i)=>s.n===1?[[r.ranks[i],s.depth]]:[]);
   });
 });
}
console.log(JSON.stringify(data));
"""
data=json.loads(check_output(["node","-e",js],cwd=Path(__file__).parent.parent))
row=load()[0][21]
for name,fit in data.items():
    assert len(fit["actual"])==row.organs==10
    for lobes,views in zip(fit["trees"],fit["actual"]):
        for view in views:
            assert [sorted(d for rank,d in view if rank==i) for i in range(4)]==lobes
    trees=fit["trees"]
    tips=[sum(t,[]) for t in trees]
    for metric,center,spread in [(len,row.branch_tips,row.branching_spreads[0]),(max,row.max_depth,row.branching_spreads[2])]:
        values=list(map(metric,tips))
        assert round(mean(values),1)==center and round(stdev(values),1)==spread
    means=list(map(mean,tips))
    assert mean(means)==fit["center"] and stdev(means)==fit["spread"]
    assert round(mean(means),1)!=row.mean_depth and round(stdev(means),1)!=row.branching_spreads[1]
    for j,(a,b) in enumerate([(0,3),(1,2)]):
        groups=[t[a]+t[b] for t in trees]
        assert median(sum(groups,[]))==fit["pooled"][j]
        assert median(map(median,groups))==fit["kidneys"][j]
    assert tuple(fit[name])==row.regional
    print(name,"PASS",fit["center"],fit["spread"])
