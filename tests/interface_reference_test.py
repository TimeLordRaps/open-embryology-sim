"""Compare fixed-grid diffusion against an independent sparse exponential."""
import json
import subprocess
import sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import expm_multiply


def atlas_patch(raw, with_center=False, radius=8):
    # Only allow the two previously fingerprinted volumes. Keep samples in memory.
    script = """
    const raw=require("node:fs").readFileSync(0);
    const hash=require("node:crypto").createHash("sha256").update(raw).digest("hex");
    if(!["d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7",
    "900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e"].includes(hash))
      throw Error("Unrecognized atlas");
    const {values:v,dims:[w,h,d]}=require('./src/amira_volume').decodeAmira(raw);
    const z=Math.floor(d/2);
    let best=-1,cx,cy;
    for(let y=8;y<h-8;y+=4)for(let x=8;x<w-8;x+=4){
      let score=0;
      for(let j=y-8;j<y+8;j++)for(let i=x-8;i<x+8;i++){
        const k=i+w*(j+h*z);
        if(v[k])for(const q of [k+1,k+w])if(v[q]&&v[q]!==v[k])score++;
      }
      if(score>best){best=score;cx=x;cy=y}
    }
    const data=[];
    const r=Number(process.argv[1]); for(let k=z-r;k<z+r;k++)for(let j=cy-r;j<cy+r;j++)
      for(let i=cx-r;i<cx+r;i++)data.push(v[i+w*(j+h*k)]);
    console.log(JSON.stringify([hash,data,[cx,cy,z]]));
    """
    digest, data, center = json.loads(subprocess.check_output(["node","-e",script,str(radius)],input=raw))
    result=digest, np.array(data).reshape((2*radius,)*3)
    return (*result,center) if with_center else result


def compare(name, labels, fixed_label=None):
    ids, counts = np.unique(labels[labels>0], return_counts=True)
    assert len(ids)>=2
    selected = labels==(ids[counts.argmax()] if fixed_label is None else fixed_label)
    spacing = [1.,1.25,1.5]
    initial = np.where(selected,1.,np.where(labels,3.,0.))
    diffusivity = np.where(selected,.25,1.)
    index = np.arange(labels.size).reshape(labels.shape)
    rows,columns,weights=[],[],[]
    crossed=0
    for axis,step in enumerate(spacing[::-1]):
        left,right=np.moveaxis(index,axis,0)[:-1],np.moveaxis(index,axis,0)[1:]
        keep=(labels.flat[left]>0)&(labels.flat[right]>0)
        i,j=left[keep],right[keep]
        crossed+=np.count_nonzero(selected.flat[i]!=selected.flat[j])
        resistance=.5*step**2*(1/diffusivity.flat[i]+1/diffusivity.flat[j])
        rows.extend([i,j,i,j])
        columns.extend([j,i,i,j])
        weights.extend([1/resistance,1/resistance,-1/resistance,-1/resistance])
    assert crossed>0
    operator=coo_matrix((np.concatenate(weights),(np.concatenate(rows),np.concatenate(columns))),
                        shape=(labels.size,)*2).tocsr()
    time,loss=1.5,.05
    exact=expm_multiply(time*operator,initial.ravel())*np.exp(-loss*time)
    args=[initial.ravel().tolist(),(labels>0).ravel().tolist(),labels.shape[::-1],
          spacing,diffusivity.ravel().tolist(),time,loss]
    script="""
    const args=JSON.parse(require("fs").readFileSync(0,"utf8"));
    const {diffuseField}=require('./src/voxel_transport');
    console.log(JSON.stringify([["euler",2],["heun",1],["heun",2]].map(([method,n])=>
       Array.from(diffuseField(...args,method,n).field))));
    """
    results=np.array(json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode())))
    assert results.min()>=0 and results.max()<=3
    np.testing.assert_allclose(results.sum(axis=1),exact.sum(),rtol=1e-12)
    errors=abs(results-exact).max(axis=1)
    print(name, "crossed faces",crossed,"maximum errors",errors)
    assert errors[2]<errors[1]<errors[0]
    if fixed_label is None: assert errors[1]<.01


    return results[1].reshape(labels.shape), exact.reshape(labels.shape)


if __name__=="__main__":
    z,y,x=np.indices((16,)*3)-7.5
    r=x*x+y*y+z*z
    compare("perforated shell",np.where((r<54)&(x*x+y*y>3),1+(r<24),0))
    for path in sys.argv[1:]:
        if path=="-":
            compare(*atlas_patch(sys.stdin.buffer.read()))
        else:
            with open(path,"rb") as source:
                compare(*atlas_patch(source.read()))
