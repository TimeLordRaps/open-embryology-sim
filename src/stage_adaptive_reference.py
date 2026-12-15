"""Independent selective assembly on shared fine pieces, in memory only."""
import numpy as np
from scipy.sparse import coo_matrix,diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import expm_multiply

def verify_mixed(graph,dims,source,trial):
    nodes=graph['nodes']
    code=np.array([n['code'] for n in nodes])
    blocks=np.array([n['block'] for n in nodes])//2
    left,right,faces=map(np.asarray,zip(*graph['links']))
    same=(code[left]==code[right])&np.all(blocks[left]==blocks[right],axis=1)
    def components(mask):
        adjacency=coo_matrix((np.ones(mask.sum()),(left[mask],right[mask])),shape=(len(nodes),)*2)
        return connected_components(adjacency,directed=False)[1]
    parent=components(same)
    boundary=(code[left]==source)^(code[right]==source)
    split=np.unique(parent[np.r_[left[boundary],right[boundary]]])
    np.testing.assert_equal(len(split),trial['refined'])
    group=components(same&~np.isin(parent[left],split))
    # Match by membership alone. Browser numbering need not agree.
    ids,first=np.unique(group,return_index=True)
    order=np.asarray(trial['mapping'])[first]
    np.testing.assert_array_equal(np.sort(order),ids)
    np.testing.assert_array_equal(order[group],trial['mapping'])
    size=len(ids)
    aggregate=coo_matrix((np.ones(len(group)),(group,np.arange(len(group)))),shape=(size,len(group))).tocsr()
    count=aggregate@np.array([n['count'] for n in nodes])
    centre=(aggregate@np.array([n['sum'] for n in nodes]))/count[:,None]
    volume=count/np.prod(dims)
    np.testing.assert_allclose(volume,np.array(trial['volumes'])[order],rtol=1e-13,atol=0)
    labels=code[first]
    np.testing.assert_array_equal(labels,np.array(trial['codes'])[order])
    initial=(labels==source).astype(float)
    np.testing.assert_array_equal(np.sort(order[initial>0]),np.sort(trial['source']))
    # Integrate each face orientation separately, then sum duplicate links.
    matrix=coo_matrix((size,size)).tocsr()
    for axis in range(3):
        keep=(faces[:,axis]>0)&(group[left]!=group[right])
        u,v=group[left[keep]],group[right[keep]]
        weight=faces[keep,axis]*dims[axis]/np.prod(dims)
        internal=labels[u]==labels[v]
        sep=np.abs(centre[u[internal],axis]-centre[v[internal],axis])
        if np.any(sep<1):
            raise ValueError('Invalid centre separation')
        weight[internal]*=dims[axis]/sep
        matrix+=coo_matrix((weight,(u,v)),shape=(size,size)).tocsr()
    matrix=matrix+matrix.T
    i,j,w=map(np.asarray,zip(*trial['edges']))
    actual=coo_matrix((w,(i,j)),shape=matrix.shape).tocsr()
    actual=(actual+actual.T)[order][:,order]
    np.testing.assert_equal(matrix.nnz,2*len(w))
    np.testing.assert_equal((matrix.sign()!=actual.sign()).nnz,0)
    delta=abs(matrix-actual)
    np.testing.assert_equal((delta>matrix*1e-11).nnz,0)
    generator=diags(.1/volume)@(matrix-diags(np.asarray(matrix.sum(1)).ravel()))
    concentration=expm_multiply(.1*generator,initial)
    balance=abs(volume@concentration/(volume@initial)-1)
    np.testing.assert_allclose(balance,0,atol=1e-9)
    observed=np.asarray(trial['values'])[order]
    np.testing.assert_allclose(observed,concentration,atol=1e-9,rtol=0)
    return size,len(w),float(delta.max()),float(max(abs(observed-concentration))),float(balance)
