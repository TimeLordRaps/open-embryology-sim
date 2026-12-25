"""Local or explicit in-memory reference test, without redistributing atlas pixels."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import hashlib,json,re,sys,zlib,subprocess,os
from pathlib import Path
from urllib.request import build_opener
import numpy as np
from playwright.sync_api import sync_playwright
import atlas_stream
import amira_header

digest="496f5862b876fc7e44bd89cfcf3af168d9544003e2f67a0a55fa980b7baf60bd"
if sys.argv[1:]==["--atlas"]:
    labels=atlas_stream.fetch("CS13-836","am")
    with build_opener(atlas_stream.NoRedirect()).open(atlas_stream.BASE+"3DAtlas_CS13-836-grey-v2016-01.am",timeout=60) as response:
        raw=atlas_stream.verified_bytes(response,digest)
elif len(sys.argv)==3:
    labels,raw=(Path(v).read_bytes() for v in sys.argv[1:])
else:
    raise SystemExit("Supply label and grayscale paths or --atlas")
assert hashlib.sha256(raw).hexdigest()==digest
assert hashlib.sha256(labels).hexdigest()==atlas_stream.PAIRS["CS13-836"][0]
pixels=np.frombuffer(zlib.decompress(raw.split(b"# Data section follows\n@1\n",1)[1][:-1]),dtype=np.uint8).reshape(amira_header.lattice(raw)[::-1])  # grid size from the file header
# Compare the same face offsets translated one cell in both directions.
# The intensity difference is a descriptive diagnostic, not a tissue classifier.
decoder="process.stdout.write(require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0)).values)"
grid=np.frombuffer(subprocess.check_output(["node","-e",decoder],input=labels),np.uint8).reshape(pixels.shape)
total=0
per_slice=np.zeros(len(grid),dtype=int)
for axis in (2,1,0):
    a=np.moveaxis(grid,axis,0)
    b=np.moveaxis(pixels,axis,0)
    pairs=((a[:-1]==3)&(a[1:]==4))|((a[:-1]==4)&(a[1:]==3))
    i,j,k=np.where(pairs)
    if axis==0:
        faces=np.flatnonzero(pairs)
        shifts={}
        for name,dy,dx in [("left",0,-1),("right",0,1),("up",-1,0),("down",1,0)]:
            lower=a[:-1,max(0,-dy):a.shape[1]-max(0,dy),max(0,-dx):a.shape[2]-max(0,dx)]
            upper=a[1:,max(0,dy):a.shape[1]-max(0,-dy),max(0,dx):a.shape[2]-max(0,-dx)]
            shifts[name]=int(np.sum(((lower==3)&(upper==4))|((lower==4)&(upper==3))))
        print("depth sensitivity",shifts,flush=True)
    total+=len(i)
    if axis: np.add.at(per_slice,j,1)
    assert i.min()>=1 and i.max()+2<len(a)
    means=[np.mean(abs(b[i+offset,j,k].astype(float)-b[i+offset+1,j,k])) for offset in (-1,0,1)]
    print("array axis",2-axis,"contacts",len(i),"mean absolute intensity differences",means,flush=True)
# Face counts between labels 4 and 3 are computed from the atlas files (licence not cleared): the
# total over all axes and the number of depth faces are compared with a SHA-256 pin, not written here.
from local_data import check_pin
n_faces=len(faces)
check_pin([int(total),n_faces],"1f544aa3c6a119146c5691abb88b3f3e9d2b0c161dcd060cbcd60b2a8ccb392b","face counts")
quartiles=[1,n_faces//4,n_faces//2,3*n_faces//4,n_faces]
def file(data):
    return dict(name="local.am",mimeType="application/octet-stream",buffer=data)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    p.click("#reconstruct")
    p.set_input_files("#file",file(labels))
    p.check("#paletteToggle")
    p.click("#surface summary")
    p.click("[data-shape='4']")
    p.click("[data-shape-result='4'] [data-neighbour='3']")
    def record():
        with p.expect_download() as event:
            p.click("#receipt")
        return json.loads(event.value.path().read_text())
    def inspect_planes():
        r=record()
        x,y,z=r["cursor"]["indexXYZ"]
        view=r["imageReview"]
        assert view["byte"]==pixels[z,y,x] and view["indexXYZ"]==[x,y,z]
        assert view["registration"]==view["studySection"]=="UNKNOWN"
        for canvas,ref in zip(p.locator("#sections canvas").all(),[pixels[z],pixels[:,y],pixels[:,:,x]],strict=True):
            actual=canvas.evaluate("""c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((v,i)=>i%4===0))""")
            np.testing.assert_array_equal(np.array(actual).reshape(ref.shape),ref)
        print("source cursor",x,y,z,"intensity",view["byte"],flush=True)
    p.set_input_files("#grey836 input",file(raw))
    p.locator("#grey836 p[role]").filter(has_text=re.compile("Matched fingerprint|UNKNOWN")).wait_for()
    print(p.inner_text("#grey836 p[role]"),flush=True)
    assert record()["imageReview"]["mode"]=="contours"
    if os.getenv("GREY_CONTROL_PREVIEW"):
        p.locator("#grey836").screenshot(path=os.environ["GREY_CONTROL_PREVIEW"])
    point=record()["cursor"]["indexXYZ"]
    x,y,z=point
    for canvas,ref in zip(p.locator("#sections canvas").all(),[grid[z],grid[:,y],grid[:,:,x]],strict=True):
        channels=canvas.evaluate("""c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          const out=[]; for(let i=0;i<a.length;i+=4)out.push(a[i]===49&&a[i+1]===235?4:a[i]===255&&a[i+1]===179?3:0);return out}""")
        diff=np.zeros_like(ref,dtype=bool)
        for axis in (0,1):
            v=np.moveaxis(diff,axis,0)
            unequal=np.diff(ref,axis=axis)!=0
            v[:-1]|=np.moveaxis(unequal,axis,0)
            v[1:]|=np.moveaxis(unequal,axis,0)
        np.testing.assert_array_equal(np.array(channels).reshape(ref.shape),np.where(diff&np.isin(ref,[3,4]),ref,0))
    assert p.locator("#sections canvas").first.evaluate("""c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return [49,255].every((v,k)=>a.some((x,i)=>i%4===0&&x===v&&a[i+1]===[235,179][k]))}""")
    p.select_option("#grey836 select","raw")
    inspect_planes()
    p.locator("#sections input").first.fill("180")
    inspect_planes()
    assert per_slice.sum()==201
    depths=np.flatnonzero(per_slice)
    print("contact depths",depths,flush=True)
    slider=p.locator("#sections input").first
    for start,button,indices in [(0,"forward",depths),(len(grid)-1,"back",depths[::-1])]:
        slider.fill(str(start))
        nav=p.locator("[data-"+button+"]")
        for z in indices:
            nav.click()
            assert slider.input_value()==str(z)
            info=record()["imageReview"]
            assert info["contactSlice"]==dict(labels=[4,3],depthIndex=z,inPlaneFaces=per_slice[z],matchingSlices=len(depths))
            u,v,d=info["indexXYZ"]
            assert d==z and grid[d,v,u]==4 and 3 in (grid[d,v,u-1],grid[d,v,u+1],grid[d,v-1,u],grid[d,v+1,u])
        assert nav.is_disabled()
    for number in (1,2,n_faces//2,n_faces):
        p.fill("[data-face]",str(number))
        p.click("[data-jump]")
        z,y,x=np.unravel_index(faces[number-1],grid.shape)
        for side in (0,1,0):
            info=record()["imageReview"]
            assert info["indexXYZ"]==[x,y,z+side]
            assert info["depthReview"]==dict(labels=[4,3],faces=n_faces,upperSampleOffsets=shifts,
                face=dict(number=number,side=side,lowerIndex=faces[number-1],labels=grid[z:z+2,y,x].tolist(),intensities=pixels[z:z+2,y,x].tolist()))
            p.click("[data-opposite-face]")
    slider.fill("0")
    assert p.is_disabled("[data-opposite-face]") and record()["imageReview"]["depthReview"]["face"] is None
    from scipy.linalg import expm
    p.click("#oxygen summary")
    assert record()["oxygenTrial"] is None
    p.click("[data-use=centres]")
    p.fill("[data-face]",str(n_faces//2))
    p.click("[data-jump]")
    patch=record()["oxygenTrial"]["spatialPatch"]
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import expm_multiply
    z,y,x=np.unravel_index(faces[551],grid.shape)
    assert patch["probe"]==[x,y,z]
    def reference(field,mask,r,seconds=1):
        ids=np.arange(field.size).reshape(field.shape)
        matrix=coo_matrix((field.size,field.size))
        for axis,h in enumerate(patch["spacingMicrometres"][::-1]):
            idx=np.moveaxis(ids,axis,0)
            active=np.moveaxis(mask,axis,0)
            keep=active[1:]&active[:-1]
            a,b=idx[1:][keep],idx[:-1][keep]
            rates=np.full(len(a),10/h**2)
            matrix=matrix+coo_matrix((np.r_[rates,rates,-rates,-rates],(np.r_[a,b,a,b],np.r_[b,a,a,b])),shape=matrix.shape)
        return expm_multiply(matrix*seconds,field.ravel()).reshape(field.shape)[r-1,r,r]
    for r,window in [(3,patch["windows"]["small"]),(5,patch),(7,patch["windows"]["large"])]:
        fields=[]
        for dx,dy in [(0,0),(-1,0),(1,0),(0,-1),(0,1)]:
            block=np.concatenate([grid[z-r+1:z+1,y-r:y+r+1,x-r:x+r+1],grid[z+1:z+r+1,y-r+dy:y+r+1+dy,x-r+dx:x+r+1+dx]])
            fields.append(np.where(block==4,1.,np.where(block==3,3.,0.)))
        common=np.where(np.all(np.array(fields)>0,axis=0),fields[0],0.)
        baseline={}
        for s,field in zip(window["scenarios"],fields,strict=True):
            assert s["selected"]==(field==1).sum() and s["context"]==(field==3).sum()
            assert s["contacts"]==(np.abs(field[r]-field[r-1])==2).sum()
            assert s["control"]["initial"]==window["scenarios"][0]["control"]["initial"]
            for outcome,start in [(s,field),(s["control"],common)]:
                exact=reference(start,field>0,r)
                control=start is common
                if s["direction"]=="base":
                    baseline[control]=exact
                elif r>=5:
                    assert np.sign(outcome["change"])==np.sign(exact-baseline[control])
                    assert abs(outcome["change"]-(exact-baseline[control]))<1e-7
                assert abs(outcome["concentration"]-exact)<1e-6 and abs(outcome["residual"])<=1e-9*outcome["initial"]
            if r>=5 and s["direction"]!="base":
                assert s["change"]*s["control"]["change"]<0
            print(r,s["direction"],s["change"],s["control"]["change"],flush=True)
    print(patch["windows"]["smallToCentral"],patch["windows"]["centralToLarge"],flush=True)
    if os.getenv("GREY_CONTROL_PREVIEW"):
        p.locator("[data-patch]").screenshot(path=os.environ["GREY_CONTROL_PREVIEW"])
    p.click("[data-opposite-face]")
    assert record()["oxygenTrial"]["spatialPatch"]==patch
    assert patch["reaction"]["consumed"]>0
    concentrations=[]
    for setting in ("off","0","1","3"):
        p.select_option("[data-local-reservoir]",setting)
        paired=record()["oxygenTrial"]["spatialPatch"]
        assert paired["directionScreen"]==patch["directionScreen"]
        result=paired["reaction"]
        assert result["concentration"]==patch["reaction"]["concentration"]
        if setting=="off":
            assert "exchange" not in result and "finitePools" not in result
            assert not p.inner_text("[data-pool-comparison]")
            continue
        exchange=result["exchange"]
        assert exchange["reservoirMicromolesPerLitre"]==int(setting)
        concentrations.append(exchange["concentration"])
        sealed,flow=result["finitePools"]
        assert sealed["flowIn"]==sealed["flowOut"]==0
        assert abs(flow["combinedResidual"])<result["initial"]*1e-9
        if setting=="0":
            assert sealed["poolConcentration"]>flow["poolConcentration"]>0
        if setting=="3":
            assert sealed["poolConcentration"]<flow["poolConcentration"]<3
        if setting=="0":
            assert exchange["supplied"]==0 and exchange["returned"]>0 and exchange["net"]<0
        if setting=="3":
            assert exchange["net"]>0 and paired==patch
    assert concentrations[0]<concentrations[1]<concentrations[2]
    for i in (2,3): p.locator("#oxygen input").nth(i).fill("0")
    no_loss=record()["oxygenTrial"]["spatialPatch"]
    assert no_loss["directionScreen"]==patch["directionScreen"]
    assert no_loss["reaction"]["consumed"]==0 and abs(no_loss["reaction"]["changeFromDiffusion"])<1e-12
    for i,value in ((2,"0.2"),(3,"0.05")): p.locator("#oxygen input").nth(i).fill(value)
    assert record()["oxygenTrial"]["spatialPatch"]==patch
    from collections import Counter
    totals={t:Counter() for t in (.25,1,4)}
    expected={}
    for number in quartiles:
        p.fill("[data-face]",str(number))
        p.click("[data-jump]")
        z,y,x=np.unravel_index(faces[number-1],grid.shape)
        for seconds in totals:
            p.select_option("[data-duration]",str(seconds))
            trial=record()["oxygenTrial"]["spatialPatch"]
            assert trial["seconds"]==seconds and trial["probe"]==[x,y,z]
            verdicts=[v["result"] for v in trial["directionScreen"]]
            expected[number,seconds]=trial["directionScreen"]
            totals[seconds].update(verdicts)
            print(number,seconds,verdicts,flush=True)
            for radius,group in [(5,trial),(7,trial["windows"]["large"])]:
                r=radius
                fields=[]
                for dx,dy in [(0,0),(-1,0),(1,0),(0,-1),(0,1)]:
                    block=np.concatenate([grid[z-r+1:z+1,y-r:y+r+1,x-r:x+r+1],grid[z+1:z+r+1,y-r+dy:y+r+1+dy,x-r+dx:x+r+1+dx]])
                    fields.append(np.where(block==4,1.,np.where(block==3,3.,0.)))
                common=np.where(np.all(np.array(fields)>0,axis=0),fields[0],0.)
                for i,(s,field) in enumerate(zip(group["scenarios"],fields,strict=True)):
                    exact=np.array([reference(start,field>0,r,seconds) for start in (field,common)])
                    if not i:
                        base=exact
                        continue
                    delta=exact-base
                    for actual,target in zip((s,s["control"]),delta):
                        assert abs(actual["change"]-target)<=actual["stepChange"]+1e-9
                        assert abs(actual["residual"])<=1e-9*actual["initial"]
                    if verdicts[i-1]!="UNKNOWN":
                        assert np.all(np.sign(delta)==np.sign([s["change"],s["control"]["change"]]))
                        assert (delta.prod()<0)==(verdicts[i-1]=="REVERSED")
    print("screen",totals,flush=True)
    assert all(sum(c.values())==20 for c in totals.values())
    p.click("[data-map-run]")
    mapped=record()["imageReview"]["depthReview"]["sampleMap"]
    assert mapped["seconds"]==4 and [s["number"] for s in mapped["samples"]]==quartiles
    for s in mapped["samples"]:
        assert s["screen"]==expected[s["number"],4]
        assert s["point"]==list(np.unravel_index(faces[s["number"]-1],grid.shape))[::-1]
    def markers(angle):
        pts=(np.array([s["point"] for s in mapped["samples"]])+.5)*mapped["spacingMicrometres"]
        size=max(24*max(mapped["spacingMicrometres"]),1.24*np.linalg.norm(np.ptp(pts,axis=0)))
        x,y,z=((pts-(pts.min(0)+pts.max(0))/2)*384/size).T
        positions=np.c_[300+x*np.cos(angle)-z*np.sin(angle),200+y*np.cos(.38)+(x*np.sin(angle)+z*np.cos(angle))*np.sin(.38)]
        colors=p.locator("[data-contact-map] canvas").evaluate("""(c,pts)=>pts.map(([x,y])=>Array.from(c.getContext("2d").getImageData(Math.round(x)-7,Math.round(y),1,1).data).slice(0,3))""",positions.tolist())
        assert colors==[[117,203,255],[255,129,187],[255,129,187],[255,212,91],[255,129,187]],colors
    markers(0)
    p.click("[data-spin]")
    markers(np.pi/6)
    p.locator("[data-sites] button").nth(2).click()
    assert record()["oxygenTrial"]["spatialPatch"]["probe"]==mapped["samples"][2]["point"]
    p.select_option("[data-duration]","1")
    assert p.is_hidden("[data-contact-map]") and "sampleMap" not in record()["imageReview"]["depthReview"]
    slider.fill("0")
    assert "spatialPatch" not in record()["oxygenTrial"]
    def check_transport():
        r=record()
        trial=r["oxygenTrial"]
        result=trial["depthSensitivity"]
        assert result["humanRequirements"]=="UNKNOWN"
        sx,sy,sz=r["measurement"]["spacingMicrometresXYZ"]
        va,vb=[np.count_nonzero(grid==id)*sx*sy*sz for id in (4,3)]
        params=trial["params"]
        def exact(n):
            rate=params["speed"]*(119*sy*sz+82*sx*sz+n*sx*sy)
            a,b=rate/va,rate/vb
            matrix=np.array([[-params["ka"]-a,b,0],[a,-params["kb"]-b,0],[-a,b,0]])
            return (expm(matrix*params["seconds"]) @ [va*params["a"]*.001,vb*params["b"]*.001,0])[2]
        for s in result["scenarios"]:
            expected=exact(shifts[s["direction"]])-exact(n_faces)
            print(s["direction"],s["netChange"],expected,s["stepChange"],flush=True)
            assert abs(s["netChange"]-expected)<=s["stepChange"]+1e-9
            assert abs(s["fine"]["residual"])<=sum(s["fine"]["initial"])*1e-10
            assert s["resolved"]==bool(params["speed"])
    check_transport()
    if os.getenv("GREY_CONTROL_PREVIEW"):
        assert p.locator("[data-offsets]").is_visible()
    p.locator("#oxygen input").nth(4).fill("0")
    check_transport()
    p.set_input_files("#grey836 input",file(raw[:-1]+b"x"))
    p.locator("#grey836 p[role]").filter(has_text=re.compile("fingerprint mismatch")).wait_for()
    assert "imageReview" not in record() and p.is_disabled("#grey836 select")
    assert p.locator("[data-review]").is_hidden()
    assert "depthSensitivity" not in record()["oxygenTrial"] and p.locator("[data-offsets]").is_hidden()
    assert not errors,errors
    browser.close()
print("PASS")
