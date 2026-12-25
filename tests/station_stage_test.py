"""Independent interface windows across two pinned human reconstructions."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
import json
import atlas_stream
import adaptive_station_benchmark as bench
from station_layer_test import measure

extract=r"""
const {dims,values:v,names,bounds}=require('./src/amira_volume').decodeAmira(require("fs").readFileSync(0));
const ids=JSON.parse(process.argv[1]);
const excluded=new Set([0,...Array.from(names).filter(([i,n])=>n==="Exterior").map(([i])=>i)]);
const spacing=dims.map((n,i)=>(bounds[2*i+1]-bounds[2*i])/(n-1));
const [w,h,d]=dims,groups=new Map(ids.map(i=>[i,[]]));
function other(i,j){return v[i]!==v[j]&&!excluded.has(v[j])}
for(let i=0;i<v.length;i++){
 const group=groups.get(v[i]);
 if(!group)continue;
 const x=i%w,y=Math.floor(i/w)%h,z=Math.floor(i/(w*h));
 if((x&&other(i,i-1))||(x<w-1&&other(i,i+1))||
    (y&&other(i,i-w))||(y<h-1&&other(i,i+w))||
    (z&&other(i,i-w*h))||(z<d-1&&other(i,i+w*h)))group.push(i);
}
const jobs=[],width=16;
function corner(i){
 return [i%w,Math.floor(i/w)%h,Math.floor(i/(w*h))].map((p,a)=>Math.max(0,Math.min(dims[a]-width,p-width/2)));
}
const reserved=Array.from(groups,([label,indices])=>{
 if(!indices.length||excluded.has(label))throw Error("Missing interface "+label);
 return corner(indices[Math.floor(indices.length/2)]);
});
for(const [label,indices] of groups){
 let origin=corner(indices[Math.floor(indices.length/2)]);
 if(process.argv[2]==="holdout"){
   const start=Math.floor(indices.length/4);
   let found=false;
   for(let k=0;k<indices.length;k++){
     origin=corner(indices[(start+k)%indices.length]);
     if(reserved.every(r=>r.some((n,a)=>Math.abs(n-origin[a])>=width))){
       reserved.push(origin);found=true;break;
     }
   }
   if(!found)throw Error("No disjoint window for "+label);
 }
 const labels=[];
 for(let z=0;z<width;z++)for(let y=0;y<width;y++)for(let x=0;x<width;x++){
   const id=v[origin[0]+x+w*(origin[1]+y+h*(origin[2]+z))];
   labels.push(excluded.has(id)?0:id===label?2:1);
 }
 jobs.push({label,width,spacing,labels,name:names.get(label)??"UNKNOWN"});
}
console.log(JSON.stringify(jobs));
"""

def run(page):
    import subprocess
    results=[]
    for key,ids in [("CS13-836",[46,47,42,41,51]),("CS23-9226",[113,68,114,112,62])]:
        jobs=json.loads(subprocess.check_output(["node","-e",extract,json.dumps(ids)],
            cwd=bench.ROOT,input=atlas_stream.fetch(key,"am")))
        assert [j["label"] for j in jobs]==ids
        print(key,jobs[0]["spacing"],flush=True)
        for job in jobs:
            print(job["name"],flush=True)
            assert set(job["labels"]) >= {1,2}
            base,extra=measure(job)
            check=page.evaluate("""async ({labels,spacing,width:w})=>{
              const data=Uint16Array.from(labels),dims=[w,w,w];
              const i=data.indexOf(2),p=[i%w,Math.floor(i/w)%w,Math.floor(i/(w*w))];
              const job=routeOxygen(data,dims,{centres:spacing},[],2,[p],0,false,false,16,true,true,true);
              const r=await job.result;
              if(r.frames.length!==17||r.execution!=="worker")throw Error("Missing snapshots");
              const a=r.stats.refinement;
              const selected=a.decision==="refined"?a.after:a.before;
              r.frames.forEach(({uniformComparison:c},i)=>{
                if(c.maximum!==selected[i].maximum||c.rootMeanSquare!==selected[i].rootMeanSquare)
                  throw Error("Selected frame differs from audit");
              });
              return {audit:a,count:r.frames[16].uniformComparison.count};
            }""",job)
            assert check["count"]==sum(bool(v) for v in job["labels"])
            audit=check["audit"]
            print("audit",key,job["label"],audit["decision"],audit["flagged"],audit["initialCells"],
                  audit.get("candidateCells"),max(r["maximum"] for r in audit.get("after",audit["before"])),flush=True)
            if audit["decision"]=="refined":
                assert all(a[k]<=b[k] for a,b in zip(audit["after"],audit["before"],strict=True)
                           for k in ["maximum","rootMeanSquare"])
            check=audit["before"][-1]
            assert abs(check["maximum"]-extra[1])<1e-12
            assert abs(check["rootMeanSquare"]-extra[2])<1e-12
            results.append((key,job["label"],extra[1]<base[1],extra[2]<base[2]))
    print(results)
    assert len(results)==10 and all(peak and rms for _,_,peak,rms in results)

if __name__=="__main__":
    from playwright.sync_api import sync_playwright
    with sync_playwright() as driver:
        browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
        page=browser.new_page()
        page.goto((bench.ROOT/"pages/anatomy.html").as_uri())
        run(page)
        browser.close()

