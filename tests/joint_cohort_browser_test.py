import os
from pathlib import Path
import json
import math
from itertools import product
import numpy as np
from playwright.sync_api import sync_playwright

def errors(seed,blocks=1):
    def uniform():
        nonlocal seed
        seed=(seed+0x6d2b79f5)%2**32
        t=((seed^(seed>>15))*(1|seed))%2**32
        t^=(t+(t^(t>>7))*(61|t))%2**32
        return ((t^(t>>14))+.5)/2**32
    return np.array([math.sqrt(-2*math.log(uniform()))*math.cos(2*math.pi*uniform())
                     for _ in range(6000*blocks)]).reshape(2000*blocks,3)

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    failures=[]
    page.on("pageerror",lambda e:failures.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    page.select_option("#person","1")
    page.select_option("#visit","0")
    assert page.is_disabled("#runJoint")
    page.select_option("#visit","1")
    page.select_option("#spacing","4")
    for key,value in [("headAbdomen","0.8"),("headFemur","0.6"),("residual","0.5"),("startSpread","3"),("rho","0.5")]:
        page.fill("#"+key,value)
    page.click("#matchJoint")
    page.click("#runJoint")
    assert "4.44" in page.inner_text("#jointScores")
    page.select_option("#jointHorizon","38")
    assert "13.24" in page.inner_text("#jointScores")
    assert page.locator(".trendScore").count()==3
    assert "16 weeks ahead" in page.inner_text("#jointScores")
    assert page.locator("#jointCohort").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as dl:
        page.click("#exportJointStudy")
    report=json.loads(dl.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",report)
    # Independently condition the full trajectory using cross-time covariance sums.
    paths=np.array(page.evaluate("o=>jointGrowth(o).paths",report["inputs"]))
    draws=errors(39713,paths.shape[1]).reshape(paths.shape[1],2000,3)
    scan=paths[:,0]+3*draws[0]
    assert page.locator(".readingScore").count()==3
    ref=np.array(page.evaluate("[20,24,28,32,36].map(w=>measurements.map(m=>velocityAt(m,w)))"))
    center=np.array([149,125,26])+4*np.cumsum(ref[:,:,0],axis=0)
    scales=4*ref[:,:,1]
    corr=np.array([[1,.8,.6],[.8,1,.72],[.6,.72,1]])
    def covariance(left,right):
        return np.eye(3)*9+sum(np.outer(scales[i],scales[j])*corr*.5**abs(i-j)
                               for i in left for j in right)
    inv=np.linalg.inv(covariance([0],[0])+9*np.eye(3))
    for j,h in enumerate(report["horizons"],1):
        measured=paths[:,j]+3*draws[j]
        measured_errors={}
        all_steps=range(j+1)
        cross=covariance(all_steps,[0])
        gain=cross@inv
        updated=center[j]+(scan-center[0])@gain.T
        for key,mean,cov in [("updated",updated,covariance(all_steps,all_steps)-gain@cross.T),
                             ("baseline",scan+center[j]-center[0],covariance(range(1,j+1),range(1,j+1)))]:
            diff=abs(paths[:,j]-mean)
            half=1.2815515655446004*np.sqrt(cov.diagonal())
            for field,expected in [("error",diff.mean(0)),("width",2*half),("inside",(diff<=half).sum(0)),
                                   ("intervalScore",2*half+10*np.maximum(0,diff-half).mean(0))]:
                np.testing.assert_allclose([m[key][field] for m in h["metrics"]],expected,rtol=0,atol=1e-9)
            err=abs(measured-mean)
            measured_errors[key]=err
            radius=1.2815515655446004*np.sqrt(cov.diagonal()+9)
            for field,expected in [("error",err.mean(0)),("width",2*radius),("inside",(err<=radius).sum(0)),
                                   ("intervalScore",2*radius+10*np.maximum(0,err-radius).mean(0))]:
                np.testing.assert_allclose([m["reading"][key][field] for m in h["metrics"]],expected,rtol=0,atol=1e-9)
        assert h["leadWeeks"]==4*j
        line=scan+j*(scan-np.array([149,125,26]))
        line_error=abs(paths[:,j]-line)
        benefit=line_error-abs(paths[:,j]-updated)
        for field,expected in [("error",line_error.mean(0)),("gain",benefit.mean(0)),
                               ("closer",(benefit>0).sum(0)),("farther",(benefit<0).sum(0)),("tied",(benefit==0).sum(0))]:
            np.testing.assert_allclose([m["trend"][field] for m in h["metrics"]],expected,rtol=0,atol=1e-9)
        delta=abs(paths[:,j]-updated)-diff
        flips=(delta*(measured_errors["updated"]-measured_errors["baseline"])<0).sum(0)
        np.testing.assert_array_equal([m["reading"]["reversals"] for m in h["metrics"]],flips)
        np.testing.assert_allclose([m["reading"]["trendError"] for m in h["metrics"]],abs(measured-line).mean(0),rtol=0,atol=1e-9)
        if j==4:
            print("Week 38 switches",flips)
            assert f"switched on {flips[0]} of 2000 paths" in page.locator(".readingScore").first.inner_text()
        for field,expected in [("standardError",delta.std(0,ddof=1)/np.sqrt(2000)),("better",(delta<0).sum(0)),
                               ("worse",(delta>0).sum(0)),("change",delta.mean(0))]:
            np.testing.assert_allclose([m[field] for m in h["metrics"]],expected,rtol=0,atol=1e-9)
    for rho,assumed in ((0.7,0.7),(0.7,-0.7),(1,1),(-1,-1),(1,-1)):
        page.fill("#forecastCorrelation",str(assumed))
        page.fill("#testCorrelation",str(-rho))
        chance=60 if rho==0.7 else 0 if rho==-1 else 100
        page.fill("#recoveryChance",str(chance))
        shared=50 if rho==.7 and assumed<0 else 0
        page.fill("#sharedRecovery",str(shared))
        page.fill("#stressNoise","7")
        page.fill("#stressPersistence","-0.4")
        page.fill("#teamSetup","1")
        for team,limit in enumerate([3,8,0,5],1):
            page.fill("#teamLimit"+str(team),str(limit))
        page.fill("#networkOutage","10")
        page.fill("#readingCorrelation",str(rho))
        assert page.is_disabled("#exportJointStudy") and not page.inner_text("#jointScores")
        page.click("#runJoint")
        with page.expect_download() as dl:
            page.click("#exportJointStudy")
        paired=json.loads(dl.value.path().read_text())
        assert paired["inputs"]["readingCorrelation"]==rho
        assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",paired)
        residual=draws[0]
        alternate=draws[0]
        assert paired["fit"]["testCorrelation"]==-rho
        for j,h in enumerate(paired["horizons"],1):
            residual=rho*residual+math.sqrt(1-rho**2)*draws[j]
            target=paths[:,j]+3*residual
            cross=covariance(range(j+1),[0])
            history=center[j]+(scan-center[0])@(cross@inv).T
            restart=scan+center[j]-center[0]
            # Condition the future reading directly on the first noisy observation.
            observed_cross=cross+9*(assumed**j)*np.eye(3)
            mu=center[j]+(scan-center[0])@(observed_cross@inv).T
            var=covariance(range(j+1),range(j+1))+9*np.eye(3)-observed_cross@inv@observed_cross.T
            radius=1.2815515655446004*np.sqrt(var.diagonal())
            error=abs(mu-target)
            offset=(scan-center[0])@(9*inv).T
            if j==1:
                coefficient=np.clip(np.linalg.lstsq(offset[:500].reshape(-1,1),(target-history)[:500].ravel(),rcond=None)[0][0],-1,1)
                np.testing.assert_allclose(paired["fit"]["coefficient"],coefficient,rtol=0,atol=1e-10)
                assert f"Fitted coefficient {coefficient:.3f}" in page.inner_text("#heldReadings")
                assert page.locator("#heldReadings article").count()==3
            fitted=abs((history+offset*coefficient**j-target)[500:])
            original=abs((history-target)[500:])
            change=original-fitted
            held=paired["fit"]["horizons"][j-1]
            assert held["week"]==h["week"]
            alternate=-rho*alternate+math.sqrt(1-rho**2)*draws[j]
            y2=paths[:,j]+3*alternate
            stored=paired["selection"]["horizons"][j-1]["recoveryData"]["evaluation"]
            if j==1:
                observed=[scan]
                assert paired["stress"]=={"noise":7,"persistence":-0.4}
                stress_paths=np.array(page.evaluate("o=>jointGrowth({...o,persistence:-0.4}).paths",paired["inputs"]))
            if shared:
                for n in range(2,j+1):
                    # Joint conditioning on all earlier observations in one matrix solve.
                    windows=[range(t+1) for t in range(n)]
                    system=np.block([[covariance(a,b) for b in windows] for a in windows])+9*np.eye(3*n)
                    link=np.hstack([covariance(range(j+1),a) for a in windows])
                    gain=np.linalg.solve(system,link.T).T
                    pred=center[j]+gain@(np.array([v[1250] for v in observed[:n]])-center[:n]).ravel()
                    radius2=1.2815515655446004*np.sqrt((covariance(range(j+1),range(j+1))-gain@link.T).diagonal()+9)
                    all_pred=center[j]+np.concatenate([v[1250:]-center[t] for t,v in enumerate(observed[:n])],axis=1)@gain.T
                    pair=next(p for p in paired["revisions"] if p["issued"]==18+4*n and p["week"]==h["week"])
                    assert pair["count"]==750
                    for key,truth in [("latent",paths[1250:,j]),("reading",y2[1250:])]:
                        a=abs(history[1250:]-truth)
                        b=abs(all_pred-truth)
                        for field,values in [("original",a.mean(0)),("revised",b.mean(0)),("better",(a-b>=1e-10).sum(0)),("worse",(b-a>=1e-10).sum(0)),("tied",(abs(a-b)<1e-10).sum(0))]:
                            np.testing.assert_allclose([r[key][field] for r in pair["metrics"]],values,rtol=0,atol=1e-9)
                    page.fill("#impactPath","1251")
                    page.select_option("#issueWeek",str(18+4*n))
                    for m in range(3):
                        page.select_option("#traceMetric",index=m)
                        cells=page.locator("#pregnancyTrace tbody tr").nth(j-n).locator("td").all_text_contents()
                        v=pred[m]
                        assert cells==[str(h["week"]),*(f"{val:.2f}" for val in [v,v-radius2[m],v+radius2[m],paths[1250,j,m],y2[1250,m],history[1250,m]])],cells
                    assert page.locator("#revisionStudy tbody tr").count()==12
                    assert pair["metrics"][2]["metric"] in page.inner_text("#revisionStudy")
                    assert f'{pair["metrics"][2]["reading"]["revised"]:.3f}' in page.inner_text("#revisionStudy")
                    page.select_option("#issueWeek","22")
            if shared:
                for n in range(1,j+1):
                    pair=next(p for p in paired["omissions"] if p["issued"]==18+4*n and p["week"]==h["week"])
                    windows=[range(t+1) for t in range(n)]
                    system=np.block([[covariance(a,b) for b in windows] for a in windows])+9*np.eye(3*n)
                    link=np.hstack([covariance(range(j+1),a) for a in windows])
                    x=np.concatenate([v[1250:]-center[t] for t,v in enumerate(observed[:n])],axis=1)
                    full=center[j]+x@np.linalg.solve(system,link.T)
                    losses=[]
                    stress_x=np.concatenate([stress_paths[1250:,t]+7*(v[1250:]-paths[1250:,t])/3-center[t] for t,v in enumerate(observed[:n])],axis=1)
                    stress_losses=[]
                    noise_losses=[]
                    growth_losses=[]
                    noise_x=np.concatenate([paths[1250:,t]+7*(v[1250:]-paths[1250:,t])/3-center[t] for t,v in enumerate(observed[:n])],axis=1)
                    growth_x=np.concatenate([stress_paths[1250:,t]+(v[1250:]-paths[1250:,t])-center[t] for t,v in enumerate(observed[:n])],axis=1)
                    for mask in range(8):
                        keep=[i for i in range(3*n) if i<3*n-3 or mask & (1<<(i%3))]
                        pred=center[j]+x[:,keep]@np.linalg.solve(system[np.ix_(keep,keep)],link[:,keep].T) if keep else center[j]
                        losses.append(abs(pred-paths[1250:,j]))
                        stress_pred=center[j]+stress_x[:,keep]@np.linalg.solve(system[np.ix_(keep,keep)],link[:,keep].T) if keep else center[j]
                        stress_losses.append(abs(stress_pred-stress_paths[1250:,j]))
                        for store,features,truth in [(noise_losses,noise_x,paths),(growth_losses,growth_x,stress_paths)]:
                            prediction=center[j]+features[:,keep]@np.linalg.solve(system[np.ix_(keep,keep)],link[:,keep].T) if keep else center[j]
                            store.append(abs(prediction-truth[1250:,j]))
                        for key,truth in [("latent",paths[1250:,j]),("reading",y2[1250:])]:
                            np.testing.assert_allclose([r["combinations"][mask][key] for r in pair["metrics"]],abs(pred-truth).mean(0),rtol=0,atol=1e-9)
                    decision=next(p for p in paired["visitDecisions"] if p["issued"]==pair["issued"] and p["week"]==pair["week"])
                    assert decision["selectionCount"]==decision["testCount"]==375
                    for m,c in enumerate(decision["metrics"]):
                        values=np.array([loss[:375,m].mean() for loss in losses])
                        best=min(values[:7])
                        winner=min([i for i in range(7) if values[i]-best<1e-10],key=lambda i:(bin(i).count("1"),i))
                        assert c["mask"]==winner
                        worlds=np.array([losses,growth_losses,noise_losses,stress_losses])[:,:,:,m]
                        gains=worlds[:,0:1,:]-worlds
                        floors=gains[:,:,:375].mean(2).min(0)
                        pick=min([i for i in range(7) if max(floors[:7])-floors[i]<1e-10],key=lambda i:(bin(i).count("1"),i))
                        robust=c["robust"]
                        assert robust["mask"]==pick
                        tests=gains[:,:,375:].mean(2)
                        spread=gains[:,:,:375].std(2,ddof=1)/np.sqrt(375)
                        adjusted=(gains[:,:,:375].mean(2)-spread).min(0)
                        selected=min([i for i in range(7) if max(adjusted[:7])-adjusted[i]<1e-10],key=lambda i:(bin(i).count("1"),i))
                        assert c["penalized"]["mask"]==selected
                        np.testing.assert_allclose([c["penalized"]["score"],c["penalized"]["testMinimum"]],
                            [adjusted[selected],tests[:,selected].min()],rtol=0,atol=1e-9)
                        for index,combo in enumerate(pair["metrics"][m]["combinations"]):
                            np.testing.assert_allclose(list(combo["selectionStandardErrors"].values()),spread[:,index],rtol=0,atol=1e-9)
                        np.testing.assert_allclose([robust["selectionMinimum"],robust["testMinimum"],robust["originalPlanMinimum"],*robust["gains"].values()],
                            [floors[pick],tests[:,pick].min(),tests[:,winner].min(),*tests[:,pick]],rtol=0,atol=1e-9)
                        test=c["test"]
                        diff=losses[0][375:,m]-losses[winner][375:,m]
                        np.testing.assert_allclose([c["selectionError"],test["latent"],test["gain"],test["standardError"]],
                            [values[winner],losses[winner][375:,m].mean(),diff.mean(),diff.std(ddof=1)/np.sqrt(375)],rtol=0,atol=1e-9)
                        assert test["better"]==(diff>=1e-10).sum() and test["worse"]==(diff<=-1e-10).sum()
                        stress=c["stress"]
                        gain_stress=stress_losses[0][375:,m]-stress_losses[winner][375:,m]
                        growth=growth_losses[0][375:,m]-growth_losses[winner][375:,m]
                        noise=noise_losses[0][375:,m]-noise_losses[winner][375:,m]
                        interaction=gain_stress-growth-noise+diff
                        np.testing.assert_allclose([c["growthOnly"]["gain"],c["noiseOnly"]["gain"],c["interaction"],c["interactionStandardError"]],
                            [growth.mean(),noise.mean(),interaction.mean(),interaction.std(ddof=1)/np.sqrt(375)],rtol=0,atol=1e-9)
                        assert c["lostBenefit"]==[name for name,v in [("growthOnly",growth),("noiseOnly",noise),("stress",gain_stress)] if diff.mean()>=1e-10 and v.mean()<1e-10]
                        np.testing.assert_allclose([stress["error"],stress["gain"],stress["gainChange"]],
                            [stress_losses[winner][375:,m].mean(),gain_stress.mean(),gain_stress.mean()-diff.mean()],rtol=0,atol=1e-9)
                        assert stress["better"]==(gain_stress>=1e-10).sum() and stress["worse"]==(gain_stress<=-1e-10).sum()
                    for d in range(3):
                        keep=np.delete(np.arange(3*n),3*n-3+d)
                        masked=center[j]+x[:,keep]@np.linalg.solve(system[np.ix_(keep,keep)],link[:,keep].T)
                        for key,truth in [("latent",paths[1250:,j]),("reading",y2[1250:])]:
                            a,b=abs(masked-truth),abs(full-truth)
                            for field,values in [("without",a.mean(0)),("with",b.mean(0)),("better",(a-b>=1e-10).sum(0)),("worse",(b-a>=1e-10).sum(0)),("tied",(abs(a-b)<1e-10).sum(0))]:
                                np.testing.assert_allclose([r["scores"][d][key][field] for r in pair["metrics"]],values,rtol=0,atol=1e-9)
                    page.select_option("#issueWeek",str(18+4*n))
                    page.select_option("#traceMetric",index=1)
                    cells=page.locator("#measurementValue tbody tr").nth(6*(j-n)+4).locator("td").all_text_contents()
                    score=pair["metrics"][1]["scores"][2]
                    stress_cells=page.locator("#stressVisits tbody tr").nth(j-n).locator("td").all_text_contents()
                    factor_cells=page.locator("#factorVisits tbody tr").nth(j-n).locator("td").all_text_contents()
                    assert factor_cells[5]==format(decision["metrics"][1]["interaction"],".4f")
                    robust_cells=page.locator("#robustVisits tbody tr").nth(j-n).locator("td").all_text_contents()
                    assert robust_cells[5]==format(decision["metrics"][1]["robust"]["testMinimum"],".4f")
                    assert stress_cells[1]==format(decision["metrics"][1]["stress"]["error"],".4f")
                    assert cells[:4]==[str(h["week"]),score["omitted"],"Size",format(score["latent"]["without"],".4f")]
                page.select_option("#issueWeek","22")
                if j==4:
                    for i,v in enumerate([2,3,4,1,6]):
                        page.fill("#visitCost"+str(i),str(v))
                    rows=page.locator("#allVisitPlans tbody tr")
                    assert rows.count()==32
                    for mask,cost in enumerate([0,3,4,6,5,7,8,10]):
                        cells=rows.nth(mask).locator("td").all_text_contents()
                        assert int(cells[2])==cost and (cells[-1]=="Over budget")==(cost>6)
                    page.fill("#visitPenalty","0")
                    for row in page.locator("#penaltyVisits tbody tr").all():
                        cells=row.locator("td").all_text_contents()
                        assert cells[4]==cells[5] and cells[6]=="0.0000"
                    page.fill("#visitPenalty","0.5")
                    page.fill("#stressExtra","0.5")
                    page.fill("#sequenceBudget","10")
                    assert page.locator("#greedySchedule tbody tr").count()==4
                    assert "1 for both changes together" in page.inner_text("#visitComparison")
                    with page.expect_download() as stress_download:
                        page.click("#exportJointStudy")
                    targeted=json.loads(stress_download.value.path().read_text())
                    assert targeted["inputs"]["stressExtra"]==.5
                    schedule=targeted["sequence"]
                    balance=10
                    kept=[]
                    replay_errors=[]
                    replay_radii=[]
                    for t,visit in enumerate(schedule["visits"],1):
                        cost=[0,3,4,6,5,7,8,10][visit["mask"]]
                        balance-=cost
                        assert cost<=6 and balance>=0 and visit["remaining"]==balance and visit["cost"]==cost
                        kept.extend(3*(t-1)+m for m in range(3) if visit["mask"]&(1<<m))
                        windows=[range(a+1) for a in range(t)]
                        matrix=np.block([[covariance(a,b) for b in windows] for a in windows])+9*np.eye(3*t)
                        cross_t=np.hstack([covariance(range(t+1),a) for a in windows])[:,kept]
                        delta=np.concatenate([v[1625:]-center[a] for a,v in enumerate(observed[:t])],axis=1)[:,kept]
                        coeff=np.linalg.solve(matrix[np.ix_(kept,kept)],cross_t.T) if kept else np.zeros((0,3))
                        expected=center[t]+delta@coeff
                        variance=covariance(range(t+1),range(t+1))-cross_t@coeff
                        def check_calibration():
                            cal=schedule["calibration"]
                            assert (cal["firstFit"],cal["firstTest"],cal["fitCount"],cal["testCount"],cal["rank"])==(1626,1813,187,188,151)
                            ratio=targeted["stress"]["noise"]/targeted["inputs"]["actualNoise"]
                            readings=observed+[y2]
                            adjusted=[readings[0]]+[paths[:,i]+ratio*(readings[i]-paths[:,i]) for i in range(1,t+1)]
                            new_delta=np.concatenate([v[1625:]-center[a] for a,v in enumerate(adjusted[:t])],axis=1)[:,kept]
                            normal=abs(readings[t][1625:]-expected)
                            changed=abs(adjusted[t][1625:]-(center[t]+new_delta@coeff))
                            for axis in range(3):
                                row=cal["rows"][3*(t-1)+axis]
                                old_width=np.sort(normal[:187,axis])[150]
                                replay_radii.append(old_width)
                                replay_errors.append(np.r_[normal[187:251,axis],changed[251:,axis]])
                                new_width=np.sort(changed[:187,axis])[150]
                                nominal=1.2815515655446004*np.sqrt(variance[axis,axis]+9)
                                for key,errors_test,radius in [("original",normal,nominal),("originalFit",normal,old_width),("shift",changed,nominal),("stale",changed,old_width),("refit",changed,new_width)]:
                                    held_out=errors_test[187:,axis]
                                    assert row[key]["inside"]==sum(held_out<=radius)
                                    np.testing.assert_allclose([row[key]["width"],row[key]["intervalScore"]],[2*radius,2*radius+10*np.maximum(held_out-radius,0).mean()],atol=1e-8,rtol=0)
                        check_calibration()
                        assert page.locator("#calibrationCompare tbody tr").count()==5
                        for field,values in [("error",abs(expected-paths[1625:,t]).mean(0)),("width",2*1.2815515655446004*np.sqrt(variance.diagonal()+9))]:
                            np.testing.assert_allclose([r[field] for r in visit["metrics"]],values,rtol=0,atol=1e-9)
                    assert schedule["spent"]==10-balance and 0<len(kept)<12
                    def verify_monitor():
                        observed_errors=np.array(replay_errors).T
                        frozen=np.array(replay_radii)
                        audit=schedule["calibration"]["monitor"]
                        assert len(audit["replay"])==len(observed_errors)==188
                        alarm=None
                        for i,row in enumerate(audit["replay"]):
                            fitted=frozen if alarm is None else np.sort(observed_errors[i-32:i],axis=0)[26]
                            for name,radii in [("fixed",frozen),("adaptive",fitted)]:
                                error_now=observed_errors[i]
                                assert row[name]["inside"]==sum(error_now<=radii)
                                assert abs(row[name]["width"]-2*radii.mean())<1e-8
                                assert abs(row[name]["intervalScore"]-(2*radii+10*np.maximum(error_now-radii,0)).mean())<1e-8
                            if i>=31:
                                frequency=(observed_errors[i-31:i+1]<=frozen).mean()
                                assert abs(row["coverage"]-frequency)<1e-12
                                if alarm is None and frequency<.68:
                                    alarm=i+1
                            assert row["alarm"]==alarm
                        assert audit["alarm"]==alarm
                        assert page.locator("#monitorCompare tbody tr").count()==2
                    verify_monitor()
                    def verify_delayed():
                        d=schedule["calibration"]["monitor"]["delayed"]
                        events=[]
                        for i,values in enumerate(np.array(replay_errors).T):
                            for k,e in enumerate(values):
                                if (7*i+3*k)%5:
                                    issue=1+i//8+4*(k//3)
                                    events.append((issue+4+(3*i+k)%4,issue,i,k,e))
                        events.sort()
                        assert d["reported"]==len(events) and d["missing"]==188*12-len(events)
                        alarm=None
                        for row in d["timeline"]:
                            past=[v for v in events if v[0]<=row["week"]]
                            assert row["received"]==sum(v[0]==row["week"] for v in past)
                            if len(past)>=128:
                                coverage=sum(e<=replay_radii[k] for _,_,_,k,e in past[-128:])/128
                                assert coverage==row["coverage"]
                                if coverage<.68 and alarm is None:
                                    alarm=row["week"]
                        assert alarm==d["alarm"]
                        for method in ["fixed","adaptive"]:
                            hits=0
                            score=0
                            for arrival,issue,i,k,error in events:
                                if i<64:
                                    continue
                                radius=replay_radii[k]
                                if method=="adaptive" and alarm is not None and alarm<issue:
                                    pool=[v[4] for v in events if v[0]<issue and v[3]==k]
                                    if len(pool)>=32:
                                        radius=sorted(pool[-32:])[26]
                                hits+=int(error<=radius)
                                score+=2*radius+10*max(0,error-radius)
                            assert hits==d["totals"][method]["inside"]
                            assert abs(score-d["totals"][method]["score"])<1e-6
                        assert page.locator("#delayedCompare tbody tr").count()==2
                    verify_delayed()
                    def verify_input_replay():
                        replay=schedule["calibration"]["inputReplay"]
                        assert page.locator("#inputCompare tbody tr").count()==3
                        ratio=targeted["stress"]["noise"]/targeted["inputs"]["actualNoise"]
                        adjusted=[observed[0]]+[paths[:,u]+ratio*(observed[u]-paths[:,u]) for u in range(1,4)]
                        assert len(replay["paths"])==188
                        bank={}
                        grid=replay["feedback"]["learned"]["grid"]
                        assert page.locator("#noiseCompare tbody tr").count()==3
                        for index,case in enumerate(replay["paths"]):
                            i=1812+index
                            assert case["path"]==i+1
                            for j2,issue in enumerate(case["forecasts"]):
                                assert issue["issued"]==22+4*j2
                                allowed=[]
                                for u in range(j2+1):
                                    for m in range(3):
                                        component=3*u+m
                                        if not schedule["visits"][u]["mask"]&(1<<m) or (7*index+3*component)%5==0:
                                            continue
                                        if 4*u+(3*index+component)%4<=4*j2:
                                            allowed.append(component)
                                assert allowed==[3*u+m for u,bits in enumerate(issue["used"]) for m in range(3) if bits&(1<<m)]
                                future=range(j2+2)
                                link=np.hstack([covariance(future,range(u+1)) for u in range(j2+1)])[:,allowed]
                                weights=np.linalg.solve(matrix[np.ix_(allowed,allowed)],link.T)
                                delta=np.concatenate([adjusted[u][i]-center[u] for u in range(j2+1)])[allowed]
                                var=covariance(future,future)-link@weights
                                np.testing.assert_allclose(issue["means"],center[j2+1]+delta@weights,rtol=0,atol=1e-8)
                                np.testing.assert_allclose(issue["widths"],2*1.2815515655446004*np.sqrt(var.diagonal()+9),rtol=0,atol=1e-8)
                                for noise in grid:
                                    mat=matrix[np.ix_(allowed,allowed)]+(noise**2-9)*np.eye(len(allowed))
                                    coef=np.linalg.solve(mat,link.T)
                                    mu=center[j2+1]+delta@coef
                                    sd=np.sqrt((covariance(future,future)-link@coef).diagonal()+noise**2)
                                    bank[index,j2,noise]=(mu,sd)
                                guarded_noise=replay["feedback"]["timeline"][issue["calendarWeek"]-1]["guardedNoise"]
                                guarded_mu,guarded_sd=bank[index,j2,guarded_noise]
                                np.testing.assert_allclose(issue["guarded"]["means"],guarded_mu,atol=1e-8,rtol=0)
                                np.testing.assert_allclose(issue["guarded"]["widths"],2*1.2815515655446004*guarded_sd,atol=1e-8,rtol=0)
                                picked=replay["feedback"]["timeline"][issue["calendarWeek"]-1]["noise"]
                                mu,sd=bank[index,j2,picked]
                                np.testing.assert_allclose(issue["learned"]["means"],mu,atol=1e-8,rtol=0)
                                np.testing.assert_allclose(issue["learned"]["widths"],2*1.2815515655446004*sd,atol=1e-8,rtol=0)
                        feedback=replay["feedback"]
                        reports=[]
                        for i,case in enumerate(replay["paths"]):
                            for a in case["arrivals"]:
                                t,d=a["t"],a["d"]
                                if not t or a["available"] is None:
                                    continue
                                pred=case["forecasts"][t-1]
                                z=2*abs(adjusted[t][1812+i,d]-pred["means"][d])/pred["widths"][d]
                                reports.append((1+i//8+a["available"]-22,i,t,d,z))
                        reports.sort()
                        assert len(reports)==feedback["reported"]
                        alarm=None
                        current_noise=3
                        for row in feedback["timeline"]:
                            week=row["week"]
                            prior=[r for r in reports if r[0]<week][-128:]
                            assert row["priorCount"]==len(prior)
                            losses=[]
                            for noise in grid:
                                cost=0
                                for _,i,t,d,_ in prior:
                                    mu,sd=bank[i,t-1,noise]
                                    cost+=np.log(sd[d])+.5*((adjusted[t][1812+i,d]-mu[d])/sd[d])**2
                                losses.append(cost)
                            assert row["noise"]==(3 if len(prior)<64 else grid[np.argmin(losses)])
                            assert current_noise==row["previousNoise"]
                            gains=[0.,0.]
                            if len(prior)>=64:
                                for index,(_,i,t,d,_) in enumerate(prior):
                                    for sign,noise in [(1,current_noise),(-1,row["noise"])]:
                                        mu,sd=bank[i,t-1,noise]
                                        gains[int(index>=len(prior)//2)]+=sign*(np.log(sd[d])+.5*((adjusted[t][1812+i,d]-mu[d])/sd[d])**2)
                            np.testing.assert_allclose(gains,row["gains"],rtol=0,atol=1e-8)
                            if min(gains)>0 and sum(gains)>=2:
                                current_noise=row["noise"]
                            assert row["guardedNoise"]==current_noise
                            for d in range(3):
                                pool=[r[-1] for r in reports if r[0]<week and r[3]==d][-32:]
                                factor=max(1,sorted(pool)[26]) if alarm and len(pool)==32 else 1
                                assert abs(factor-row["factors"][d])<1e-8
                            past=[r[-1] for r in reports if r[0]<=week][-128:]
                            if len(past)==128 and sum(z<=1 for z in past)/128<.68 and not alarm:
                                alarm=week
                        assert alarm==feedback["alarm"]
                        for i,case in enumerate(replay["paths"]):
                            for issue in case["forecasts"]:
                                week=1+i//8+issue["issued"]-22
                                assert issue["calendarWeek"]==week
                                factors=feedback["timeline"][week-1]["factors"]
                                np.testing.assert_allclose(issue["adaptiveWidths"],np.array(issue["widths"])*factors,rtol=0,atol=1e-8)
                        assert page.locator("#feedbackCompare tbody tr").count()==2
                        temp=schedule["calibration"]["temporary"]
                        assert page.locator("#temporaryCompare tbody tr").count()==3
                        assert page.locator("#temporaryWeeks tbody tr").count()==len(temp["decisions"])
                        temp_losses=[]
                        for i,case in enumerate(temp["paths"]):
                            entry=1+i//8
                            idx=1812+i
                            measurements=[paths[idx,u]+(ratio if 11<=entry+4*u<19 else 1)*(observed[u][idx]-paths[idx,u]) for u in range(4)]
                            for j2,issue in enumerate(case["forecasts"]):
                                allowed=[3*u+d for u,mask in enumerate(issue["used"]) for d in range(3) if mask&(1<<d)]
                                future=range(j2+2)
                                link=np.hstack([covariance(future,range(u+1)) for u in range(j2+1)])[:,allowed]
                                delta=np.concatenate([measurements[u]-center[u] for u in range(j2+1)])[allowed]
                                decision=temp["decisions"][issue["calendarWeek"]-1]
                                for a in case["arrivals"]:
                                    if a["available"] is None or a["t"]!=j2+1:
                                        continue
                                    d=a["d"]
                                    costs=[]
                                    for level in grid:
                                        coef=np.linalg.solve(matrix[np.ix_(allowed,allowed)]+(level**2-9)*np.eye(len(allowed)),link.T)
                                        mu=(center[j2+1]+delta@coef)[d]
                                        variance=(covariance(future,future)-link@coef)[d,d]+level**2
                                        costs.append(.5*(np.log(variance)+(measurements[j2+1][d]-mu)**2/variance))
                                    temp_losses.append((entry+a["available"]-22,i,j2,d,costs))
                                for model,sd in [(issue,3),(issue["learned"],decision["noise"]),(issue["guarded"],decision["guardedNoise"]),(issue["recent"],decision["recentNoise"]),(issue["windowed"],decision["windowNoise"])]:
                                    coef=np.linalg.solve(matrix[np.ix_(allowed,allowed)]+(sd**2-9)*np.eye(len(allowed)),link.T)
                                    np.testing.assert_allclose(model["means"],center[j2+1]+delta@coef,rtol=0,atol=1e-8)
                        temp_losses.sort()
                        for decision in temp["decisions"]:
                            prior=np.array([x[-1] for x in temp_losses if x[0]<decision["week"]][-128:])
                            assert len(prior)==decision["priorCount"]
                            recent_loss=prior[-48:].sum(0) if len(prior) else np.zeros(len(grid))
                            assert abs(decision["recentGain"]-(recent_loss[0]-recent_loss.min()))<1e-8
                            size=len(prior)
                            gain=0
                            if len(prior)>=48:
                                for tail in [24,48,72,96]:
                                    if len(prior)-tail<24:
                                        continue
                                    improvement=prior.sum(0).min()-prior[:-tail].sum(0).min()-prior[-tail:].sum(0).min()
                                    if improvement>=3 and improvement>gain:
                                        gain,size=improvement,tail
                            assert size==decision["windowCount"] and abs(gain-decision["splitGain"])<1e-8
                            choice=3
                            if len(prior)>=48:
                                summed=prior[-size:].sum(0)
                                if summed[0]-summed.min()>=3:
                                    choice=grid[summed.argmin()]
                            assert choice==decision["windowNoise"]
                    verify_input_replay()
                    page.select_option("#interruptionWeeks","2")
                    assert "11 through 12" in page.inner_text("#hospitalResults")
                    with page.expect_download() as short_download:
                        page.click("#exportJointStudy")
                    short_report=json.loads(short_download.value.path().read_text())
                    assert short_report["sequence"]["calibration"]["temporary"]["recovery"]==13
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",short_report)
                    page.select_option("#reportDelayWeeks","0")
                    with page.expect_download() as immediate_download:
                        page.click("#exportJointStudy")
                    immediate=json.loads(immediate_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",immediate)
                    quick=immediate["sequence"]["calibration"]["temporary"]
                    slow=short_report["sequence"]["calibration"]["temporary"]
                    assert quick["delayLimit"]==0 and quick["timing"]["usable"]>slow["timing"]["usable"]
                    assert quick["timing"]["missing"]==slow["timing"]["missing"]
                    assert str(quick["timing"]["usable"])+" reached" in page.inner_text("#reportTiming")
                    assert immediate["sequence"]["calibration"]["inputReplay"]==short_report["sequence"]["calibration"]["inputReplay"]
                    page.select_option("#monitorDelayWeeks","3")
                    with page.expect_download() as separate_download:
                        page.click("#exportJointStudy")
                    separate=json.loads(separate_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",separate)
                    mixed=separate["sequence"]["calibration"]["temporary"]
                    assert not mixed["linked"] and mixed["delayLimit"]==0 and mixed["monitorLimit"]==3
                    assert mixed["timing"]==slow["timing"]
                    for a,b in zip(mixed["paths"],quick["paths"],strict=True):
                        for x,y in zip(a["forecasts"],b["forecasts"],strict=True):
                            assert x["means"]==y["means"] and x["used"]==y["used"]
                    page.select_option("#monitorDelayWeeks","")
                    page.select_option("#reportDelayWeeks","3")
                    page.fill("#expediteSlots","4")
                    page.locator("#expediteSlots").press("Tab")
                    for rule in ("gain","queue"):
                        page.select_option("#expediteRule",rule)
                        with page.expect_download() as exp_download:
                            page.click("#exportJointStudy")
                        exp_report=json.loads(exp_download.value.path().read_text())
                        assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",exp_report)
                        exp_plan=exp_report["sequence"]["calibration"]["temporary"]
                        assert exp_plan["timing"]==slow["timing"]
                        expedited=exp_plan["expedited"]
                        assert expedited["rule"]==rule and expedited["slots"]==4
                        assert expedited["chosen"] and page.inner_text("#expediteSummary").startswith(str(len(expedited["chosen"]))+" of ")
                        for week in set(o["week"] for o in expedited["chosen"]):
                            assert sum(o["week"]==week for o in expedited["chosen"])<=4
                    page.fill("#expediteSlots","0")
                    page.locator("#expediteSlots").press("Tab")
                    page.select_option("#expediteRule","gain")
                    page.select_option("#interruptionWeeks","8")
                    widths=[]
                    accuracy_rows=[]
                    validation_losses={}
                    hospital_losses={}
                    interval_vectors={}
                    deviations=np.concatenate([v[1000:]-center[a] for a,v in enumerate(observed[:4])],axis=1)
                    for masks in product(range(5),repeat=4):
                        spent=sum([0,3,4,6,5][mask] for mask in masks)
                        if spent>10:
                            continue
                        total=0
                        selected=[]
                        errors_by_path=np.zeros(1000)
                        interval_vectors[masks]=[]
                        for t,mask in enumerate(masks,1):
                            selected.extend(3*(t-1)+m for m in range(3) if mask&(1<<m))
                            future=range(t+1)
                            link=np.hstack([covariance(future,range(i+1)) for i in range(t)])[:,selected]
                            var=covariance(future,future)+9*np.eye(3)
                            if selected:
                                var-=link@np.linalg.solve(matrix[np.ix_(selected,selected)],link.T)
                            total+=2*1.2815515655446004*np.sqrt(var.diagonal()).sum()
                            interval_vectors[masks].extend(2*1.2815515655446004*np.sqrt(var.diagonal()))
                            pred=center[t]+deviations[:,selected]@np.linalg.solve(matrix[np.ix_(selected,selected)],link.T) if selected else center[t]
                            errors_by_path+=abs(pred-paths[1000:,t]).sum(1)/12
                        validation_losses[masks]=errors_by_path[:250]
                        hospital_losses[masks]=errors_by_path[625:]
                        accuracy_rows.append((errors_by_path[250:625].mean(),spent,masks,errors_by_path[625:].mean()))
                        widths.append((total/12,spent,masks))
                    optimum=schedule["optimal"]
                    accurate=schedule["accuracy"]
                    loss,cost,chosen_schedule,test_loss=min(accuracy_rows)
                    assert abs(accurate["selectionError"]-loss)<1e-9 and cost==accurate["spent"]
                    assert chosen_schedule==tuple(v["mask"] for v in accurate["visits"])
                    assert abs(test_loss-np.mean([m["error"] for v in accurate["visits"] for m in v["metrics"]]))<1e-9
                    assert page.locator("#accuracySchedule tbody tr").count()==4
                    gate=schedule["gate"]
                    gains_validation=validation_losses[min(widths)[2]]-validation_losses[chosen_schedule]
                    se_validation=gains_validation.std(ddof=1)/np.sqrt(250)
                    np.testing.assert_allclose([gate["gain"],gate["standardError"]],[gains_validation.mean(),se_validation],rtol=0,atol=1e-9)
                    assert gate["choice"]==("accuracy" if gains_validation.mean()>se_validation+1e-10 else "optimal")
                    assert page.inner_text("#scheduleGate b")==("minimum selection error" if gate["choice"]=="accuracy" else "minimum predicted interval width")
                    assert len(widths)==schedule["evaluated"]
                    assert abs(min(widths)[0]-optimum["width"])<1e-9
                    assert tuple(v["mask"] for v in optimum["visits"])==min(widths)[2]
                    assert optimum["spent"]==min(widths)[1]
                    assert page.locator("#optimalSchedule tbody tr").count()==4
                    fixed=schedule[gate["choice"]]
                    assert page.locator("#disruptionStudy details").count()==4
                    assert page.locator("#scheduleRecovery tbody tr").count()==sum(bool(v["mask"]) for v in fixed["visits"])
                    for start,case in enumerate(schedule["disruptions"]):
                        assert case["spent"]==fixed["spent"]-fixed["visits"][start]["cost"]
                        assert case["remaining"]==10-case["spent"]
                        recovered=case["recovery"]
                        before=tuple(v["mask"] for v in fixed["visits"][:start])+(0,)
                        options=[entry for entry in widths if entry[2][:start+1]==before]
                        masks_after=tuple(v["mask"] for v in recovered["visits"])
                        assert masks_after[:start+1]==before
                        if case["mask"]:
                            assert masks_after==min(options)[2]
                            assert abs(recovered["width"]-min(options)[0])<1e-9
                        else:
                            assert not recovered["changed"]
                        left=10
                        for v in recovered["visits"]:
                            left-=[0,3,4,6,5][v["mask"]]
                            assert v["remaining"]==left>=0
                        assert recovered["spent"]==10-left
                        for scenario in ["baseline","outage","noise","both","replanned","replannedNoise"]:
                            included=[]
                            features=[]
                            losses=[]
                            active_visits=recovered["visits"] if scenario.startswith("replanned") else fixed["visits"]
                            for j2,visit2 in enumerate(active_visits):
                                measured=observed[j2][1625:]
                                true=paths[1625:,j2]
                                scale=7/3 if scenario in ("noise","both","replannedNoise") and j2>=start else 1
                                features.append(true+scale*(measured-true)-center[j2])
                                if scenario not in ("outage","both") or j2!=start:
                                    included.extend(3*j2+d for d in range(3) if visit2["mask"]&(1<<d))
                                link2=np.hstack([covariance(range(j2+2),range(u+1)) for u in range(j2+1)])[:,included]
                                prediction=center[j2+1]
                                if included:
                                    prediction=prediction+np.concatenate(features,axis=1)[:,included]@np.linalg.solve(matrix[np.ix_(included,included)],link2.T)
                                losses.append(abs(prediction-paths[1625:,j2+1]).mean())
                            np.testing.assert_allclose([v[scenario] for v in case["visits"]],losses,rtol=0,atol=1e-9)
                            assert abs(case["average"][scenario]-np.mean(losses))<1e-9
                        cells=page.locator("#disruptionStudy > div > table > tbody > tr").nth(2*start).locator("td").all_text_contents()
                        assert cells[-1]==format(case["average"]["both"],".4f")
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",targeted)
                    for jcap,cap in enumerate(["","-1","4","-1"]):
                        page.select_option("#visitCap"+str(jcap),cap)
                    with page.expect_download() as repeated_download:
                        page.click("#exportJointStudy")
                    repeated_report=json.loads(repeated_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",repeated_report)
                    repeated=repeated_report["sequence"]["repeated"]
                    initial=tuple(v["mask"] for v in fixed["visits"])
                    current_masks=initial
                    def fits(mask,cap):
                        return mask==0 if cap==-1 else [0,3,4,6,5][mask]<=cap
                    caps=[6,-1,4,-1]
                    for t,cap in enumerate(caps):
                        decision=repeated["decisions"][t]
                        assert decision["expected"]==current_masks[t]
                        if not fits(current_masks[t],cap):
                            current_masks=min(w for w in widths if w[2][:t]==current_masks[:t] and fits(w[2][t],cap))[2]
                        assert tuple(decision["after"])==current_masks
                    skipped=tuple(v if fits(v,cap) else 0 for v,cap in zip(initial,caps))
                    scores_by_mask={item[2]:item[3] for item in accuracy_rows}
                    assert abs(repeated["gain"]-(scores_by_mask[skipped]-scores_by_mask[current_masks]))<1e-9
                    assert page.locator("#repeatedResults tbody tr").count()==4
                    for jcap in range(4):
                        page.select_option("#visitCap"+str(jcap),"")
                    page.fill("#hospitalSlots","133")
                    page.fill("#hospitalBudget","1100")
                    page.locator("#hospitalBudget").press("Tab")
                    with page.expect_download() as hospital_download:
                        page.click("#exportJointStudy")
                    hospital_report=json.loads(hospital_download.value.path().read_text())
                    hospital=hospital_report["sequence"]["hospital"]
                    assert hospital["hospitalSlots"]==133 and hospital["hospitalBudget"]==1100
                    assert page.locator("#hospitalDemand tbody tr").count()==4
                    for policy in ["rotation","fixed"]:
                        run_h=hospital[policy]
                        schedules=[initial]*375
                        denied=[0]*375
                        cursor=0
                        available=1100
                        for t,summary in enumerate(run_h["rounds"]):
                            asks=[i for i,s in enumerate(schedules) if s[t]]
                            if policy=="rotation":
                                asks.sort(key=lambda i:(-denied[i],(i-cursor)%375))
                            assert summary["opening"]==available
                            accepted=[]
                            reasons=[0,0,0,0]
                            for i in asks:
                                price=[0,3,4,6,5][schedules[i][t]]
                                code=int(len(accepted)>=133)+2*int(available<price)
                                reasons[code]+=1
                                if code==0:
                                    available-=price
                                    accepted.append(i)
                                    cursor=(i+1)%375
                                    continue
                                denied[i]+=1
                                prefix=schedules[i][:t]+(0,)
                                schedules[i]=min(w for w in widths if w[2][:t+1]==prefix)[2]
                            assert summary["requested"]==len(asks) and summary["remaining"]==available
                            assert [summary[k] for k in ("served","slotDenied","budgetDenied","bothDenied")]==reasons
                            assert summary["denied"]==sum(reasons[1:])
                            assert summary["spent"]==sum([0,3,4,6,5][s[t]] for s in schedules)
                        assert [tuple(c["masks"]) for c in run_h["cases"]]==schedules
                        assert [c["denied"] for c in run_h["cases"]]==denied
                        summary_cells=page.locator("#hospitalCompare tbody tr").nth(int(policy=="fixed")).locator("td").all_text_contents()
                        assert int(summary_cells[3])==sum(c["spent"] for c in run_h["cases"])
                        assert int(summary_cells[2])==sum(bool(denied[i]) and not any(s) for i,s in enumerate(schedules))
                        for i,s in enumerate(schedules):
                            assert abs(np.mean(run_h["cases"][i]["errors"])-hospital_losses[s][i])<1e-9
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",hospital_report)
                    page.fill("#arrivalWeeks","6")
                    page.fill("#hospitalSlots","65")
                    page.click("#weeklyCapacity summary")
                    limits={7:20,8:0,9:95}
                    for day,limit in limits.items():
                        field=page.locator("#weekSlots"+str(day))
                        field.fill(str(limit))
                        field.press("Tab")
                    page.check("#useOperating")
                    page.click("#operatingPanel summary")
                    for key,value in [("operators5",0),("scanners6",1),("hours6",4),("minutes10",70)]:
                        field=page.locator("#resource"+key)
                        field.fill(str(value))
                        field.press("Tab")
                    limits.update({5:0,6:40,10:60})
                    with page.expect_download() as stagger_download:
                        page.click("#exportJointStudy")
                    stagger=json.loads(stagger_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",stagger)
                    assert page.locator("#hospitalDemand tbody tr").count()==18
                    for policy in ["fixed","rotation"]:
                        run_h=stagger["sequence"]["hospital"][policy]
                        schedules=[initial]*375
                        denied=[0]*375
                        cursor=0
                        available=1100
                        dates=[[1+(137*i%375)*6//375+4*t for t in range(4)] for i in range(375)]
                        assert [c["calendarWeeks"] for c in run_h["cases"]]==dates
                        for day,rnd in enumerate(run_h["rounds"],1):
                            due={i:weeks.index(day) for i,weeks in enumerate(dates) if day in weeks}
                            asks=[i for i,t in due.items() if schedules[i][t]]
                            if policy=="rotation":
                                asks.sort(key=lambda i:(-denied[i],(i-cursor)%375))
                            accepted=[]
                            for i in asks:
                                t=due[i]
                                price=[0,3,4,6,5][schedules[i][t]]
                                if len(accepted)<limits.get(day,65) and available>=price:
                                    available-=price
                                    cursor=(i+1)%375
                                    accepted.append(i)
                                else:
                                    denied[i]+=1
                                    prefix=schedules[i][:t]+(0,)
                                    schedules[i]=min(w for w in widths if w[2][:t+1]==prefix)[2]
                            expected_groups=[dict(gestationalWeek=22+4*t,due=list(due.values()).count(t),
                                requested=sum(due[i]==t for i in asks),served=sum(due[i]==t for i in accepted)) for t in sorted(set(due.values()))]
                            assert rnd["calendarWeek"]==day and rnd["groups"]==expected_groups and rnd["remaining"]==available
                            assert rnd["slots"]==limits.get(day,65) and rnd["unused"]==rnd["slots"]-len(accepted)
                            resource=rnd["resources"]
                            assert resource["capacity"]==min(resource["operators"],resource["scanners"])*resource["days"]*(60*resource["hours"]//resource["minutes"])
                            if day==5: assert resource["limiting"]==["Operators"]
                            if day==6: assert resource["limiting"]==["Scanners"]
                            if policy=="rotation":
                                assert page.locator("#hospitalDemand tbody tr").nth(day-1).locator("td").nth(1).inner_text()==str(rnd["slots"])
                        assert [tuple(c["masks"]) for c in run_h["cases"]]==schedules
                        for i,s in enumerate(schedules):
                            assert abs(np.mean(run_h["cases"][i]["errors"])-hospital_losses[s][i])<1e-9
                    page.fill("#arrivalWeeks","1")
                    assert "inactive" in page.inner_text("#weeklyInputs")
                    page.fill("#arrivalWeeks","6")
                    assert page.input_value("#weekSlots8")=="0"
                    page.click("#clearWeeklySlots")
                    assert page.input_value("#weekSlots8")==""
                    assert page.locator("#hospitalDemand tbody tr").nth(7).locator("td").nth(1).inner_text()=="65"
                    for key,value in [("shiftMinutes0",360),("stagger0",180),("breakMinutes0",30),("extraMinutes0",45)]:
                        field=page.locator("#resource"+key)
                        field.fill(str(value))
                        field.press("Tab")
                    for key,value in [("oddSkills0",1),("evenSkills0",6),("oddSkills1",0)]:
                        field=page.locator("#resource"+key)
                        field.fill(str(value))
                        field.press("Tab")
                    with page.expect_download() as skill_download:
                        page.click("#exportJointStudy")
                    skill_report=json.loads(skill_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",skill_report)
                    skill_h=skill_report["sequence"]["hospital"]
                    for variant in [skill_h]+[skill_h[v] for v in ["tightest","single","repacked","retained"]]:
                        for order in ["fixed","rotation"]:
                            skill_bookings=0
                            for rnd in variant[order]["rounds"]:
                                odd=0 if rnd["calendarWeek"]==1 else 1
                                assert rnd["resources"]["oddSkills"]==odd
                                for booking in rnd["bookings"]:
                                    allowed=odd if booking["pair"]%2 else 6
                                    assert booking["mask"] & allowed == booking["mask"]
                                    skill_bookings+=1
                            assert skill_bookings>0
                    for key,value in [("oddSkills1",""),("oddSkills0",7),("evenSkills0",7)]:
                        field=page.locator("#resource"+key)
                        field.fill(str(value))
                        field.press("Tab")
                    for key,value in [("operators0","3"),("scanners0","3"),("operatorSkills0","1, 7, 7"),("scannerSkills0","7, 2, 4"),("operatorSkills1","0,7,7")]:
                        field=page.locator("#resource"+key)
                        field.fill(value)
                        field.press("Tab")
                    with page.expect_download() as profile_download:
                        page.click("#exportJointStudy")
                    profile_report=json.loads(profile_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",profile_report)
                    profile_h=profile_report["sequence"]["hospital"]
                    for variant in [profile_h]+[profile_h[v] for v in ["tightest","single","repacked","retained"]]:
                        for order in ["fixed","rotation"]:
                            seen_pairs=set()
                            for rnd in variant[order]["rounds"]:
                                first_code=0 if rnd["calendarWeek"]==1 else 1
                                assert rnd["resources"]["operatorSkills"]==[first_code,7,7]
                                assert rnd["resources"]["scannerSkills"]==[7,2,4]
                                for booking in rnd["bookings"]:
                                    seen_pairs.add(booking["pair"])
                                    assert booking["mask"]==[first_code,2,4][booking["pair"]-1]
                            assert seen_pairs
                    for key,value in [("scannerOrder0","2,1"),("operatorOrder1","3,2,1")]:
                        field=page.locator("#resource"+key)
                        field.fill(value)
                        field.press("Tab")
                    with page.expect_download() as roster_download:
                        page.click("#exportJointStudy")
                    roster_report=json.loads(roster_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",roster_report)
                    roster_h=roster_report["sequence"]["hospital"]
                    roster_rows=[]
                    for rnd in roster_h["rotation"]["rounds"]:
                        staffing=[3,2,1] if rnd["calendarWeek"]==1 else [1,2,3]
                        equipment=[1] if rnd["calendarWeek"]==6 else [2,1,3]
                        assert rnd["resources"]["scannerOrder"]==equipment
                        assert rnd["resources"].get("operatorOrder",[1,2,3])==staffing
                        for job in rnd["bookings"]:
                            pos=job["pair"]-1
                            roster_rows.append([staffing[pos],equipment[pos]])
                    assert roster_rows
                    assert page.locator(".bookingDetails").first.locator("tbody tr").evaluate_all("rows=>rows.map(r=>Array.from(r.cells).slice(-2).map(c=>Number(c.textContent)))")==roster_rows
                    for key,value in [("scannerOrder0",""),("operatorOrder1",""),("operatorSkills1",""),("operatorSkills0",""),("scannerSkills0",""),("operators0","2"),("scanners0","2")]:
                        field=page.locator("#resource"+key)
                        field.fill(value)
                        field.press("Tab")
                    with page.expect_download() as timed_download:
                        page.click("#exportJointStudy")
                    timed_report=json.loads(timed_download.value.path().read_text())
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",timed_report)
                    for index,policy in enumerate(["rotation","fixed"]):
                        rounds=timed_report["sequence"]["hospital"][policy]["rounds"]
                        assert sum(r["durationDenied"] for r in rounds)>0
                        assert page.locator(".bookingDetails").nth(index).locator("tbody tr").count()==sum(r["served"] for r in rounds)
                        for rnd in rounds:
                            res=rnd["resources"]
                            ends={}
                            assert len(rnd["bookings"])==rnd["served"]
                            for b in sorted(rnd["bookings"],key=lambda v:v["start"]):
                                day,pair=b["day"],b["pair"]
                                assert 1<=day<=res["days"] and 1<=pair<=min(res["operators"],res["scanners"])
                                start=0 if pair%2 else 180
                                stop=min(res["hours"]*60,start+360)
                                pause=start+(stop-start-30)//2
                                assert ends.get((day,pair),start)<=b["start"]<b["end"]<=stop
                                assert b["end"]<=pause or b["start"]>=pause+30
                                assert b["end"]-b["start"]==res["minutes"]+45*(bin(b["mask"]).count("1")-1)
                                ends[day,pair]=b["end"]
                    timed_hospital=timed_report["sequence"]["hospital"]
                    assert page.locator("#placementCompare tbody tr").count()==4
                    for idx,policy in enumerate(["rotation","fixed"]):
                        for tight in [False,True]:
                            run=(timed_hospital["tightest"] if tight else timed_hospital)[policy]
                            short_minutes=0
                            for rnd in run["rounds"]:
                                res=rnd["resources"]
                                windows=[]
                                for day in range(1,res["days"]+1):
                                    for pair in range(1,min(res["operators"],res["scanners"])+1):
                                        begin=0 if pair%2 else 180
                                        end=min(res["hours"]*60,begin+360)
                                        mid=begin+(end-begin-30)//2
                                        if end-begin>30:
                                            windows.extend([[day,pair,begin,mid],[day,pair,mid+30,end]])
                                for b in rnd["bookings"]:
                                    duration=res["minutes"]+45*(bin(b["mask"]).count("1")-1)
                                    fit=min((w for w in windows if w[3]-w[2]>=duration),
                                        key=lambda w:((w[3]-w[2]) if tight else 0,w[0],w[2],w[1]))
                                    assert [b["day"],b["pair"],b["start"],b["end"]]==fit[:3]+[fit[2]+duration]
                                    fit[2]+=duration
                                unused=sum(w[3]-w[2] for w in windows if w[3]-w[2]<res["minutes"])
                                assert unused==rnd["shortMinutes"]
                                short_minutes+=unused
                            cells=page.locator("#placementCompare tbody tr").nth(2*idx+int(tight)).locator("td").all_text_contents()
                            assert int(cells[4])==short_minutes and int(cells[3])==sum(r["served"] for r in run["rounds"])
                    for mode,table in [("repacked","provisionalCompare"),("single","singleCompare")]:
                      for idx,policy in enumerate(["rotation","fixed"]):
                        run=timed_hospital[mode][policy]
                        events=[e for r in run["rounds"] for e in r["revisions"]]
                        total=sum(r["served"] for r in run["rounds"])
                        baseline=sum(r["served"] for r in timed_hospital["tightest"][policy]["rounds"])
                        cells=page.locator(f"#{table} tbody tr").nth(idx).locator("td").all_text_contents()
                        assert list(map(int,cells[1:7]))==[len(events),sum(len(e["moves"]) for e in events),total,total-baseline,run["unserved"],run["spent"]]
                        for rnd in run["rounds"]:
                            booked_paths=[b["path"] for b in rnd["bookings"]]
                            assert len(booked_paths)==len(set(booked_paths))==rnd["served"]<=rnd["slots"]
                            assert rnd["spent"]==sum([0,3,4,6,5,7,8,10][b["mask"]] for b in rnd["bookings"])
                            ends={}
                            res=rnd["resources"]
                            for b in sorted(rnd["bookings"],key=lambda b:b["start"]):
                                key=b["day"],b["pair"]
                                begin=0 if b["pair"]%2 else 180
                                end=min(res["hours"]*60,begin+360)
                                mid=begin+(end-begin-30)//2
                                assert ends.get(key,begin)<=b["start"]<b["end"]<=end
                                assert b["end"]<=mid or b["start"]>=mid+30
                                assert b["end"]-b["start"]==res["minutes"]+45*(bin(b["mask"]).count("1")-1)
                                ends[key]=b["end"]
                    for idx,policy in enumerate(["rotation","fixed"]):
                        records=[{c["path"]:c["masks"] for c in timed_hospital[m][policy]["cases"]} for m in ["single","repacked"]]
                        a,b=records
                        gained=[p for p in a if any(a[p]) and not any(b[p])]
                        lost=[p for p in a if any(b[p]) and not any(a[p])]
                        changed=[p for p in a if a[p]!=b[p]]
                        assert timed_hospital["accessChanges"][policy]==dict(gained=gained,lost=lost,changed=changed)
                        cells=page.locator("#accessChanges tbody tr").nth(idx).locator("td").all_text_contents()
                        assert cells[1:]==[str(len(changed)),", ".join(map(str,gained)) or "None",", ".join(map(str,lost)) or "None"]
                    for idx,policy in enumerate(["rotation","fixed"]):
                        original_schedule=timed_hospital["repacked"][policy]
                        matched=timed_hospital["retained"][policy]
                        assert original_schedule["cases"]==matched["cases"]
                        counts=[sum(len(e["moves"]) for r in run["rounds"] for e in r["revisions"]) for run in [original_schedule,matched]]
                        cells=page.locator("#retainedCompare tbody tr").nth(idx).locator("td").all_text_contents()
                        assert list(map(int,cells[1:]))==counts+[0]
                    for idx,policy in enumerate(["rotation","fixed"]):
                        prior_run=timed_hospital["retained"][policy]
                        first_run=timed_hospital["firstAccess"][policy]
                        paired_counts=[(sum(map(bool,x["masks"])),sum(map(bool,y["masks"]))) for x,y in zip(prior_run["cases"],first_run["cases"],strict=True)]
                        cells=page.locator("#firstAccessCompare tbody tr").nth(idx).locator("td").all_text_contents()
                        assert list(map(int,cells[1:6]))==[sum(a==0<b for a,b in paired_counts),sum(b==0<a for a,b in paired_counts),sum(a>b for a,b in paired_counts),sum(b-a for a,b in paired_counts),first_run["spent"]-prior_run["spent"]]
                        previously_served=set()
                        for rnd in first_run["rounds"]:
                            repeat_flags=[b["path"] in previously_served for b in rnd["bookings"]]
                            assert repeat_flags==sorted(repeat_flags)
                            previously_served.update(b["path"] for b in rnd["bookings"])
                    for idx,policy in enumerate(["rotation","fixed"]):
                        first_run=timed_hospital["firstAccess"][policy]
                        follow_run=timed_hospital["followUp"][policy]
                        coverage=[]
                        for threshold in (1,2,3):
                            old_set,new_set=[{c["path"] for c in run["cases"] if sum(map(bool,c["masks"]))>=threshold} for run in (first_run,follow_run)]
                            coverage.extend([len(new_set-old_set),len(old_set-new_set)])
                        cells=page.locator("#followUpCompare tbody tr").nth(idx).locator("td").all_text_contents()
                        assert list(map(int,cells[1:8]))==coverage+[follow_run["spent"]-first_run["spent"]]
                        assert abs(float(cells[8])-(follow_run["meanError"]-first_run["meanError"]))<0.000051
                    for idx,policy in enumerate(["rotation","fixed"]):
                        plan=timed_hospital["coveragePlan"][policy]
                        baseline_cases=timed_hospital["firstAccess"][policy]["cases"]
                        trial_cases=timed_hospital["followUp"][policy]["cases"]
                        improving=False
                        loses=False
                        for original_case,trial_case in zip(baseline_cases,trial_cases,strict=True):
                            assert original_case["path"]==trial_case["path"]
                            for end in range(1,len(original_case["masks"])+1):
                                old_count,new_count=[min(2,sum(map(bool,c["masks"][:end]))) for c in (original_case,trial_case)]
                                loses |= new_count<old_count
                            improving |= new_count>old_count
                        adopt=improving and not loses
                        assert plan["selected"]==("followUp" if adopt else "firstAccess")
                        cells=page.locator("#coveragePlan tbody tr").nth(idx).locator("td").all_text_contents()
                        assert cells[1]==("Second visit" if adopt else "First visit")
                        assert int(cells[3])==len(plan["delayed"])
                    def check_interval_widths():
                        histories=timed_hospital["measurementHistories"]
                        assert page.locator("#measurementDetails details").count()==len(histories)>0
                        omission_count=0
                        for key,history in histories.items():
                            weekly_codes=tuple(map(int,key.split(",")))
                            full=np.array(interval_vectors[weekly_codes])
                            np.testing.assert_allclose(full,history["widths"],rtol=0,atol=1e-9)
                            assert len(history["omissions"])==sum(bin(code).count("1") for code in weekly_codes)
                            for omission in history["omissions"]:
                                omission_count+=1
                                t_index=([timed_report["updateWeek"]]+history["weeks"]).index(omission["week"])
                                without=list(weekly_codes)
                                bit=1<<["Head","Abdomen","Femur"].index(omission["measurement"])
                                assert without[t_index]&bit
                                without[t_index]-=bit
                                delta=np.array(interval_vectors[tuple(without)])-full
                                np.testing.assert_allclose(delta,omission["increase"],rtol=0,atol=1e-9)
                                assert abs(delta[t_index*3:].mean()-omission["meanLater"])<1e-9
                        assert omission_count>0
                        for idx,policy in enumerate(["rotation","fixed"]):
                            vectors=[np.array([interval_vectors[tuple(c["masks"])] for c in timed_hospital[mode][policy]["cases"]]) for mode in ["firstAccess","followUp"]]
                            delta=vectors[1]-vectors[0]
                            cells=page.locator("#measurementCompare tbody tr").nth(idx).locator("td").all_text_contents()
                            assert list(map(int,cells[1:]))==[int((delta>1e-9).any(axis=1).sum()),int((delta< -1e-9).any(axis=1).sum())]
                    check_interval_widths()
                    def check_additions():
                        for idx,order in enumerate(["rotation","fixed"]):
                            plan=timed_hospital["additions"][order]
                            cells=page.locator("#additionCompare tbody tr").nth(idx).locator("td").all_text_contents()
                            assert list(map(int,cells[1:5]))==[plan["eligible"],len(plan["chosen"]),sum(o["price"] for o in plan["chosen"]),plan["remaining"]]
                        config=dict(timed_report["inputs"],hospitalBudget=3750,hospitalSlots=65,operatingResources={"usual":dict(operators=2,scanners=2,days=5,hours=8,minutes=30,extraMinutes=0),"weeks":{}})
                        test_h=page.evaluate("x=>jointCohort(x).sequence.hospital",config)
                        total_added=0
                        for order in ["rotation","fixed"]:
                            cases_by_path={c["path"]:c for c in test_h["firstAccess"][order]["cases"]}
                            for option in test_h["additions"][order]["chosen"]:
                                total_added+=1
                                c=cases_by_path[option["path"]]
                                updated=list(c["masks"])
                                updated[c["calendarWeeks"].index(option["calendarWeek"])]=option["mask"]
                                gain=np.array(interval_vectors[tuple(c["masks"])])-interval_vectors[tuple(updated)]
                                assert min(gain)>=-1e-9 and abs(gain.mean()-option["gain"])<1e-9
                        assert total_added>0
                    check_additions()
                    shared_scores={}
                    for pair,decision in zip(targeted["omissions"],targeted["visitDecisions"]):
                        for metric,choice in zip(pair["metrics"],decision["metrics"]):
                            scores=[]
                            for combo in metric["combinations"]:
                                scores.append(min(v-(1 if key=="stress" else .5)*combo["selectionStandardErrors"][key]
                                    for key,v in combo["selectionGains"].items()))
                            costs=[0,3,4,6,5,7,8,10]
                            best=max(scores[:5])
                            picked=min([i for i in range(5) if best-scores[i]<1e-10],key=lambda i:(costs[i],i))
                            assert choice["penalized"]["mask"]==picked
                            assert abs(choice["penalized"]["score"]-scores[picked])<1e-10
                            shared_scores.setdefault(pair["issued"],[]).append((scores,picked,metric))
                    for visit in targeted["sharedVisits"]:
                        targets=shared_scores[visit["issued"]]
                        means=np.mean([s for s,_,_ in targets],axis=0)
                        selected=min([i for i in range(5) if max(means[:5])-means[i]<1e-10],key=lambda i:(costs[i],i))
                        union=int(np.bitwise_or.reduce([i for _,i,_ in targets]))
                        assert visit["mask"]==selected and visit["cost"]==costs[selected]
                        assert visit["union"]=={"mask":union,"cost":costs[union],"affordable":costs[union]<=6}
                        assert abs(visit["score"]-means[selected])<1e-10
                        assert len(visit["outcomes"])==len(targets)
                        for (_,i,metric),outcome in zip(targets,visit["outcomes"]):
                            def minimum(index):
                                combo=metric["combinations"][index]
                                return min(combo[key]["gain"] for key in ["test","growthOnly","noiseOnly","stress"])
                            assert abs(outcome["change"]-(minimum(selected)-minimum(i)))<1e-10
                        page.select_option("#issueWeek",str(visit["issued"]))
                        assert page.locator("#sharedVisit tbody tr").count()==len(targets)
                        assert f"together cost {costs[union]} fictional units" in page.inner_text("#sharedVisit")
                    page.select_option("#issueWeek","22")
                    page.fill("#visitPenalty","2.25")
                    page.fill("#visitCost4","0")
                    assert rows.nth(0).locator("td").last.inner_text()=="Lowest size error"
                    assert page.locator("#heldVisitPlans tbody tr").count()==4
                    for row in page.locator("#heldVisitPlans tbody tr").all():
                        cells=row.locator("td").all_text_contents()
                        assert cells[1:3]==["No new readings","0"] and cells[6:]==["0.0000","0.0000","0","0","375"]
                    with page.expect_download() as budget_download:
                        page.click("#exportJointStudy")
                    budget_report=json.loads(budget_download.value.path().read_text())
                    assert budget_report["inputs"]["visitResources"]==[2,3,4,1,0]
                    assert budget_report["inputs"]["visitPenalty"]==2.25
                    assert budget_report["sequence"]["spent"]==0
                    assert all(v["mask"]==0 and v["cost"]==0 for v in budget_report["sharedVisits"])
                    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",budget_report)
            observed.append(y2)
            for key,expected in [("mean",history),("latent",paths[:,j]),("reading",y2)]:
                np.testing.assert_allclose([a[key] for a in stored],expected[1250:],rtol=0,atol=1e-9)
            band=1.2815515655446004*np.sqrt((covariance(range(j+1),range(j+1))-cross@inv@cross.T).diagonal()+9)
            for m,idx in enumerate([1250,1650,1999]):
                page.select_option("#traceMetric",index=m)
                page.fill("#impactPath",str(idx+1))
                cells=page.locator("#pregnancyTrace tbody tr").nth(j-1).locator("td").all_text_contents()
                v=history[idx,m]
                assert cells==[str(h["week"]),*(f"{val:.2f}" for val in [v,v-band[m],v+band[m],paths[idx,j,m],y2[idx,m]])],cells

            hist2=abs((history-y2)[500:])
            fit2=abs((history+offset*coefficient**j-y2)[500:])
            gains=hist2-fit2
            trial=paired["adaptation"]
            assert trial["testing"]==1000
            metrics=trial["horizons"][j-1]["metrics"]
            if j==1:
                coefficients=[]
                for n in (10,50,100,250,500):
                    slope=np.linalg.lstsq(offset[500:500+n].reshape(-1,1),(y2-history)[500:500+n].ravel(),rcond=None)[0][0]
                    coefficients.append(np.clip(slope,-1,1))
                np.testing.assert_allclose([r["coefficient"] for r in trial["refits"]],coefficients,rtol=0,atol=1e-10)
                page.locator("#refitStudy summary").first.click()
                assert page.locator("#refitStudy details").first.locator("tbody tr").count()==5
                assert page.locator("#jointCohort").evaluate("e=>e.scrollWidth<=e.clientWidth")
            selection=paired["selection"]
            if j==1:
                candidates=[0,coefficient,*coefficients]
                losses=[abs((history+offset*c-y2)[1000:1250]).mean() for c in candidates]
                chosen=candidates[np.argmin(losses)]
                np.testing.assert_allclose([c["error"] for c in selection["candidates"]],losses,rtol=0,atol=1e-9)
                np.testing.assert_allclose(selection["choice"]["coefficient"],chosen,rtol=0,atol=1e-9)
                assert selection["choice"]["label"] in page.locator("#selectedCorrection b").first.inner_text()
                assert page.locator("#selectedCorrection article").count()==3
            scores=selection["horizons"][j-1]["metrics"]
            selected=abs((history+offset*chosen**j-y2)[1250:])
            improvement=fit2[750:]-selected
            horizon=selection["horizons"][j-1]
            objective=[abs((history+offset*c**j-y2)[1000:1250]).mean() for c in candidates]
            winner=candidates[np.argmin(objective)]
            np.testing.assert_allclose([c["error"] for c in horizon["candidates"]],objective,rtol=0,atol=1e-9)
            np.testing.assert_allclose(horizon["choice"]["coefficient"],winner,rtol=0,atol=1e-9)
            weights=[winner**j]
            for block,o in enumerate(horizon["omissions"]):
                assert (o["first"],o["last"])==(1001+25*block,1025+25*block)
                keep=np.delete(np.arange(1000,1250),np.arange(25*block,25*(block+1)))
                loss=[abs((history+offset*c**j-y2)[keep]).mean() for c in candidates]
                np.testing.assert_allclose(o["errors"],loss,rtol=0,atol=1e-9)
                weight=candidates[np.argmin(loss)]**j
                np.testing.assert_allclose(o["weight"],weight,rtol=0,atol=1e-9)
                weights.append(weight)
            assert len(weights)==11
            spread=np.ptp([history[1250:]+offset[1250:]*w for w in weights],axis=0)
            for key,expected in [("meanSpan",spread.mean(0)),("maxSpan",spread.max(0))]:
                np.testing.assert_allclose([a[key] for a in scores],expected,rtol=0,atol=1e-9)
            local=abs((history+offset*winner**j-y2)[1250:])
            benefit=selected-local
            discrepancy=abs(scan-center[0]).mean(1)
            ranked=np.argsort(-discrepancy[1000:1250],kind="stable")+1000
            cutoff=discrepancy[ranked[24]]
            high=discrepancy[1250:]>=cutoff
            assert selection["missing"]["paths"]==(ranked[:25]+1).tolist()
            assert selection["missing"]["high"]==high.sum()
            np.testing.assert_allclose(selection["missing"]["threshold"],cutoff,rtol=0,atol=1e-9)
            reduced=horizon["systematic"]
            losses=[abs((history+offset*c**j-y2)[ranked[25:]]).mean() for c in candidates]
            np.testing.assert_allclose(reduced["errors"],losses,rtol=0,atol=1e-9)
            reducedError=abs((history+offset*candidates[np.argmin(losses)]**j-y2)[1250:])
            for field,expected in [("error",reducedError.mean(0)),("change",(reducedError-local).mean(0)),
                                   ("highChange",(reducedError-local)[high].mean(0))]:
                np.testing.assert_allclose([a[field] for a in reduced["metrics"]],expected,rtol=0,atol=1e-9)
            for field,values in [("error",local.mean(0)),("gain",benefit.mean(0)),("standardError",benefit.std(0,ddof=1)/np.sqrt(750))]:
                np.testing.assert_allclose([a["matched"][field] for a in scores],values,rtol=0,atol=1e-9)
            page.select_option("#jointHorizon",str(h["week"]))
            page.click("#selectionStability summary")
            assert len(horizon["recovery"])==52
            predictions=np.array([abs(history+offset*c**j-y2) for c in candidates])
            if j==1 and shared==50:
                impact_data=predictions.copy(),ranked.copy(),local.copy(),high.copy()
            for plan in horizon["recovery"]:
                n=plan["attempts"]
                order=ranked[:25] if plan["order"]=="Largest first" else ranked[:25][::-1]
                def recovery_draw(path,trial=0):
                    x=39713^0xa12fb539^int(path)^(trial<<16)
                    x=((x^(x>>16))*0x7feb352d)%2**32
                    x=((x^(x>>15))*0x846ca68b)%2**32
                    return (x^(x>>16))/2**32
                def recovered(path,trial=0):
                    key=1 if recovery_draw(0,trial)<shared/100 else path
                    return recovery_draw(key,trial)<chance/100
                returned=[path for path in order[:n] if recovered(path+1)]
                assert plan["recovered"]==[p+1 for p in returned]
                assert plan["restored"]==len(returned)
                keep=np.concatenate((ranked[25:],np.array(returned,dtype=int)))
                objective=predictions[:,keep,:].mean(axis=(1,2))
                np.testing.assert_allclose(plan["errors"],objective,rtol=0,atol=1e-9)
                delta=predictions[np.argmin(objective),1250:]-local
                for field,expected in [("change",delta.mean(0)),("highChange",delta[high].mean(0))]:
                    np.testing.assert_allclose([a[field] for a in plan["metrics"]],expected,rtol=0,atol=1e-9)
            if chance==60:
                flags=np.array([[recovered(path+1,t) for path in ranked[:25]] for t in range(256)])
                for n in (0,5,13,25):
                    result=horizon["repeated"]["rows"][n]
                    probability=1 if n==0 else shared/100*.4+(1-shared/100)*.4**n
                    assert abs(result["zeroProbability"]-probability)<1e-12
                    assert result["expectedRecovered"]==n*60/100
                    if n==13 and j==1:
                        print("Shared",shared,probability,[o["counts"][0] for o in result["orders"]])
                    winners=[]
                    for q,orderResult in enumerate(result["orders"]):
                        idx=np.arange(25)[::1 if q==0 else -1][:n]
                        win=[]
                        for mask in flags[:,idx]:
                            subset=np.concatenate((ranked[25:],ranked[idx[mask]]))
                            win.append(predictions[:,subset,:].mean(axis=(1,2)).argmin())
                        np.testing.assert_array_equal(orderResult["choices"],np.bincount(win,minlength=7))
                        np.testing.assert_array_equal(orderResult["counts"],np.bincount(flags[:,idx].sum(1),minlength=n+1))
                        delta=predictions[win,1250:,:]-local
                        for key,v in [("change",delta.mean((0,1))),("highChange",delta[:,high,:].mean((0,1)))]:
                            np.testing.assert_allclose([a[key] for a in orderResult["metrics"]],v,rtol=0,atol=1e-9)
                        winners.append(np.array(candidates)[win]**j)
                    assert result["different"]==int((winners[0]!=winners[1]).sum())
                    if n==13:
                        print("Paired",j,result["different"],[o["meanRecovered"] for o in result["orders"]])
            page.fill("#recoveredPaths","13")
            if shared==50:
                assert "20.00%" in page.inner_text("#recoveryRisk")
                if j==1:
                    for attempts,plans in enumerate(selection["teams"]):
                        for plan in plans:
                            distribution=[1.]
                            for size in plan["loads"]:
                                pmf=np.array([math.comb(size,k)*.6**k*.4**(size-k)*.5 for k in range(size+1)])
                                pmf[0]+=.2
                                pmf[-1]+=.3
                                distribution=np.convolve(distribution,pmf)
                            np.testing.assert_allclose(plan["probabilities"],distribution,rtol=0,atol=1e-12)
                            np.testing.assert_allclose(plan["atLeast"],np.cumsum(distribution[::-1])[::-1],rtol=0,atol=1e-12)
                    for budget,plans in enumerate(selection["constrained"]):
                        for team,plan in enumerate(plans,1):
                            usable=budget-team+1
                            if usable<0:
                                assert plan["available"] is None and plan["probabilities"] is None
                                continue
                            loads=[usable//team+int(i<usable%team) for i in range(team)]
                            assert plan["loads"]==loads
                            counts=[1.]
                            for size in loads:
                                mass=np.array([.5*math.comb(size,k)*.6**k*.4**(size-k) for k in range(size+1)])
                                mass[0]+=.2
                                mass[-1]+=.3
                                counts=np.convolve(counts,mass)
                            counts*=.9
                            counts[0]+=.1
                            np.testing.assert_allclose(plan["probabilities"],counts,rtol=0,atol=1e-12)
                            np.testing.assert_allclose(plan["atLeast"],np.cumsum(counts[::-1])[::-1],rtol=0,atol=1e-12)
                page.fill("#teamTarget","5")
                assert "71.31%" in page.locator("#constrainedRows tr").nth(1).inner_text()
                assert "0 + 7 + 0 + 5" in page.inner_text("#capacityChoice")
                assert "71.59%" in page.inner_text("#capacityChoice")
                if j==1:
                    from itertools import product
                    best=np.zeros((26,26))
                    for loads in product(range(4),range(9),range(1),range(6)):
                        required=sum(loads)+max(0,sum(x>0 for x in loads)-1)
                        distribution=[1.]
                        for size in loads:
                            mass=np.array([math.comb(size,k)*.6**k*.4**(size-k)*.5 for k in range(size+1)])
                            mass[0]+=.2
                            mass[-1]+=.3
                            distribution=np.convolve(distribution,mass)
                        for quota in range(1,len(distribution)):
                            best[required:,quota]=np.maximum(best[required:,quota],.9*sum(distribution[quota:]))
                    for budget,study in enumerate(selection["capacity"]):
                        for quota,r in enumerate(study["targets"]):
                            if not r:
                                assert best[budget,quota]==0
                                continue
                            assert all(x<=limit for x,limit in zip(r["loads"],[3,8,0,5]))
                            assert sum(r["loads"])+r["cost"]+r["unused"]==budget
                            assert abs(r["probability"]-best[budget,quota])<1e-12
                page.fill("#recoveredPaths","2")
                assert "Over budget" in page.locator("#constrainedRows tr").last.inner_text()
                assert "Insufficient capacity" in page.inner_text("#capacityChoice")
                page.fill("#recoveredPaths","13")
                assert "89.03%" in page.locator("#teamRows tr").last.inner_text()
                page.fill("#teamTarget","13")
                assert "2.478%" in page.locator("#teamRows tr").last.inner_text()
                page.fill("#teamTarget","14")
                assert page.locator("#teamRows tr").last.locator("td").last.inner_text()=="0.000%"
                assert page.locator("#jointCohort").evaluate("e=>e.scrollWidth<=e.clientWidth")
            assert page.locator("#recoveryScores .trialOrder").count()==2
            assert f'{horizon["repeated"]["rows"][13]["different"]} of 256 paired trials' in page.inner_text("#recoveryScores")
            cards=page.locator("#recoveryScores .recoveryPlan")
            assert cards.count()==2
            for i,plan in enumerate(p for p in horizon["recovery"] if p["attempts"]==13):
                assert plan["label"] in cards.nth(i).inner_text()
                assert f'{plan["restored"]} recovered in 13 attempts' in cards.nth(i).inner_text()
                if j==1 and chance==60:
                    print(plan["order"],plan["restored"],plan["label"])
                assert f'overall {plan["metrics"][0]["change"]:.4f}' in cards.nth(i).inner_text()
            page.click("#missingFollowups summary")
            assert reduced["label"] in page.inner_text("#missingFollowups summary")
            assert f"including {high.sum()} at or above" in page.inner_text("#missingFollowups")
            assert "Omit paths 1226–1250" in page.inner_text("#selectionStability")
            assert page.locator("#jointCohort").evaluate("e=>e.scrollWidth<=e.clientWidth")
            assert page.locator("#matchedCorrection b").first.inner_text()==horizon["choice"]["label"]
            assert f"gain {benefit.mean(0)[0]:.3f}" in page.locator("#matchedCorrection article").first.inner_text()
            for field,values in [("selected",selected.mean(0)),("frozen",fit2[750:].mean(0)),("history",hist2[750:].mean(0)),
                                 ("gain",improvement.mean(0)),("standardError",improvement.std(0,ddof=1)/np.sqrt(750))]:
                np.testing.assert_allclose([a[field] for a in scores],values,rtol=0,atol=1e-9)
            frozen=fit2[500:]
            np.testing.assert_allclose([a["frozen"] for a in metrics],frozen.mean(0),rtol=0,atol=1e-9)
            np.testing.assert_allclose([a["history"] for a in metrics],hist2[500:].mean(0),rtol=0,atol=1e-9)
            for index,slope in enumerate(coefficients):
                recal=abs((history+offset*slope**j-y2)[1000:])
                gain=frozen-recal
                for field,expected3 in [("error",recal.mean(0)),("gain",gain.mean(0)),("standardError",gain.std(0,ddof=1)/np.sqrt(1000))]:
                    np.testing.assert_allclose([a["results"][index][field] for a in metrics],expected3,rtol=0,atol=1e-9)
                if j==1 and rho==.7:
                    print("refit",trial["refits"][index],gain.mean(0),"vs history",(hist2[500:]-recal).mean(0))
            for field,expected2 in [("change",(gains-change).mean(0)),("standardError",(gains-change).std(0,ddof=1)/np.sqrt(1500))]:
                np.testing.assert_allclose([m["contrast"][field] for m in held["metrics"]],expected2,rtol=0,atol=1e-9)
            for field,expected2 in [("history",hist2.mean(0)),("manual",abs(mu-y2)[500:].mean(0)),("fitted",fit2.mean(0)),
                                    ("gain",gains.mean(0)),("standardError",gains.std(0,ddof=1)/np.sqrt(1500))]:
                np.testing.assert_allclose([m["shifted"][field] for m in held["metrics"]],expected2,rtol=0,atol=1e-9)
            if j==1:
                assert f"Gain {gains.mean(0)[0]:.3f}" in page.locator(".shiftScore").first.inner_text()
                print("Original and shifted gains",rho,change.mean(0),gains.mean(0))
            for field,values in [("history",original.mean(0)),("manual",error[500:].mean(0)),("fitted",fitted.mean(0)),
                                 ("gain",change.mean(0)),("standardError",change.std(0,ddof=1)/np.sqrt(1500))]:
                np.testing.assert_allclose([m[field] for m in held["metrics"]],values,rtol=0,atol=1e-9)
            if rho==0.7:
                print("fit",coefficient,"week",held["week"],"gain",change.mean(0))
            for field,expected in [("error",error.mean(0)),("width",2*radius),("inside",(error<=radius).sum(0)),
                                   ("intervalScore",2*radius+10*np.maximum(0,error-radius).mean(0)),
                                   ("gain",(abs(history-target)-error).mean(0))]:
                np.testing.assert_allclose([m["reading"]["adjusted"][field] for m in h["metrics"]],expected,rtol=0,atol=1e-9)
            if j==1:
                print("Week 26 simulated and assumed",rho,assumed,"gains",expected)
                assert f"gain over history {expected[0]:.2f}" in page.locator(".adjustedReading").first.inner_text()
            difference=lambda y: abs(history-y)-abs(restart-y)
            flips=(difference(target)*difference(paths[:,j])<0).sum(0)
            np.testing.assert_array_equal([m["reading"]["reversals"] for m in h["metrics"]],flips)
            np.testing.assert_allclose([m["reading"]["updated"]["error"] for m in h["metrics"]],abs(history-target).mean(0),rtol=0,atol=1e-9)
            if j==4:
                print("Week 38 correlation",rho,"switches",flips)
    page.click("#matchJoint")
    assert page.input_value("#readingCorrelation")=="0"
    assert page.input_value("#forecastCorrelation")=="0"
    assert page.input_value("#testCorrelation")=="0"
    page.fill("#recoveryChance","60")
    page.fill("#sharedRecovery","50")
    assert page.is_disabled("#teamRate1")
    page.check("#useTeamRates")
    rates=[95,10,50,90]
    page.fill("#readingCorrelation","0.7")
    page.fill("#testCorrelation","-0.7")
    page.fill("#rateDrop","50")
    for i,p in enumerate(rates,1):
        page.fill("#teamRate"+str(i),str(p))
    page.click("#runJoint")
    page.fill("#recoveredPaths","13")
    assert "3 + 3 + 0 + 5" in page.inner_text("#capacityChoice")
    assert "85.34%" in page.inner_text("#capacityChoice")
    page.fill("#recoveredPaths","7")
    page.fill("#teamTarget","4")
    assert "31.77%" in page.inner_text("#robustChoice")
    assert "50.51%" in page.inner_text("#robustChoice")
    assert "3 + 0 + 0 + 3" in page.inner_text("#robustChoice")
    page.fill("#affectedTeams","4")
    assert page.is_disabled("#exportJointStudy")
    page.click("#runJoint")
    page.fill("#recoveredPaths","7")
    page.fill("#teamTarget","4")
    assert "28.19%" in page.inner_text("#robustChoice")
    assert "2 + 0 + 0 + 4" in page.inner_text("#robustChoice")
    assert "1+2+3+4" in page.inner_text("#robustChoice")
    assert page.locator("#jointCohort").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as dl:
        page.click("#exportJointStudy")
    varied=json.loads(dl.value.path().read_text())
    assert varied["selection"]["rates"]==rates
    assert page.evaluate("r=>JSON.stringify(jointCohort(r.inputs))===JSON.stringify(r)",varied)
    distributions={}
    worst=np.zeros((26,26))
    stressed={}
    from itertools import combinations
    groups=varied["selection"]["capacity"][0]["groups"]
    assert sorted(map(tuple,groups))==sorted(c for n in range(1,5) for c in combinations(range(1,5),n))
    for loads in product(range(4),range(9),range(1),range(6)):
        required=sum(loads)+max(0,sum(x>0 for x in loads)-1)
        tails=[]
        for affected in groups:
            pmf=[1.]
            for idx,(size,rate) in enumerate(zip(loads,rates)):
                p=max(0,rate-50*(idx+1 in affected))/100
                mass=np.array([math.comb(size,k)*p**k*(1-p)**(size-k)*.5 for k in range(size+1)])
                mass[0]+=.5*(1-p)
                mass[-1]+=.5*p
                pmf=np.convolve(pmf,mass)
            tails.append(.9*np.cumsum(pmf[::-1])[::-1])
        stressed[loads]=np.array(tails)
        for quota in range(1,len(pmf)):
            worst[required:,quota]=np.maximum(worst[required:,quota],stressed[loads][:,quota].min())
    best=np.zeros((26,26))
    for loads in product(range(4),range(9),range(1),range(6)):
        required=sum(loads)+max(0,sum(x>0 for x in loads)-1)
        distribution=[1.]
        for size,rate in zip(loads,rates):
            p=rate/100
            mass=np.array([math.comb(size,k)*p**k*(1-p)**(size-k)*.5 for k in range(size+1)])
            mass[0]+=.5*(1-p)
            mass[-1]+=.5*p
            distribution=np.convolve(distribution,mass)
        distributions[loads]=distribution
        for quota in range(1,len(distribution)):
            best[required:,quota]=np.maximum(best[required:,quota],.9*sum(distribution[quota:]))
    for budget,study in enumerate(varied["selection"]["capacity"]):
        for quota,r in enumerate(study["targets"]):
            if r is None:
                assert best[budget,quota]==0
                continue
            loads=tuple(r["loads"])
            assert sum(loads)+sum(x>0 for x in loads)-1<=budget
            assert abs(r["probability"]-.9*sum(distributions[loads][quota:]))<1e-12
            assert abs(r["probability"]-best[budget,quota])<1e-12
            alternative=study["robust"][quota]
            for plan in (r,alternative):
                assignment=tuple(plan["loads"])
                assert sum(assignment)+sum(x>0 for x in assignment)-1<=budget
                np.testing.assert_allclose(plan["byGroup"],stressed[assignment][:,quota],rtol=0,atol=1e-12)
                assert plan["byTeam"]==plan["byGroup"][:4]
                assert abs(plan["worst"]-min(plan["byGroup"]))<1e-12
            assert abs(alternative["worst"]-worst[budget,quota])<1e-12
    predictions,ranked,local,high=impact_data
    for scenario in [0,1,4,15]:
        page.select_option("#impactGroup",index=scenario)
        impact=page.evaluate("([r,g])=>allocationImpact(r,26,7,4,g)",[varied,scenario])
        affected=groups[scenario-1] if scenario else []
        for ix,plan in enumerate(impact["plans"]):
            queue=[team for slot in range(7) for team,n in enumerate(plan["loads"]) if slot<n]
            def replay_order(queue):
                wins=[]
                counts=[]
                for t in range(256):
                    restored=[]
                    if recovery_draw(100,t)>=.1:
                        for rank,team in enumerate(queue):
                            key=120+team if recovery_draw(110+team,t)<.5 else ranked[rank]+1
                            if recovery_draw(key,t)<max(0,rates[team]-50*(team+1 in affected))/100:
                                restored.append(ranked[rank])
                    counts.append(len(restored))
                    subset=np.concatenate((ranked[25:],np.array(restored,dtype=int)))
                    wins.append(predictions[:,subset,:].mean(axis=(1,2)).argmin())
                return wins,counts
            wins,counts=replay_order(queue)
            ordered=sorted(queue,key=lambda team:-rates[team])
            alt,returned=replay_order(ordered)
            assert plan["ranked"]["queue"]==[team+1 for team in ordered]
            assert plan["ranked"]["met"]==sum(n>=4 for n in returned)
            assert plan["ranked"]["meanRecovered"]==np.mean(returned)
            assert plan["different"]==sum(x!=y for x,y in zip(wins,alt))
            paired=(predictions[alt,1250:,:]-predictions[wins,1250:,:]).mean(axis=1)
            original_errors=predictions[wins,1250:,:].mean(axis=0)
            ranked_errors=predictions[alt,1250:,:].mean(axis=0)
            changes=ranked_errors-original_errors
            assert [entry["path"] for entry in plan["individual"]]==list(range(1251,2001))
            for key,expected in [("original",original_errors),("ranked",ranked_errors),("change",changes)]:
                actual=[[m[key] for m in entry["metrics"]] for entry in plan["individual"]]
                np.testing.assert_allclose(actual,expected,rtol=0,atol=1e-9)
            for m,summary in enumerate(plan["sensitivity"]):
                assert summary["worse"]==(changes[:,m]>1e-9).sum()
                assert summary["improved"]==(changes[:,m]<-1e-9).sum()
                assert summary["tied"]==(abs(changes[:,m])<=1e-9).sum()
            if scenario==1 and ix==1:
                print("Femur paths",plan["sensitivity"][2])
            for number in (1251,1674,2000):
                page.fill("#impactPath",str(number))
                assert f'{original_errors[number-1251,0]:.5f}' in page.locator(".impactExample").nth(ix).inner_text()
            for field,expected in [("change",paired.mean(0)),("standardError",paired.std(0,ddof=1)/16)]:
                np.testing.assert_allclose([a[field] for a in plan["paired"]],expected,rtol=0,atol=1e-9)
            detail=page.locator(".orderImpact").nth(ix)
            detail.locator("summary").click()
            assert f'{plan["different"]} correction choices changed' in detail.inner_text()
            assert page.locator("#jointCohort").evaluate("e=>e.scrollWidth<=e.clientWidth")
            print("Order",scenario,ix,plan["different"],paired.mean(0))
            assert plan["met"]==sum(n>=4 for n in counts)
            assert plan["meanRecovered"]==np.mean(counts)
            np.testing.assert_array_equal(plan["choices"],np.bincount(wins,minlength=7))
            delta=predictions[wins,1250:,:]-local
            for field,expected in [("change",delta.mean((0,1))),("highChange",delta[:,high,:].mean((0,1)))]:
                np.testing.assert_allclose([a[field] for a in plan["metrics"]],expected,rtol=0,atol=1e-9)
            assert f'target met in {plan["met"]} of 256' in page.locator("#allocationImpact .impactPlan").nth(ix).inner_text()
            print("Impact",scenario,ix,plan["meanRecovered"],plan["met"],delta.mean((0,1)))
    page.select_option("#jointHorizon","38")
    assert page.input_value("#impactPath")=="2000"
    assert "week 38" in page.inner_text("#pathErrors")
    page.fill("#recoveredPaths","0")
    assert page.is_hidden("#pathComparison") and not page.inner_text("#pathErrors")
    assert page.is_visible("#pregnancyTrace svg")
    assert page.locator('#pregnancyTrace circle[r="5"]').count()==4
    page.fill("#readingCorrelation","0")
    page.fill("#testCorrelation","0")
    page.uncheck("#useTeamRates")
    assert page.is_disabled("#exportJointStudy")
    assert page.input_value("#teamRate2")=="60"
    page.fill("#actualPersistence","-0.8")
    assert page.is_disabled("#exportJointStudy") and not page.inner_text("#jointScores")
    page.click("#runJoint")
    assert "6.65" in page.inner_text("#jointScores")
    page.select_option("#jointBatchNumber","2")
    assert page.is_disabled("#exportJointStudy")
    page.click("#runJoint")
    with page.expect_download() as dl:
        page.click("#exportJointStudy")
    other=json.loads(dl.value.path().read_text())
    assert other["inputs"]["batch"]==2
    for field in ["seed","noiseSeed"]:
        assert other["inputs"][field]!=report["inputs"][field]
    page.fill("#updateNoise","8")
    assert page.is_disabled("#exportJointStudy")
    page.click("#matchJoint")
    assert page.input_value("#actualNoise")=="8"
    page.select_option("#visit","0")
    assert page.is_disabled("#runJoint") and not failures,failures
    browser.close()
    print("Mobile controls, replay and full cross-time reconstruction passed")
