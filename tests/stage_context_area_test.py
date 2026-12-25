"""Individual box reference for all ten labels in the stomach centre plane."""
from stage_full_grid_test import extract, grids, np
from stage_section_reference_test import polygon_metrics

def context_areas(grid):
    stage=extract(grid)
    dims=np.array(grid['dims'])
    centre=np.array(stage['Stomach']['centre'])
    normal=np.array(stage['Heart_lumen']['centre'])-centre
    normal/=np.linalg.norm(normal)
    reach=np.sum(abs(normal)/dims)/2
    result={}
    for key,item in stage.items():
        area=0.
        ids=item['indices']
        for i in range(0,len(ids),250000):
            points=np.column_stack(np.unravel_index(ids[i:i+250000],dims[::-1])[::-1])
            relative=(points+.5)/dims-centre
            offsets=np.einsum('ij,j->i',relative,normal)
            if np.any(abs(offsets)<reach):
                area+=polygon_metrics(offsets,dims,normal,relative)[0]
        result[key]=float(area)
    return result

# Relative square units, stomach centre plane toward heart lumen in the unit cube, per stage
# (13, 18, 23). They are atlas results (licence not cleared), so they are not written here: they are
# read from data/derived/stage_view_reference.js (src/stage_view_reference.py, build_local_data.py).
def expected_context():
    from local_data import derived_json
    return derived_json('stage_view_reference.js')['context']

def check_context(values):
    EXPECTED=expected_context()
    assert set(values)==set(EXPECTED)
    for name,row in EXPECTED.items():
        assert len(values[name])==3
        np.testing.assert_allclose(values[name],row,rtol=0,atol=1e-12,err_msg=name)
    print("PASS all 30 tissue section areas",flush=True)

if __name__=='__main__':
    rows=[context_areas(g) for g in grids]
    for name in sorted(rows[0]):
        print('Reference',name,[r[name] for r in rows])
    check_context({name:[r[name] for r in rows] for name in rows[0]})
