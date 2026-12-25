"""Independent matrix exponential for tissue and two parallel reservoirs."""
import json
import subprocess
import numpy as np
from scipy.linalg import expm

script="""
const {diffuseField,compareTransportGrid}=require('./src/voxel_transport');
const assert=require("node:assert/strict");
const args=[[1,3,.2],[1,1,1],[3,1,1],[1,1,1],[1,.25,.25],2];
const law={rates:[.4,.1,.2],exchange:[0,.6,.6],reservoir:2,volume:3,flow:.75,inlet:2.8,downstream:[0,0,1]};
for(const bad of [{split:-1},{split:2},{split:NaN},{split:.5,downstream:null}]){
 assert.throws(()=>diffuseField(...args,{...law,...bad}),RangeError);
}
const results=[0,.25,.5,.75,1].map(split=>{
 const model={...law,split};
 assert(compareTransportGrid(...args,model,"heun",1).maximum>0);
 const reverse={...model,split:1-split,downstream:[0,1,0]};
 const a=diffuseField(...args,model,"heun"),b=diffuseField(...args,reverse,"heun");
 assert.deepEqual(a.field,b.field);
 return [1,2,4].map(n=>{
   const samples=[];
   diffuseField(...args,model,"heun",n,1,(s,t,c,k,a,b,v,input,output,p)=>
     samples.push([t,...c,k,input,output,p.branches]));
   return samples;
 });
});
console.log(JSON.stringify(results));
"""
runs=json.loads(subprocess.check_output(["node","-e",script]))
for split,trials in zip([0,.25,.5,.75,1],runs,strict=True):
    # Three tissue and two fluid concentrations. Four integrated amounts
    # per branch, one integrated consumption and a constant forcing term.
    A=np.zeros((15,15))
    A[:3,:3]=[[-.8,.4,0],[.4,-1.35,.25],[0,.25,-1.05]]
    A[13,:3]=[.4,.1,.2]
    for j,share in enumerate([split,1-split]):
        tissue,pool,start=j+1,j+3,5+j*4
        flow=.75*share
        A[tissue,pool]=.6
        A[pool,tissue]=.4
        A[pool,pool]=-.4-flow/1.5
        A[pool,14]=flow/1.5*2.8
        A[start,14]=flow*2.8
        A[start+1,pool]=flow
        A[start+2,pool]=.6
        A[start+3,tissue]=.6
    errors=[]
    for samples in trials:
        worst=0
        for t,x,y,z,k,inlet,outlet,branches in samples:
            exact=expm(A*t)@np.array([1,3,.2,2,2]+[0]*9+[1])
            observed=[x,y,z]+[b["remaining"]/.0015 for b in branches]
            for b in branches:
                observed.extend(b[key]/.001 for key in ["entered","exited","toTissue","fromTissue"])
                assert abs(b["residual"])<1e-13
            observed.append(k/.001)
            assert abs((x+y+z)*.001+sum(b["remaining"] for b in branches)+k+outlet-inlet-.0102)<1e-13
            worst=max(worst,float(np.max(abs(exact[:14]-observed))))
        errors.append(worst)
    print(split,errors)
    assert errors[0]<.002 and all(3.5<a/b<4.5 for a,b in zip(errors,errors[1:]))


# Compare flow-only perturbations with an independently integrated linear system.
replay_script=script.split('const results=')[0]+"""
const {replayBoundaryFlow}=require('./src/voxel_transport');
const rows=[[.75,.5],[1.4,.2],[0,.8],[18,.9],[1e10,.3]].map(([flow,split])=>({
 status:"CALCULATED",totalCubicMicrometresPerSecond:flow,firstConductanceFraction:split
}));
rows.push({status:"UNKNOWN",reason:"missing section"});
const maps=[];
const replay=(exchange)=>replayBoundaryFlow(rows,[3,1,2],3,...args,{...law,split:.5,exchange},"heun",4,
 (i,map)=>{maps[i]=map});
const effects=replay(law.exchange);
assert.equal(effects[4].status,"UNKNOWN");
assert.equal(effects[5].reason,"missing section");
assert.equal(effects[0].refinedDeltaAttomoles,0);
assert.equal(maps.length,4);
for(const [i,{parent,children,stepChange}] of maps.entries()){
 const e=effects[i];
 const diff=children.map((v,j)=>v-parent[j]);
 assert(Math.abs(diff[0]*.001-e.refinedDeltaAttomoles)<1e-17);
 assert(Math.abs(stepChange[0]*.001-e.stepSensitivityAttomoles)<1e-17);
 assert.equal(Math.max(...diff.map(Math.abs)),e.spatial.maximum);
 assert.equal(Math.max(...stepChange),e.spatial.maximumStepSensitivity);
 if(i===0)assert.equal(e.spatial.worstCellXYZ,null);
 else assert.equal(Math.abs(diff[e.spatial.worstCellXYZ[0]]),e.spatial.maximum);
 e.testOnlyField=Array.from(diff);
}
for(const effect of replay([0,0,0]).slice(0,4)){
 assert.equal(effect.refinedDeltaAttomoles,0);
 assert.equal(effect.spatial.maximum,0);
}
console.log(JSON.stringify(effects.slice(0,4)));
"""
effects=json.loads(subprocess.check_output(["node","-e",replay_script]))

def inventory(flow,split):
    matrix=np.zeros((6,6))
    matrix[:3,:3]=[[-.8,.4,0],[.4,-1.35,.25],[0,.25,-1.05]]
    for j,share in enumerate([split,1-split]):
        turnover=flow*share/1.5
        matrix[1+j,3+j]=.6
        matrix[3+j,1+j]=.4
        matrix[3+j,3+j]=-.4-turnover
        matrix[3+j,5]=turnover*2.8
    return (expm(2*matrix)@[1,3,.2,2,2,1])[:3]

for effect,(flow,split) in zip(effects,[(.75,.5),(1.4,.2),(0,.8),(18,.9)],strict=True):
    spatial=inventory(flow,split)-inventory(.75,.5)
    np.testing.assert_allclose(effect["testOnlyField"],spatial,atol=2e-6,rtol=0)
    expected=.001*spatial[0]
    coarse=abs(effect["deltaAttomoles"]-expected)
    fine=abs(effect["refinedDeltaAttomoles"]-expected)
    assert fine<=.3*coarse+1e-17,(fine,coarse)
    assert effect["refinedSteps"]==2*effect["steps"]
    assert abs(effect["fineChanged"]["combinedResidualAttomoles"])<1e-12
    print("flow replay",flow,"absolute error in attomoles",fine)
