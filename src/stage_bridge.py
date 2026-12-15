"""Cross-sectional interpolation diagnostic, with no time or growth-rate interpretation."""
import numpy as np
from handedness import catalog_centers, residuals

def matched(left,right):
    tables=[]
    for run in (left,right):
        names=run["names"]
        if len(names)!=len(set(names)) or np.shape(run["pair"])!=(2,len(names),3):
            raise ValueError("Ambiguous centers")
        tables.append(dict(zip(names,np.asarray(run["pair"],float).transpose(1,0,2))))
    a,b=tables
    names=sorted(a.keys() & b.keys())
    if len(names)<5:
        raise ValueError("Insufficient shared candidates")
    if any(not np.array_equal(a[n][1],b[n][1]) for n in names):
        raise ValueError("Inconsistent intermediate specimen")
    xyz=np.array([[a[n][0],a[n][1],b[n][0]] for n in names]).transpose(1,0,2)
    if not np.isfinite(xyz).all():
        raise ValueError("Invalid coordinates")
    return names,xyz

def predict(xyz,k):
    # Withhold the same candidate from both fits. Only its endpoint centers
    # participate in the estimate. Return observed center separately for scoring.
    estimates=[]
    for j in (0,2):
        pair=xyz[[j,1]]
        if np.any(np.var(np.delete(pair,k,axis=1),axis=1).sum(axis=1)<=1e-16):
            raise ValueError("Collapsed training set")
        endpoint,actual=residuals(pair,[k])
        estimates.append(endpoint[0])
    early,late=estimates
    return np.array([early,(early+late)/2,late]),actual[0]

def score(left,right):
    names,xyz=matched(left,right)
    rows=[]
    for k in range(len(names)):
        estimates,actual=predict(xyz,k)
        rows.append(np.linalg.norm(estimates-actual,axis=1))
    return names,np.array(rows)

if __name__=="__main__":
    groups,_=catalog_centers()
    if len(groups)!=2 or any(len(group)!=4 for group in groups):
        raise ValueError("Expected four paired offsets")
    trials=[score(*runs) for runs in zip(*groups)]
    names=trials[0][0]
    if any(labels!=names for labels,_ in trials):
        raise ValueError("Candidate drift")
    errors=np.stack([e for _,e in trials])
    print("Shared",len(names),"root mean square errors, early, midpoint, late")
    print(np.sqrt((errors**2).mean(axis=1)))
    print("Better than both throughout",sum(np.all(errors[:,:,1]<np.minimum(errors[:,:,0],errors[:,:,2])-1e-9,axis=0)))
    for name,values in zip(names,errors.transpose(1,0,2)):
        print(name,np.round(values.min(axis=0),4),np.round(values.max(axis=0),4))
