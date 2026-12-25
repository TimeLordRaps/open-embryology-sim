"""Enumerate every stomach position independently of the viewer run search."""
from stage_full_grid_test import extract, coordinates, grids, np

def polygon_metrics(offsets,dims,normal,relative):
    """Intersect all twelve box edges and sort vertices in the plane."""
    from itertools import product
    corners=np.array(list(product([-.5,.5],repeat=3)))/dims
    heights=corners@normal
    mask=np.abs(offsets)<=heights.max()
    offsets=offsets[mask]
    basis=np.cross(normal,[1,0,0])
    basis/=np.linalg.norm(basis)
    axes=np.stack([basis,np.cross(normal,basis)]).T
    uv=corners@axes
    vertices=np.full((len(offsets),12,2),np.nan)
    for k,(i,j) in enumerate((i,i^bit) for bit in (1,2,4) for i in range(8) if not i&bit):
        t=(-offsets-heights[i])/(heights[j]-heights[i])
        hit=(t>=0)&(t<=1)
        vertices[hit,k]=uv[i]+t[hit,None]*(uv[j]-uv[i])
    assert np.all(np.isfinite(vertices[:,:,0]).sum(axis=1)>=3)
    origin=np.nanmean(vertices,axis=1)
    vertices-=origin[:,None,:]
    angles=np.arctan2(vertices[:,:,1],vertices[:,:,0])
    ordered=np.take_along_axis(vertices,angles.argsort(axis=1)[:,:,None],axis=1)
    ordered=np.where(np.isnan(ordered),ordered[:,0:1,:],ordered)
    x,y=ordered.transpose(2,0,1)
    wedge=x*np.roll(y,-1,axis=1)-y*np.roll(x,-1,axis=1)
    areas=wedge.sum(axis=1)/2
    local=((ordered+np.roll(ordered,-1,axis=1))*wedge[:,:,None]).sum(axis=1)/6
    moment=local.sum(axis=0)+areas@(origin+relative[mask]@axes)
    return areas.sum(),np.linalg.norm(moment/areas.sum())

def section_metrics(g):
    """(area, centroid offset, cells) of the stomach centre plane toward the heart lumen."""
    stage=extract(g,('Stomach',))
    xyz=coordinates(stage,'Stomach',g['dims'])
    centres=(xyz+0.5)/g['dims']
    n=len(xyz)
    size=min(6000,n)
    ranks=((2*np.arange(size)+1)*n)//(2*size)
    centre=np.array(stage['Stomach']['centre'])
    delta=np.array(stage['Heart_lumen']['centre'])-centre
    sample=centres[ranks].astype(np.float32)-centre
    radius=np.sqrt(np.mean(np.sum(sample**2,axis=1)))
    values=(centres-centre)@delta/(np.linalg.norm(delta)*radius)
    assert np.min(np.abs(np.abs(values)-0.1))>1e-12
    area,offset=polygon_metrics(values*radius,g['dims'],delta/np.linalg.norm(delta),centres-centre)
    print('offset',g['specimen'],offset,flush=True)
    return float(area),float(offset),int(np.count_nonzero((values>=-0.1)&(values<0.1)))

def exhaustive(g):
    area,_,cells=section_metrics(g)
    # The expected areas are atlas results (licence not cleared): the stomach row of the context
    # areas in data/derived/stage_view_reference.js (src/stage_view_reference.py), same tolerance.
    from local_data import derived_json
    expected=derived_json('stage_view_reference.js')['context']['Stomach'][[x['specimen'] for x in grids].index(g['specimen'])]
    np.testing.assert_allclose(area,expected,rtol=0,atol=1e-12)
    print('polygon area',g['specimen'],area,flush=True)
    return cells

if __name__=='__main__':
    from local_data import check_pin
    actual=[exhaustive(g) for g in grids]
    # Cells within the slab, per stage: atlas results, compared with a SHA-256 pin.
    check_pin(actual,'30f3e7b84c12b47fca08296173e41341961a42f1dec3e3998df44608731efa6b','stomach slab cells')
    print('PASS exhaustive stomach section',actual)
