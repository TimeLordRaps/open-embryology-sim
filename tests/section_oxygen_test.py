"""Check the volume-only experiment against independently sampled matrix exponentials."""
from pathlib import Path
from scipy.linalg import expm
import numpy as np
import json,subprocess

profile=[0,0,32,87,200,220,123,76,11,2,0,0,0]
script="""
const {sectionPlan,sampledOxygen}=require('./src/local_sampling');
const {oxygenTrial}=require('./src/oxygen_balance');
const profile=JSON.parse(require("fs").readFileSync(0,"utf8"));
const g={selectionLabel:7,contextLabel:9,selectionVolume:profile.reduce((s,x)=>s+x)*30,
 contextVolume:60000,sharedArea:1200};
const params={a:1,b:3,ka:.2,kb:.05,speed:1,seconds:5};
const base=oxygenTrial(g,params),results=[];
for(let k=1;k<=profile.length;k++)for(let start=0;start<profile.length;start++){
 const plan={...sectionPlan(profile,k,start),label:7};
 results.push(sampledOxygen(plan,base,oxygenTrial));
}
const plan={...sectionPlan(profile,13,0),label:7};
for(const invalid of [null,{...base,refinement:"UNRESOLVED"},{...base,geometry:{...g,selectionLabel:9}}]){
 if(sampledOxygen(plan,invalid,oxygenTrial).status!=="UNKNOWN")throw Error("Stale or unresolved input");
}
if(sampledOxygen(plan,base,()=>({...base,refinement:"UNRESOLVED"})).status!=="UNKNOWN")throw Error("Bad refinement");
console.log(JSON.stringify(results));
"""
rows=json.loads(subprocess.check_output(["node","-e",script],cwd=Path(__file__).parent.parent,
                                      input=json.dumps(profile),text=True))
n=len(profile)
errors=[]
def exact(v):
    x,y=1200/v,1200/60000
    operator=np.array([[-.2-x,y,0,0],[x,-.05-y,0,0],[.2,0,0,0],[0,.05,0,0]])
    return expm(5*operator)@np.array([v/1000,180,0,0])
base=exact(sum(profile)*30)
miss=0
for k in range(1,n+1):
    volumes=[sum(profile[(s+i*n//k)%n] for i in range(k))*n*30/k for s in range(n)]
    for s,v in enumerate(volumes):
        row=rows[(k-1)*n+s]
        if not v:
            assert row["status"]=="UNKNOWN" and "selected" not in row
            miss+=1
            continue
        assert row["humanRequirements"]=="UNKNOWN" and row["status"]=="SYNTHETIC"
        for amount,trial in zip([v,min(filter(bool,volumes)),max(volumes)],[row["selected"],*row["volumeEndpoints"]]):
            np.testing.assert_allclose(amount,trial["selectionVolume"],rtol=1e-12)
            actual=trial["fine"]
            reference=exact(amount)
            err=max(abs(reference-np.array(actual["remaining"]+actual["consumed"])))/sum(reference)
            errors.append(err)
            assert err<1e-5 and abs(actual["residual"])<1e-9
            assert abs(trial["consumedChange"]-(reference[2]-base[2]))<.005
print(len(rows),"plans",miss,"misses",len(errors),"solutions, maximum normalized error",max(errors))
