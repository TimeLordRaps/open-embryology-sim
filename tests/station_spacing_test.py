"""Compare synthetic spacing-based station results with a separate uniform array solve."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
import numpy as np
from adaptive_station_benchmark import node,uniform_reference

script=r"""
const {stationReach,adaptiveStation}=require('./src/voxel_transport');
const jobs=JSON.parse(require("fs").readFileSync(0));
console.log(JSON.stringify(jobs.map(({width:w,labels,spacing,diffusivity})=>{
 const mask=Uint8Array.from(labels,v=>v!==0),dims=[w,w,w],edge=new Uint8Array(mask.length);
 for(let i=0;i<mask.length;i++)if(mask[i])for(const s of [1,w,w*w]){
   if(Math.floor(i/s)%w<w-1&&mask[i+s]&&labels[i]!==labels[i+s])edge[i]=edge[i+s]=1;
 }
 const {marks,layers}=stationReach(mask,dims,spacing,edge,diffusivity);
 let rejected=false;
 try{adaptiveStation(mask,labels,dims,spacing,2,marks,32,null,diffusivity)}
 catch(e){
   if(e.message!=="Unstable adaptive time step")throw e;
   rejected=true;
 }
 const frames=[];
 const result=adaptiveStation(mask,labels,dims,spacing,2,marks,32,(step,field)=>frames.push({step,field}),
   diffusivity,true);
 const {mean,steps,residualAttomoles}=result;
 const direct=adaptiveStation(mask,labels,dims,spacing,2,marks,steps,(step,field)=>{
   if(step%(steps/16))return;
   const f=frames[step*16/steps];
   if(f.step!==step||f.field.some((v,i)=>v!==field[i]))throw Error("Snapshot mismatch");
 },diffusivity);
 if(frames.length!==17||residualAttomoles!==direct.residualAttomoles)throw Error("Balance or cadence mismatch");
 return {mean:Array.from(mean),layers,steps,rejected};
})));
"""
def cases():
    z,y,x=np.indices((10,10,10))
    shapes={
        "oblique":1+(x+2*y+z<17).astype(int),
        "cavity":np.where((x-5)**2+(y-4)**2+(z-5)**2<6,0,1+(x<5).astype(int)),
        "bridge":np.where((x==5)&((z!=4)|(y!=4)),0,1+(x<=5).astype(int))}
    for diffusivity in (5,10,20):
        for name,labels in shapes.items():
            for factor in (.999,1.001):
                for n in (1,2,3):
                    pitch=float(4*np.sqrt(2*diffusivity)*factor/n)
                    yield dict(width=10,labels=labels.ravel().tolist(),spacing=[pitch,1.2*pitch,3*pitch],
                               diffusivity=diffusivity,name=name,expected=n+int(factor<1))
            yield dict(width=10,labels=labels.ravel().tolist(),spacing=[4,4,4],diffusivity=diffusivity,
                       name=name,expected=4 if diffusivity==5 else None)

if __name__=="__main__":
    jobs=list(cases())
    rows=node(script,json.dumps(jobs).encode())
    errors=[]
    for job,row in zip(jobs,rows,strict=True):
        recovery=job["expected"] is None
        assert row["rejected"]==recovery
        expected_steps={10:64,20:128}[job["diffusivity"]] if recovery else 32
        assert row["steps"]==expected_steps
        assert row["layers"]==(int(np.ceil(np.sqrt(2*job["diffusivity"]))) if recovery else job["expected"])
        ref=uniform_reference(job,job["diffusivity"],expected_steps)
        error=float(np.max(np.abs(np.subtract(ref,row["mean"]))))
        errors.append((error,job["name"],job["diffusivity"],job["spacing"][0],row["layers"]))
    recovered=[e for e,r in zip(errors,rows) if r["rejected"]]
    print(len(errors),"compared, worst",max(errors),len(recovered),"recovered, worst",max(recovered))
    assert len(errors)==63 and len(recovered)==6 and max(errors)[0]<1e-5
