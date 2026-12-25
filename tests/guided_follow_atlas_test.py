"""Independently enumerate paired positions for each guided atlas candidate."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_boundary import ROOT,load,fetch,json,np,subprocess
catalog=load('guided_catalog.js')
script="""
const a=require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0));
const {labelProfiles}=require('./src/local_sampling'),{guidedSections}=require('./src/guided_sampling');
const entries=JSON.parse(process.argv[1]),result=[];
for(const [label,item] of Object.entries(entries)){
 const p=labelProfiles(a.values,a.dims,+label)[item.axis];
 for(const mode of ['aligned','spread']){
  const run=guidedSections(p,item,mode,500,'miss');
  result.push([Array.from(p),run.audit,run.counts,run.estimate]);
 }
}
console.log(JSON.stringify(result));
"""
for digest,g in catalog['catalog'].items():
    raw=fetch(g['specimen'],'am')
    entries=g['entries']
    records=iter(json.loads(subprocess.check_output(['node','-e',script,json.dumps(entries)],input=raw,cwd=ROOT)))
    summary=[]
    for code,r in sorted(entries.items(),key=lambda pair:int(pair[0])):
        for mode,cuts in zip(['aligned','spread'],r['cuts']):
            profile,audit,counts,estimate=next(records)
            w=np.diff(cuts)
            indices=np.array(cuts[:-1])+np.arange(1000)[:,None]*w//1000
            obs=np.array(profile)[indices]
            first=obs@w
            both=(first+np.roll(first,500))/2
            total=sum(profile)
            expected=[np.sum(first==0),np.sum(both==0),4+4*np.mean(first==0),
                      np.mean(abs(first-total))*100/total,np.mean(abs(both-total))*100/total,
                      np.mean(first-total)*100/total]
            np.testing.assert_allclose(list(audit.values()),expected,atol=1e-10)
            assert both.mean()==first.mean() and estimate==first[500]
            assert counts==obs[500].tolist()+([] if first[500] else obs[0].tolist())
            summary.append(expected)
            if r['name']=='Stomach':print(g['specimen'],mode,np.round(expected,3),flush=True)
    print(g['specimen'],'mean',np.mean(summary,0).round(3),flush=True)
