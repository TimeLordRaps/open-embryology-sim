import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # derived files: data/derived/ (build_local_data.py), digest-checked
"""Verify viewer centres and principal spreads against paired image stacks in local header coordinates.

Only one image plane is decoded at a time. The two formats share segmentation,
label names and bounding-box calibration, so agreement tests extraction only.
"""
from hashlib import sha256
from io import BytesIO
import json
import numpy as np
from PIL import Image, ImageSequence
from sequence_frame_reference_test import ROOT, primary, additional, PINS, extract


def stack_centres(grid, raw):
    if sha256(raw).hexdigest() != grid['pins'][1]:
        raise ValueError('Image identity mismatch')
    w, h, d = grid['dims']
    y, x = np.indices((h, w), dtype=float).reshape(2, -1)
    counts = np.zeros(256, dtype=np.int64)
    sums = np.zeros((256, 3), dtype=np.int64)
    products = np.zeros((256, 3, 3), dtype=np.int64)
    planar = (x*x, x*y, y*y)
    digest = sha256()
    with Image.open(BytesIO(raw)) as stack:
        palette = stack.getpalette()
        for z, page in enumerate(ImageSequence.Iterator(stack)):
            if page.size != (w, h) or page.getpalette() != palette:
                raise ValueError('Inconsistent plane')
            labels = np.asarray(page).ravel()
            if labels.dtype != np.uint8 or labels.size != w*h:
                raise ValueError('Expected one byte per voxel')
            digest.update(labels)
            codes = labels.astype(np.intp)
            n = np.bincount(codes, minlength=256)
            counts += n
            sums[:, 2] += z*n
            for axis, weights in enumerate((x, y)):
                values = np.bincount(codes, weights, minlength=256).astype(np.int64)
                sums[:, axis] += values
                products[:, axis, 2] += z*values
            products[:, 2, 2] += z*z*n
            for (i, j), weights in zip(((0, 0), (0, 1), (1, 1)), planar):
                products[:, i, j] += np.bincount(codes, weights, minlength=256).astype(np.int64)
    if z+1 != d or digest.hexdigest() != grid['decoded']:
        raise ValueError('Stack identity mismatch')
    np.testing.assert_array_equal(counts, np.pad(grid['counts'], (0, 256-len(grid['counts']))))
    # The viewer uses distances from the first grid point, excluding box offsets.
    spans = np.diff(np.reshape(grid['box'], (3, 2)), axis=1).ravel()
    intervals = np.array(grid['dims'])-1
    step = spans/intervals
    result = {}
    for key, name in grid['names'].items():
        i = int(key)
        count = int(counts[i])
        # Exact integer centering avoids cancellation in small, offset labels.
        upper = products[i]
        raw_second = upper + np.triu(upper, 1).T
        total = sums[i].astype(object)
        centered = raw_second.astype(object)*count - np.outer(total, total)
        covariance = centered.astype(float)/(count**2)
        # Uniform occupied cuboids contribute within-cell variance on each axis.
        covariance = (covariance + np.eye(3)/12)*np.outer(step, step)
        eigenvalues = np.linalg.eigvalsh(covariance)
        assert np.all(eigenvalues > 0)
        result[name] = (sums[i]*step/count, np.sqrt(eigenvalues[::-1]))
    return result


def verify(grid):
    case = grid['case']
    model = extract(grid)
    reader = primary if case in PINS else additional
    for attempt in range(3):
        try:
            raw = reader(case, 'tif')
            break
        except ValueError as error:
            if str(error) != 'truncated atlas' or attempt == 2:
                raise
    expected = stack_centres(grid, raw)
    assert set(expected) == set(model['labels']) and len(expected) == len(grid['names'])
    errors = []
    for name, (centre, extent) in expected.items():
        actual = model['labels'][name]['centre']
        assert np.isfinite(centre).all()
        np.testing.assert_allclose(actual, centre, rtol=0, atol=1e-8, err_msg=case+' '+name)
        measured = model['labels'][name]['extent']
        np.testing.assert_allclose(measured, extent, rtol=0, atol=1e-8, err_msg=case+' '+name)
        errors.append((np.max(np.abs(actual-centre)), np.max(np.abs(measured-extent))))
    print(case, len(errors), 'centre and spread maximum errors', np.max(errors, axis=0), 'header units', flush=True)
    return errors


if __name__ == '__main__':
    grids = []
    for filename in ('src/intermediate_grids.js', 'src/sequence_grids.js'):
        text = resolve(filename).read_text(encoding='utf8')
        grids.extend(json.loads(text.split('=', 1)[1].split(';', 1)[0]))
    assert len(grids) == len({g['case'] for g in grids}) == 6
    errors = [e for grid in grids for e in verify(grid)]
    assert len(errors) == 242
    print('Verified', len(errors), 'centre and spread maximum errors', np.max(errors, axis=0), 'header units')
