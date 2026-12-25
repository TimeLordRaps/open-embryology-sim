"""Replay matched distance summaries and check browser pixels against Euclidean transforms."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import os
from brain_exchange_test import script,template,subprocess,np,root
from brain_time_test import manifest
from scipy.ndimage import distance_transform_edt,minimum_filter
from playwright.sync_api import sync_playwright
import json,base64

def load(name):
    return json.loads(resolve(name).read_text().split('=',1)[1].strip()[:-1])

baseline=load('src/brain_band_data.js')
data=load('src/brain_exchange_data.js')
assert data['models']==['axis','exchange']
for key in ['pins','companions']:
    assert data[key]==baseline[key]

def hist(source,h,w,c,i,key):
    return source[key][str(h)][str(w)][str(c)][i]

def distance(source,h,w,c,i):
    values=[]
    for key in ['records','reverse']:
        bins=hist(source,h,w,c,i,key)
        values.append(np.average(np.sqrt(np.arange(len(bins))),weights=bins))
    return np.mean(values)*manifest[str(w)]['step']

for h in (1,2,4):
    results=[]
    for w in range(26,39-h):
        for c in (0,1,2,3,5,6,7,8,9):
            assert all(sum(hist(data,h,w,c,i,'records'))==sum(hist(baseline,h,w,c,0,'records')) for i in (0,1))
            if c==0:
                for key in ('records','reverse'):
                    assert hist(data,h,w,c,1,key)==hist(baseline,h,w,c,0,key)
            else:
                results.append([distance(baseline,h,w,c,0),distance(data,h,w,c,0),distance(data,h,w,c,1)])
    scores=np.array(results).reshape(-1,8,3)
    vent=scores[:,3,:]
    print(h,'all labels',scores.mean(axis=(0,1)),'ventricles',vent.mean(axis=0),'improved',sum(vent[:,2]<vent[:,0]),len(vent))

def surfaces(w):
    grid=template(w)  # its shape is the grid read from the file's own header
    raw=subprocess.check_output(['node','-e',script,str(w),'4'],input=grid.tobytes(),cwd=root)
    return np.frombuffer(raw,np.uint8,offset=48).reshape(3,*grid.shape)[1:]

def edge(grid):
    mask=grid==5
    inside=mask.copy()
    for axis in range(3):
        size=[1]*3
        size[axis]=3
        inside &= minimum_filter(mask,size=size,mode='constant')
    return mask & ~inside

past=surfaces(26)
current=surfaces(30)
observed=edge(template(30))
reverse=distance_transform_edt(~observed)
colors=np.array([[0,0,0,0],[114,181,204,255],[255,176,67,255],[255,255,255,255]],np.uint8)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((root/'pages/serial_growth.html').as_uri())
    p.select_option('#atlasAge','30')
    p.click('#atlasLoad')
    p.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
    p.click('#scalePanel summary')
    p.select_option('#scaleHorizon','4')
    p.select_option('#atlasCode','5')
    p.check('#regionalBand')
    p.check('#scaleAxis')
    for i in (0,1):
        p.set_checked('#scaleExchange',bool(i))
        historical=edge(past[i])
        errors=distance_transform_edt(~historical)[observed]
        for key,delta in [('records',errors),('reverse',reverse[historical])]:
            assert np.bincount(np.rint(delta**2).astype(int)).tolist()==hist(data,4,26,5,i,key)
        radius=np.sort(errors)[int(np.ceil(.9*len(errors)))-1]
        surface=edge(current[i])
        close=distance_transform_edt(~surface)<=radius
        peak=int(np.argmax(surface.sum(axis=(1,2))))
        for z in [peak,peak+2]:
            p.locator('#atlasPlane').fill(str(z))
            assert p.is_visible('#bandSlice')
            raw=p.locator('#bandSlice').evaluate("""c=>{
              let s='';for(const v of c.getContext('2d').getImageData(0,0,c.width,c.height).data)s+=String.fromCharCode(v);
              return btoa(s);
            }""")
            labels=np.where(surface[z],3,np.where(close[z],2,(current[i,z]==5).astype(int)))
            assert base64.b64decode(raw)==colors[labels[::-1,::-1]].tobytes()
    p.evaluate('delete exchangeBands.records[4][30][5][1]')
    p.uncheck('#scaleExchange')
    p.check('#scaleExchange')
    assert p.is_visible('#bandSlice') and 'Later to forecast · UNKNOWN' in p.inner_text('#scaleBand')
    p.evaluate('delete exchangeBands.records[4][26][5][1]')
    p.uncheck('#scaleExchange')
    assert p.is_visible('#bandSlice')
    p.check('#scaleExchange')
    assert p.is_hidden('#bandSlice') and p.is_visible('#scaleViews')
    browser.close()
print('PASS independent distance histograms, rendered sections and model isolation')
