import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from brain_band import template,script,root,subprocess,np
from scipy.ndimage import binary_erosion,distance_transform_edt
from playwright.sync_api import sync_playwright
import base64,sys
a,b=template(30),template(34)
# The grid size comes from the files' own headers (template); it is not written in the repository.
# The rotating view's frame follows src/brain_miss.js missFrame: columns enough for half a diagonal
# plus half a cell either side of the middle column, one row per section. The exact checks below
# put a cell at the middle of the plane, so both plane sides are odd.
D,H,W=a.shape
assert (W-1)%2==0 and (H-1)%2==0
cx,cy=(W-1)//2,(H-1)//2
mid=int(np.ceil(np.hypot(cx,cy)+np.sqrt(.5)))
fw=2*mid+1
raw=subprocess.check_output(["node","-e",script,"30","4"],cwd=root,input=a.tobytes())
models=np.frombuffer(raw,np.uint8,offset=8).reshape(2,*a.shape)
def edge(v):
    mask=v==6
    return mask & ~binary_erosion(mask)
def misses(x,y,d):
    return x & (distance_transform_edt(~y)>np.sqrt(d))
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":960,"height":960})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((root/"pages/serial_growth.html").as_uri())
    p.select_option("#atlasCode","6")
    for week in [34,30]:
        p.select_option("#atlasAge",str(week))
        p.click("#atlasLoad")
        p.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
        if week==34:p.click("#holdAtlas")
    p.evaluate("""()=>{
        const original=boundaryMisses;
        window.allMisses=[];
        boundaryMisses=(...args)=>{
            const result=original(...args),hits=[];
            result.mask.forEach((v,i)=>{if(v===3)hits.push(i)});
            window.allMisses.push(hits);
            return result;
        };
    }""")
    for model,(left,right) in enumerate([(17,13),(20,10)]):
        if model:p.check("#missLocal")
        assert p.is_hidden("#missViews")
        p.click("#missRun")
        assert p.is_visible("#missViews"),p.inner_text("#missStatus")
        x,y=edge(b),edge(models[model])
        amber,pink=misses(x,y,left),misses(y,x,right)
        recorded=p.evaluate("window.allMisses.splice(0)")
        assert len(recorded)==2
        for actual,expected in zip(recorded,[amber,pink]):
            np.testing.assert_array_equal(actual,np.flatnonzero(expected))
        peak=int(np.argmax((amber.astype(int)+pink).sum(axis=(1,2))))
        assert int(p.input_value("#missSlice"))==peak
        for degrees in [180,90,-90,37,-62,0]:
            p.locator("#missYaw").fill(str(degrees))
            for key,volume,miss,color in [("laterSurface",b,amber,[255,177,46]),("predictedSurface",models[model],pink,[255,102,161])]:
                zs,ys,xs=np.where(volume==6)
                if degrees in (37,-62):
                    # Independent ray-box intersection using each cell's entry face.
                    angle=np.deg2rad(degrees)
                    cs,sn=np.cos(angle),np.sin(angle)
                    expected=[]
                    for u in range(-mid,mid+1):
                        tx=(xs-cx+u*cs)/sn
                        ty=(ys-cy-u*sn)/cs
                        entry=np.minimum(tx+.5/abs(sn),ty+.5/abs(cs))
                        exit_depth=np.maximum(tx-.5/abs(sn),ty-.5/abs(cs))
                        hit=entry>exit_depth
                        nearest=np.full(D,-np.inf)
                        np.maximum.at(nearest,zs[hit],entry[hit])
                        shown=hit & (entry==nearest[zs]) & miss[zs,ys,xs]
                        expected.extend((D-1-zs[shown])*fw+mid+u)
                    expected=sorted(expected)
                else:
                    u,depth={0:(cx-xs,ys),90:(ys-cy,xs),-90:(cy-ys,-xs),180:(xs-cx,-ys)}[degrees]
                    ids=(D-1-zs)*fw+mid+u
                    nearest=np.full(fw*D,-999)
                    np.maximum.at(nearest,ids,depth)
                    expected=np.sort(ids[(depth==nearest[ids]) & miss[zs,ys,xs]])
                canvas=p.locator("#"+key)
                actual=canvas.evaluate("""(c,[color,fw])=>{
                    const [x,y]=c.dataset.origin.split(",").map(Number),data=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
                    const hits=[];
                    for(let i=0;i<data.length/4;i++)if(color.every((v,k)=>data[4*i+k]===v))
                      hits.push((y+Math.floor(i/c.width))*fw+x+i%c.width);
                    return hits;
                }""",[color,fw])
                np.testing.assert_array_equal(actual,expected)
                if actual:
                    canvas.evaluate("""(c,[k,fw])=>{
                        const [x,y]=c.dataset.origin.split(",").map(Number),r=c.getBoundingClientRect();
                        c.dispatchEvent(new MouseEvent("click",{clientX:r.left+(k%fw-x+.5)*r.width/c.width,
                           clientY:r.top+(Math.floor(k/fw)-y+.5)*r.height/c.height}));
                    }""",[actual[0],fw])
                    assert int(p.input_value("#missSlice"))==D-1-actual[0]//fw
        for z in [peak,0,(D-1)//2,D-1]:
            p.locator("#missSlice").fill(str(z))
            for key,color,expected in [("missObserved",[255,177,46],amber),("missForecast",[255,102,161],pink)]:
                pixels=p.locator("#"+key).evaluate("""(c,rgb)=>{
                    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data,hit=[];
                    for(let i=0;i<data.length;i+=4)if(rgb.every((v,k)=>data[i+k]===v))hit.push(i/4);
                    return hit;
                }""",color)
                np.testing.assert_array_equal(pixels,np.flatnonzero(expected[z,::-1,::-1]))
        p.click("#missPeak")
        assert int(p.input_value("#missSlice"))==peak
        if model and "--preview" in sys.argv:
            print(base64.b64encode(p.locator("#missViews").screenshot(type="jpeg",quality=65)).decode())
    p.select_option("#atlasCode","4")
    assert p.is_hidden("#missViews")
    p.click("#missRun")
    assert "UNKNOWN" in p.inner_text("#missStatus") and p.is_hidden("#missViews")
    assert not errors,errors
    browser.close()
