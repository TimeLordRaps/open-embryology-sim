"""Recount candidate interfaces using total cell faces minus internal faces."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import json
import math
import subprocess
from pathlib import Path

ROOT=Path(__file__).parent.parent
SCRIPT=r"""
const {dims:[w,h,d],entries}=JSON.parse(process.argv[1]);
const bytes=require("fs").readFileSync(0),mark=Buffer.from("# Data section follows\n@1\n");
const offset=bytes.indexOf(mark)+mark.length;
const size=Number(bytes.subarray(0,offset).toString("latin1").match(/byte Labels.*HxByteRLE,(\d+)/)[1]);
const keys=Object.keys(entries).map(Number),selected=new Uint8Array(256);
for(const i of keys)selected[i]=1;
const total=new Float64Array(768),pairs=new Float64Array(196608),prev=new Uint8Array(w*h);
const neural=keys.filter(k=>["Neural_canal","Neural_tube"].includes(entries[k].name));
const prior=new Uint8Array(w*h),skip=Array(d).fill(0);
const offsetPair=3*(Math.min(...neural)*256+Math.max(...neural)),cumulative=[];
function meet(a,b,k){
 if(a===b)total[3*a+k]-=2;
 else pairs[3*(Math.min(a,b)*256+Math.max(a,b))+k]++;
}
require("./src/slice_decode").slices(bytes.subarray(offset,offset+size),w*h,d,(plane,z)=>{
 for(let i=0;i<plane.length;i++){
   const a=plane[i];
   if(!selected[a])continue;
   if(z>1&&((a===neural[0]&&prior[i]===neural[1])||(a===neural[1]&&prior[i]===neural[0])))skip[z-1]++;
   for(let k=0;k<3;k++)total[3*a+k]+=2;
   if(i%w)meet(a,plane[i-1],0);
   if(i>=w)meet(a,plane[i-w],1);
   if(z)meet(a,prev[i],2);
 }
 cumulative.push(Array.from(pairs.slice(offsetPair,offsetPair+3)));
 prior.set(prev);prev.set(plane);
});
const rows=[];
for(const i of keys)for(const j of keys)if(i<j)
 rows.push([entries[i].name,entries[j].name,[0,1,2].map(k=>pairs[3*(i*256+j)+k]),[0,1,2].map(k=>total[3*i+k]+total[3*j+k])]);
console.log(JSON.stringify([rows,cumulative,skip]));
"""

def verify_contact(files,rows,scores,margins):
    cases={}
    for name in ('src/guided_catalog.js','src/guided_middle.js'):
        text=resolve(name).read_text(encoding='utf8')
        cases.update(json.JSONDecoder().raw_decode(text[text.index('{'):])[0]['catalog'])
    import hashlib
    data={}
    profiles={}
    weighted={m:{} for m in ("equal","edges","centres","table")}
    for file in files:
        raw=file['buffer']
        case=cases[hashlib.sha256(raw).hexdigest()]
        stage=int(case['specimen'][2:4])
        result,cumulative,skip=json.loads(subprocess.check_output(['node','-e',SCRIPT,json.dumps(case)],input=raw,cwd=ROOT))
        planes=[[x-y for x,y in zip(row,prior)] for row,prior in zip(cumulative,[[0]*3]+cumulative)]
        profiles[stage]={"counts":list(map(sum,planes))}
        data[stage]={tuple(sorted((a,b))):(2*sum(n)/sum(total),sum(n)) for a,b,n,total in result}
        import re
        box=list(map(float,re.search(rb"BoundingBox ([-+0-9.eE ]+),",raw[:262144])[1].split()))
        for model,stages in weighted.items():
            pitch=[(box[2*k+1]-box[2*k])/(d-(model!="edges")) for k,d in enumerate(case["dims"])]
            if model=="equal": pitch=[1]*3
            if model=="table": pitch[2]={13:15,18:10,23:120}[stage]
            def area(v):
                return sum(n*pitch[k-1]*pitch[k-2] for k,n in enumerate(v))
            profiles[stage][model]=[area(v)/area(cumulative[-1]) for v in planes]
            effects=[None]
            for z in range(1,len(planes)-1):
                retained=[v-n for v,n in zip(cumulative[-1],planes[z])]
                retained[2]+=skip[z]-planes[z+1][2]
                effects.append([area([retained[0]+planes[j][0],retained[1]+planes[j][1],retained[2]])/area(cumulative[-1])-1 for j in (z-1,z+1)])
            profiles[stage][model+"_changes"]=effects+[None]
            stages[stage]={tuple(sorted((a,b))):2*area(n)/area(total) for a,b,n,total in result}
    assert [r["model"] for r in margins]==list(weighted)
    for r in margins:
        start,base,end=[weighted[r["model"]][i] for i in (13,18,23)]
        def gap(skip):
            keys=[k for k in start if skip not in k]
            assert len(keys)==(36 if skip else 45)
            return 100*math.fsum(abs(min(1,max(0,2*base[k]-start[k]))-end[k])-abs(base[k]-end[k]) for k in keys)/len(keys)
        assert sorted(n for n,v in r["omitted"])==sorted(set().union(*start))
        for name,value in [[None,r["full"]],*r["omitted"]]:
            assert math.isclose(gap(name),value,abs_tol=1e-12)
        print("Contact study",r["model"],r["full"],min(r["omitted"],key=lambda x:x[1]),max(r["omitted"],key=lambda x:x[1]),flush=True)
    expected={}
    for pair in data[13]:
        early,base,outcome=[data[s][pair][0] for s in (13,18,23)]
        expected[pair]=[early,base,max(0,min(1,base+(base-early))),outcome,data[23][pair][1]]
    assert len(rows)==len(expected)==45
    for names,values in rows:
        truth=expected.pop(tuple(sorted(names)))
        assert len(values)==5 and all(math.isclose(x,y,abs_tol=1e-14) for x,y in zip(values,truth))
    values=[v for _,v in rows]
    for i,col in enumerate((2,1)):
        assert math.isclose(scores[i],sum(abs(v[col]-v[3]) for v in values)/len(values),abs_tol=1e-14)
    assert scores[2:]==[sum((bool(v[1]),bool(v[3]))==pair for v in values)
                        for pair in [(True,True),(False,True),(True,False)]]
    print("PASS direct surface recount and forecast scores for 45 pairs",flush=True)
    return profiles
