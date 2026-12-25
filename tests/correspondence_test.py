"""Check shared-name candidates against separately counted axial contacts without saving atlas files."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from pathlib import Path
import json, subprocess
import numpy as np
from scipy.spatial.distance import cdist
from playwright.sync_api import sync_playwright
import atlas_stream
from _derived_panel import require  # data/derived/ files: SKIP when not built
# The node decoder below and the page's palette mapping read data/derived/atlas_codes.js
# (src/palette_evidence.js); without it they raise LocalDataMissing. Check it before the atlas downloads.
require(['atlas_codes.js'])

def measure(v,spacing,ids):
    counts=np.bincount(v.ravel(),minlength=256)
    sums=np.zeros((256,3))
    products=np.zeros((256,3,3))
    for z,plane in enumerate(v):
        y,x=np.nonzero(plane)
        codes=plane[y,x]
        xyz=[x.astype(float),y.astype(float),np.full(x.size,z,dtype=float)]
        for j,a in enumerate(xyz):
            sums[:,j]+=np.bincount(codes,a,minlength=256)
            for k,b in enumerate(xyz):
                products[:,j,k]+=np.bincount(codes,a*b,minlength=256)
    ratios={}
    for label in ids.values():
        if not counts[label]:continue
        mean=sums[label]/counts[label]
        cov=products[label]/counts[label]-np.outer(mean,mean)+np.eye(3)/12
        lengths=np.sqrt(np.linalg.eigvalsh(cov*np.outer(spacing,spacing))[::-1])
        ratios[label]=lengths/lengths[0]
    return ratios

def smooth(v):
    out=v.copy()
    for z in range(1,len(v)-1):
        plane=v[z]
        neighbors=np.stack([plane[1:-1,:-2],plane[1:-1,2:],plane[:-2,1:-1],plane[2:,1:-1],
                            v[z-1,1:-1,1:-1],v[z+1,1:-1,1:-1]])
        neighbors.sort(axis=0)
        for i in range(3):
            majority=neighbors[i]==neighbors[i+3]
            out[z,1:-1,1:-1][majority]=neighbors[i][majority]
    return out

def coverage_reference(source,target,names,name):
    v,ids,spacing,centers=source
    other,partners,pitch,targets=target
    training=[n for n in names if n!=name]
    a,b=[np.array([mapping[n] for n in training]) for mapping in (centers,targets)]
    origin,end=a.mean(0),b.mean(0)
    a-=origin
    b-=end
    scale=np.linalg.norm(b)/np.linalg.norm(a)
    u,_,vt=np.linalg.svd(a.T@b)
    rotation=u@np.diag([1,1,np.sign(np.linalg.det(u@vt))])@vt
    affine=np.linalg.lstsq(a*scale,b,rcond=None)[0]
    assert np.linalg.det(affine)>0
    radius=np.sqrt((b*b).sum()/len(b))
    residual=b-(a*scale)@rotation
    slope=8*np.linalg.norm(residual,axis=1).sum()/(3*np.sqrt(3)*radius)
    gain=min(1,.75/slope) if slope else 1.
    result=dict(localZero=0,rotationZero=0,local=0,localOutside=0,affine=0,affineOutside=0,total=0,hits=0,outside=0,unrotated=0,unrotatedOutside=0)
    variants=[dict(radius=r,hits=0,outside=0) for r in (.5,2)]
    for variant in variants:
        variant["gain"]=min(1,.75*variant["radius"]/slope) if slope else 1.
        variant["bound"]=variant["gain"]*slope/variant["radius"]
    if name=="Allantois":
        from scipy.spatial import cKDTree
        tree=cKDTree((np.argwhere(other==partners[name])[:,::-1]+.5)*pitch)
        samples={"hits":[],"local":[]}
    for start in range(0,len(v),8):
        points=np.argwhere(v[start:start+8]==ids[name])[:,::-1]
        if not len(points):continue
        result["total"]+=len(points)
        points[:,2]+=start
        delta=((points+.5)*spacing-origin)*scale
        local=delta@rotation
        for i in range(0,len(delta),16384):
            span=slice(i,i+16384)
            distances=cdist(delta[span],a*scale,"sqeuclidean")/radius**2
            for variant in variants:
                w=np.maximum(1-distances/variant["radius"]**2,0)**2
                coords=local[span]+variant["gain"]*(w@residual)
                idx=np.floor((coords+end)/pitch).astype(int)
                inside=((idx>=0)&(idx<other.shape[::-1])).all(axis=1)
                variant["hits"]+=int((other[tuple(idx[inside].T[::-1])]==partners[name]).sum())
                variant["outside"]+=int((~inside).sum())
            weights=np.maximum(1-distances,0)**2
            local[span]+=gain*(weights@residual)
        for coords,hits,outside in ((local,"local","localOutside"),(delta@affine,"affine","affineOutside"),(delta@rotation,"hits","outside"),(delta,"unrotated","unrotatedOutside")):
            indices=np.floor((coords+end)/pitch).astype(int)
            valid=((indices>=0)&(indices<other.shape[::-1])).all(axis=1)
            if hits in ("local","hits"):
                if name=="Allantois":
                    samples[hits].extend(tree.query(coords+end)[0]/np.linalg.norm(pitch))
                result["localZero" if hits=="local" else "rotationZero"]+=int((other[tuple(indices[valid].T[::-1])]==0).sum())
            result[outside]+=int((~valid).sum())
            result[hits]+=int((other[tuple(indices[valid].T[::-1])]==partners[name]).sum())
    if name=="Allantois":
        result["distances"]=[[len(d),sum(x<=1 for x in d),*np.quantile(d,[.5,.95],method="inverted_cdf")] for d in samples.values()]
    return result,affine,gain,gain*slope,variants

root=Path(__file__).parent.parent
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((root/"pages/anatomy.html").resolve().as_uri())
    p.click("#compare")
    sources=[]
    volumes=[]
    shapes=[]
    ranges=[]
    for i,key in enumerate(("CS13-836","CS23-9226")):
        raw=atlas_stream.fetch(key,"am")
        p.locator("#specimens input").nth(i).set_input_files({"name":"volume.am","mimeType":"application/octet-stream","buffer":raw})
        p.locator("#specimens h2").nth(i).filter(has_text="Carnegie").wait_for()
        decoder="""const a=require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0));
        const matches=require('./src/palette_evidence').paletteEvidence(process.argv[1],a);
        process.stdout.write(JSON.stringify([a.dims,[...matches.names],a.bounds])+'\\n');
        process.stdout.write(a.values);"""
        header,body=subprocess.check_output(["node","-e",decoder,atlas_stream.PAIRS[key][0]],input=raw,cwd=root).split(b"\n",1)
        dims,names,bounds=json.loads(header)
        v=np.frombuffer(body,dtype=np.uint8).reshape(dims[::-1])
        counts=np.bincount(v.ravel(),minlength=256)
        ids={name:j for j,name in names if j and counts[j] and name!="Exterior" and
             sum(1 for k,b in names if b==name and counts[k])==1}
        spacing=np.diff(np.reshape(bounds,(3,2)),axis=1).ravel()/(np.array(dims)-1)
        # Independent centers from index-weighted marginals.
        totals=np.zeros((256,3))
        for z,plane in enumerate(v):
            y,x=np.nonzero(plane)
            codes=plane[y,x]
            for axis,coords in enumerate([x,y,np.full(x.size,z)]):
                totals[:,axis]+=np.bincount(codes,coords,minlength=256)
        centers={name:(totals[j]/counts[j]+.5)*spacing for name,j in ids.items()}
        volumes.append((v,ids,spacing,centers))
        ratios=measure(v,spacing,ids)
        trials=[ratios,measure(smooth(v),spacing,ids)]
        for offset in range(8):
            sample=v[offset>>2::2,(offset>>1)&1::2,offset&1::2]
            trials.append(measure(sample,spacing*2,ids))
        ranges.append({label:np.array([t[label][1:] for t in trials]) if all(label in t for t in trials)
                       else None for label in ids.values()})
        shapes.append(ratios)
        faces=np.zeros((256,256),dtype=np.int64)
        for axis in range(3):
            t=np.moveaxis(v,axis,0)
            for a,b in zip(t[:-1],t[1:]):
                diff=a!=b
                np.add.at(faces,(a[diff],b[diff]),1)
        sources.append((ids,counts,faces+faces.T))
    shared=sorted(set(sources[0][0])&set(sources[1][0]))
    print("shared",len(shared),shared,flush=True)
    assert shared and p.locator("#candidateEvidence").is_hidden()
    p.select_option("#mappingMode","palette")
    assert sorted(p.locator("#common option").all_text_contents()[1:])==shared
    p.click("#scanPairs")
    contacts=0
    improvements=[]
    changes=[]
    local_changes=[]
    sensitivity=[]
    for name in shared:
        p.select_option("#common",name)
        p.wait_for_function("s=>document.querySelector('#candidateTitle').textContent===s",arg=name+" · anatomical correspondence unknown")
        if name==shared[0]:p.click("#testCoverage")
        result=json.loads(p.locator("#coverageResult").get_attribute("data-result"))
        assert result["status"]=="MEASURED" and result["training"]==len(shared)-1
        for direction,order in (("forward",volumes),("reverse",volumes[::-1])):
            expected,matrix,gain,bound,variants=coverage_reference(*order,shared,name)
            if name=="Allantois":
                if direction=="forward":p.click("#measureSeparation")
                for j,stats in enumerate(expected.pop("distances")):
                    line=p.locator("[data-separation]").nth(j+(2 if direction=="reverse" else 0))
                    assert line.is_visible()
                    np.testing.assert_allclose(json.loads(line.get_attribute("data-separation")),stats,rtol=0,atol=1e-9)
                print("Distance check",direction,flush=True)
            for index,(hits,outside,zero) in enumerate([("hits","outside","rotationZero"),("local","localOutside","localZero")]):
                misses=[expected[outside],expected.pop(zero)]
                misses.append(expected["total"]-expected[hits]-sum(misses))
                detail=p.locator("#coverageResult [data-misses]").nth(index+(2 if direction=="reverse" else 0))
                assert detail.is_visible() and detail.get_attribute("data-misses")==",".join(map(str,misses))
            local=result["local"][direction]
            assert local["radius"]==1 and len(local["alternatives"])==2
            for actual,ref in zip(local["alternatives"],variants):
                for key in ("hits","outside","radius"):assert actual[key]==ref[key]
                for key in ("gain","bound"):assert abs(actual[key]-ref[key])<1e-12
            scores=[np.sign(x["hits"]-expected["hits"]) for x in (variants[0],local,variants[1])]
            sensitivity.append(scores)
            if min(scores)<0<max(scores):print("reversal",name,direction,scores,flush=True)
            assert local["hits"]==expected.pop("local") and local["outside"]==expected.pop("localOutside")
            np.testing.assert_allclose([local["gain"],local["bound"]],[gain,bound],rtol=0,atol=1e-12)
            assert p.inner_text("#coverageResult").count("Local correction ·")==2
            local_changes.append(np.sign(local["hits"]-expected["hits"]))
            fit=result["affine"][direction]
            assert fit["status"]=="MEASURED"
            np.testing.assert_allclose(fit["matrix"],matrix,atol=1e-10,rtol=0)
            assert fit["hits"]==expected.pop("affine")
            assert fit["outside"]==expected.pop("affineOutside")
            changes.append(np.sign(fit["hits"]-expected["hits"]))
            assert p.inner_text("#coverageResult").count("Affine ·")==2
            assert result[direction]==expected,(name,direction,result[direction],expected)
            improvements.append(np.sign(expected["hits"]-expected["unrotated"]))
        if name in ("Liver","Myocardium"):print(name,result["local"],flush=True)
        rows=p.locator("#candidateSources p")
        for i,(ids,counts,_) in enumerate(sources):
            assert rows.nth(i).get_attribute("data-label")==str(ids[name])
            observed=json.loads(rows.nth(i).get_attribute("data-ratios"))
            np.testing.assert_allclose(observed,shapes[i][ids[name]],rtol=0,atol=1e-9)
            assert rows.nth(i).locator(".shapeBars i").count()==3
            if name in ("Liver","Myocardium"):print(name,i,observed,flush=True)
            assert str(counts[ids[name]])+" cells" in rows.nth(i).inner_text()
        expected={b:[int(f[ids[name],ids[b]]) for ids,_,f in sources] for b in shared if b!=name}
        actual=p.locator("#candidateContacts p").evaluate_all("rows=>Object.fromEntries(rows.map(r=>[r.dataset.neighbor,r.dataset.faces.split(',').map(Number)]))")
        assert actual=={b:v for b,v in expected.items() if any(v)}
        contacts+=len(actual)
        if actual:
            neighbor=p.locator("#candidateContacts button").first.inner_text()
            p.locator("#candidateContacts button").first.click()
            assert p.input_value("#common")==name
            for i,(ids,_,_) in enumerate(sources):
                assert "Amber label "+str(ids[neighbor]) in p.locator("#specimens output").nth(i).inner_text()
            assert p.input_value("#neighbors")!=""
            p.click("#showAll")
            assert p.input_value("#common")==name
    assert p.locator("#coverageResult [data-local-counts]").get_attribute("data-local-counts")==",".join(
        str(local_changes.count(i)) for i in (-1,0,1))
    assert int(p.locator("[data-reversals]").get_attribute("data-reversals"))==sum(min(s)<0<max(s) for s in sensitivity)
    print("radius scores",[[list(col).count(i) for i in (-1,0,1)] for col in zip(*sensitivity)],flush=True)
    print("local effect",[(i,local_changes.count(i)) for i in (-1,0,1)],flush=True)
    print("affine effect",[(i,changes.count(i)) for i in (-1,0,1)],flush=True)
    print("rotation effect",[(i,improvements.count(i)) for i in (-1,0,1)],flush=True)
    assert contacts>0
    p.select_option("#common","Myocardium")
    p.click("#stressPairs")
    p.locator("#stressSummary").filter(has_text="original pairs").wait_for(timeout=90000)
    print(p.inner_text("#stressSummary"))
    sensitive=set()
    orders=[]
    extra=set()
    for name in shared:
        p.select_option("#common",name)
        p.wait_for_function("s=>document.querySelector('#candidateTitle').textContent===s",arg=name+" · anatomical correspondence unknown")
        bounds=[]
        for i,(ids,_,_) in enumerate(sources):
            row=p.locator("#candidateSources p").nth(i)
            report=json.loads(row.get_attribute("data-range"))
            values=ranges[i][ids[name]]
            if values is None:
                assert report["status"]=="UNKNOWN"
            else:
                expected=np.stack([values.min(axis=0),values.max(axis=0)],axis=1)
                np.testing.assert_allclose(report["bounds"],expected,atol=1e-9,rtol=0)
                bounds.append(expected)
        description=p.inner_text("#shapeComparison")
        for axis,title in enumerate(("Middle","Shortest")):
            order="unknown"
            if len(bounds)==2:
                a,b=bounds[0][axis],bounds[1][axis]
                order="A lower" if a[1]+1e-10<b[0] else "B lower" if b[1]+1e-10<a[0] else "overlap or tie"
            assert title+" ratio · "+order in description
            orders.append(order)
        if name in ("Myocardium","Liver"):print(name,bounds,flush=True)
        for row in p.locator("#candidateContacts p").all():
            assert "sampling" in row.inner_text()
            if "sensitive to sampling" in row.inner_text():
                pair=tuple(sorted((name,row.get_attribute("data-neighbor"))))
                (extra if row.get_attribute("data-faces")=="0,0" else sensitive).add(pair)
    print("orders",{o:orders.count(o) for o in set(orders)})
    print("sensitive",sorted(sensitive),"perturbation only",sorted(extra))
    assert len(sensitive)==1 and len(extra)==3
    p.select_option("#mappingMode","numeric")
    assert p.locator("#coverageResult").get_attribute("data-result") is None
    assert p.locator("#candidateEvidence").is_hidden() and p.locator("#candidateContacts p").count()==0
    print("PASS",len(shared),"candidates",contacts//2,"contact pairs")
    browser.close()
