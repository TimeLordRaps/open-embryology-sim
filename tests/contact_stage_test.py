"""Opt-in, in-memory cross-stage label-only map replay."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import sys, subprocess, json, os
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright
import atlas_stream
import amira_header
from local_data import check_pin
from scipy.sparse import coo_matrix, bmat, diags, csr_matrix
from scipy.sparse.linalg import expm_multiply
from collections import Counter
from scipy.ndimage import label, generate_binary_structure, convolve

def check_route_oxygen(trial,cells,k,grid,scale):
    spacing=scale["centres"]
    assert trial["sourceCell"]==cells[k] and trial["station"]==k
    assert trial["measurement"]=="NONE" and trial["humanRequirements"]=="UNKNOWN"
    results=[]
    for width,run in zip((16,32),trial["runs"],strict=True):
        origin=np.clip(np.array(cells[k])-width//2,0,np.array(grid.shape[::-1])-width)
        assert run["scope"]["originXYZ"]==origin.tolist()
        box=grid[tuple(map(slice,origin[::-1],origin[::-1]+width))]
        active=~np.isin(box,trial["excludedLabels"])
        def derivative(field,pitches,diffusivity=10):
            rate=np.zeros_like(field)
            for axis,pitch in enumerate(pitches[::-1]):
                a=[slice(None)]*3
                b=a.copy()
                a[axis]=slice(None,-1)
                b[axis]=slice(1,None)
                a,b=tuple(a),tuple(b)
                diff=(field[b]-field[a])*(active[b]&active[a])*diffusivity/pitch**2
                rate[a]+=diff
                rate[b]-=diff
            return rate
        field=active.astype(float)
        steps=run["steps"]
        assert steps>=16
        coords=np.asarray(cells)-origin
        valid=((coords>=0)&(coords<width)).all(axis=1)
        for loss,scenario in zip((.05,.1,.15),run["scenarios"],strict=True):
            assert scenario["lossPerSecond"]==loss and scenario["steps"]==steps
            field=active.astype(float)
            half=np.exp(-loss*.5*(box==trial["label"])/steps)
            assert len(scenario["frames"])==steps+1
            for step,frame in enumerate(scenario["frames"]):
                assert frame["step"]==step and frame["seconds"]==step/steps
                samples=np.asarray(frame["samples"],dtype=float)
                assert np.array_equal(np.isnan(samples),~valid)
                np.testing.assert_allclose(samples[valid],field[tuple(coords[valid].T[::-1])],atol=1e-12,rtol=0)
                if step==steps:break
                field*=half
                slope=derivative(field,spacing)
                field+=(slope+derivative(field+slope/steps,spacing))/(2*steps)
                field*=half
            if loss==.1:baseline=field.copy()
        if width==16:
            previous=previous_fast=previous_ref=None
            included=~np.isin(box,trial["excludedLabels"])
            selected=(box==trial["label"])&included
            other=included&~selected
            from scipy.ndimage import binary_dilation
            from scipy.stats import poisson
            edge=(selected&binary_dilation(other))|(other&binary_dilation(selected))
            def compare_change(change,stats):
                assert stats["edgeCount"]==edge.sum() and stats["count"]==included.sum()
                squared=change**2
                for group,key in [(edge,"edgeRootMeanSquare"),(included&~edge,"otherRootMeanSquare"),(included,"rootMeanSquare")]:
                    if group.any():np.testing.assert_allclose(stats[key],np.sqrt(squared[group].mean()),atol=1e-12,rtol=0)
                    else:assert stats[key] is None
                if squared[included].sum()>1e-20:
                    np.testing.assert_allclose(stats["edgeFraction"],squared[edge].sum()/squared[included].sum(),atol=1e-7)
            for factor,level in zip((1,2,4),run["gridStudy"]["levels"],strict=True):
                assert level["factor"]==factor and level["steps"]==steps
                refined=np.kron(box,np.ones((factor,)*3,dtype=box.dtype))
                active=~np.isin(refined,trial["excludedLabels"])
                pitch=np.array(spacing)/factor
                np.testing.assert_allclose(level["spacingMicrometres"],pitch)
                assert level["dimensions"]==list(refined.shape[::-1])
                np.testing.assert_allclose(level["initialAttomoles"],active.sum()*np.prod(pitch)*.001)
                assert abs(level["residualAttomoles"])<=level["initialAttomoles"]*1e-9
                field=active.astype(float)
                half=np.exp(-.05*(refined==trial["label"])/steps)
                ring=tuple(slice(int(v)*factor,(int(v)+1)*factor) for v in coords[k,::-1])
                samples=[field[ring].mean()]
                for _ in range(steps):
                    field*=half
                    slope=derivative(field,pitch)
                    field+=(slope+derivative(field+slope/steps,pitch))/(2*steps)
                    field*=half
                    samples.append(field[ring].mean())
                np.testing.assert_allclose(level["samples"],samples,atol=1e-12,rtol=0)
                means=field.reshape(16,factor,16,factor,16,factor).mean(axis=(1,3,5))
                if previous is not None:
                    diff=(means-previous)[~np.isin(box,trial["excludedLabels"])]
                    stats=level["finalDifference"]
                    assert stats["count"]==len(diff)
                    np.testing.assert_allclose([stats["maximum"],stats["rootMeanSquare"]],[np.abs(diff).max(),np.sqrt(np.mean(diff**2))],atol=1e-12,rtol=0)
                check=level["timeCheck"]
                assert check["steps"]==steps*2
                field=active.astype(float)
                sink=.1*(refined==trial["label"])
                half=np.exp(-.5*sink/check["steps"])
                for _ in range(check["steps"]):
                    field*=half
                    slope=derivative(field,pitch)
                    field+=(slope+derivative(field+slope/check["steps"],pitch))/(2*check["steps"])
                    field*=half
                fast=field.reshape(16,factor,16,factor,16,factor).mean(axis=(1,3,5))
                compare_change(fast-means,check["change"])
                # Uniformization of the joint loss and diffusion operator at one second.
                frequency=.1+20*np.sum(pitch**-2)
                limit=int(poisson.isf(1e-14,frequency))
                assert poisson.sf(limit,frequency)<1e-13
                term=active.astype(float)
                weights=poisson.pmf(np.arange(limit+1),frequency)
                reference=weights[0]*term
                for weight in weights[1:]:
                    term=term+(derivative(term,pitch)-sink*term)/frequency
                    reference+=weight*term
                ref=reference.reshape(16,factor,16,factor,16,factor).mean(axis=(1,3,5))
                rms=lambda array:np.sqrt(np.mean(array[included]**2))
                if previous is not None:
                    compare_change(means-previous,level["finalDifference"])
                    compare_change(fast-previous_fast,check["spatialChange"])
                    print("partition",trial["label"],factor,check["spatialChange"],"reference grid",rms(ref-previous_ref),"time errors",rms(means-ref),rms(fast-ref),flush=True)
                previous,previous_fast,previous_ref=means,fast,ref
            local=run["gridStudy"]["adaptive"]
            assert local["refined"]==int(edge.sum())
            assert local["activeCells"]==included.sum()+63*edge.sum()
            assert local["uniformActiveCells"]==64*included.sum()
            assert abs(local["residualAttomoles"])<level["initialAttomoles"]*1e-9
            np.testing.assert_allclose(local["uniformRing"],fast[tuple(coords[k,::-1])],atol=1e-12,rtol=0)
            assert abs(local["ring"]-local["uniformRing"])<=local["difference"]["maximum"]+1e-12
            print("adaptive",trial["label"],local,flush=True)
        if width==32:
            contrasts=run["contrasts"]
            assert len(contrasts["trials"])==8
            rows=[]
            for i,t in enumerate(contrasts["trials"]):
                loss=.15 if i&1 else .1
                diffusivity=20 if i&2 else 10
                pitches=scale["publishedDepth" if i&4 else "centres"]
                assert t["lossPerSecond"]==loss and t["diffusivitySquareMicrometresPerSecond"]==diffusivity
                assert t["spacingMicrometres"]==pitches
                field=active.astype(float)
                half=np.exp(-loss*.5*(box==trial["label"])/steps)
                expected=[1.]
                for _ in range(steps):
                    field*=half
                    slope=derivative(field,pitches,diffusivity)
                    field+=(slope+derivative(field+slope/steps,pitches,diffusivity))/(2*steps)
                    field*=half
                    expected.append(field[tuple(coords[k,::-1])])
                np.testing.assert_allclose(t["samples"],expected,rtol=0,atol=1e-12)
                rows.append(expected)
            design=np.array([[int((i&j)==j) for j in range(8)] for i in range(8)])
            effects=np.linalg.solve(design,np.array(rows)).T
            keys=["baseline","loss","diffusivity","lossDiffusivity","depth","lossDepth","diffusivityDepth","threeWay"]
            for i,(row,computed) in enumerate(zip(contrasts["effects"],effects,strict=True)):
                assert row["seconds"]==i/steps
                np.testing.assert_allclose([row[key] for key in keys],computed,rtol=0,atol=1e-12)
            # Assemble the unsplit linear generator independently from the active faces.
            exact=[]
            ids=np.arange(box.size).reshape(box.shape)
            for t in contrasts["trials"]:
                generator=diags(-t["lossPerSecond"]*(box==trial["label"]).ravel(),format="csr")
                for axis,pitch in enumerate(t["spacingMicrometres"][::-1]):
                    a,b=[slice(None)]*3,[slice(None)]*3
                    a[axis]=slice(None,-1)
                    b[axis]=slice(1,None)
                    a,b=tuple(a),tuple(b)
                    mask=active[a]&active[b]
                    u,v=ids[a][mask],ids[b][mask]
                    edges=coo_matrix((np.ones(len(u)),(u,v)),shape=generator.shape).tocsr()
                    edges=edges+edges.T
                    generator+=t["diffusivitySquareMicrometresPerSecond"]/pitch**2*(edges-diags(np.asarray(edges.sum(axis=1)).ravel()))
                exact.append(expm_multiply(generator,active.ravel().astype(float))[ids[tuple(coords[k,::-1])]])
            reference=np.linalg.solve(design,exact)
            errors=[]
            for level,n in zip([contrasts,*contrasts["refinements"]],(16,32,64),strict=True):
                assert level["steps"]==n and len(level["effects"])==17
                values=np.array([t["samples"] for t in level["trials"]])
                assert values.shape==(8,17)
                calculated=np.linalg.solve(design,values).T
                for frame,row in enumerate(level["effects"]):
                    assert row["seconds"]==frame/16
                    np.testing.assert_allclose([row[key] for key in keys],calculated[frame],atol=1e-14,rtol=0)
                errors.append(abs(calculated[-1]-reference))
            print("convergence",trial["label"],np.array(errors).tolist(),reference.tolist(),flush=True)
            assert np.all(np.array(errors)[-1]<np.array(errors)[0])
            assert np.all(np.sign(calculated[-1])==np.sign(reference))
        field=baseline
        print("series",width,steps,[s["frames"][steps//2]["samples"][k] for s in run["scenarios"]],flush=True)
        expected=[]
        for cell,n in zip(cells,run["samples"],strict=True):
            q=np.array(cell)-origin
            if np.any(q<0) or np.any(q>=width):
                assert n is None
                expected.append(None)
            else:
                expected.append(field[tuple(q[::-1])])
                np.testing.assert_allclose(n,expected[-1],atol=1e-12,rtol=0)
        results.append(expected)
    for a,b,d in zip(*results,trial["differences"],strict=True):
        if a is None or b is None:assert d is None
        else:np.testing.assert_allclose(d,abs(a-b),atol=1e-12)
    print("oxygen",trial["label"],results[1][k],trial["differences"][k],sum(n is not None for n in results[1]),flush=True)

def check_candidate(candidate,seed,grid,value,scale,ordered):
    from scipy.ndimage import distance_transform_edt
    spacing=np.asarray(scale["centres"])
    unit=spacing.min()
    cells=np.asarray(candidate["cells"])
    assert cells.shape==seed.shape and len(np.unique(cells,axis=0))==len(seed)
    np.testing.assert_array_equal(cells[[0,-1]],seed[[0,-1]])
    assert np.all(cells>=0) and np.all(cells<grid.shape[::-1])
    assert np.all(np.linalg.norm((cells-seed)*spacing,axis=1)<=3*unit+1e-9)
    for points,name in [(seed,"before"),(cells,"after")]:
        samples=np.linspace(points[:-1],points[1:],101)
        assert np.all(grid[tuple(np.floor(samples+.5).astype(int).T[::-1])]==value)
        def distance(p):
            box=grid[tuple(slice(max(0,v-3),v+4) for v in p[::-1])]
            field=distance_transform_edt(np.pad(box==value,1),sampling=spacing[::-1])
            return min(3*unit,field[tuple(np.minimum(p[::-1],3)+1)])
        clearance=np.array([distance(p) for p in points])
        vectors=np.diff(points,axis=0)*spacing
        lengths=np.linalg.norm(vectors,axis=1)
        directions=vectors/lengths[:,None]
        turn=np.sum(1-np.sum(directions[1:]*directions[:-1],axis=1))
        score=(lengths.sum()+.25*np.linalg.norm((points-seed)*spacing,axis=1).sum()-2*clearance.sum())/unit+candidate["weight"]*turn
        metrics=candidate[name]
        np.testing.assert_allclose(metrics["peakTurn"],np.max(1-np.sum(directions[1:]*directions[:-1],axis=1)),atol=1e-8)
        np.testing.assert_allclose([metrics["lengthMicrometres"],metrics["turnPenalty"],metrics["meanClearanceMicrometres"],metrics["objective"]],[lengths.sum(),turn,clearance.mean(),score],atol=1e-8)
    assert candidate["after"]["objective"]<=candidate["before"]["objective"]+1e-8
    if ordered:print("candidate",value,candidate["before"],candidate["after"],flush=True)

def check_shells(grid,value,x,y,span):
    for center,row in zip((x,y),span["patches"],strict=True):
        for r,result in zip((6,12,18),row,strict=True):
            if np.any(center<r) or np.any(center+r>=grid.shape):
                assert result is None
                continue
            cube=grid[tuple(map(slice,center-r,center+r+1))]
            ids,_=label(cube==value)
            assert ids[r,r,r]
            shell=ids==ids[r,r,r]
            shell[1:-1,1:-1,1:-1]=False
            assert label(shell)[1]==result

def check_spans(trace,nodes,gaps,route,grid,value):
    review=trace["review"]
    anchors=[n for n in nodes if n["cell"] is not None]
    pairs=[(a,b) for a,b in zip(anchors,anchors[1:]) if not b["linked"]]
    assert len(pairs)==len(review["spans"])
    assert review["unanchored"]+sum(b["step"]-a["step"] for a,b in pairs)==gaps
    for (a,b),span in zip(pairs,review["spans"]):
        assert [span["from"],span["to"]]==[a["step"],b["step"]]
        x,y=np.floor(np.array([a["cell"],b["cell"]])[:,::-1]+.5).astype(int)
        expected=[]
        for pad in (0,2,6):
            lower=np.maximum(0,np.minimum(x,y)-pad)
            upper=np.minimum(grid.shape,np.maximum(x,y)+pad+1)
            box=grid[tuple(map(slice,lower,upper))]
            if box.size>250000:expected.append("budget");continue
            from scipy.ndimage import label as components_of
            ids,_=components_of(box==value)
            source=ids[tuple(x-lower)]
            assert source
            expected.append("connected" if source==ids[tuple(y-lower)] else "absent in box")
        assert span["checks"]==expected
        assert review["radii"]==[6,12,18]
        check_shells(grid,value,x,y,span)
    excluded={n["step"] for pair in pairs for n in pair}
    controls=review["controls"]
    for i,(a,b) in enumerate(pairs):
        options=[(u,v) for u,v in zip(nodes,nodes[1:]) if v["linked"] and excluded.isdisjoint([u["step"],v["step"]])]
        if not options:
            assert len(controls)==i
            break
        u,v=min(options,key=lambda p:abs(p[0]["step"]+p[1]["step"]-a["step"]-b["step"]))
        excluded.update([u["step"],v["step"]])
        assert (controls[i]["from"],controls[i]["to"])==(u["step"],v["step"])
        x,y=np.floor(np.array([u["cell"],v["cell"]])[:,::-1]+.5).astype(int)
        check_shells(grid,value,x,y,controls[i])
    assert len(controls)<=len(pairs)
    if pairs and route.get("ordered"):
        for group in [review["spans"],controls]:
            print("comparison",len(group),[sum(max(row)>=3 for s in group for row in [list(zip(*s["patches"]))[i]] if None not in row) for i in range(3)],flush=True)
    if pairs and route.get("ordered"):
        print("shells",[(s["from"],s["to"],s["patches"]) for s in review["spans"]],flush=True)
    if gaps and route.get("ordered"):print("spans",review["unanchored"],Counter(tuple(s["checks"]) for s in review["spans"]),flush=True)

def check_contact(patch,grid,a,b):
    x,y,z=patch["probe"]
    for r,win in [(5,patch),(7,patch["windows"]["large"])]:
        site=win["reaction"]["contactPool"]
        block=grid[z-r+1:z+r+1,y-r:y+r+1,x-r:x+r+1]
        selected=block==a
        side=r-1 if selected[r-1,r,r] else r
        components,_=label(block==b)
        index=components[2*r-1-side,r,r]
        assert index and site["tissueSide"]==("lower" if side==r-1 else "higher")
        pool=components==index
        neighbours=convolve(pool.astype(int),generate_binary_structure(3,1).astype(int),mode="constant")
        touch=selected&(neighbours>0)
        cells=int(pool.sum())
        assert site["poolCells"]==cells and site["contactCells"]==touch.sum()
        assert site["sharedFaces"]==neighbours[selected].sum()
        assert np.isclose(site["volumeCubicMicrometres"],cells*np.prod(patch["spacingMicrometres"]))
        idx=np.arange(block.size).reshape(block.shape)
        e=touch.ravel()*.05
        operator=-diags(selected.ravel()*.2+e)
        for axis,h in enumerate(patch["spacingMicrometres"][::-1]):
            ids=np.moveaxis(idx,axis,0)
            active=np.moveaxis(selected,axis,0)
            valid=active[1:]&active[:-1]
            u,v=ids[1:][valid],ids[:-1][valid]
            q=np.full(len(u),10/h**2)
            operator=operator+coo_matrix((np.r_[q,q,-q,-q],(np.r_[u,v,u,v],np.r_[v,u,u,v])),shape=operator.shape)
        edge=csr_matrix(e[:,None])
        system=bmat([[operator,edge],[edge.T/cells,csr_matrix([[-e.sum()/cells]])]],format="csr")
        ref=expm_multiply(system*patch["seconds"],np.r_[selected.ravel(),3.])
        assert abs(site["concentration"]-ref[idx[side,r,r]])<=site["concentrationStepChange"]+1e-9
        assert abs(site["poolConcentration"]-ref[-1])<=site["poolStepChange"]+1e-9
        assert abs(site["combinedResidual"])<=1e-9*(site["initial"]+site["reservoirInitial"])
        if r==5:print("contact",a,b,site["poolCells"],site["contactCells"],site["sharedFaces"],site["concentration"],site["poolConcentration"],flush=True)

from diffusion_enclosure import enclose, difference, threshold
from scipy.sparse.csgraph import shortest_path

def check_patch(patch,grid,a,b,bound=()):
    x,y,z=patch["probe"]
    errors=[]
    for r,window in ((5,patch),(7,patch["windows"]["large"])):
        fields=[]
        for dx,dy in ((0,0),(-1,0),(1,0),(0,-1),(0,1)):
            block=np.concatenate([grid[z-r+1:z+1,y-r:y+r+1,x-r:x+r+1],
                grid[z+1:z+r+1,y-r+dy:y+r+1+dy,x-r+dx:x+r+1+dx]])
            fields.append(np.where(block==a,1.,np.where(block==b,3.,0.)))
        common=np.where(np.all(np.array(fields)>0,axis=0),fields[0],0.)
        for i,(s,field) in enumerate(zip(window["scenarios"],fields,strict=True)):
            assert s["changedCells"]==np.count_nonzero((field>0)!=(fields[0]>0))
            ids=np.arange(field.size).reshape(field.shape)
            matrix=coo_matrix((field.size,field.size))
            for axis,h in enumerate(patch["spacingMicrometres"][::-1]):
                idx=np.moveaxis(ids,axis,0)
                mask=np.moveaxis(field>0,axis,0)
                keep=mask[1:]&mask[:-1]
                u,v=idx[1:][keep],idx[:-1][keep]
                rate=np.full(len(u),10/h**2)
                matrix+=coo_matrix((np.r_[rate,rate,-rate,-rate],(np.r_[u,v,u,v],np.r_[v,u,u,v])),shape=matrix.shape)
            hops=shortest_path((matrix.tocsr()>0).astype(float),directed=False,unweighted=True,indices=np.ravel_multi_index((r-1,r,r),field.shape))
            if not i: base_hops=hops
            changed=((fields[0]>0)!=(field>0)).ravel()
            distances=np.minimum(hops,base_hops)[changed]
            reachable=distances[np.isfinite(distances)]
            assert s["reachableChanges"]==len(reachable)
            assert s["nearestSteps"]==(int(min(reachable)) if len(reachable) else None)
            if not i:
                reaction=window["reaction"]
                ka,kb=reaction["ratesPerSecond"]
                assert (ka,kb)==(.2,.05)
                loss=np.where(field==1,ka,np.where(field==3,kb,0.))
                probe,total=enclose(field>0,field.astype(int),(r-1,r,r),patch["spacingMicrometres"],
                    patch["seconds"],loss=loss,inventory=True)
                for key,interval,step in [("concentration",probe,"concentrationStepChange"),("remaining",total,"remainingStepChange")]:
                    err=max(abs(float(edge)-reaction[key]) for edge in interval)
                    assert err<=reaction[step]+1e-10*max(1,abs(reaction[key])),(key,err,reaction[step])
                assert abs(reaction["residual"])<=reaction["initial"]*1e-9
                assert 0<reaction["consumed"]<reaction["initial"] and reaction["changeFromDiffusion"]<0
                opened=reaction["exchange"]
                assert opened["contextLabel"]==b and opened["reservoirMicromolesPerLitre"]==3
                exchange=np.where(field==3,.05,0.)
                cp,amount=enclose(field>0,field.astype(int),(r-1,r,r),patch["spacingMicrometres"],
                    patch["seconds"],loss=loss,inventory=True,exchange=exchange,reservoir=3)
                for key,interval,step in [("concentration",cp,"concentrationStepChange"),("remaining",amount,"remainingStepChange")]:
                    err=max(abs(float(edge)-opened[key]) for edge in interval)
                    assert err<=opened[step]+1e-10*max(1,abs(opened[key])),(key,err,opened[step])
                gross=exchange.sum()*3*patch["seconds"]*np.prod(patch["spacingMicrometres"])*.001
                assert np.isclose(opened["supplied"],gross,atol=0,rtol=1e-10)
                assert abs(opened["remaining"]+opened["consumed"]-opened["net"]-reaction["initial"])<=1e-9*reaction["initial"]
                # Independent simultaneous tissue, pool and constant inlet system.
                volume=np.prod(patch["spacingMicrometres"])
                ratio=np.count_nonzero(field==3)/4
                tissue=matrix-diags((loss+exchange).ravel())
                edge=csr_matrix(exchange.reshape(-1,1))
                assert len(reaction["finitePools"])==2
                for pool,turnover in zip(reaction["finitePools"],[0,.25]):
                    assert pool["turnoverPerSecond"]==turnover
                    system=bmat([[tissue,edge,None],
                        [edge.T/ratio,csr_matrix([[-exchange.sum()/ratio-turnover]]),csr_matrix([[turnover]])],
                        [None,None,csr_matrix((1,1))]],format="csr")
                    solution=expm_multiply(system*patch["seconds"],np.r_[field.ravel(),3.,3.])
                    for key,value,step in [
                        ("concentration",solution[:-2].reshape(field.shape)[r-1,r,r],"concentrationStepChange"),
                        ("poolConcentration",solution[-2],"poolStepChange"),
                        ("remaining",solution[:-2].sum()*volume*.001,"remainingStepChange")]:
                        assert abs(pool[key]-value)<=pool[step]+1e-9*max(1,abs(value)),(key,pool[key],value,pool[step])
                    assert np.isclose(pool["flowIn"],turnover*volume*ratio*3*.001*patch["seconds"],rtol=1e-10)
                    assert abs(pool["remaining"]+pool["consumed"]-pool["netToTissue"]-reaction["initial"])<reaction["initial"]*1e-9
                    assert abs(pool["reservoirRemaining"]-pool["reservoirInitial"]+pool["netToTissue"]+pool["flowOut"]-pool["flowIn"])<reaction["initial"]*1e-9
                if bound and r==5 and patch["seconds"]==4:
                    print("reaction",patch["probe"],reaction,"reference",float(probe[0]),float(total[0]),flush=True)
            if bound and (not i or i-1 in bound):
                interval=enclose(field>0,common.astype(int),(r-1,r,r),patch["spacingMicrometres"],patch["seconds"])
                if not i:
                    original=interval
                else:
                    delta_bound=difference(interval,original)
                    verdict=threshold(delta_bound)
                    print("bounded",patch["seconds"],r,s["direction"],float(sum(delta_bound)/2),float(delta_bound[1]-delta_bound[0]),verdict,flush=True)
                    assert verdict!="UNKNOWN"
                    assert (abs(s["control"]["change"])>1e-10)==(verdict=="ABOVE")
            starts=np.column_stack([field.ravel(),common.ravel()])
            exact=expm_multiply(matrix*patch["seconds"],starts).reshape((*field.shape,2))[r-1,r,r]
            if not i: base=exact
            for j,out in enumerate((s,s["control"])):
                assert abs(out["residual"])<=1e-9*out["initial"]
                errors.append(abs(exact[j]-out["concentration"]))
                if not i:continue
                delta=exact[j]-base[j]
                assert abs(delta-out["change"])<out["stepChange"]+1e-10
                if patch["directionScreen"][i-1]["result"]!="UNKNOWN":
                    assert np.sign(delta)==np.sign(out["change"])
    assert patch["signalFloor"]==1e-10
    for v,s,t in zip(patch["directionScreen"],patch["scenarios"][1:],patch["windows"]["large"]["scenarios"][1:],strict=True):
        for name,u,w in [("original",s,t),("fixed",s["control"],t["control"])]:
            assert v["floorMargin"][name]==min(abs(u["change"]),abs(w["change"]))-1e-10
    return errors

if sys.argv[1:]!=["--atlas"]:
    raise SystemExit("Use --atlas for pinned reference inputs")
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    p.click("#reconstruct")
    def record():
        with p.expect_download() as event:
            p.click("#receipt")
        return json.loads(event.value.path().read_text())
    for key,targets in [("CS23-9226",[83,61]),("CS13-836",[4,54])]:
        raw=atlas_stream.fetch(key,"am")
        shape=amira_header.lattice(raw)[::-1]  # grid size from the file's own header
        decoder="process.stdout.write(require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0)).values)"
        grid=np.frombuffer(subprocess.check_output(["node","-e",decoder],input=raw),np.uint8).reshape(shape)
        p.set_input_files("#file",dict(name="local.am",mimeType="application/octet-stream",buffer=raw))
        p.wait_for_selector("#labels9226" if key.startswith("CS23") else "#grey836")
        if key.startswith("CS13"):
            assert not p.locator("#labels9226").count()
            p.click("[data-label-only]")
        else:
            assert not p.locator("#labels9226 input[type=file]").count()
        if not p.locator("#surface").evaluate("s=>s.open"):p.click("#surface summary")
        p.click("[data-use=centres]")
        p.click("[data-paths] summary")
        assert "vascularReview" not in record()
        p.click("[data-trace]")
        audit=record()["vascularReview"]
        ids=[46,47,42,41,51] if key.startswith("CS13") else [113,68,114,112,62]
        assert [s["id"] for s in audit["candidates"]]==ids
        assert audit["flow"]==audit["maternalExchange"]=="UNKNOWN"
        from scipy.sparse.csgraph import dijkstra
        eligible=ids+([63] if key.startswith("CS23") else [])
        indices=np.flatnonzero(np.isin(grid,eligible))
        labels=grid.ravel()[indices]
        coords=np.array(np.unravel_index(indices,shape))
        u,v=[],[]
        for axis,stride in enumerate((shape[1]*shape[2],shape[2],1)):
            start=np.flatnonzero(coords[axis]<shape[axis]-1)
            dest=indices[start]+stride
            end=np.searchsorted(indices,dest)
            valid=indices[np.minimum(end,len(indices)-1)]==dest
            u.extend(start[valid]);v.extend(end[valid])
        graph=coo_matrix((np.ones(len(u)),(u,v)),shape=(len(indices),len(indices))).tocsr()
        def distances(sequence,ordered):
            rank=np.full(256,-100,dtype=int)
            rank[sequence]=np.arange(len(sequence))
            ranks=rank[labels]
            links=(graph+graph.T).tocoo()
            start,end=ranks[links.row],ranks[links.col]
            valid=(start>=0)&(end>=0)
            if ordered:valid&=(end>=start)&(end<=start+1)
            allowed=coo_matrix((links.data[valid],(links.row[valid],links.col[valid])),shape=graph.shape).tocsr()
            return dijkstra(allowed,directed=True,unweighted=True,indices=np.flatnonzero(labels==sequence[0]),min_only=True)
        lengths=distances(ids,False)
        alternatives=audit.get("alternatives",[])
        if key.startswith("CS23"):
            assert [(q["ordered"],q["labels"]) for q in alternatives]==[(False,ids+[63]),(True,[113,114,63,62]),(True,[113,68,63,62])]
        else:assert not alternatives
        for q in alternatives:
            distance=distances(q["labels"],q["ordered"])[labels==62].min()
            assert q["steps"]==(int(distance) if np.isfinite(distance) else None)
            assert q["status"]==("CONNECTED" if np.isfinite(distance) else "NO_PATH")
            if q["path"]:
                path=q["path"]
                visited=grid.ravel()[path]
                runs=visited[np.r_[True,visited[1:]!=visited[:-1]]].tolist()
                assert runs[0]==113 and runs[-1]==62 and set(runs)<=set(q["labels"])
                if q["ordered"]:assert runs==q["labels"]
                assert len(path)==distance+1 and np.all(np.abs(np.diff(np.array(np.unravel_index(path,shape)),axis=1)).sum(axis=0)==1)
                print("alternative",q["steps"],runs,flush=True)
            else:print("no path",q["labels"],flush=True)
        for route in audit["paths"]:
            distance=lengths[labels==route["target"]].min()
            assert route["steps"]==(int(distance) if np.isfinite(distance) else None)
            assert route["status"]==("CONNECTED" if np.isfinite(distance) else "NO_PATH")
            path=route["path"]
            if path:
                assert len(path)==distance+1
                values=grid.ravel()[path]
                assert values[0]==ids[0] and values[-1]==route["target"] and np.isin(values,ids).all()
                assert np.all(np.abs(np.diff(np.array(np.unravel_index(path,shape)),axis=1)).sum(axis=0)==1)
            print(key,"path",route["target"],route["steps"],flush=True)
        from scipy.ndimage import binary_erosion,binary_dilation
        scale=record()["atlasScale"]
        for route in audit["paths"]+alternatives:
            path=route["path"]
            g=route["geometry"]
            if not path:
                assert g is None
                continue
            coords_path=np.array(np.unravel_index(path,shape))[::-1].T
            steps=np.abs(np.diff(coords_path,axis=0)).sum(axis=0)
            assert g["steps"]==steps.tolist()
            values=grid.ravel()[path]
            breaks=np.r_[0,1+np.flatnonzero(np.diff(values)),len(path)]
            for j,(section,lo,hi) in enumerate(zip(g["sections"],breaks[:-1],breaks[1:],strict=True)):
                mid=(lo+hi-1)//2
                x,y,z=coords_path[mid]
                assert section["step"]==mid and section["cell"]==[x,y,z] and section["label"]==values[mid]
                assert len(section["stations"])==(3 if hi-lo>=5 else 0)
                trace=section["trace"]
                if 5<=hi-lo<=512:
                    comparison=trace["comparison"]
                    trials=comparison["trials"]
                    assert [t["weight"] for t in trials]==[1,2,4,8] and trials[0]==trace["candidate"]
                    eligible=[]
                    for trial in trials:
                        check_candidate(trial,coords_path[lo:hi],grid,values[mid],scale,False)
                        before,after=trial["before"],trial["after"]
                        reasons=[k for k in ("turnPenalty","peakTurn") if after[k]>before[k]+1e-9]
                        if after["meanClearanceMicrometres"]<=before["meanClearanceMicrometres"]+1e-9:reasons.append("no clearance gain")
                        assert reasons==trial["rejections"]
                        if not reasons:eligible.append(trial)
                    chosen=max(eligible,key=lambda t:t["after"]["meanClearanceMicrometres"],default=None)
                    assert comparison["selectedWeight"]==(chosen and chosen["weight"])
                    if route.get("ordered"):print("selected",values[mid],comparison["selectedWeight"],chosen and chosen["after"],[t["rejections"] for t in trials],flush=True)
                    nodes=trace["nodes"]
                    assert len(nodes)==hi-lo
                    gaps=0
                    length=0
                    previous=None
                    for k,node in enumerate(nodes):
                        assert node["step"]==lo+k
                        current=None if node["cell"] is None else np.array(node["cell"])
                        if node["linked"]:
                            assert previous is not None and current is not None
                            pts=np.linspace(previous,current,501)
                            assert np.all(grid[tuple(np.floor(pts+.5).astype(int).T[::-1])]==values[mid])
                            length+=np.linalg.norm((current-previous)*scale["centres"])
                        elif k:gaps+=1
                        previous=current
                    assert trace["gaps"]==gaps
                    check_spans(trace,nodes,gaps,route,grid,values[mid])
                    for k,node in enumerate(nodes):
                        assert (node["reason"] is None)==(node["cell"] is not None)
                        assert node["crossing"]==bool(k and not node["linked"] and node["cell"] and nodes[k-1]["cell"])
                    assert trace["crossings"]==sum(n["crossing"] for n in nodes)
                    assert sum(trace["rejected"].values())==sum(n["cell"] is None for n in nodes)
                    assert trace["retried"]==sum(n["expanded"] for n in nodes)
                    assert trace["recovered"]==sum(n["expanded"] and n["cell"] is not None for n in nodes)
                    if route.get("ordered"):print("breakdown",trace["retried"],trace["recovered"],trace["rejected"],trace["crossings"],flush=True)
                    if gaps:assert trace["lengthMicrometres"] is None
                    else:np.testing.assert_allclose(trace["lengthMicrometres"],length)
                    if route.get("ordered"):print("trace",section["label"],len(nodes),gaps,trace["lengthMicrometres"],[s["orientationChangePercent"] for s in section["stations"]],flush=True)
                else:assert trace is None
                for station in section["stations"]:
                    if station["alternate"]:
                        a1=station["plane"]["fine"]["areaSquareMicrometres"]
                        a2=station["alternate"]["fine"]["areaSquareMicrometres"]
                        if a1 and a2:np.testing.assert_allclose(station["orientationChangePercent"],100*(a2/a1-1))
                        else:assert station["orientationChangePercent"] is None
                for station in section["stations"]+[dict(step=s["step"],radius=s["wide"],plane=s["alternate"]) for s in section["stations"] if s["alternate"]]:
                    step,radius,plane=station["step"],station["radius"],station["plane"]
                    spacing=np.array(scale["centres"])
                    chord=(coords_path[step+radius]-coords_path[step-radius])*spacing
                    basis=np.array([plane["u"],plane["v"],plane["normal"]])
                    np.testing.assert_allclose(basis[2],chord/np.linalg.norm(chord),atol=1e-12)
                    np.testing.assert_allclose(basis@basis.T,np.eye(3),atol=1e-12)
                    for name,factor in [("coarse",1),("fine",3)]:
                        sample=plane[name]
                        r=48*factor
                        pitch=spacing.min()/factor
                        jj,ii=np.mgrid[-r:r+1,-r:r+1]
                        positions=coords_path[step]+pitch*(ii[...,None]*basis[0]+jj[...,None]*basis[1])/spacing
                        cells=np.floor(positions+.5).astype(int)
                        valid=((cells>=0)&(cells<shape[::-1])).all(axis=2)
                        match=np.zeros(valid.shape,bool)
                        match[valid]=grid[tuple(cells[valid].T[::-1])]==values[mid]
                        parts,_=label(match)
                        area=parts==parts[r,r]
                        clipped=area[[0,-1]].any() or area[:,[0,-1]].any() or (binary_dilation(area)&~valid).any()
                        assert sample["clipped"]==bool(clipped)
                        if clipped:assert sample["areaSquareMicrometres"] is None and sample["centroidGrid"] is None
                        else:
                            np.testing.assert_allclose(sample["areaSquareMicrometres"],area.sum()*pitch**2,rtol=1e-12)
                            np.testing.assert_allclose(sample["centroidGrid"],positions[area].mean(axis=0),atol=1e-9)
                comp,_=label(grid[z]==values[mid])
                region=comp==comp[y,x]
                sizes=np.array([binary_erosion(region).sum(),region.sum(),binary_dilation(region).sum()])
                assert sizes.tolist()==[section[k] for k in ("eroded","cells","dilated")]
                for name in ("centres","edges","publishedDepth"):
                    spacing=np.array(scale[name])
                    row=g["assumptions"][name]
                    np.testing.assert_allclose(row["lengthMicrometres"],steps@spacing,rtol=1e-12)
                    np.testing.assert_allclose(row["areasSquareMicrometres"][j],sizes*spacing[0]*spacing[1],rtol=1e-12)
            if route.get("ordered"):
                print("geometry",route["labels"],steps,[[s["plane"]["fine"]["areaSquareMicrometres"] for s in part["stations"]] for part in g["sections"]],flush=True)
        p.locator("[data-routes] > details > summary").last.click()
        if os.getenv("CONTACT_PREVIEW"):
            p.locator("[data-paths]").screenshot(path=os.environ["CONTACT_PREVIEW"]+key+".png")
        if key.startswith("CS23"):
            # Active cell counts are computed from the atlas file (licence not cleared): compared with a pin.
            active_cells={}
            for target in (114,68):
                panel=p.locator(f'[data-route-view="{target}"]').last
                panel.locator(":scope > summary").click()
                canvas=panel.locator("canvas:not([data-screen-map])")
                original=canvas.screenshot()
                panel.locator("select").first.select_option("63")
                panel.locator("input").nth(1).press("ArrowRight")
                panel.locator("input").first.press("End")
                panel.locator("input").nth(2).check()
                assert original!=canvas.screenshot()
                section=next(s for s in alternatives[1 if target==114 else 2]["geometry"]["sections"] if s["label"]==target)
                comparison=section["trace"]["comparison"]
                chosen=next(t for t in comparison["trials"] if t["weight"]==comparison["selectedWeight"])
                panel.locator("input").first.press("Home")
                k=len(chosen["cells"])//2
                panel.locator("input").first.evaluate("(e,k)=>{e.value=k;e.dispatchEvent(new Event('change',{bubbles:true}))}",k)
                panel.locator("[data-opacity]").press("End")
                opaque=canvas.screenshot()
                panel.locator("[data-depth]").uncheck()
                assert canvas.screenshot()!=opaque
                panel.locator("[data-depth]").check()
                panel.locator("[data-cut]").check()
                assert canvas.screenshot()!=opaque
                panel.locator("[data-opacity]").evaluate("(e)=>{e.value=65;e.dispatchEvent(new Event('change',{bubbles:true}))}")
                assert "opacity 65% · station cut" in panel.locator("output").inner_text()
                before_overlay=canvas.screenshot()
                panel.locator("[data-oxygen-route]").check()
                assert "No physiological measurements" in panel.locator("[data-oxygen-note]").inner_text()
                assert before_overlay!=canvas.screenshot()
                def route_trace():
                    current=record()["vascularReview"]["alternatives"][1 if target==114 else 2]
                    return next(s for s in current["geometry"]["sections"] if s["label"]==target)["trace"]
                panel.locator("[data-effects] summary").click()
                assert not route_trace()["oxygen"]["refine"]
                panel.locator("[data-refine-route]").check()
                panel.locator("[data-spatial-route]").check()
                assert "of the squared grid change" in panel.locator("[data-grid-result]").inner_text()
                table=panel.locator("[data-effects] pre")
                assert "64" in table.inner_text()
                check_route_oxygen(route_trace()["oxygen"],chosen["cells"],k,grid,scale)
                final_text=table.inner_text()
                assert "Loss × diffusion" in final_text
                clock=panel.locator("[data-time]")
                clock.press("Home")
                assert route_trace()["oxygen"]["display"]["seconds"]==0
                assert panel.locator("[data-grid-result]").inner_text().count("1.0000000000")==3
                assert table.inner_text()!=final_text and table.inner_text().count("0.0000e+0")==21
                clock.evaluate("(e)=>{e.value=8;e.dispatchEvent(new Event('change',{bubbles:true}))}")
                panel.locator("[data-spread]").check()
                assert route_trace()["oxygen"]["display"]=={"index":8,"seconds":.5,"quantity":"scenario range"}
                if os.getenv("CONTACT_PREVIEW"):
                    panel.locator("[data-effects]").screenshot(path=os.environ["CONTACT_PREVIEW"]+str(target)+"-effects.png")
                    panel.locator("svg").screenshot(path=os.environ["CONTACT_PREVIEW"]+str(target)+"-plot.png")
                    canvas.screenshot(path=os.environ["CONTACT_PREVIEW"]+str(target)+"-route.png")
                expected=route_trace()["oxygen"]["runs"][0]["gridStudy"]["adaptive"]["ring"]
                solver=panel.locator("[data-solver]")
                timing="""async (el,[width,cold])=>{
                  reuseStationWorkers=true;
                  if(cold)dropIdleStation();
                  const WorkerType=window.Worker;
                  let created=0;
                  window.Worker=class extends WorkerType{constructor(...args){super(...args);created++}};
                  const original=window.diffuseField,local=window.adaptiveStation;
                  let uniform=0,adaptive=0,surfaces=0;
                  const draw=window.drawAssembly;
                  window.drawAssembly=(...args)=>{surfaces++;return draw(...args)};
                  window.diffuseField=(...args)=>{uniform++;return original(...args)};
                  window.adaptiveStation=(...args)=>{adaptive++;return local(...args)};
                  try{
                    el.value=width;
                    const start=performance.now();
                    el.dispatchEvent(new Event('change',{bubbles:true}));
                    const dispatch=performance.now()-start;
                    const note=el.closest("[data-route-view]").querySelector("[data-oxygen-note]");
                    if(!note.dataset.pending)throw Error(note.textContent);
                    let ticks=0;
                    while(note.dataset.pending){
                      if(performance.now()-start>15000)throw Error("Worker timeout");
                      await new Promise(done=>requestAnimationFrame(done));ticks++;
                    }
                    if(!note.textContent.startsWith("Adaptive only"))throw Error(note.textContent);
                    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
                    return [performance.now()-start,uniform,adaptive,surfaces,dispatch,ticks,created];
                  }finally{window.Worker=WorkerType;window.diffuseField=original;window.adaptiveStation=local;window.drawAssembly=draw}
                }"""
                for cold,width in [(True,16),(False,32),(False,16),(True,32)]*3:
                    elapsed,uniform,adaptive,surfaces,dispatch,ticks,created=solver.evaluate(timing,[str(width),cold])
                    assert created==int(cold) and uniform==0 and adaptive==0 and surfaces==0 and ticks>0
                    print("viewer",target,width,"cold" if cold else "reuse",round(elapsed,1),round(dispatch,1),ticks,flush=True)
                solver.evaluate("()=>{reuseStationWorkers=false;dropIdleStation()}")
                assert not panel.locator("[data-effects]").is_visible()
                assert not panel.locator("svg").is_visible()
                for width in (32,16):
                    if width==16:solver.select_option("16")
                    panel.locator("[data-oxygen-note]:not([data-pending])").wait_for()
                    data=route_trace()["oxygen"]
                    assert data["execution"]=="worker"
                    assert data["widthOnly"]==width and data["sourceCell"]==chosen["cells"][k]
                    assert data["display"]["seconds"]==.5 and len(data["frames"])==17
                    active_cells[f"{target}/{width}"]=data["stats"]["activeCells"]
                    for i,frame in enumerate(data["frames"]):
                        assert frame["seconds"]==i/16 and frame["step"]==2*i
                        for cell,val in zip(chosen["cells"],frame["samples"],strict=True):
                            offset=np.array(cell)-data["scope"]["originXYZ"]
                            if np.any(offset<0) or np.any(offset>=width):assert val is None
                            else:assert val==1 if i==0 else 0<val<=1.00000001
                    if width==16:assert data["frames"][-1]["samples"][k]==expected
                    if os.getenv("CONTACT_PREVIEW") and width==32:
                        panel.locator("[data-oxygen-note]").screenshot(path=os.environ["CONTACT_PREVIEW"]+str(target)+"-adaptive.png")
                solver.evaluate("""el=>{
                  for(const width of ["32","16","32"]){
                    el.value=width;el.dispatchEvent(new Event("change",{bubbles:true}));
                  }
                }""")
                panel.locator("[data-oxygen-note]:not([data-pending])").wait_for()
                assert route_trace()["oxygen"]["widthOnly"]==32
                solver.select_option("16")
                panel.locator("[data-oxygen-note]:not([data-pending])").wait_for()
                saved=canvas.screenshot()
                panel.locator("input").nth(1).press("ArrowRight")
                assert saved!=canvas.screenshot()
                panel.locator("input").nth(1).press("ArrowLeft")
                assert saved==canvas.screenshot()
                clock.press("End")
                assert route_trace()["oxygen"]["display"]["seconds"]==1
                solver.select_option("0")
                assert "runs" in route_trace()["oxygen"] and panel.locator("svg").is_visible()
                panel.locator("[data-oxygen-route]").uncheck()
                assert "oxygen" not in route_trace()
                panel.locator("button").click()
                assert record()["cursor"]["indexXYZ"]==chosen["cells"][k]
                panel.locator(":scope > summary").click()
            check_pin(active_cells,"0809475224e9c944bd5c34022c25811ffdaee1f277429a59dfaf3ee462328919","active cells")
        transitions=[(i,j) for t in audit["paths"]+alternatives for i,j in zip(t["path"],t["path"][1:]) if grid.flat[i]!=grid.flat[j]]
        for button,(i,j) in zip(p.locator("[data-routes] [data-transition]").all(),transitions,strict=True):
            button.click()
            current=record()
            assert current["cursor"]["indexXYZ"]==list(np.unravel_index(j,shape))[::-1]
            assert current["measurement"]["comparison"]["label"]==grid.flat[i]
            assert current["measurement"]["label"]==grid.flat[j]
        print("checked transitions",len(transitions),flush=True)
        del graph,indices,labels,coords,u,v,lengths
        for a in targets:
            below,above=grid[:-1],grid[1:]
            counts=np.bincount(np.r_[above[below==a],below[above==a]],minlength=256)
            counts[[0,1,a]]=0
            b=51 if a==54 else int(counts.argmax())
            assert counts[b]>=5
            faces=np.flatnonzero(((below==a)&(above==b))|((below==b)&(above==a)))
            print(key,a,b,len(faces),flush=True)
            p.select_option("#label",str(a))
            p.select_option("#contextLabel",str(b))
            assert not p.is_visible("[data-contact-map]")
            p.click("[data-map-run]")
            result=record()
            assert "imageReview" not in result
            review=result["labelReview"]
            assert review["imageEvidence"]=="NONE" and review["registration"]=="UNKNOWN"
            depth=review["depthReview"]
            assert depth["faces"]==len(faces)
            mapped=depth["sampleMap"]
            assert mapped["labels"]==[a,b] and len(mapped["samples"])==5
            print([None if s["screen"] is None else [v["result"] for v in s["screen"]] for s in mapped["samples"]],flush=True)
            assert any(s["screen"] for s in mapped["samples"])
            for s in mapped["samples"]:
                assert s["point"]==list(np.unravel_index(faces[s["number"]-1],grid.shape))[::-1]
            if key.startswith("CS23") or a==54:
                if not p.locator("#oxygen").evaluate("s=>s.open"):p.click("#oxygen summary")
                causes=Counter()
                deviations=[]
                for index,site in enumerate(mapped["samples"]):
                    p.locator("[data-sites] button").nth(index).click()
                    patch=record()["oxygenTrial"]["spatialPatch"]
                    assert patch["probe"]==site["point"] and patch["directionScreen"]==site["screen"]
                    check_contact(patch,grid,a,b)
                    if a!=54:deviations.extend(check_patch(patch,grid,a,b))
                    if index==2 and os.getenv("CONTACT_PREVIEW"):
                        p.locator("[data-contact-pool]").screenshot(path=os.environ["CONTACT_PREVIEW"]+".pool.png")
                    for v in site["screen"]:
                        if v["result"]=="UNKNOWN":
                            assert v["original"] or v["fixed"]
                            causes[tuple(v["original"]),tuple(v["fixed"])]+=1
                print("reasons",causes,"probes",len(deviations),"max error",max(deviations,default=None),flush=True)
                if a!=54:assert len(deviations)==100 and max(deviations)<1e-6
                if a==61:
                    trials={}
                    for index,site in enumerate(mapped["samples"]):
                        weak=[i for i,v in enumerate(site["screen"]) if "signal floor" in v["fixed"] and "unchanged conducting cells" not in v["fixed"]]
                        if not weak:continue
                        p.fill("[data-face]",str(site["number"]))
                        p.click("[data-jump]")
                        for duration in ("0.25","1","4"):
                            p.select_option("[data-duration]",duration)
                            replay=record()["oxygenTrial"]["spatialPatch"]
                            assert replay["seconds"]==float(duration) and replay["probe"]==site["point"]
                            assert max(check_patch(replay,grid,a,b,weak))<1e-6
                            if site["number"]==17237 and duration=="4" and os.getenv("CONTACT_PREVIEW"):
                                p.locator("[data-patch]").screenshot(path=os.environ["CONTACT_PREVIEW"]+".margin.png")
                            for i in weak:
                                s=replay["scenarios"][i+1]
                                t=replay["windows"]["large"]["scenarios"][i+1]
                                trials.setdefault((index,s["direction"]),[]).append((s["nearestSteps"],t["nearestSteps"],s["control"]["change"],t["control"]["change"],replay["directionScreen"][i]["result"]))
                    assert len(trials)==6
                    for name,rows in trials.items(): print(name,rows,flush=True)
                    p.select_option("[data-duration]","1")
                    p.click("[data-map-run]")
                if os.getenv("CONTACT_PREVIEW"):
                    p.locator("[data-sites]").screenshot(path=os.environ["CONTACT_PREVIEW"]+".png")
            p.locator("[data-sites] button").nth(2).click()
            face=record()["labelReview"]["depthReview"]["face"]
            assert face["intensities"] is None and face["lowerIndex"]==faces[face["number"]-1]
            p.click("[data-opposite-face]")
            assert record()["labelReview"]["depthReview"]["face"]["side"]==1
            p.click("[data-use=edges]")
            assert "sampleMap" not in record()["labelReview"]["depthReview"]
            p.click("[data-use=centres]")
            if os.getenv("CONTACT_PREVIEW") and key.startswith("CS23"):
                p.locator("#labels9226").screenshot(path=os.environ["CONTACT_PREVIEW"])
    assert not errors,errors
    browser.close()
print("PASS")
