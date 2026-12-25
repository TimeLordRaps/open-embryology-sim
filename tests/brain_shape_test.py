"""Verify selected tissue distances by exhaustive point pairs, then all viewer rows."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import os
from brain_time_test import root,manifest,template
import json,numpy as np
from scipy.spatial.distance import cdist
from scipy.ndimage import center_of_mass
from playwright.sync_api import sync_playwright

def load(name):
    return json.loads(resolve(name).read_text().split('=',1)[1].strip()[:-1])

def geometry(mask):
    p=np.pad(mask,1)
    interior=p.copy()
    for axis in range(3):
        for sign in (-1,1):
            interior &= np.roll(p,sign,axis)
    return np.array(center_of_mass(mask)),np.argwhere(p & ~interior)-1

def gap(x,y):
    best=np.full(len(y),np.inf)
    total=0.
    for i in range(0,len(x),128):
        distances=cdist(x[i:i+128],y)
        best=np.minimum(best,distances.min(axis=0))
        total+=distances.min(axis=1).sum()
    return (total/len(x)+best.mean())/2

data=load("src/brain_shape_data.js")
base=load("src/brain_stationary.js")["records"]
assert data["pins"]==[manifest[str(w)]["pin"] for w in range(26,39)]
from scipy.spatial.transform import Rotation
local=load("src/brain_sectors_data.js")
rot=load("src/brain_rotation_data.js")
extra=load("src/brain_centres.js")
def landmarks(w):
    ref=extra.get(str(w),manifest[str(w)])
    assert ref["companion"]==rot["companions"][w-26] and ref["pin"]==rot["pins"][w-26]
    x=np.array([ref["centres"][str(i)] for i in [*range(1,83),86,87]])
    return x-x.mean(0)
for horizon,windows in rot["records"].items():
    worse=0
    for week,fit in windows.items():
        w=int(week)
        r,_=Rotation.align_vectors(landmarks(w+int(horizon)),landmarks(w))
        np.testing.assert_allclose(r.as_matrix().T[::-1,::-1],fit["rotation"],atol=1e-10,rtol=0)
        np.testing.assert_allclose(np.degrees(r.magnitude()),fit["angle"],atol=1e-9,rtol=0)
        worse+=sum(d>data["records"][horizon][week][c]["matched"] for c,d in fit["distances"].items())
    print(horizon,"larger gaps",worse,"of",8*len(windows))
maps={w:template(w) for w in [28,32,33,34,35,36,38]}
for w,h,c in [(34,1,6),(34,2,5),(34,4,6),(33,2,8),(28,4,8)]:
    a,b=maps[w]==c,maps[w+h]==c
    ca,x=geometry(a)
    cb,y=geometry(b)
    scale=(b.sum()/a.sum())**(1/3)
    step=manifest[str(w)]["step"]
    fit=rot["records"][str(h)][str(w)]
    moved=(x-ca)@fit["rotation"]*scale+cb
    np.testing.assert_allclose(step*gap(moved,y),fit["distances"][str(c)],atol=1e-10,rtol=0)
    direct=np.concatenate([cdist(block,moved).min(axis=1) for block in np.array_split(y, max(1,len(y)//80))])*step
    for i,(count,value) in enumerate(local["records"][str(h)][str(w)]["sectors"][str(c)]):
        mask=np.all((y>=cb)==[bool(i&4),bool(i&2),bool(i&1)],axis=1)
        assert mask.sum()==count
        if count:
            np.testing.assert_allclose(value,direct[mask].mean(),atol=1e-10,rtol=0)
        else:
            assert value is None
    row=data["records"][str(h)][str(w)][str(c)]
    np.testing.assert_allclose([row[k] for k in ["shift","factor","centred","matched"]],
        [step*np.linalg.norm(ca-cb),scale,step*gap(x-ca+cb,y),step*gap((x-ca)*scale+cb,y)],atol=1e-10,rtol=0)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((root/"pages/serial_growth.html").as_uri())
    p.click("#rankPanel summary")
    p.click("details:has(> #shapeSummary) > summary")
    codes=[1,2,3,5,6,7,8,9]
    for h in [1,2,4]:
        p.select_option("#rankGap",str(h))
        for selected in [0,*codes]:
            p.select_option("#rankCode",str(selected))
            rows=p.locator("#shapeRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            grid=p.locator("#sectorRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            assert len(grid)==len(rows)==13-h
            if not selected: print("Around week 34",grid[7:10])
            for w,row in enumerate(rows,26):
                parts=local["records"][str(h)][str(w)]["sectors"]
                assert grid[w-26][0]==row[0] and len(grid[w-26])==9
                for i,cell in enumerate(grid[w-26][1:]):
                    means=[parts[str(c)][i][1] for c in ([selected] if selected else codes)]
                    if None in means: assert cell=="UNKNOWN"
                    else: assert abs(float(cell)-np.mean(means))<=.000501
                values=[]
                for c in ([selected] if selected else codes):
                    v=data["records"][str(h)][str(w)][str(c)]
                    hist=base[str(h)][str(w)][str(c)]
                    original=manifest[str(w)]["step"]*np.mean([np.average(np.sqrt(np.arange(len(a))),weights=a) for a in hist])
                    fit=rot["records"][str(h)][str(w)]
                    values.append([v["shift"],original,v["centred"],v["matched"],fit["angle"],fit["distances"][str(c)]])
                assert row[0]==f"{w} → {w+h}"
                np.testing.assert_allclose(np.array(row[1:],float),np.mean(values,axis=0),atol=.000501,rtol=0)
            if not selected: print(h,rows[8],p.inner_text("#shapeSummary"))
    p.evaluate("sectorAtlas.records[4][26].rotation[0][0]+=1")
    p.select_option("#rankCode","2")
    assert p.locator("#sectorRows tr").first.locator("td").all_text_contents()[1:]==["UNKNOWN"]*8
    assert float(p.locator("#shapeRows tr").first.locator("td").last.inner_text())>0
    p.evaluate("rotationAtlas.companions[0]='bad'")
    p.select_option("#rankCode","1")
    cells=p.locator("#shapeRows tr").first.locator("td").all_text_contents()
    assert cells[-2:]==["UNKNOWN"]*2 and float(cells[-3])>0
    p.evaluate("shapeAtlas.pins[0]='mismatch'")
    p.select_option("#rankCode","0")
    assert not p.locator("#shapeRows tr").count() and "UNKNOWN" in p.inner_text("#shapeSummary")
    assert not p.locator("#sectorRows tr").count()
    browser.close()
print("PASS five independent geometry comparisons and 288 displayed rows")
