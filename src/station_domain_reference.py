"""Independent uniform-grid checks for synthetic route transport. No atlas files written."""
import numpy as np
from scipy.stats import poisson


def walk_terms(rate):
    if not np.isfinite(rate) or rate > 32:
        raise ValueError("Outside reference work range")
    terms = 1
    while poisson.sf(terms-1, rate) > 1e-16:
        terms += 1
    return terms


def local_trajectory(labels, spacing, point, subdivisions, *, masked=False):
    """Each retained walk moves at most one subcell per jump, including reflections."""
    n = subdivisions
    if type(n) is not int or not 1 <= n <= 64:
        raise ValueError("Unsupported local subdivision")
    point = np.asarray(point)
    if (point.shape != (3,) or point.dtype.kind not in "iu" or
            (point < 0).any() or (point >= labels.shape[::-1]).any()):
        raise ValueError("Invalid local position")
    point = point.astype(int)
    rate = 2 * (10 / (np.asarray(spacing,float)[::-1]/n)**2).sum() + 0.1
    radius = (walk_terms(rate)-1+n-1)//n
    start = np.maximum(0,point-radius)
    end = np.minimum(labels.shape[::-1],point+radius+1)
    box = labels[tuple(slice(a,b) for a,b in zip(start,end))[::-1]]
    return trajectories(box,spacing,[point-start],subdivisions=n,masked=masked)[:,0]


