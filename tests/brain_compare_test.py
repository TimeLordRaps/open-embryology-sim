from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
"""Live, independently reoriented atlas comparison checks."""
import os
import base64
import json
from scipy.ndimage import map_coordinates, label
from scipy.spatial.distance import cdist

def local_field(warped,a,b,source,target):
    codes=[str(i) for i in range(1,88) if i not in (83,84,85)]
    anchors=np.array([target[i] for i in codes])
    old=np.array([source[i] for i in codes])
    mapped=[]
    for k,n in enumerate(a.shape):
        axis=np.arange(n+1)-.5
        mapped.append(np.interp(np.interp(old[:,k],axis,edges(a,k)),edges(b,k),axis))
    spacing=a.affine[0,0]
    size=np.array([13,17,15])
    steps=(np.array(a.shape)-1)/(size-1)
    nodes=np.indices(size).reshape(3,-1).T*steps
    weights=np.exp(-.5*(cdist(nodes,anchors)*spacing/12)**2)
    offsets=weights@(np.array(mapped).T-anchors)/(1+weights.sum(axis=1,keepdims=True))
    offsets/=np.maximum(1,np.linalg.norm(offsets,axis=1,keepdims=True)*spacing/3)
    grid=offsets.reshape(*size,3)
    for k in range(3):
        np.moveaxis(grid,k,0)[[0,-1]]=0
    slopes=[np.linalg.norm(np.diff(grid,axis=k),axis=-1).max()/steps[k] for k in range(3)]
    bound=np.linalg.norm(slopes)
    grid*=min(1,.45/bound)
    out=np.empty_like(warped)
    for i in range(0,len(out),10):
        coords=np.indices(out[i:i+10].shape,dtype=float)
        coords[0]+=i
        query=coords/steps[:,None,None,None]
        shift=np.stack([map_coordinates(grid[...,k],query,order=1,mode="nearest") for k in range(3)])
        out[i:i+10]=map_coordinates(warped,coords+shift,order=0,mode="nearest")
    return out,min(bound,.45)

