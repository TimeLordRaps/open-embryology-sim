import os
from pathlib import Path
import hashlib
import json
import subprocess
from playwright.sync_api import sync_playwright

def compare(actual,expected,path="root"):
    if isinstance(expected,dict):
        assert actual.keys()==expected.keys(),path
        for k,v in expected.items():
            compare(actual[k],v,path+"."+k)
    elif isinstance(expected,list):
        assert len(actual)==len(expected),path
        for i,v in enumerate(expected):
            compare(actual[i],v,f"{path}[{i}]")
    elif isinstance(expected,float) and path.endswith((".width",".change",".worst",".sum")):
        differences.append(abs(actual-expected))
        assert differences[-1]<1e-9,(path,actual,expected)
    else:
        assert actual==expected,(path,actual,expected)

differences=[]
root=Path(__file__).resolve().parent.parent
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"pages/allocation.html").as_uri())
    page.click("#run")
    page.click("#cancel")
    assert "Cancelled" in page.inner_text("#progress")
    assert "Saved snapshot" in page.inner_text("#applied")
    page.fill("#labLag","0")
    page.fill("#scanLag","0")
    page.click("#run")
    page.wait_for_function("document.getElementById('run').disabled===false",timeout=240000)
    assert "Recalculated" in page.inner_text("#applied"),(errors,page.inner_text("#progress"))
    assert page.inner_text("#status").startswith("8 of 8")
    with page.expect_download() as dl:
        page.click("#save")
    data=json.loads(dl.value.path().read_text())
    assert data["selectedBoth"]==8
    assert "reference_data.js" in data["sources"]
    # Digests are of the source text with CRLF normalized to LF (see src/build_allocation_worker.js).
    for name,digest in data["sources"].items():
        assert hashlib.sha256((root/"src"/name).read_bytes().replace(b"\r\n",b"\n")).hexdigest()==digest,name
    expected=json.loads(subprocess.check_output(["node","src/allocation_steps.js","0","0","6","2","0","16"],cwd=root))
    for key,value in expected.items():
        compare(data[key],value,key)
    page.click("#reset")
    assert page.input_value("#labLag")=="4" and page.input_value("#scanLag")=="2"
    assert page.inner_text("#status").startswith("6 of 8")
    page.click("#run")
    page.wait_for_function("document.getElementById('run').disabled===false",timeout=240000)
    assert "Recalculated" in page.inner_text("#applied"),page.inner_text("#progress")
    for key in ["baseline","results"]:
        compare(page.evaluate("current."+key),page.evaluate("allocationSnapshot."+key),key)
    print("Maximum numeric difference",max(differences))
    assert not errors,errors
    print("Cancel, live zero-delay search, export, source hashes, numerical replay and reset passed")
    browser.close()
