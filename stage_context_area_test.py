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

# Relative square units, stomach centre plane toward heart lumen in the unit cube.
EXPECTED={
 "Heart_lumen": [
  0,
  0,
  0
 ],
 "Liver": [
  0.01106064995305208,
  0.030209411509687378,
  0.0389641518000803
 ],
 "Mesonephros": [
  0.002210794439609726,
  0.001978914893901941,
  0.0008293270093068638
 ],
 "Myocardium": [
  0,
  0,
  0
 ],
 "Neural_canal": [
  0.00859815471927769,
  0.001115581716109327,
  0.00024213437750762162
 ],
 "Neural_tube": [
  0.019944030262422696,
  0.013167289981076387,
  0.00740975641742497
 ],
 "Oesophagus": [
  0.003203562605215743,
  0,
  0
 ],
 "Stomach": [
  0.0028637610449543027,
  0.00622952102663599,
  0.017194314210857382
 ],
 "Surrounding_mesenchyme_and_mesentery": [
  0.03752707176965357,
  0.01546103832806022,
  0.006194641756453147
 ],
 "Thyroid_gland": [
  0,
  0,
  0
 ]
}

def check_context(values):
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