def trajectories(labels, spacing, points, steps=None, *, subdivisions=4, masked=False):
    """Return parent means at 17 times from zero to one second, in micromoles per litre.

    Array order is depth, row, column. Points and centre spacings use the reverse order.
    Uniformization weights a discrete walk by Poisson probabilities. Missing neighbours
    retain their probability, implementing reflection. Loss goes to an absorbing state.
    Alternatively integrate by split decay and two-stage explicit diffusion.
    """
    if labels.ndim != 3 or not np.isin(labels, [0,1,2] if masked else [1,2]).all():
        raise ValueError("Invalid reference tissue codes")
    n = subdivisions
    if type(n) is not int or n < 1 or labels.size*n**3 > 8_000_000:
        raise ValueError("Unsupported reference subdivision")
    pitch = np.asarray(spacing, float)[::-1] / n  # micrometres per subcell
    if pitch.shape != (3,) or not np.isfinite(pitch).all() or (pitch <= 0).any():
        raise ValueError("Invalid spacing")
    points = np.asarray(points)
    if (points.ndim != 2 or points.shape[1] != 3 or points.dtype.kind not in "iu"
            or (points < 0).any() or (points >= labels.shape[::-1]).any()):
        raise ValueError("Invalid sample location")
    rates = 10 / pitch**2  # inverse seconds for diffusivity 10 square micrometres per second
    loss = np.kron((labels == 2) * 0.1, np.ones((n, n, n)))
    open_faces=[]
    if masked:
        if (labels[tuple(points.T[::-1])]==0).any():
            raise ValueError("Sample outside active tissue")
        active=np.kron(labels!=0,np.ones((n,n,n),bool))
        for axis in range(3):
            view=np.moveaxis(active,axis,0)
            open_faces.append(view[:-1]&view[1:])
    field = np.ones_like(loss)
    rate = 2 * rates.sum() + 0.1
    boxes = [tuple(slice(n*i, n*(i+1)) for i in p[::-1]) for p in points]

    def sample():
        return np.array([field[box].mean() for box in boxes])

    def diffusion(u):
        out = np.zeros_like(u)
        for axis, r in enumerate(rates):
            flux = r * np.diff(np.moveaxis(u, axis, 0), axis=0)
            if masked:
                flux *= open_faces[axis]
            a = np.moveaxis(out, axis, 0)
            a[:-1] += flux
            a[1:] -= flux
        return out

    if steps is None:
        terms = walk_terms(rate)
        times = np.arange(17) / 16
        weights = poisson.pmf(np.arange(terms)[:, None], rate*times)
        result = np.zeros((17, len(points)))
        for weight in weights:
            result += weight[:, None]*sample()
            field += (diffusion(field)-loss*field)/rate
        return result

    if not isinstance(steps, int) or steps < rate or steps % 16:
        raise ValueError("Unsupported split step count")
    half = np.exp(-loss/(2*steps))
    rows = [sample()]
    for i in range(steps):
        field *= half
        slope = diffusion(field)
        field += (slope + diffusion(field+slope/steps))/(2*steps)
        field *= half
        if (i+1) % (steps//16) == 0:
            rows.append(sample())
    return np.array(rows)


def check_domains(job, result):
    report = result["stats"]["overlap"]
    ids = np.flatnonzero(report["coverage"])
    points = np.array(job["points"])[ids]
    source = np.reshape(job["labels"], (32,)*3)
    exact, coarse, fine = [], [], []
    local = {8: [], 16: [], 20: []}
    spatial = {2: [], 4: exact, 8: []}
    for key in ("union", "inner", "expanded"):
        scope = report[key] if key == "union" else report[key]["scope"]
        origin = np.array(scope["originXYZ"])
        end = origin + scope["dimensionsXYZ"]
        box = source[tuple(slice(a,b) for a,b in zip(origin,end))[::-1]]
        args = box, job["spacing"], points-origin
        assert report[key]["steps"] == 32
        coarse.append(np.array([f[key]["samples"] for f in result["frames"]], float)[:, ids])
        exact.append(trajectories(*args))
        fine.append(trajectories(*args, steps=64))
        for n in (2,8):
            spatial[n].append(trajectories(*args, subdivisions=n))
        if key=="union":
            spatial_report=report[key]["spatial"]
            probe=spatial_report["probe"]
            assert probe["status"]=="SOLVED" and probe["levels"]==[2,4,8]
            j=list(ids).index(job["points"].index(job["centre"]))
            assert ids[j]==spatial_report["station"]
            np.testing.assert_array_equal(probe["point"],points[j]-origin)
            expected=[spatial[n][-1][:,j] for n in probe["levels"]]
            np.testing.assert_allclose(probe["values"],expected,atol=2e-14,rtol=0)
            selected=[i for i,slot in enumerate(probe["slots"]) if slot is not None]
            assert selected==list(ids)
            assert probe["covered"]==probe["eligible"]==len(ids)
            assert probe["coverageStatus"]=="COMPLETE" and probe["reason"] is None
            assert 1<len(probe["batches"])<=4
            assert sum(b["work"] for b in probe["batches"])==probe["work"]
            for i,batch in enumerate(probe["batches"]):
                assert batch["work"]<=30_000_000
                assert batch["work"]==sum(p["visits"] for p in probe["plans"] if p["batch"]==i)
            print("batches",job["label"],probe["batches"],flush=True)
            assert probe["work"]<=120_000_000 and all(plan["cells"]<=1_000_000 for plan in probe["plans"])
            sampled=np.array(probe["byLevel"])
            for i in selected:
                slot=probe["slots"][i]
                target=[spatial[n][-1][:,list(ids).index(i)] for n in probe["levels"]]
                np.testing.assert_allclose(sampled[:,slot],target,atol=2e-14,rtol=0)
            assert probe["peak"]==np.abs(sampled[2]-sampled[1]).max()
            print("fine coverage",job["label"],len(selected),len(ids),probe["peak"],flush=True)
            print("ring",job["label"],probe["work"],np.array(probe["values"])[:,-1],flush=True)
        if job["label"] == 68:
            j = list(ids).index(36)
            for n in local:
                local[n].append(local_trajectory(box,job["spacing"],points[j]-origin,n))
            np.testing.assert_allclose(local[8][-1],spatial[8][-1][:,j],atol=2e-15,rtol=0)
    def peaks(rows):
        return np.abs(np.diff(rows, axis=0)).max(axis=1)
    for rows in (coarse, fine):
        assert np.isfinite(rows).all()
    errors = [np.max(np.abs(np.subtract(rows, exact))) for rows in (coarse, fine)]
    print("label",job["label"],"maximum sample errors",errors,flush=True)
    assert errors[1] < errors[0] and errors[0] < 1e-5
    for n in (2,4):
        differences = np.abs(np.subtract(spatial[n],spatial[n*2]))
        assert np.isfinite(differences).all()
        print("label", job["label"], "subdivisions", n, "to", 2*n,
              "max spatial change per domain", differences.max(axis=(1,2)), flush=True)
    if job["label"] == 68:
        for n, rows in local.items():
            print("local position 36",n,"subdivisions",peaks(rows),flush=True)
        for n, rows in spatial.items():
            print("position 36", n, "subdivisions", peaks(rows)[:,list(ids).index(36)],flush=True)
        j = list(ids).index(36)
        values = [peaks(rows)[:, j] for rows in (coarse, fine, exact)]
        print("position 36 peaks at 32, 64 and continuous time",values,flush=True)
        assert all(b > a > 0 for a,b in values)
        assert np.all(abs(values[1]-values[2]) < abs(values[0]-values[2]))


