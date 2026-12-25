"""Compare extra-code run areas with individual box polygons on the default plane."""
from stage_radial_test import grids, fetch, read, node, json, np
from stage_section_reference_test import polygon_metrics

def replay(g):
    raw=read('am') if g['specimen']=='CS18-6524' else fetch(g['specimen'],'am')
    data=node(r"""
const raw=require('fs').readFileSync(0),g=JSON.parse(process.argv[1]);
global.slices=require('./src/slice_decode').slices;
global.indexSections=require('./src/middle_index').indexSections;
const labels=require('./src/stage_geometry').stageCloud(raw,g);
const extra=require('./src/stage_materials').stageMaterials(raw,g,slices,[],null,true);
const {measureSection}=require('./src/stage_projection');
const target=labels.Stomach,end=labels.Heart_lumen.centre;
const delta=end.map((x,i)=>x-target.centre[i]);
const reach=delta.reduce((s,x,i)=>s+Math.abs(x)/g.dims[i]/2,0);
const [w,h,d]=g.dims,records=[],counts=new Uint32Array(256);
const xOffsets=Array.from({length:w},(_,i)=>((i+.5)/w-target.centre[0])*delta[0]);
function page(plane,z){
 const dz=((z+.5)/d-target.centre[2])*delta[2];
 for(let y=0;y<h;y++){
   const offset=dz+((y+.5)/h-target.centre[1])*delta[1];
   for(let x=0;x<w;x++){
     const code=plane[y*w+x];
     counts[code]++;
     if(code&&!Object.hasOwn(g.entries,code)&&Math.abs(offset+xOffsets[x])<=reach+1e-14)
       records.push(code,(z*h+y)*w+x);
   }
 }
}
if(g.specimen==='CS18-6524')require('./src/slice_decode').stage18(raw,page);
else{
 const a=require('./src/amira_volume').decodeAmira(raw);
 for(let z=0;z<d;z++)page(a.values.subarray(z*w*h,(z+1)*w*h),z);
}
const results={};
for(let code=1;code<256;code++){
 if(!counts[code]||Object.hasOwn(g.entries,code))continue;
 const item=extra[code];
 if(item.count!==counts[code])throw Error("count mismatch");
 results[code]=measureSection(item.runs,g.dims,[1,1,1],target,end,0,.2,null,null,item.count).area;
}
process.stdout.write(JSON.stringify([target.centre,delta,results])+'\n');
process.stdout.write(Buffer.from(Uint32Array.from(records).buffer));
""",raw,json.dumps(g))
    head,body=data.split(b'\n',1)
    centre,delta,results=json.loads(head)
    normal=np.array(delta)/np.linalg.norm(delta)
    codes,ids=np.frombuffer(body,dtype=np.uint32).reshape(-1,2).T
    assert set(codes)<=set(map(int,results))
    for code,actual in results.items():
        positions=ids[codes==int(code)]
        area=0.
        if len(positions):
            points=np.column_stack(np.unravel_index(positions,g['dims'][::-1])[::-1])
            relative=(points+.5)/g['dims']-centre
            area=polygon_metrics(relative@normal,g['dims'],normal,relative)[0]
        np.testing.assert_allclose(actual,area,rtol=0,atol=1e-12)
    print('PASS',g['specimen'],len(results),'extra codes,',sum(v>0 for v in results.values()),'positive areas',flush=True)

if __name__=='__main__':
    for grid in grids:
        replay(grid)