from pathlib import Path
import gzip
from urllib.request import urlopen
import nibabel as nib
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":1050,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(Path("pages/serial_growth.html").resolve().as_uri())
    require_panel("brain_atlas.js","Fetal brain atlas panel")  # the panel stays off without its CHN files
    sources={}
    def load(week):
        page.select_option("#atlasAge",str(week))
        assert not page.is_visible("#compareBrain")
        if week not in sources:
            sources[week]=urlopen(page.locator("#atlasSource").get_attribute("href"),timeout=20).read()
        raw=sources[week]
        page.set_input_files("#atlasFile",dict(name="atlas.nii.gz",mimeType="application/gzip",buffer=raw))
        page.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
        return nib.as_closest_canonical(nib.Nifti1Image.from_bytes(gzip.decompress(raw)))

    def edges(image,axis):
        mask=np.asarray(image.dataobj)>0
        counts=mask.sum(axis=tuple(i for i in range(3) if i!=axis))
        return np.r_[0,.99*counts.cumsum()/counts.sum()]+.01*np.linspace(0,1,len(counts)+1)

    a=load(30)
    def lineage(ids,count,transported):
        target,total=label(transported>0)
        pairs=np.unique(transported.astype(np.int64)*(total+1)+target)[1:]
        outgoing=np.bincount(pairs//(total+1),minlength=count+1)
        incoming=np.bincount(pairs%(total+1),minlength=total+1)
        sizes=np.bincount(ids.ravel())
        return np.array([count,total,sum(outgoing[1:]==0),sizes[1:][outgoing[1:]==0].sum(),
                         sum(outgoing>1),sum(incoming>1)])
    import re
    scores=[]
    regional=derived_json('brain_centres.js')
    held=30
    for week in (34,38,30,38,34,30):
        page.click("#holdAtlas")
        b=load(week)
        np.testing.assert_allclose(a.affine,b.affine,atol=1e-5)
        scale=abs(np.linalg.det(a.affine[:3,:3]))/1000
        indices=[]
        for axis in range(3):
            source,target=edges(a,axis),edges(b,axis)
            coords=np.interp((target[1:]+target[:-1])/2,source,np.arange(len(source)))
            indices.append(np.floor(coords).astype(int))
        warped=np.asarray(a.dataobj)[np.ix_(*indices)]
        fitted,bound=local_field(warped,a,b,regional[str(held)]["centres"],regional[str(week)]["centres"])
        source=np.asarray(a.dataobj)
        ids=np.zeros_like(source,dtype=np.int32)
        offsets=[0]
        for k in range(1,10):
            parts,num=label(source==k)
            ids[parts>0]=parts[parts>0]+offsets[-1]
            offsets.append(offsets[-1]+num)
        transported=ids[np.ix_(*indices)]
        final,_=local_field(transported,a,b,regional[str(held)]["centres"],regional[str(week)]["centres"])
        expected_events=np.zeros((10,2,6),dtype=int)
        for k in range(1,10):
            def isolate(arr):
                return np.where((arr>offsets[k-1])&(arr<=offsets[k]),arr-offsets[k-1],0)
            origin=isolate(ids)
            for j,trial in enumerate((transported,final)):
                expected_events[k,j]=lineage(origin,offsets[k]-offsets[k-1],isolate(trial))
        expected_events[0]=expected_events[1:].sum(axis=0)
        print("Connectivity",held,week,expected_events[0].tolist(),flush=True)
        held=week
        for code in range(10):
            page.select_option("#atlasCode",str(code))
            for j,key in enumerate(["#islandWarp","#islandLocal"]):
                observed=list(map(int,re.findall(r"\d+",page.inner_text(key))))
                np.testing.assert_array_equal(observed,expected_events[code,j])
            assert page.is_checked("#protectGroups")
            for j,selector in enumerate(["#warpMasks","#fieldMasks"]):
                assert page.is_disabled(selector)==bool(expected_events[code,j,2:].any())
            page.uncheck("#protectGroups")
            page.click("#largestDelta")
            x,y=[np.asarray(t.dataobj)==code if code else np.asarray(t.dataobj)>0 for t in (a,b)]
            shared=int((x&y).sum())
            n,m=int(x.sum()),int(y.sum())
            dice=2*shared/(n+m)
            centres=[nib.affines.apply_affine(a.affine,np.argwhere(t).mean(axis=0)) for t in (x,y)]
            distance=np.linalg.norm(centres[0]-centres[1])
            delta=page.inner_text("#brainDelta")
            assert f"{(m-n)*scale:+.3f} cubic" in delta and f"{distance:.2f} millimetres" in delta and f"{dice:.4f}" in delta
            z=int((x^y).sum(axis=(0,1)).argmax())
            assert int(page.input_value("#atlasPlane"))==z
            expected=(x[:,:,z].astype(int)+2*y[:,:,z]).T[::-1,::-1]
            def check_pixels(expected):
                red=page.evaluate("""()=>{
                  const c=document.querySelector('#brainDifference'),pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                  return btoa(String.fromCharCode(...pixels.filter((v,i)=>i%4===0)));
                }""")
                np.testing.assert_array_equal(np.frombuffer(base64.b64decode(red),dtype=np.uint8).reshape(expected.shape),
                                              np.array([0,255,69,251])[expected])
            check_pixels(expected)
            offset=np.rint(np.linalg.solve(a.affine[:3,:3],centres[1]-centres[0])).astype(int)
            aligned=np.roll(x,offset,axis=(0,1,2))
            for axis,amount in enumerate(offset):
                if amount:
                    border=slice(None,amount) if amount>0 else slice(amount,None)
                    assert not np.moveaxis(aligned,axis,0)[border].any()
            adjusted=2*int((aligned&y).sum())/(n+m)
            report=page.inner_text("#alignmentReport")
            assert f"Centred {adjusted:.4f}" in report and f"ceiling {2*min(n,m)/(n+m):.4f}" in report
            if code==6:
                print(week,report)
            page.check("#centreMasks")
            page.click("#largestDelta")
            z=int((aligned^y).sum(axis=(0,1)).argmax())
            assert int(page.input_value("#atlasPlane"))==z
            check_pixels((aligned[:,:,z].astype(int)+2*y[:,:,z]).T[::-1,::-1])
            assert f"{(m-n)*scale:+.3f} cubic" in page.inner_text("#brainDelta")
            page.check("#warpMasks")
            assert not page.is_checked("#centreMasks")
            page.click("#largestDelta")
            w=warped==code if code else warped!=0
            count=int(w.sum())
            score=2*int((w&y).sum())/(count+m)

            if code==6:
                print("Warped",score)
            assert f"{score:.4f}" in page.inner_text("#warpReport")
            assert f"{(count-n)*scale:.3f} cubic" in page.inner_text("#warpReport")
            assert f"{(m-count)*scale:+.3f} cubic" in page.inner_text("#brainDelta")
            z=int((w^y).sum(axis=(0,1)).argmax())
            assert int(page.input_value("#atlasPlane"))==z
            check_pixels((w[:,:,z].astype(int)+2*y[:,:,z]).T[::-1,::-1])
            page.check("#fieldMasks")
            assert not page.is_checked("#warpMasks")
            page.click("#largestDelta")
            f=fitted==code if code else fitted!=0
            fit_score=2*int((f&y).sum())/(int(f.sum())+m)
            scores.append((code,dice,adjusted,score,fit_score))
            report=page.inner_text("#fieldReport")
            assert f"{fit_score:.4f}" in report and f"{np.ceil(bound*1000)/1000:.3f}" in report,report
            assert f"{(int(f.sum())-count)*scale:.3f} cubic" in report
            z=int((f^y).sum(axis=(0,1)).argmax())
            assert int(page.input_value("#atlasPlane"))==z
            check_pixels((f[:,:,z].astype(int)+2*y[:,:,z]).T[::-1,::-1])
            page.check("#protectGroups")
            if expected_events[code,1,2:].any():
                assert not page.is_checked("#fieldMasks")
            else:
                page.uncheck("#fieldMasks")
            assert page.inner_text("#brainDelta")==delta
        a=b
    page.click("#releaseAtlas")
    assert not page.is_visible("#compareBrain") and not page.inner_text("#brainDelta")
    assert not errors,errors
    browser.close()
values=np.array([row[1:] for row in scores if row[0] not in (0,4)])
print("Excluding aggregate and disputed code",values.mean(axis=0),"worse than original",sum(values[:,2]<values[:,0]))
print("local worse than warp",sum(values[:,3]<values[:,2]))
print("PASS 60 directional cross-age comparisons, canonical grids, largest differences, section classes and release")


