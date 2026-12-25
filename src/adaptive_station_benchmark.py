"""Compare isolated Node processes. Atlas material stays in memory."""
import json, subprocess, sys, statistics, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent

def node(script,data):
    return json.loads(subprocess.check_output(["node","-e",script],cwd=ROOT,input=data))

extract=r"""
const {dims,values:v,names,bounds}=require("./src/amira_volume").decodeAmira(require("fs").readFileSync(0));
const {contactPaths,routeGeometry}=require("./src/adjacency");
const spacing=dims.map((n,i)=>(bounds[2*i+1]-bounds[2*i])/(n-1));
// The input is the pinned atlas file, checked by SHA-256 before decoding (atlas_stream.fetch), so the
// spacing derived from its header is fixed; its value is not written here (licence not cleared).
const excluded=new Set([0,...Array.from(names).filter(([i,n])=>n==="Exterior").map(([i])=>i)]);
const jobs=[];
for(const label of [114,68]){
 const route=contactPaths(v,dims,[113,label,63,62],true).find(r=>r.target===62);
 const g=routeGeometry(v,dims,route.path,{centres:spacing,edges:spacing,publishedDepth:spacing});
 const c=g.sections.find(s=>s.label===label).trace.comparison;
 const cells=c.trials.find(t=>t.weight===c.selectedWeight).cells;
 const p=cells[Math.floor(cells.length/2)];
 for(const width of [16,24,32]){
   const [x,y,z]=p.map((n,j)=>Math.max(0,Math.min(dims[j]-width,n-width/2)));
   const labels=[];
   for(let k=z;k<z+width;k++)for(let j=y;j<y+width;j++)for(let i=x;i<x+width;i++){
     const id=v[i+dims[0]*(j+dims[1]*k)];
     labels.push(excluded.has(id)?0:id===label?2:1);
   }
   jobs.push({width,label,spacing,labels});
 }
}
console.log(JSON.stringify(jobs));
"""
solve=r"""
const {adaptiveStation,diffuseField}=require("./src/voxel_transport");
const {labels,spacing,width:w,method}=JSON.parse(require("fs").readFileSync(0));
const dims=[w,w,w],mask=Uint8Array.from(labels,v=>v!==0),N=labels.length;
const start=performance.now();
let mean,activeCells,residual;
if(method==="adaptive"){
 const marked=new Uint8Array(N);
 for(let i=0;i<N;i++)if(mask[i])for(const stride of [1,w,w*w]){
   const j=i+stride;
   if(Math.floor(i/stride)%w!==w-1&&mask[j]&&labels[i]!==labels[j])marked[i]=marked[j]=1;
 }
 const r=adaptiveStation(mask,labels,dims,spacing,2,marked,32);
 mean=r.mean;activeCells=r.activeCells;residual=r.residualAttomoles;
}else{
 const fine=new Uint8Array(N*64),loss=new Float64Array(fine.length);
 const parent=i=>Math.floor(i%(4*w)/4)+w*(Math.floor(i/(16*w))%w+w*Math.floor(i/(64*w*w)));
 for(let i=0;i<fine.length;i++){
   const j=parent(i);fine[i]=mask[j];loss[i]=labels[j]===2 ? 0.1 : 0;
 }
 const r=diffuseField(fine,fine,dims.map(n=>n*4),spacing.map(n=>n/4),10,1,loss,"heun",1,32);
 if(r.steps!==32)throw Error("Time mismatch");
 mean=new Float64Array(N);
 for(let i=0;i<fine.length;i++)mean[parent(i)]+=r.field[i]/64;
 activeCells=mask.reduce((s,n)=>s+n,0)*64;residual=r.residual;
}
const ms=performance.now()-start,peak=process.resourceUsage().maxRSS/1024;
console.log(JSON.stringify({ms,peak,activeCells,residual,mean:Array.from(mean)}));
"""
def uniform_reference(job,diffusivity=10,steps=32):
    # Independent array calculation for the 128-cubed case beyond the browser work limit.
    import numpy as np
    w=job["width"]
    shape=(w,)*3
    labels=np.array(job["labels"],dtype=np.uint8).reshape(shape)
    labels=np.kron(labels,np.ones((4,4,4),np.uint8))
    mask=labels!=0
    field=mask.astype(float)
    half=np.exp(-.05*(labels==2)/steps)
    faces=[]
    for axis,pitch in enumerate(job["spacing"][::-1]):
        a,b=[slice(None)]*3,[slice(None)]*3
        a[axis]=slice(None,-1)
        b[axis]=slice(1,None)
        a,b=tuple(a),tuple(b)
        faces.append((a,b,(mask[a]&mask[b])*(diffusivity/(pitch/4)**2/steps)))
    def increment(c):
        delta=np.zeros_like(c)
        for a,b,weight in faces:
            flow=(c[b]-c[a])*weight
            delta[a]+=flow
            delta[b]-=flow
        return delta
    for _ in range(steps):
        field*=half
        predictor=field+increment(field)
        field=(field+predictor+increment(predictor))*.5
        field*=half
    assert np.isfinite(field).all() and field.min()>=0
    return field.reshape(w,4,w,4,w,4).mean(axis=(1,3,5)).ravel().tolist()

def benchmark(job,repeats):
    methods=["adaptive","uniform"] if job["width"]<=24 else ["adaptive"]
    stats={m:[] for m in methods}
    fields={}
    for i in range(repeats):
        for method in methods[::(-1 if i%2 else 1)]:
            row=node(solve,json.dumps(dict(job,method=method)).encode())
            field=row.pop("mean")
            assert fields.setdefault(method,field)==field
            assert row["peak"]>0
            mass=sum(bool(v) for v in job["labels"])*.001
            for h in job["spacing"]:mass*=h
            assert abs(row["residual"])<mass*1e-9
            stats[method].append(row)
    print(job["label"],job["width"],flush=True)
    for method,rows in stats.items():
        print(method,rows[0]["activeCells"],"milliseconds / peak mebibytes",
              [(round(r["ms"],1),round(r["peak"],1)) for r in rows],
              "medians",*[round(statistics.median(r[k] for r in rows),2) for k in ("ms","peak")],flush=True)
    if "--reference" in sys.argv:
        reference=uniform_reference(job)
        if "uniform" in fields:
            assert max(abs(a-b) for a,b in zip(reference,fields["uniform"],strict=True))<1e-12
        else:
            print("Independent uniform comparison only, no timing",flush=True)
            fields["uniform"]=reference
    if "uniform" in fields:
        diff=[a-b for a,b,v in zip(fields["adaptive"],fields["uniform"],job["labels"],strict=True) if v]
        print("root mean square", (sum(d*d for d in diff)/len(diff))**.5,"maximum",max(map(abs,diff)),flush=True)

if __name__=="__main__":
    print("Solver digest",hashlib.sha256((ROOT/"src/voxel_transport.js").read_bytes()).hexdigest(),flush=True)
    if "--atlas" in sys.argv:
        import atlas_stream
        jobs=node(extract,atlas_stream.fetch("CS23-9226","am"))
    else:
        jobs=[dict(width=w,spacing=[24,24,144],labels=[1+int(i%w<w//2) for i in range(w**3)],label="plane") for w in (16,24,32)]
    for j in jobs:
        if "--small" not in sys.argv or j["width"]==16:benchmark(j,3)
