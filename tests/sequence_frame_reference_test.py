"""Compare viewer alignment with independent rigid fits. Downloads pinned grids in memory."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # derived files: data/derived/ (build_local_data.py), digest-checked
from pathlib import Path
import json
import subprocess
import numpy as np
from stage_inputs import read as primary, PINS
from sequence_grids import read as additional

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = 'CS16-6517'
EXTRACT = """
const grid=JSON.parse(process.argv[1]);
const raw=require('fs').readFileSync(0);
const sample=require('./src/intermediate_sample').sampleIntermediate(
  raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),grid);
const model=require('./src/specimen3512').intermediateModel(grid,sample);
const labels=Object.fromEntries(Object.entries(model.labels).map(([k,v])=>[k,{centre:v.centre,extent:v.extent}]));
const points=sample.points.map(p=>Array.from(p.slice(0,1)));
console.log(JSON.stringify({...grid,step:model.step,labels,points}));
"""
FRAMES = """
const models=new Map(JSON.parse(require('fs').readFileSync(0,'utf8')).map(m=>[m.case,m]));
const {sequenceFrame,sequenceGapSensitivity,sequenceCentreCheck,relativeOmissions}=require('./src/sequence_frame');
const shared=sequenceFrame(models,null,0).keys;
console.log(JSON.stringify(shared.map(target=>{
  const f=sequenceFrame(models,target,0);
  const peaks=Object.fromEntries([...f.gaps.keys()].map(id=>[id,sequenceGapSensitivity(models,f,id,target)]));
  const checks=Object.fromEntries([...models.keys()].map(id=>[id,sequenceCentreCheck(models,f,id,target)]));
  for(const [id,c] of Object.entries(checks))if(c){
    c.omissions=relativeOmissions(models,f,id,target);
    c.extent=sequenceCentreCheck(models,f,id,target,true);
    c.relative=sequenceCentreCheck(models,f,id,target,"relative");
  }
  return [target,f.keys,Object.fromEntries(f.gaps),peaks,checks];
})));
"""


def extract(grid):
    case = grid['case']
    reader = primary if case in PINS else additional
    for attempt in range(3):
        try:
            raw = reader(case, 'am')
            break
        except ValueError as error:
            if str(error) != 'truncated atlas' or attempt == 2:
                raise
    model = json.loads(subprocess.check_output(
        ['node', '-e', EXTRACT, json.dumps(grid, separators=(',', ':'))], cwd=ROOT, input=raw))
    print('Loaded', case, flush=True)
    return model


def aligned(source, reference, anchors, target):
    a, b = source[anchors], reference[anchors]
    x, y = a.mean(axis=0), b.mean(axis=0)
    u, singular, vt = np.linalg.svd((a-x).T @ (b-y))
    if singular[-1] <= singular[0]*1e-12:
        raise ValueError('Indeterminate centre geometry')
    rotation = u @ np.diag([1, 1, np.sign(np.linalg.det(u @ vt))]) @ vt
    return (source[target]-x) @ rotation + y


def gap(source, reference, anchors, target):
    return np.linalg.norm(aligned(source, reference, anchors, target)-reference[target])


def stage18_sensitivity(centres, names, baseline):
    """Bound mean error differences over a finite set of rigid alignments."""
    cases = sorted(centres)
    assert [int(c[2:4]) for c in cases[-3:]] == [17, 18, 23]
    margins = []
    for case in cases:
        by_target = []
        for target in range(len(names)):
            anchors = [i for i in range(len(names)) if i != target]
            changes = []
            for omitted in [None, *anchors]:
                keys = [i for i in anchors if i != omitted]
                assert target not in keys and len(keys) == (10 if omitted is None else 9)
                left, actual, right = [aligned(centres[c], centres[case], keys, target)
                                       for c in cases[-3:]]
                errors = [np.linalg.norm(left + (right-left)/6 - actual),
                          np.linalg.norm(left-actual)]
                if case == REFERENCE and omitted is None:
                    np.testing.assert_allclose(errors, baseline[target][:2], atol=1e-6, rtol=0)
                changes.append(errors[0]-errors[1])
            by_target.append(changes)
        delta = np.asarray(by_target)
        assert delta.shape == (11, 11) and np.isfinite(delta).all()
        # Each target may lose a different anchor, so bound all combinations.
        low = delta[:, 1:].min(axis=1).mean()
        high = delta[:, 1:].max(axis=1).mean()
        print(case, 'linear minus nearest mean, intact / omission bounds',
              np.round([delta[:, 0].mean(), low, high], 3))
        margins.append(delta)
    for name, values in zip(names, np.stack(margins).transpose(1, 0, 2)):
        print(name, 'stage 18 range', np.round([values.min(), values.max()], 3))


def audit(models):
    frames = json.loads(subprocess.check_output(
        ['node', '-e', FRAMES], input=json.dumps(models).encode(), cwd=ROOT))
    names = sorted(set.intersection(*(set(m['labels']) for m in models)))
    assert len(models) == 6 and len(names) == 11
    assert [row[0] for row in frames] == names
    centres = {m['case']: np.array([m['labels'][k]['centre'] for k in names]) for m in models}
    reference = centres[REFERENCE]
    differences = []
    for case, source in centres.items():
        if case == REFERENCE:
            continue
        results = []
        for index, (target, keys, observed, peaks, _) in enumerate(frames):
            assert set(observed) == set(centres)-{REFERENCE}
            anchors = [i for i in range(len(names)) if i != index]
            assert keys == [names[i] for i in anchors]
            expected = gap(source, reference, anchors, index)
            np.testing.assert_allclose(observed[case], expected, rtol=0, atol=1e-6)
            differences.append(abs(observed[case]-expected))
            changes = [(abs(gap(source, reference, [i for i in anchors if i != j], index)
                            - expected), names[j]) for j in anchors]
            peak = peaks[case]
            np.testing.assert_allclose(peak['change'], max(changes)[0], rtol=0, atol=1e-6)
            assert peak['omitted'] == max(changes)[1]
            results.append((expected, target, max(changes)))
        change, tissue, omitted = max((c, t, k) for _, t, (c, k) in results)
        print(case, 'median gap %.3f, largest change %.3f for %s omitting %s (header units)'
              % (np.median([r[0] for r in results]), change, tissue, omitted))
    extent_rows = []
    components = []
    relative_rows = []
    margins = []
    labels = {m['case']: m['labels'] for m in models}
    rows = []
    nearest = {s: [] for s in (15, 16, 17, 18)}
    cases = sorted(centres)
    stages = [int(case[2:4]) for case in cases]
    assert stages == [13, 15, 16, 17, 18, 23]
    for index, (target, _, _, _, checks) in enumerate(frames):
        anchors = [j for j in range(len(names)) if j != index]
        points = [aligned(centres[c], reference, anchors, index) for c in cases]
        assert checks[cases[0]] is None and checks[cases[-1]] is None
        tissue = []
        for j in range(1, 5):
            left, actual, right = points[j-1:j+2]
            prediction = [np.interp(stages[j], stages[j-1:j+2:2], pair)
                          for pair in zip(left, right)]
            expected = np.linalg.norm(np.array([prediction, left, right])-actual, axis=1)
            result = checks[cases[j]]
            np.testing.assert_allclose([result[k] for k in ('linear', 'left', 'right')],
                                       expected, rtol=0, atol=1e-6)
            earlier, later = stages[j-1], stages[j+1]
            assert [result['previousStage'], result['nextStage']] == [earlier, later]
            choices = [min(order, key=lambda s: abs(s-stages[j]))
                       for order in ((earlier, later), (later, earlier))]
            baseline = [expected[1 if s == earlier else 2] for s in choices]
            np.testing.assert_allclose([result['nearestEarly'], result['nearestLate']],
                                       baseline, rtol=0, atol=1e-6)
            nearest[stages[j]].append([expected[0], *baseline])
            a, truth, b = [np.array(labels[c][target]['extent']) for c in cases[j-1:j+2]]
            estimate = np.array([np.interp(stages[j], [earlier, later], pair) for pair in zip(a,b)])
            spread = np.linalg.norm(np.array([estimate,a,b])-truth, axis=1)
            np.testing.assert_allclose([result['extent'][k] for k in ('linear','left','right')],
                                       spread, rtol=0, atol=1e-6)
            # Independent radius via all pairwise squared distances.
            scaled = []
            for case, vector in zip(cases[j-1:j+2], (a,truth,b)):
                pts = centres[case][anchors]
                radius_sq = np.sum((pts[:,None,:]-pts[None,:,:])**2)/(2*len(pts)**2)
                scaled.append(vector/np.sqrt(radius_sq))
            lo, mid, hi = scaled
            interp = [np.interp(stages[j], [earlier,later], pair) for pair in zip(lo,hi)]
            relative = np.linalg.norm(np.array([interp,lo,hi])-mid, axis=1)
            np.testing.assert_allclose([result['relative'][k] for k in ('linear','left','right')],
                                       relative, rtol=0, atol=1e-11)
            omitted_rows = []
            assert [r['omitted'] for r in result['omissions']] == [names[k] for k in anchors]
            for omitted, observed in zip(anchors, result['omissions']):
                subset = [k for k in anchors if k != omitted]
                normalized = []
                for case, vector in zip(cases[j-1:j+2], (a,truth,b)):
                    pts = centres[case][subset]
                    norm = np.linalg.norm(pts[:,None,:]-pts[None,:,:])/(np.sqrt(2)*len(pts))
                    normalized.append(vector/norm)
                x, y, z = normalized
                interpolated = [np.interp(stages[j], [earlier,later], pair) for pair in zip(x,z)]
                gain = [np.linalg.norm((x if s == earlier else z)-y)-np.linalg.norm(interpolated-y)
                        for s in choices]
                np.testing.assert_allclose([observed['early'],observed['late']], gain, rtol=0, atol=1e-11)
                omitted_rows.append(gain)
            margins.append(omitted_rows)
            relative_rows.append([relative[0], *[relative[1 if s == earlier else 2] for s in choices]])
            predicted = np.array([estimate,a,b])
            lengths = np.linalg.norm(predicted, axis=1)
            radius = np.linalg.norm(truth)
            size = np.abs(lengths-radius)
            proportion = np.linalg.norm(predicted/lengths[:,None]-truth/radius, axis=1)
            for suffix, values in [('Size',size),('Proportion',proportion)]:
                np.testing.assert_allclose([result['extent'][k+suffix] for k in ('linear','left','right')],
                                           values, rtol=0, atol=1e-9)
            shape_squared = lengths*radius*proportion**2
            np.testing.assert_allclose(size**2 + shape_squared, spread**2, rtol=1e-10, atol=1e-9)
            if stages[j] == 18:
                components.append(np.stack([size, proportion, size**2, shape_squared])[:, :2])
            extent_rows.append([spread[0], *[spread[1 if s == earlier else 2] for s in choices]])
            tissue.append(expected)
        print(target, 'mean linear, earlier, later', np.mean(tissue, axis=0).round(3))
        rows.extend(tissue)
    assert len(rows) == len(extent_rows) == 44
    print('Extent linear and nearest by stage', np.array(extent_rows).reshape(11,4,3).mean(axis=0))
    gains = np.array(margins).reshape(11,4,10,2)
    for col, stage in enumerate(stages[1:-1]):
        g = gains[:,col]
        print('Omission', stage, 'mean gain bounds', g.min(axis=1).mean(axis=0),
              g.max(axis=1).mean(axis=0), 'robust wins', (g.min(axis=1)>0).sum(axis=0))
    for name, g in zip(names,gains[:,3,:,0]):
        print('Stage18',name,round(g.min(),5),round(g.max(),5))
    relative = np.array(relative_rows).reshape(11,4,3)
    print('Relative extent means by stage', relative.mean(axis=0))
    print('Relative extent pooled', relative.mean(axis=(0,1)))
    print('Relative stage 18 linear wins', np.sum(relative[:,3,0]<relative[:,3,1]))
    assert len(components) == 11
    print('Stage 18 linear vs stage 17, mean size, proportion, squared size, weighted squared proportion',
          np.mean(components, axis=0))
    print('Stage 18 linear wins by component', (np.array(components)[:,:,0]<np.array(components)[:,:,1]).sum(axis=0))
    print('Extent pooled' , np.mean(extent_rows, axis=0))
    stage18_sensitivity(centres, names, nearest[18])
    for subset in [(15,), (16,), (17,), (18,), (15,16,17), (15,16,17,18)]:
        errors = np.concatenate([nearest[s] for s in subset])
        assert errors.shape == (11*len(subset), 3)
        print(subset, 'linear, nearest earlier ties, nearest later ties',
              errors.mean(axis=0).round(3), 'linear wins',
              (errors[:, :1] < errors[:, 1:]).sum(axis=0))
    print('44 tissue-stage checks in header units', np.mean(rows, axis=0))
    assert len(differences) == 55
    print('55 withheld gaps, maximum absolute solver difference', max(differences), 'header units')


if __name__ == '__main__':
    grids = []
    for filename in ('src/intermediate_grids.js', 'src/sequence_grids.js'):
        text = resolve(filename).read_text(encoding='utf8')
        grids.extend(json.loads(text.split('=', 1)[1].split(';', 1)[0]))
    audit([extract(g) for g in grids])
