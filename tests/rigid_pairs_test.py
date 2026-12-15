"""Independent singular value decomposition check for physical landmark residuals."""
import json
import subprocess
import numpy as np

rng=np.random.default_rng(907)
spacing=np.array([.5,1.,2.])
cases=[]
for i in range(36):
    p=rng.uniform(-3,3,(10,3))
    rotation,_=np.linalg.qr(rng.normal(size=(3,3)))
    if i%3==0:
        rotation[:,0]*=-1
    q=(1.1 if i%3==1 else 1)*p@rotation
    q[7:]+=rng.normal(size=(3,3))
    a=p/spacing+30
    b=q/spacing+32
    rows=[" ".join(["fit" if j<7 else "check",*map(str,pair)]) for j,pair in enumerate(np.c_[a,b])]
    cases.append("\n".join(rows))

script="""
const{checkLandmarkPairs:check}=require('./src/landmark');
const assert=require("node:assert/strict");
const run=t=>check(t,[64,64,64],[.5,1,2]);
const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));
const valid=cases[0].split("\\n");
for(const bad of [valid.slice(0,7).join("\\n"),cases[0]+"\\n"+valid[0].replace("fit","check"),
    cases[0]+"\\ncheck 64 0 0 1 2 3",cases[0]+"\\ncheck NaN 2 3 1 2 3",
    "fit 1 0 0 1 0 0\\nfit 2 0 0 2 0 0\\nfit 3 0 0 3 0 0\\ncheck 1 2 3 1 2 3"])
  assert.throws(()=>run(bad));
console.log(JSON.stringify(cases.map(run)));
"""
reports=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(cases).encode()))
for text,r in zip(cases,reports,strict=True):
    coords=np.array([row.split()[1:] for row in text.splitlines()],float)
    a,b=coords[:,:3]*spacing,coords[:,3:]*spacing
    ca,cb=a[:7].mean(axis=0),b[:7].mean(axis=0)
    u,s,v=np.linalg.svd((a[:7]-ca).T@(b[:7]-cb))
    m=u@np.diag([1,1,np.linalg.det(u@v)])@v
    t=cb-ca@m
    np.testing.assert_allclose(r["rotationRows"],m.T,atol=1e-10)
    np.testing.assert_allclose(r["translation"],t,atol=1e-10)
    errors=np.linalg.norm(a@m+t-b,axis=1)
    np.testing.assert_allclose([row["rigidDistance"] for row in r["rows"]],errors,atol=1e-10)
    np.testing.assert_allclose(r["check"]["rigidRootMeanSquare"],np.sqrt(np.mean(errors[7:]**2)),atol=1e-10)
print(len(reports),"rigid fits with held-out checks and five rejections passed")


from scipy.spatial.distance import cdist
labels=rng.integers(0,4,(6,7,8))
grid=np.argwhere(labels==3)[:,::-1]
rows=[dict(role="fit" if i%2 else "check",first=(rng.random(3)*[7,6,5]).tolist(),
           second=(rng.random(3)*[7,6,5]).tolist()) for i in range(17)]
script="""
const {landmarkCoverage}=require('./src/landmark');
const [labels,rows,spacing]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const fit={rows,spacingMicrometresXYZ:spacing};
const reports=[];
for(const side of ['first','second'])for(const role of ['fit','check']){
 const r=landmarkCoverage(labels,[8,7,6],3,fit,side,role);
 reports.push([r.summary,Array.from(r.distances),Array.from(r.nearest)]);
}
if(landmarkCoverage(labels,[8,7,6],99,fit,'first','fit').summary.status!=='UNKNOWN')throw Error();
console.log(JSON.stringify(reports));
"""
args=[labels.ravel().tolist(),rows,spacing.tolist()]
for summary,distances,nearest in json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode())):
    ids=[i for i,row in enumerate(rows) if row["role"]==summary["role"]]
    locations=np.array([rows[i][summary["side"]] for i in ids])
    matrix=cdist(grid*spacing,locations*spacing)
    reference=matrix.min(axis=1)
    np.testing.assert_allclose(np.array(distances)[labels.ravel()==3],reference)
    np.testing.assert_array_equal(np.array(nearest)[labels.ravel()==3],np.array(ids)[matrix.argmin(axis=1)]+1)
    np.testing.assert_allclose([summary["mean"],summary["maximum"]],[reference.mean(),reference.max()])
    np.testing.assert_array_equal(summary["worstCellXYZ"],grid[reference.argmax()])
print("Both volumes and roles matched independent pairwise distances")

# Independent rigid fit at each omission, in both mapping directions.
script="""
const {landmarkCoverage}=require('./src/landmark');
const [labels,rows,spacing]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const run=(side,r)=>landmarkCoverage(labels,[8,7,6],3,{rows:r,spacingMicrometresXYZ:spacing},side,'omission');
const bad=[0,1,2,3].map(i=>({role:'fit',first:[i,0,i===3?1:0],second:[i,0,i===3?1:0]}));
const assert=require('node:assert/strict');
assert.deepEqual(run('first',bad).summary.failed,[4]);
assert.equal(run('first',bad.slice(0,3)).summary.status,'UNKNOWN');
console.log(JSON.stringify(['first','second'].map(side=>{
 const r=run(side,rows);
 return [r.summary,Array.from(r.distances),Array.from(r.nearest)];
})));
"""
def predict(a,b,query):
    ca,cb=a.mean(axis=0),b.mean(axis=0)
    u,_,v=np.linalg.svd((a-ca).T@(b-cb))
    return (query-ca)@u@np.diag([1,1,np.linalg.det(u@v)])@v+cb

for summary,distances,omitted in json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode())):
    ids=[i for i,row in enumerate(rows) if row["role"]=="fit"]
    a,b=[np.array([rows[i][key] for i in ids])*spacing for key in ("first","second")]
    if summary["side"]=="second":
        a,b=b,a
    base=predict(a,b,grid*spacing)
    changes=[]
    for j in range(len(ids)):
        reduced=predict(np.delete(a,j,0),np.delete(b,j,0),grid*spacing)
        changes.append(np.linalg.norm(reduced-base,axis=1))
    changes=np.array(changes)
    np.testing.assert_allclose(np.array(distances)[labels.ravel()==3],changes.max(axis=0),atol=1e-10)
    np.testing.assert_array_equal(np.array(omitted)[labels.ravel()==3],np.array(ids)[changes.argmax(axis=0)]+1)
    np.testing.assert_allclose(summary["maximum"],changes.max(),atol=1e-10)
print("Bidirectional omission displacement and most influential pair matched")
