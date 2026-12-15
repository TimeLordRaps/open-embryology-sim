"""Counterexamples for the paired-stack face audit, without network access."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import copy
import numpy as np
from middle_face_audit import reference,check


def reject(fn):
    try:
        fn()
    except (AssertionError,ValueError):
        return
    raise AssertionError("corruption was accepted")


# Upper-index label varies across rows. Traversal groups by that label before
# position. The same labels recur across a gap with different components.
planes=np.array([[[2,1,1,0,1,2],[2,2,1,0,1,2]],
                 [[2,1,1,0,1,2],[2,2,1,0,1,2]]],dtype=np.uint8)
dims=[6,2,2]
seeds=[[1,0,0],[4,0,0],[0,0,0],[5,0,0]]
graph=dict(labels=[1,1,2,2],counts=[6,4,6,4],seeds=seeds,edges=[
    dict(i=0,j=2,position=1,axis=0,faces=[4,2,0]),
    dict(i=1,j=3,position=5,axis=0,faces=[4,0,0])])
packed=np.array([3,24,22,39,60,58,15,33,51,69],dtype=float)
ref=reference(planes,dims,[1,2],seeds)
check(graph,packed,ref,dims)
for bad in [packed[1:],np.append(packed,69)]:
    reject(lambda:check(graph,bad,ref,dims))
for value in [3,22,24.25,np.nan,25,33]:
    bad=packed.copy()
    bad[1]=value
    reject(lambda:check(graph,bad,ref,dims))
bad=packed.copy()
bad[[1,2]]=bad[[2,1]]
reject(lambda:check(graph,bad,ref,dims))
for key,value in [('faces',[3,3,0]),('j',3),('axis',2)]:
    wrong=copy.deepcopy(graph)
    wrong['edges'][0][key]=value
    reject(lambda:check(wrong,packed,ref,dims))
reject(lambda:reference(planes,dims,[1,2],[seeds[1],*seeds[1:]]))
reject(lambda:reference(planes,dims,[1,2],[[3,0,0],*seeds[1:]]))
print('PASS independent face order, separated pairs and corruption rejection')
