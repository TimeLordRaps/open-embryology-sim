import os
from pathlib import Path
import json
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    errors=[]
    def open_case():
        page=browser.new_page(viewport={"width":390,"height":844})
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
        page.select_option("#person","1")
        page.select_option("#visit","3")
        page.select_option("#spacing","4")
        for key,value in [("headAbdomen","0.8"),("headFemur","0.6"),("residual","0.5"),("startSpread","3"),("rho","0.5")]:
            page.fill("#"+key,value)
        return page
    page=open_case()
    assert "4.39" in page.inner_text("#updateResults")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as dl:
        page.click("#saveUpdate")
    report=json.loads(dl.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(jointUpdate(r.inputs))===JSON.stringify(r)",report)
    # Reconstruct the six-dimensional transition and simultaneous three-reading update.
    eye=np.eye(3)
    zero=np.zeros((3,3))
    rates=np.array([[1,.8,.6],[.8,1,.72],[.6,.72,1]])
    mean=np.array([149.,125,26,0,0,0])
    cov=np.block([[9*eye,zero],[zero,rates]])
    week=18
    for target,lengths,readings in [(report["trace"][0]["posterior"],[6],[217,196,43]),
                                    (report["trace"][1]["posterior"],[4,4],[295,284,61]),
                                    (report["future"][0]["state"],[4],None),
                                    (report["future"][1]["state"],[4],None)]:
        for length in lengths:
            ref=np.array(page.evaluate("w=>measurements.map(m=>velocityAt(m,w))",week+length/2))
            d=np.diag(length*ref[:,1])
            transform=np.block([[eye,.5*d],[zero,.5*eye]])
            loading=np.vstack([d,eye])
            mean=transform@mean+np.r_[length*ref[:,0],np.zeros(3)]
            cov=transform@cov@transform.T+.75*loading@rates@loading.T
            week+=length
        if week==32:
            prior_mean,prior_cov=mean.copy(),cov.copy()
        if readings:
            gain=cov[:,:3]@np.linalg.inv(cov[:3,:3]+9*eye)
            mean+=gain@(readings-mean[:3])
            cov-=gain@cov[:3,:]
        assert week==target["week"]
        np.testing.assert_allclose(mean,target["mean"],rtol=0,atol=1e-10)
        np.testing.assert_allclose(cov,target["cov"],rtol=0,atol=1e-10)
    # Independently condition on every subset of readings at the final scan.
    for mask in range(8):
        indices=[i for i in range(3) if mask & (1<<i)]
        for i in range(3):
            page.set_checked(f"#reading-2-{i}",i in indices)
        with page.expect_download() as download:
            page.click("#saveUpdate")
        sample=json.loads(download.value.path().read_text())
        expected=[v if i in indices else None for i,v in enumerate([295,284,61])]
        assert sample["inputs"]["scans"][-1]["sizes"]==expected
        assert page.evaluate("r=>JSON.stringify(jointUpdate(r.inputs))===JSON.stringify(r)",sample)
        mu,variance=prior_mean.copy(),prior_cov.copy()
        if indices:
            gain=variance[:,indices]@np.linalg.inv(variance[np.ix_(indices,indices)]+9*np.eye(len(indices)))
            mu+=gain@(np.array([295,284,61])[indices]-mu[indices])
            variance-=gain@variance[indices,:]
        np.testing.assert_allclose(mu,sample["state"]["mean"],rtol=0,atol=1e-10)
        np.testing.assert_allclose(variance,sample["state"]["cov"],rtol=0,atol=1e-10)
        assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    def timed_export(week):
        page.select_option("#reviewWeek",str(week))
        assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
        with page.expect_download() as dl:
            page.click("#saveUpdate")
        timed=json.loads(dl.value.path().read_text())
        assert page.evaluate("r=>JSON.stringify(jointUpdate(r.inputs))===JSON.stringify(r)",timed)
        return timed
    page.select_option("#arrival-1-0","33")
    waiting=timed_export(32)
    assert "1 pending" in page.inner_text("#reportStatus")
    assert waiting["inputs"]["scans"][1]["sizes"]==[None,196,43]
    arrived=timed_export(33)
    assert "0 pending" in page.inner_text("#reportStatus")
    assert arrived["inputs"]["scans"][1]["sizes"]==[217,196,43]
    assert waiting["trace"][1]==arrived["trace"][1]
    assert waiting["future"]!=arrived["future"]==report["future"]
    assert waiting==timed_export(32)
    page.select_option("#arrival-1-0","24")
    page.select_option("#arrival-2-0","33")
    waiting,arrived=timed_export(32),timed_export(33)
    assert waiting["trace"][1]["forecast"][0]["error"] is None
    assert arrived["trace"][1]["forecast"]==report["trace"][1]["forecast"]
    assert waiting["trace"][1]["posterior"]==arrived["trace"][1]["posterior"]
    assert "How the week 36 projection changed" in page.inner_text("#updateResults")
    assert arrived["revisions"][0]==waiting["revisions"][0]
    assert [row["week"] for row in arrived["revisions"]]==[32,33]
    assert arrived["revisions"][1]["projections"][0]["sizes"]==arrived["future"][0]["updated"]
    print("Week 36 means",*[r["future"][0]["updated"][0]["mean"] for r in [waiting,arrived]])
    assert timed_export(40)["future"]==[]
    page.select_option("#reviewWeek","32")
    page.select_option("#arrival-2-0","32")
    page.close()
    page=open_case()
    page.uncheck("#reading-1-0")
    assert "Missing" in page.inner_text("#updateResults")
    page.check("#useQueue")
    assert not page.is_visible("#reading-1-0")
    page.click("#queueResults summary")
    assert page.locator("#queueResults details tbody tr").count()==17
    queued=timed_export(32)
    assert queued["reporting"]["arrivals"]==[[18]*3,[26]*3,[33]*3]
    assert queued["inputs"]["scans"][-1]["sizes"]==[None]*3
    assert queued["reporting"]["minimum"]==6 and "3 pending" in page.inner_text("#reportStatus")
    assert timed_export(33)["future"]==report["future"]
    page.select_option("#queue-capacity","6")
    assert timed_export(32)["future"]==report["future"]
    assert page.is_disabled("#queue-duration")
    page.select_option("#queue-extra","5")
    assert page.is_enabled("#queue-duration")
    comparison=timed_export(32)
    surge=comparison["reporting"]["surge"]
    assert surge["worstStarts"]==[30,31,32] and surge["allStartsMinimum"]==11
    assert len(surge["rows"])==9 and comparison["future"]==report["future"]
    tables=page.locator("#surgeTiming table")
    assert tables.nth(0).locator("tbody tr").count()==10
    assert tables.nth(0).locator("tbody tr").last.locator("td").all_text_contents()==["32","3","11"]
    assert tables.nth(1).locator("tbody tr").last.locator("td").nth(1).inner_text()=="318.99"
    page.select_option("#queue-duration","1")
    assert tables.nth(0).locator("tbody tr").nth(7).locator("td").nth(1).inner_text()=="0"
    page.select_option("#reviewWeek","40")
    assert tables.count()==1
    page.select_option("#reviewWeek","32")
    page.select_option("#queue-extra","0")
    assert not page.locator("#surgeTiming").count()
    page.select_option("#queue-capacity","0")
    assert timed_export(40)["reporting"]["pending"]==6
    page.select_option("#queue-other","50")
    assert timed_export(40)["reporting"]["minimum"]==28
    assert timed_export(32)["reporting"]["minimum"] is None
    assert "unreachable" in page.inner_text("#queueResults")
    page.select_option("#queue-other","3")
    page.select_option("#queue-capacity","4")
    assert timed_export(32)==queued
    page.uncheck("#useQueue")
    assert not page.is_checked("#reading-1-0") and not page.locator("#queueResults").count()
    before=page.inner_text("#updateResults")
    page.fill("#updateNoise","8")
    assert not page.is_checked("#reading-1-0")
    assert before!=page.inner_text("#updateResults")
    page.select_option("#visit","2")
    assert page.is_checked("#reading-1-0")
    assert "4.39" not in page.inner_text("#updateResults")
    page.select_option("#visit","0")
    assert page.is_disabled("#saveUpdate") and not page.locator("#updateResults table").count()
    page.close()
    page=open_case()
    page.check("#useQueue")
    page.check("#usePartner")
    page.select_option("#queue-extra","5")
    page.click("#partnerResults summary")
    paired=timed_export(32)
    assert paired["reporting"]["isolated"]["pending"]==3 and paired["reporting"]["pending"]==0
    assert paired["reporting"]["isolated"]["projections"][0]["sizes"]==queued["future"][0]["updated"]
    assert paired["future"]==report["future"]
    assert "alone 11, with help 11" in page.inner_text("#partnerResults")
    assert page.locator("#partnerResults details tbody tr").count()==17
    page.select_option("#outageWeeks","2")
    page.click("#outageResults summary")
    assert page.locator("#outageResults details tbody tr").count()==9
    disrupted=timed_export(32)
    tested=disrupted["reporting"]["interruptions"]
    assert disrupted["future"]==paired["future"] and len(tested["rows"])==90
    assert tested["rows"][tested["witness"]]["arrivals"][2]==[33]*3
    assert page.locator("#outageResults table").first.locator("tbody tr").first.locator("td").all_text_contents()==["Head","319.98","318.99"]
    page.select_option("#recoverySlots","4")
    recovered=timed_export(32)
    policies=recovered["reporting"]["interruptions"]["recovery"]
    assert [p["onTime"] for p in policies.values()]==[40,49,45,57]
    assert recovered["future"]==disrupted["future"]
    assert page.locator("#recoveryResults table").first.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","57","3","4"]
    assert page.locator("#recoveryResults table").last.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","0","4"]
    page.check("#priceRecovery")
    page.click("#priceResults summary")
    priced=timed_export(32)
    plans=priced["reporting"]["interruptions"]["priced"]
    assert [v["onTime"] for v in plans.values()]==[49,45,52]
    from statistics import NormalDist
    study=priced["reporting"]["interruptions"]
    assert page.locator("#rangeCompare details").count()==2
    assert page.locator("#rangeCompare table").first.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","34.65","17","0"]
    refs={w:np.array(page.evaluate("w=>measurements.map(m=>velocityAt(m,w))",w)) for w in [21,26,30,34,38]}
    def expected_widths(dates):
        cov=np.block([[9*eye,zero],[zero,rates]])
        spans=[]
        for end,length in [(24,6),(28,4),(32,4),(36,4),(40,4)]:
            d=np.diag(length*refs[end-length/2][:,1])
            transform=np.block([[eye,.5*d],[zero,.5*eye]])
            loading=np.vstack([d,eye])
            cov=transform@cov@transform.T+.75*loading@rates@loading.T
            if end in (24,32):
                indices=[i for i,v in enumerate(dates[1 if end==24 else 2]) if v is not None and v<=32]
                if indices:
                    gain=cov[:,indices]@np.linalg.inv(cov[np.ix_(indices,indices)]+9*np.eye(len(indices)))
                    cov-=gain@cov[indices,:]
            if end>32:
                spans.append(2*NormalDist().inv_cdf(.9)*np.sqrt(np.diag(cov)[:3]))
        return spans
    for row in study["rows"]:
        for item in [row,*row["recovery"].values(),*row["priced"].values()]:
            np.testing.assert_allclose(item["widths"],expected_widths(item["arrivals"]),atol=1e-9,rtol=0)
    print("Independent covariance calculation matched 630 scenarios at weeks 36 and 40")
    assert "80.00%" in page.inner_text("#coverageResults")
    page.select_option("#testNoise","6")
    tested_noise=timed_export(32)
    assert tested_noise["future"]==priced["future"]
    changed=tested_noise["reporting"]["interruptions"]
    assert page.locator("#coverageResults table").first.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","66.47%","75.62%","5"]
    # Joint unconditional covariance of latent sizes at weeks 24, 32, 36 and 40.
    # Solve once per visible subset using all observations at once.
    joint=np.block([[9*eye,zero],[zero,rates]])
    for end,length in [(24,6),(28,4),(32,4),(36,4),(40,4)]:
        d=np.diag(length*refs[end-length/2][:,1])
        transform=np.block([[eye,.5*d],[zero,.5*eye]])
        loading=np.vstack([d,eye])
        cross=transform@joint[-6:,:]
        joint=np.block([[joint,cross.T],[cross,cross[:,-6:]@transform.T+.75*loading@rates@loading.T]])
    pick=[6*j+i for j in (1,3,4,5) for i in range(3)]
    latent=joint[np.ix_(pick,pick)]
    rng=np.random.default_rng(174)
    paths=rng.multivariate_normal(np.zeros(12),latent,size=60000)
    observations=paths[:,:6]+rng.normal(0,6,(len(paths),6))
    masks={}
    for row in changed["rows"]:
        for item in [row,*row["recovery"].values(),*row["priced"].values()]:
            visible=tuple(i for i,w in enumerate(sum(item["arrivals"][1:],[])) if w is not None and w<=32)
            if visible not in masks:
                idx=list(visible)
                gain=latent[6:,idx]@np.linalg.inv(latent[np.ix_(idx,idx)]+9*np.eye(len(idx)))
                nominal=latent[6:,6:]-gain@latent[idx,6:]
                error=nominal+27*gain@gain.T
                half=NormalDist().inv_cdf(.9)*np.sqrt(np.diag(nominal))
                probability=np.array([2*NormalDist().cdf(z)-1 for z in half/np.sqrt(np.diag(error))])
                empirical=(np.abs(paths[:,6:]-observations[:,idx]@gain.T)<=half).mean(axis=0)
                np.testing.assert_allclose(empirical,probability,rtol=0,atol=.01)
                masks[visible]=probability.reshape(2,3)
            np.testing.assert_allclose(item["coverage"],masks[visible],rtol=0,atol=1e-9)
    print("Coverage matched independent batch conditioning and 60000 synthetic paths across",len(masks),"visibility patterns")
    page.select_option("#testNoise","0")
    page.select_option("#testBias-0","5")
    offset_report=timed_export(32)
    assert offset_report["future"]==priced["future"]
    assert page.locator("#biasResults table").nth(1).locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","-0.15","+1.42"]
    assert page.locator("#coverageResults table").first.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","67.89%","75.97%","5"]
    shifted=paths[:,:6]+(observations-paths[:,:6])/2+np.array([5,0,0,5,0,0])
    offsets={}
    for row in offset_report["reporting"]["interruptions"]["rows"]:
        for item in [row,*row["recovery"].values(),*row["priced"].values()]:
            visible=tuple(i for i,w in enumerate(sum(item["arrivals"][1:],[])) if w is not None and w<=32)
            if visible not in offsets:
                idx=list(visible)
                gain=latent[6:,idx]@np.linalg.inv(latent[np.ix_(idx,idx)]+9*np.eye(len(idx)))
                sd=np.sqrt(np.diag(latent[6:,6:]-gain@latent[idx,6:]))
                bias=gain@np.array([5,0,0,5,0,0])[idx]
                z=NormalDist().inv_cdf(.9)
                probability=np.array([NormalDist().cdf(z-v)-NormalDist().cdf(-z-v) for v in bias/sd])
                forecast_errors=shifted[:,idx]@gain.T-paths[:,6:]
                np.testing.assert_allclose(forecast_errors.mean(axis=0),bias,atol=5*sd.max()/np.sqrt(len(paths)),rtol=0)
                np.testing.assert_allclose((np.abs(forecast_errors)<=z*sd).mean(axis=0),probability,atol=.01,rtol=0)
                offsets[visible]=(bias.reshape(2,3),probability.reshape(2,3))
            np.testing.assert_allclose(item["biases"],offsets[visible][0],atol=1e-9,rtol=0)
            np.testing.assert_allclose(item["coverage"],offsets[visible][1],atol=1e-9,rtol=0)
    print("Signed offsets and coverage matched joint conditioning and 60000 shifted synthetic paths")
    page.select_option("#testBias-0","0")
    # Infer the future directly from the joint distribution, independently of the sequential filter.
    trend=np.array([149.,125.,26.])
    centers=[]
    for end,length in [(24,6),(28,4),(32,4),(36,4),(40,4)]:
        trend=trend+length*refs[end-length/2][:,0]
        if end!=28:
            centers.extend(trend)
    centers=np.asarray(centers)
    def verify_scores(sample,rho):
        scores=sample["scannerScores"]
        arrivals=sample.get("reporting",{}).get("arrivals",sample["inputs"].get("arrivals",[[18]*3,[24]*3,[32]*3]))
        data=sum([s["sizes"] for s in sample["inputs"]["scans"][1:]],[])
        for key,correlation in [("independent",0),("scanner",rho)]:
            obs=latent[:6,:6]+9*np.block([[eye,correlation*eye],[correlation*eye,eye]])
            losses=[]
            for j,visit in enumerate(scores["visits"]):
                idx=[i for i,w in enumerate(sum(arrivals[1:j+1],[])) if w is not None and w<visit["week"]]
                target=list(range(3*j,3*j+3))
                gain=obs[np.ix_(target,idx)]@np.linalg.inv(obs[np.ix_(idx,idx)])
                pred=centers[target]+gain@(np.array([data[i] for i in idx])-centers[idx])
                half=NormalDist().inv_cdf(.9)*np.sqrt(np.diag(obs[np.ix_(target,target)]-gain@obs[np.ix_(idx,target)]))
                for m,entry in enumerate(visit["readings"]):
                    v=entry[key]
                    np.testing.assert_allclose([v["mean"],v["low"],v["high"]],[pred[m],pred[m]-half[m],pred[m]+half[m]],rtol=0,atol=1e-9)
                    actual=data[target[m]]
                    if actual is None:
                        assert v["absolute"] is None and v["interval"] is None
                    else:
                        error=abs(actual-pred[m])
                        losses.append([error,2*half[m]+10*max(0,error-half[m])])
            assert scores["paired"]==len(losses)
            np.testing.assert_allclose([scores[key]["absolute"],scores[key]["interval"]],np.mean(losses,axis=0),atol=1e-9,rtol=0)
    def verify_scanner(sample,rho):
        verify_scores(sample,rho)
        readings=sum([scan["sizes"] for scan in sample["inputs"]["scans"][1:]],[])
        idx=[i for i,x in enumerate(readings) if x is not None]
        obs=latent[:6,:6]+9*np.block([[eye,rho*eye],[rho*eye,eye]])
        gain=latent[6:,idx]@np.linalg.inv(obs[np.ix_(idx,idx)])
        pred=centers[6:]+gain@(np.array([readings[i] for i in idx])-centers[idx])
        half=NormalDist().inv_cdf(.9)*np.sqrt(np.diag(latent[6:,6:]-gain@latent[idx,6:]))
        actual=[x for row in sample["scannerForecast"]["future"] for x in row["updated"]]
        for key,expected in [("mean",pred),("low",pred-half),("high",pred+half)]:
            np.testing.assert_allclose([x[key] for x in actual],expected,atol=1e-9,rtol=0)
    page.select_option("#sharedError","0.8")
    correlated=timed_export(32)
    verify_scanner(correlated,.8)
    assert correlated["future"]==priced["future"]
    assert page.locator("#sharedResults details").count()==2
    print("Week 36 paired femur results",page.locator("#sharedResults table").nth(2).locator("tbody tr").last.locator("td").all_text_contents())
    common=np.tile(rng.normal(size=(len(paths),3)),(1,2))
    measured=paths[:,:6]+3*(np.sqrt(.8)*common+np.sqrt(.2)*rng.normal(size=common.shape))
    # Block covariance for two visits, with one common component per metric.
    obs_cov=9*np.block([[eye,.8*eye],[.8*eye,eye]])
    probs={}
    for row in correlated["reporting"]["interruptions"]["rows"]:
        for item in [row,*row["recovery"].values(),*row["priced"].values()]:
            visible=tuple(i for i,w in enumerate(sum(item["arrivals"][1:],[])) if w is not None and w<=32)
            if visible not in probs:
                idx=list(visible)
                gain=latent[6:,idx]@np.linalg.inv(latent[np.ix_(idx,idx)]+9*np.eye(len(idx)))
                nominal=latent[6:,6:]-gain@latent[idx,6:]
                actual=nominal+gain@(obs_cov[np.ix_(idx,idx)]-9*np.eye(len(idx)))@gain.T
                half=NormalDist().inv_cdf(.9)*np.sqrt(np.diag(nominal))
                probability=np.array([2*NormalDist().cdf(z)-1 for z in half/np.sqrt(np.diag(actual))])
                empirical=(np.abs(paths[:,6:]-measured[:,idx]@gain.T)<=half).mean(axis=0)
                np.testing.assert_allclose(empirical,probability,rtol=0,atol=.01)
                probs[visible]=probability.reshape(2,3)
            np.testing.assert_allclose(item["coverage"],probs[visible],atol=1e-9,rtol=0)
            np.testing.assert_allclose(item["independentCoverage"],.8,atol=1e-9,rtol=0)
    print("Shared errors matched independent block covariance and 60000 repeated-scan paths")
    page.select_option("#scanner-32","2")
    assert "0.00" in page.inner_text("#scannerResults")
    assert page.locator("#coverageResults table").first.locator("tbody tr").last.locator("td").all_text_contents()[1:3]==["80.00%","80.00%"]
    page.select_option("#commonShare","0.5")
    switched=timed_export(32)
    verify_scanner(switched,.4)
    assert switched["inputs"]["queue"]["scanners"]==[1,2]
    assert switched["future"]==correlated["future"]
    assert "0.40" in page.inner_text("#scannerResults")
    assert page.locator("#scannerResults details").count()==2
    print("Week 36 scanner changes",page.locator("#scannerResults table").nth(2).locator("tbody tr").last.locator("td").all_text_contents())
    same=correlated["reporting"]["interruptions"]["rows"]
    for index,row in enumerate(switched["reporting"]["interruptions"]["rows"]):
        assert row["arrivals"]==same[index]["arrivals"]
        for item in [row,*row["recovery"].values(),*row["priced"].values()]:
            visible=tuple(i for i,w in enumerate(sum(item["arrivals"][1:],[])) if w is not None and w<=32)
            idx=list(visible)
            gain=latent[6:,idx]@np.linalg.inv(latent[np.ix_(idx,idx)]+9*np.eye(len(idx)))
            nominal=latent[6:,6:]-gain@latent[idx,6:]
            actual=nominal+gain@(9*np.block([[zero,.4*eye],[.4*eye,zero]])[np.ix_(idx,idx)])@gain.T
            half=NormalDist().inv_cdf(.9)*np.sqrt(np.diag(nominal))
            probability=np.array([2*NormalDist().cdf(z)-1 for z in half/np.sqrt(np.diag(actual))])
            np.testing.assert_allclose(item["coverage"],probability.reshape(2,3),atol=1e-9,rtol=0)
            np.testing.assert_allclose(item["singleScannerCoverage"],probs[visible],atol=1e-9,rtol=0)
    page.select_option("#commonShare","1")
    assert page.locator("#scannerResults table").nth(2).locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","0.00","0.00","0"]
    page.select_option("#scanner-24","2")
    assert not page.locator("#scannerResults").count()
    page.select_option("#sharedError","0")
    assert not page.locator("#sharedResults").count()
    assert not page.locator("#biasResults").count()
    assert priced["future"]==recovered["future"]
    price_row=page.locator("#priceResults table").first.locator("tbody tr").last.locator("td")
    assert price_row.all_text_contents()==["Flexible","2","4","52"]
    page.select_option("#price-premium","2")
    assert price_row.all_text_contents()==["Flexible","1","3","41"]
    page.select_option("#price-credits","0")
    assert price_row.all_text_contents()==["Flexible","0","0","40"]
    page.uncheck("#priceRecovery")
    assert "Equal slot limits" in page.inner_text("#rangeCompare")
    assert page.locator("#rangeCompare table").first.locator("tbody tr").last.locator("td").nth(2).inner_text()=="20"
    assert not page.locator("#priceResults").count()
    page.select_option("#reviewWeek","40")
    assert "No future visit" in page.inner_text("#rangeCompare")
    assert "306 settings tested" in page.inner_text("#outageResults")
    assert page.locator("#outageResults table").count()==1
    page.select_option("#reviewWeek","32")
    page.select_option("#queue-extra","0")
    assert "9 settings tested" in page.inner_text("#outageResults")
    page.select_option("#queue-extra","5")
    page.select_option("#outageWeeks","0")
    assert not page.locator("#outageResults").count()
    assert page.is_disabled("#recoverySlots") and not page.locator("#recoveryResults").count()
    page.uncheck("#partnerShared")
    assert "alone 11, with help 7" in page.inner_text("#partnerResults")
    assert timed_export(32)["reporting"]["surge"]["allStartsMinimum"]==7
    page.select_option("#partner-limit","0")
    assert timed_export(32)["future"]==queued["future"]
    page.select_option("#reviewWeek","40")
    assert "mean sizes without a surge" not in page.inner_text("#partnerResults")
    page.uncheck("#usePartner")
    assert not page.locator("#partnerResults").count()
    page.uncheck("#useQueue")
    assert not page.is_visible("#usePartner")
    page.close()
    page=open_case()
    page.select_option("#sharedError","0.8")
    page.click("#runScannerStudy")
    assert page.locator("#scannerStudyResults table").count()==4,page.inner_text("#scannerStudyResults")
    page.locator("#scannerStudyResults summary").first.click()
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveScannerStudy")
    cohort=json.loads(saved.value.path().read_text())
    assert cohort["count"]==2000 and cohort["weeks"]==[22,26,30]
    assert page.evaluate("r=>JSON.stringify(scannerStudy(r.inputs))===JSON.stringify(r)",cohort)
    print("Scanner cohort seed and first metric",cohort["inputs"]["seed"],cohort["worlds"][0]["targets"][0]["metrics"][0])
    page.select_option("#studyWeek10","26")
    assert page.is_disabled("#saveScannerStudy")
    page.select_option("#studyWeek21","missing")
    page.click("#runScannerStudy")
    page.locator("#scannerStudyResults summary").nth(1).click()
    assert "paired standard error" in page.inner_text("#scannerStudyResults")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveScannerStudy")
    delayed=json.loads(saved.value.path().read_text())
    assert delayed["inputs"]["reportWeeks"]==[[26,22,22],[26,None,26]]
    assert page.evaluate("r=>JSON.stringify(scannerStudy(r.inputs))===JSON.stringify(r)",delayed)
    assert delayed["worlds"][0]["targets"][1]["metrics"][1]["scanner"]["timingChange"]>0
    page.select_option("#scannerBatch","2")
    assert page.is_disabled("#saveScannerStudy") and not page.inner_text("#scannerStudyResults")
    page.click("#runScannerStudy")
    assert page.is_enabled("#saveScannerStudy")
    verify_scanner(timed_export(32),.8)
    assert "320.85" in page.inner_text("#scannerForecast")
    assert "6 of 6" in page.inner_text("#scannerScores")
    assert page.locator("#scannerDifferences tbody td:last-child").all_text_contents()==["78.00","88.00","18.00"]
    assert "Growth uncertainty is excluded" in page.inner_text("#scannerDifferences")
    page.locator("#scannerScores summary").last.click()
    assert "293.64" in page.inner_text("#scannerScores")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#arrival-1-0","33")
    pending_scanner=timed_export(32)
    assert pending_scanner["inputs"]["scans"][1]["sizes"][0] is None
    verify_scanner(pending_scanner,.8)
    assert pending_scanner["scannerDifferences"][0]["changes"][0]["millimetres"] is None
    assert page.locator("#scannerDifferences tbody td:last-child").first.inner_text()=="—"
    later=timed_export(33)
    verify_scores(later,.8)
    assert later["scannerForecast"]==correlated["scannerForecast"]
    assert later["scannerScores"]["visits"][1]==pending_scanner["scannerScores"]["visits"][1]
    assert later["scannerScores"]["visits"][1]!=correlated["scannerScores"]["visits"][1]
    page.check("#useQueue")
    assert not page.locator("#studyWeek10").count()
    page.click("#runScannerStudy")
    page.locator("#scannerStudyResults summary").first.click()
    assert "all six by review · 6." in page.inner_text("#scannerStudyResults")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveScannerStudy")
    hospital=json.loads(saved.value.path().read_text())
    assert hospital["reporting"]["arrivals"]==[[18]*3,[24]*3,[28]*3]
    assert page.evaluate("r=>JSON.stringify(scannerStudy(r.inputs))===JSON.stringify(r)",hospital)
    page.select_option("#queue-capacity","6")
    assert page.is_disabled("#saveScannerStudy") and not page.inner_text("#scannerStudyResults")
    page.click("#runScannerStudy")
    assert "Week 26 releases · Head 26" in page.inner_text("#scannerStudyResults")
    page.click("#runPair")
    assert page.locator("#pairResults > table").count()==4,page.inner_text("#pairResults")
    assert "9 of 12 timely · gap 1" in page.inner_text("#pairResults")
    page.locator("#pairResults summary").first.click()
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    pair=json.loads(saved.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",pair)
    assert [s["gap"] for s in pair["schedules"]]==[3,3,1,1]
    assert page.is_disabled("#pairInterval")
    page.select_option("#pairCount","8")
    assert page.is_enabled("#pairInterval") and page.is_disabled("#savePair")
    page.click("#runPair")
    assert page.locator("#pairResults > table tbody tr").count()==32
    assert "15 of 48 timely · gap 1" in page.inner_text("#pairResults")
    assert "None timely · 3 cases" in page.inner_text("#pairResults")
    page.locator("#pairResults summary").last.click()
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    population=json.loads(saved.value.path().read_text())
    assert len(population["people"])==8
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",population)
    page.click("#runRoster")
    assert page.locator("#rosterSummary tbody tr").count()==5
    assert page.locator("#rosterCases .waitBar").count()==8
    with page.expect_download() as saved:
        page.click("#saveRoster")
    roster=json.loads(saved.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(compareRoster(sharedPregnancies(r.inputs)))===JSON.stringify(r)",roster)
    for idx,plan in enumerate(roster["schedules"]):
        page.select_option("#rosterPlan",index=idx)
        assert page.locator("#rosterSummary tbody tr").nth(idx).locator("td").all_text_contents()[:3]==[plan["name"],str(plan["maximum"]),str(plan["waitGap"])]
        assert page.locator("#rosterCases .waitBar > span:last-child").all_text_contents()==[str(c["wait"]) for c in plan["cases"]]
        for offset,metric in [(0,0),(3,2)]:
            page.select_option("#rosterReview",index=offset)
            page.select_option("#rosterMetric",index=metric)
            for j,c in enumerate(plan["cases"]):
                review=c["reviews"][offset]
                score=review["metrics"][metric]
                assert page.locator("#rosterCases tbody tr").nth(j).locator("td").all_text_contents()==[
                    c["name"],str(review["week"]),str(review["visible"]),str(c["pending"]),
                    f'{score["width"]:.3f}',f'{score["absolute"]:.3f}']
        assert page.locator("#rosterCompare").evaluate("e=>e.scrollWidth<=e.clientWidth")
    print("Five roster schedules, waits, forecasts and replay passed")
    page.select_option("#pairProfiles","varied")
    assert not page.locator("#saveRoster").count()
    assert page.is_disabled("#savePair")
    page.click("#runPair")
    page.locator("#sharedHistory > summary").click()
    # Expected sizes (mm), as the page computes them: the varied starting profiles come from
    # src/reference_data.js, which since v0.3.0 computes the INTERGROWTH-21st centiles from the
    # published equations (src/intergrowth_size.js, Papageorghiou et al. 2014 Table 2) instead of
    # the copied Oxford tables. That moved the grouped-forward week 28 head forecast mean from 266.5
    # to 266.4 and the simulated head outcome from 268.3 to 268.2 (CHANGELOG 0.3.0, "Copied
    # INTERGROWTH-21st centile tables"); the ranges and the grouped-reverse values are unchanged.
    assert "266.4 (255.5 to 277.4)" in page.inner_text("#historyDetail")
    assert "252.1 (238.1 to 266.1)" in page.inner_text("#historyDetail")
    assert page.locator("#historyPlot circle").count()==4
    assert "268.2" in page.inner_text("#historyPlot")
    widths=page.locator("#historyDetail .reviewWidth")
    assert widths.count()==4
    assert "immediate reporting" in widths.nth(1).inner_text()
    initial_count=widths.nth(1).locator("tbody tr").count()
    assert initial_count<6
    stress=page.locator("#historyStress tbody tr")
    assert stress.count()==4 and page.locator("#historyCorrelation option").count()==5
    page.select_option("#sensitivityOrder",index=1)
    sensitivity=page.locator("#sensitivityResult")
    assert "No follow-up evidence yet" in sensitivity.inner_text()
    sensitivity_initial=sensitivity.inner_html()
    stress_initial=stress.all_text_contents()
    growth=page.locator("#historyGrowth tbody tr")
    growth_initial=growth.all_text_contents()
    assert len(growth_initial)==4 and page.locator("#historyGrowth svg circle").count()==4
    assert "after week 20" in page.inner_text("#historyGrowth")
    chart_initial=page.inner_html("#historyPlot")
    page.select_option("#historyCorrelation","1")
    assert "No second-visit readings" in page.inner_text("#historyStress")
    assert stress.all_text_contents()==stress_initial
    assert page.inner_html("#historyPlot")==chart_initial
    page.select_option("#historyCorrelation","0")
    assert stress.all_text_contents()==stress_initial
    initial=page.inner_text("#historyDetail")
    assert page.locator("#historyReview option").count()==4
    page.select_option("#historyReview","25")
    assert "original mean 252.1 · selected mean 266.4" in page.inner_text("#historyDetail")  # 266.5 before v0.3.0, as above
    page.select_option("#historyReview","27")
    assert "review week 27" in page.inner_text("#historyStress")
    assert stress.all_text_contents()!=stress_initial
    assert "review week 27" in page.inner_text("#historyGrowth")
    assert "No follow-up evidence yet" not in sensitivity.inner_text()
    assert "review week 27" in sensitivity.inner_text()
    assert growth.all_text_contents()!=growth_initial
    current=stress.all_text_contents()
    page.select_option("#historyCorrelation","1")
    assert stress.all_text_contents()[0]!=current[0]
    assert stress.all_text_contents()[1]==current[1]
    page.select_option("#historyCorrelation","0")
    assert stress.all_text_contents()==current
    widths.nth(1).locator("summary").click()
    assert widths.nth(1).locator("tbody tr").count()>initial_count
    assert "Head Circumference" in widths.nth(1).inner_text()
    assert page.locator("#historyDetail").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert "6.907 to 4.324" in page.inner_text("#historyDetail")
    assert "Closer · 1320 · farther · 680" in page.inner_text("#historyDetail")
    assert "262.8" in page.inner_text("#historyPlot")
    page.select_option("#historyReview","24")
    assert sensitivity.inner_html()==sensitivity_initial
    assert growth.all_text_contents()==growth_initial
    assert page.inner_text("#historyDetail")==initial
    assert stress.all_text_contents()==stress_initial
    print("Weekly reviews, aggregate scores and rewind passed")
    page.select_option("#historyMetric",label="Femur length")
    assert "Femur Length" in page.locator("#historyPlot svg").get_attribute("aria-label")
    page.select_option("#historyCase","6")
    assert page.input_value("#historyReview")=="30"
    assert "Starting week 22 · reference percentile 10" in page.inner_text("#historyDetail")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    varied=json.loads(saved.value.path().read_text())
    assert len(varied["sources"])==3
    for index,schedule in enumerate(varied["schedules"]):
        page.select_option("#sensitivityOrder",index=index)
        result=schedule["results"][6]["study"]["example"]["revisions"][0]["metrics"][2]["sensitivity"]
        assert f'{result["span"]:.3f}' in sensitivity.inner_text()
        means=sensitivity.locator("table").first.locator("tbody tr")
        for j in range(3):
            assert means.nth(j).locator("td").all_text_contents()[1:]==[f"{v:.3f}" for v in result["means"][2*j:2*j+2]]
        sensitivity.locator("summary").click()
        rows=sensitivity.locator("details tbody tr")
        for k,b in enumerate([result[w][g] for w in ["matched","changed"] for g in ["within","beyond"]]):
            assert rows.nth(k).locator("td").all_text_contents()[1:]==[
                str(b["count"]),str(b["covered"]),"—" if b["absolute"] is None else f'{b["absolute"]:.3f}']
        assert sensitivity.evaluate("e=>e.scrollWidth<=e.clientWidth")
    saved_sensitivity=sensitivity.inner_html()
    for visit in [0,1]:
        page.select_option("#growthSwitchVisit",str(visit))
        for level in ["-0.8","0","0.8"]:
            page.select_option("#growthLater",level)
            for index,order in enumerate(varied["schedules"]):
                study=order["results"][6]["study"]
                stat=study["example"]["revisions"][0]["metrics"][2]
                row=next(x for x in stat["growth"] if x["after"]==study["weeks"][visit] and x["persistence"]==float(level))
                assert growth.nth(index).locator("td").all_text_contents()[1:]==[
                    f'{stat["covered"]} → {row["covered"]}',f'{row["absolute"]:.3f}',f'{row["signed"]:.3f}']
            assert page.locator("#historyGrowth").evaluate("e=>e.scrollWidth<=e.clientWidth")
    last_growth=page.inner_html("#historyGrowth")
    assert "Femur Length" in page.inner_text("#historyStress")
    for value in ["0","0.25","0.5","0.75","1"]:
        page.select_option("#historyCorrelation",value)
        for index,order in enumerate(varied["schedules"]):
            metric=order["results"][6]["study"]["example"]["revisions"][0]["metrics"][2]
            result=next(r for r in metric["stress"] if r["correlation"]==float(value))
            assert stress.nth(index).locator("td").all_text_contents()[1:]==[
                f'{metric["covered"]} → {result["covered"]}',str(result["lost"]),str(result["gained"]),f'{result["absolute"]:.3f}']
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",varied)
    assert page.inner_html("#historyGrowth")==last_growth
    assert sensitivity.inner_html()==saved_sensitivity
    page.select_option("#historyCase","0")
    page.select_option("#historyMetric",index=0)
    page.check("#combineScanner")
    crossings=page.locator("#combinedCrossings tbody tr")
    assert crossings.count()==4
    assert all(row.locator("td").all_text_contents()[2:4]==["0","0"] for row in crossings.all())
    page.select_option("#historyReview","27")
    for visit in [0,1]:
        page.select_option("#growthSwitchVisit",str(visit))
        for level in ["-0.8","0","0.8"]:
            page.select_option("#growthLater",level)
            for value in ["0","0.25","0.5","0.75","1"]:
                page.select_option("#historyCorrelation",value)
                for index,order in enumerate(varied["schedules"]):
                    study=order["results"][0]["study"]
                    stat=study["example"]["revisions"][-1]["metrics"][0]
                    branch=next(x for x in stat["growth"] if x["after"]==study["weeks"][visit] and x["persistence"]==float(level))
                    pair=next(x for x in branch["combined"] if x["correlation"]==float(value))
                    groups=page.locator("#combinedGroups table").nth(index).locator("tbody tr")
                    for j,key in enumerate(["within","beyond"]):
                        b=pair["groups"][key]
                        misses=b["count"]-b["covered"]
                        cells=groups.nth(j).locator("td").all_text_contents()
                        assert cells[1]==f'{misses} / {b["count"]}'
                        if b["count"]:
                            assert abs(float(cells[2][:-1])-100*misses/b["count"])<=0.050001
                            assert cells[3]==f'{b["absolute"]:.3f}'
                        else:
                            assert cells[2:]==["—","—"]
                    assert crossings.nth(index).locator("td").all_text_contents()[1:]==[
                        str(branch["covered"]),str(pair["lost"]),str(pair["gained"]),str(pair["covered"])]
                    assert growth.nth(index).locator("td").all_text_contents()[1:]==[
                        f'{stat["covered"]} → {pair["covered"]}',f'{pair["absolute"]:.3f}',f'{pair["signed"]:.3f}']
                    assert f'{pair["exampleMean"]:.1f}' in page.locator("#historyGrowth circle title").nth(index).text_content()
    assert page.locator("#historyGrowth").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#historyReview","24")
    assert all(row.locator("td").all_text_contents()[2:4]==["0","0"] for row in crossings.all())
    page.locator("#earlierPanel summary").click()
    page.locator("#replayFilter").wait_for()
    page.select_option("#replayOrder",index=0)
    assert page.locator("#replayAdvance option").count()==4
    page.select_option("#replayFilter",index=4)
    page.select_option("#replayNumber","2")
    assert "Path 2" in page.inner_text("#pathTrace")
    assert page.locator("#pathTrace tbody tr").count()==6
    assert page.locator("#pathTrace tbody tr").nth(3).locator("td").all_text_contents()[1:3]==["27 → 24","—"]
    assert page.locator("#earlierPanel").evaluate("e=>e.scrollWidth<=e.clientWidth"),page.locator("#earlierPanel").evaluate("e=>[e.clientWidth,e.scrollWidth,...Array.from(e.querySelectorAll('*')).filter(x=>x.offsetWidth>e.clientWidth).map(x=>x.tagName+x.id)]")
    with page.expect_download() as saved:
        page.click("#exportReplay")
    paired=json.loads(saved.value.path().read_text())
    assert len(paired["paths"])==2000
    assert page.evaluate("r=>JSON.stringify(earlierReports(r.inputs))===JSON.stringify(r)",paired)
    for idx,field in [(1,"recovered"),(2,"lost")]:
        page.select_option("#replayFilter",index=idx)
        assert page.locator("#replayNumber option").count()==paired["summary"][field]
    page.select_option("#replayFilter",index=4)
    page.select_option("#replayNumber","9")
    page.select_option("#replayAdvance","3")
    assert page.input_value("#replayNumber")=="9"
    assert "Path 9" in page.inner_text("#pathTrace")
    assert page.locator("#pathTrace tbody tr").nth(4).locator("td").last.inner_text()=="—"
    page.select_option("#historyReview","27")
    assert not page.locator("#exportReplay").count()
    page.locator("#earlierPanel summary").click()
    page.locator("#replayFilter").wait_for()
    page.select_option("#replayOrder",index=0)
    assert "No dated delays" in page.inner_text("#replayResults")
    page.select_option("#replayFilter",index=1)
    assert "No paths in this group" in page.inner_text("#pathTrace")
    assert "No eligible exchange" in page.inner_text("#exchangePanel")
    page.select_option("#replayOrder",index=1)
    page.select_option("#exchangeChoice",index=1)
    assert page.locator(".exchangeCase").count()==2
    assert page.locator("#exchangePanel").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveExchange")
    exchange=json.loads(saved.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(replayExchange(r.inputs))===JSON.stringify(r)",exchange)
    assert exchange["ledger"]==varied["schedules"][1]["ledger"]
    assert sum(x!=y for x,y in zip(exchange["tickets"],varied["schedules"][1]["tickets"]))==2
    for index,c in enumerate(exchange["cases"]):
        case_text=page.locator(".exchangeCase").nth(index).inner_text()
        assert c["name"] in case_text and len(c["paths"])==2000
        assert f'{c["original"]["covered"]} → {c["exchanged"]["covered"]}' in case_text
        assert f'{c["original"]["absolute"]:.3f} → {c["exchanged"]["absolute"]:.3f}' in case_text
    page.select_option("#replayOrder",index=0)
    assert not page.locator("#saveExchange").count()
    print("Reporting slot exchange and both case exports passed")
    print("Individual reporting trace and paired export passed")
    page.uncheck("#combineScanner")
    assert crossings.count()==0 and not page.locator("#combinedGroups").count()
    print("Varied profiles, growth switches, scanner stress, export and replay passed")
    page.check("#pairLab")
    assert page.is_disabled("#savePair")
    page.select_option("#labHold","2")
    page.click("#runPair")
    assert "7 of 13" in page.inner_text("#bloodCapacity")
    originalTotals=page.inner_text("#availabilityTotals")
    page.locator("#gridPanel summary").click()
    assert page.locator("#gridView svg rect").count()==868
    assert "Selected combination · 5 of 8" in page.inner_text("#gridView")
    assert "(7, 2)" in page.inner_text("#gridView")
    page.check("#gridPriceEnabled")
    assert "Best within budget · 6 of 8" in page.inner_text("#gridSpend")
    assert "7 cases at 16" in page.inner_text("#gridSpend")
    assert page.locator('#gridView rect[opacity="0.22"]').count()==818
    page.fill("#gridCredits","12.5")
    assert page.is_disabled("#savePair") and "whole weekly" in page.inner_text("#gridSpend")
    page.fill("#gridCredits","0")
    assert "Best within budget · 0 of 8" in page.inner_text("#gridSpend")
    page.fill("#gridCredits","12")
    page.select_option("#gridLabPrice","3")
    assert "7 cases at 16" not in page.inner_text("#gridSpend")
    page.select_option("#gridLabPrice","1")
    page.select_option("#availabilityOrder","2")
    assert "7 of 8 at 10 credits" in page.inner_text("#gridSpend")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    costed=json.loads(saved.value.path().read_text())
    assert costed["inputs"]["capacityPrices"]=={"credits":12,"scanPrice":2,"labPrice":1}
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",costed)
    page.check("#gridStress")
    assert "49 affordable plans tested against 60" in page.inner_text("#stressResults")
    assert "Baseline 7 · worst 6 · average 6.80" in page.inner_text("#stressResults")
    assert "Baseline 7 · worst 5" in page.inner_text("#stressResults")
    assert "fixed 12 · adaptive 7.01" in page.inner_text("#adaptivePlan")
    assert "1.15 credits before that visit and 11.70" in page.inner_text("#adaptivePlan")
    page.locator("#adaptivePlan > details > summary").click()
    assert page.locator("#adaptiveScenario option").count()==60
    page.select_option("#adaptiveScenario",value="1")
    assert page.locator("#adaptiveTrace tbody tr").count()==9
    assert "Paused" in page.inner_text("#adaptiveTrace")
    print("Adaptive weekly decisions and pause selection passed")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    stressedPair=json.loads(saved.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",stressedPair)
    page.select_option("#bookingLead","1")
    assert page.locator("#holdoutChoice option").count()==102
    assert "Within weekly limit" in page.inner_text("#reserveSummary")
    assert page.locator("#retryChoice option").count()==48
    page.select_option("#reserveChoice","2")
    assert "Over weekly limit by 4" in page.inner_text("#reserveSummary")
    assert "newly covered that case in 20" in page.inner_text("#reserveSummary")
    assert "Aster 1 · recovered" in page.inner_text("#retryDetail")
    page.select_option("#retryChoice","1")
    assert "Clover 1 ·" in page.inner_text("#retryDetail")
    assert page.locator("#retryDetail tbody tr").count()==8
    assert "Only fixed in this trial · Clover 2" in page.inner_text("#holdoutDetail")
    assert "Later with protected slots · Aster 1" in page.inner_text("#holdoutDetail")
    assert page.locator("#holdoutDetail tbody tr").count()==8
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#holdoutChoice","0")
    assert "Only fixed in this trial · none" in page.inner_text("#holdoutDetail")
    assert "Keep protected reservations" in page.inner_text("#timedSummary")
    page.fill("#gridCredits","15")
    assert "cases lost in 30" in page.inner_text("#timedSummary")
    page.fill("#gridCredits","20")
    assert "Incoming pairs earlier · 20 · later · 0" in page.inner_text("#reserveOutcome")
    assert "3 incoming pairs later" in page.inner_text("#recentDemand")
    page.select_option("#reserveDemand","2")
    assert "228 incoming pairs later" in page.inner_text("#recentDemand")
    page.locator("#reserveDetail summary").click()
    assert "Rolling allowance 1 · actual arrivals 3" in page.inner_text("#reserveDetail")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#reserveDemand","3")
    assert "78 incoming pairs later" in page.inner_text("#recentDemand")
    assert "31 incoming pairs later" in page.inner_text("#bufferSummary")
    assert page.locator("#bufferSummary tbody tr").count()==9
    assert page.locator("#arrivalBars span").count()==31
    assert "Busy weeks · 8–14" in page.inner_text("#reserveDetail")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#reserveDemand","4")
    assert "165 extra credits" in page.inner_text("#calendarReserve")
    assert "13 incoming pairs later" in page.inner_text("#calendarReserve")
    assert "2162 arrivals" in page.inner_text("#calendarReserve")
    assert page.locator("#calendarReserve tbody tr").last.locator("td").all_text_contents()==["Calendar","17857","1938","6284","13"]
    assert page.locator("#arrivalBars span").count()==31
    page.locator("#reserveDetail summary").click()
    assert "calendar allowance 3" in page.inner_text("#reserveDetail")
    assert page.locator("#reserveReviews summary").count()==8
    page.locator("#reserveReviews summary").filter(has_text="Aster 3").click()
    assert "Path 23 · sample week 30 · fixed 8 → calendar 9 · review availability unchanged" in page.inner_text("#reserveReviews")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#reserveDemand","1")
    assert not page.locator("#arrivalBars").count()
    assert "2332 → 2332 of 2546" in page.inner_text("#reserveOutcome")
    page.select_option("#reservePath","31")
    page.locator("#reserveDetail summary").click()
    assert "Week 30 · booked in 29" in page.inner_text("#reserveDetail")
    assert "12 comparisons across 6 distinct incoming cases" in page.inner_text("#caseWaits")
    assert "1 extra week" in page.inner_text("#waitDetail")
    page.locator("#waitDetail summary").click()
    assert "Week 3 · own 8 / 3 · rotated 8 / 4" in page.inner_text("#waitDetail")
    page.select_option("#waitCase","5")
    page.locator("#waitDonor").select_option(index=1)
    assert "laboratory" in page.inner_text("#waitDetail")
    page.locator("#caseWaits > details > summary").click()
    assert "981" in page.inner_text("#caseWaits")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#gridCredits","17")
    assert page.locator("#waitCase").count()==0
    assert "returning cases covered in 21 of 48" in page.inner_text("#jointDrain")
    assert "original cases lost coverage in 7 paths" in page.inner_text("#ongoing")
    assert page.locator("#arrivalPath option").count()==32
    assert "1097 → 1420 of 1513" in page.inner_text("#sustained")
    assert "1415.8" in page.inner_text("#matchedSpending")
    assert "105 earlier pairs" in page.inner_text("#shiftDetail")
    page.select_option("#bookingShift","31")
    assert "105 earlier pairs" not in page.inner_text("#shiftDetail")
    page.locator("#matchedSpending summary").click()
    assert "Week 30" in page.inner_text("#matchedSpending")
    page.select_option("#sustainedPath","31")
    page.locator("#sustainedDetail summary").click()
    assert "Week 30 · booked in 29" in page.inner_text("#sustainedDetail")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#arrivalPath","0")
    assert "46 scan / 0 lab jobs" in page.inner_text("#arrivalDetail")
    page.locator("#arrivalDetail summary").last.click()
    assert "Case 1 · entered" in page.inner_text("#arrivalDetail")
    assert "Both queues · 35 scans waiting" in page.inner_text("#scanDrainResult")
    page.select_option("#reserveChoice",label="Both queues / within limit")
    assert "Peak 17 / 17" in page.inner_text("#reserveSummary")
    page.select_option("#scanDrainChoice","1")
    page.locator("#scanDrainResult summary").click()
    assert "Aster 1" in page.inner_text("#scanDrainResult")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#gridCredits","16")
    assert "from week 2 through 4" in page.inner_text("#timedSummary")
    assert "cases lost in 0" in page.inner_text("#timedSummary")
    assert "Timed · 5 waiting" in page.inner_text("#tailResults")
    assert "Later or missing releases · 6" in page.inner_text("#tailResults")
    page.select_option("#tailBurst","2")
    page.locator("#tailResults summary").click()
    assert "Other work" in page.inner_text("#tailResults")
    page.select_option("#reserveChoice",label="Guard laboratory dates / within limit")
    assert "Within weekly limit" in page.inner_text("#reserveSummary")
    page.select_option("#reserveChoice",label="Timed reserve / within limit")
    assert "Peak 16 / 16 credits · total 94" in page.inner_text("#reserveSummary")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#gridCredits","12")
    page.select_option("#switchFee","2")
    assert "Advance notice · 1 week." in page.inner_text("#committedSummary")
    page.locator("#adaptivePlan > details > summary").click()
    assert page.locator("#adaptiveTrace li").count()==9
    assert "Worst count · 5" in page.inner_text("#calendarSummary")
    assert "Minimum covered · 6" in page.inner_text("#protectedSummary")
    page.locator("#protectedSummary summary").click()
    assert "Week 0 · floor" in page.inner_text("#protectedSummary")
    page.select_option("#adaptiveScenario","10")
    assert "forecast in week -1 for 33 / 2" in page.inner_text("#calendarTrace")
    assert "Actual demand 38 / 2" in page.inner_text("#calendarTrace")
    assert "Aster 1" in page.inner_text("#protectedCases")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    delayed=json.loads(saved.value.path().read_text())
    assert delayed["stress"]["committed"]["fee"]==2
    assert delayed["stress"]["calendar"]["worst"]==5
    assert delayed["stress"]["adaptive"]["protectedPlan"]["total"]==108
    assert delayed["stress"]["adaptive"]["protectedPlan"]["holdout"]["lossCount"]==0
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",delayed)
    page.select_option("#bookingLead","0")
    page.select_option("#switchFee","0")
    assert not page.locator("#committedSummary").count()
    assert not page.locator("#calendarSummary").count()
    assert not page.locator("#protectedSummary").count()
    assert not page.locator("#holdoutSummary").count()
    assert not page.locator("#recoveryPanel").count()
    print("Advance booking replay passed")
    page.select_option("#stressDuration","1")
    page.fill("#gridCredits","0")
    assert "1 affordable plan tested" in page.inner_text("#stressResults")
    page.fill("#gridCredits","12")
    page.uncheck("#gridStress")
    assert not page.inner_text("#stressResults")
    print("Fixed reservations, scenario counts, mobile display and replay passed")
    page.select_option("#availabilityOrder","0")
    page.uncheck("#gridPriceEnabled")
    assert not page.inner_text("#gridSpend")
    print("Weekly budget, repricing, mobile layout, validation and export replay passed")
    page.select_option("#gridScan","7")
    page.select_option("#gridLab","2")
    assert "Selected combination · 7 of 8" in page.inner_text("#gridView")
    page.select_option("#gridMeasure","complete")
    assert "(21, 2)" in page.inner_text("#gridView")
    assert originalTotals==page.inner_text("#availabilityTotals")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    print("Capacity grid, independent controls and mobile layout passed")
    assert "Both 5 of 8" in originalTotals and "Both 6 of 8" in originalTotals
    page.locator("#availabilityPanel summary",has_text="Inspect individual cases").click()
    assert "blood 1 of 2 · pending 1" in page.inner_text("#availabilityCases")
    page.select_option("#availabilityOffset","1")
    assert page.inner_text("#availabilityTotals").count("Both 7 of 8")==4
    page.select_option("#availabilityOrder","2")
    assert "(13, 2)" in page.inner_text("#gridView")
    assert "gestational week 26 · hospital week 5" in page.inner_text("#availabilityCases")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#availabilityOffset","0")
    assert page.inner_text("#availabilityTotals")==originalTotals
    print("Combined case counts, offset review, roster detail and rewind passed")
    page.locator("#bloodCapacity summary").click()
    page.locator("#sharedHistory > summary").click()
    page.select_option("#historyCase","1")
    priorBlood=page.inner_text("#historyBlood")
    assert "Sample week 24 · Pending" in priorBlood and "114" not in priorBlood
    page.select_option("#historyReview","28")
    assert "released week 28 · 114" in page.inner_text("#historyBlood")
    page.select_option("#historyReview","25")
    assert priorBlood==page.inner_text("#historyBlood")
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#savePair")
    combined=json.loads(saved.value.path().read_text())
    assert "spending" not in combined
    assert combined["schedules"]==varied["schedules"]
    assert page.evaluate("r=>JSON.stringify(sharedPregnancies(r.inputs))===JSON.stringify(r)",combined)
    page.select_option("#labSlots","0")
    assert page.is_disabled("#savePair")
    page.click("#runPair")
    assert "0 of 13" in page.inner_text("#bloodCapacity")
    assert page.inner_text("#availabilityTotals").count("Both 0 of 8")==4
    page.uncheck("#pairLab")
    assert page.is_disabled("#savePair") and not page.locator("#bloodCapacity").count()
    print("Joint review, maternal report cutoff, rewind, zero capacity and export passed")
    page.select_option("#pairInterval","1")
    assert page.is_disabled("#savePair") and not page.inner_text("#pairResults")
    page.click("#runPair")
    assert page.is_enabled("#savePair")
    print("Eight cases, staggered visits and shared queue export passed")
    page.select_option("#pairOffset","1")
    assert page.is_disabled("#savePair") and not page.inner_text("#pairResults")
    page.click("#runPair")
    assert page.is_enabled("#savePair")
    page.select_option("#scannerBatch","2")
    assert page.is_disabled("#savePair") and page.is_disabled("#saveScannerStudy")
    page.select_option("#scannerBatch","1")
    print("Shared queue, mobile case details, export replay and invalidation passed")
    page.select_option("#queue-extra","5")
    page.check("#usePartner")
    page.select_option("#outageWeeks","2")
    assert page.is_disabled("#saveScannerStudy")
    page.click("#runScannerStudy")
    assert "21 of 25" in page.inner_text("#scannerDisruptions")
    assert "6.368" in page.inner_text("#scannerDisruptions")
    page.locator("#scannerDisruptions summary").first.click()
    page.locator("#scannerDisruptions summary").last.click()
    assert page.locator("#scannerDisruptions details").last.locator("tbody tr").count()==25
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveScannerStudy")
    stressed=json.loads(saved.value.path().read_text())
    assert stressed["reporting"]["disruptions"]["minimumForAll"]==11
    assert page.evaluate("r=>JSON.stringify(scannerStudy(r.inputs))===JSON.stringify(r)",stressed)
    page.select_option("#recoverySlots","4")
    assert page.is_disabled("#saveScannerStudy")
    page.click("#runScannerStudy")
    page.locator("#scannerRecovery summary").click()
    assert page.locator("#scannerRecovery table").first.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","12","3.72","5.271"]
    assert page.locator("#scannerRecovery details tbody tr").count()==5
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveScannerStudy")
    recovered=json.loads(saved.value.path().read_text())
    assert recovered["reporting"]["disruptions"]["recovery"]["rules"]["first"]["curve"][4]["missed"]==13
    assert page.evaluate("r=>JSON.stringify(scannerStudy(r.inputs))===JSON.stringify(r)",recovered)
    print("Recovery budgets, mobile display and export replay passed")
    page.check("#priceRecovery")
    assert page.is_disabled("#saveScannerStudy")
    page.click("#runScannerStudy")
    page.locator("#scannerSpending summary").click()
    assert page.locator("#scannerSpending table").first.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","2","4","16"]
    assert page.locator("#scannerSpending table").last.locator("tbody tr").first.locator("td").all_text_contents()==["Onset","0.88","0.220","5.601"]
    assert page.locator("#jointUpdate").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as saved:
        page.click("#saveScannerStudy")
    paid=json.loads(saved.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(scannerStudy(r.inputs))===JSON.stringify(r)",paid)
    page.select_option("#price-credits","0")
    assert page.is_disabled("#saveScannerStudy")
    page.click("#runScannerStudy")
    assert page.locator("#scannerSpending table").last.locator("tbody tr").last.locator("td").all_text_contents()==["Flexible","0.00","—","6.368"]
    page.uncheck("#priceRecovery")
    assert not page.locator("#scannerSpending").count()
    print("Pricing, mobile layout, exported replay and zero credits passed")
    page.select_option("#outageWeeks","0")
    assert page.is_disabled("#saveScannerStudy") and not page.locator("#scannerDisruptions").count()
    print("Combined disruptions, error averages, export and invalidation passed")
    page.uncheck("#useQueue")
    assert page.is_visible("#studyWeek10")
    print("Hospital capacity bands, mobile layout, release weeks and export replay passed")
    page.select_option("#sharedError","0")
    assert not page.locator("#scannerForecast").count()
    print("Scanner-aware direct, delayed, same-device and switched-device forecasts matched joint conditioning")
    assert not errors,errors
    browser.close()
    print("Mobile export, simultaneous matrix reconstruction, noise control and rewind passed")

