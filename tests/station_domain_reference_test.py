"""Compare each direction against an two-tissue reflecting chain with exact transverse symmetry."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import numpy as np
from scipy.linalg import expm
from station_domain_reference import trajectories

spacing = [12., 17., 29.]
for axis, pitch in enumerate(spacing):
    shape = [1,1,1]
    shape[2-axis] = 2
    labels = np.array([1,2]).reshape(shape)
    points = np.zeros((2,3),int)
    points[1,axis] = 1
    for n in (2,4,8):
        difference = np.diff(np.eye(2*n),axis=0)
        generator = -10/(pitch/n)**2 * (difference.T @ difference) - np.diag([0.]*n+[.1]*n)
        direct = np.array([(expm(t*generator) @ np.ones(2*n)).reshape(2,n).mean(axis=1)
                           for t in np.arange(17)/16])
        reference = trajectories(labels,spacing,points,subdivisions=n)
        np.testing.assert_allclose(reference,direct,rtol=0,atol=4e-15)
        errors = [np.max(abs(trajectories(labels,spacing,points,steps,subdivisions=n)-direct)) for steps in (32,64)]
        assert errors[1] < errors[0]/3
        print(axis, n, np.max(abs(reference-direct)), errors)
with np.testing.assert_raises(ValueError):
    trajectories(np.array([[[0,2]]]),spacing,[[1,0,0]])

for n in (0, -1, True, 2.5, 201):
    with np.testing.assert_raises(ValueError):
        trajectories(labels,spacing,points,subdivisions=n)
np.testing.assert_array_equal(trajectories(labels,spacing,points),
                              trajectories(labels,spacing,points,subdivisions=4))
from station_domain_reference import local_trajectory
volume = np.random.default_rng(71).integers(1,3,size=(12,14,15))
locations = [[0,0,0],[7,6,5],[14,13,11],[1,10,3]]
for n in (2,4,8):
    full = trajectories(volume,[38.,42.,144.],locations,subdivisions=n)
    local = np.column_stack([local_trajectory(volume,[38.,42.,144.],p,n) for p in locations])
    np.testing.assert_allclose(local,full,rtol=0,atol=2e-15)
    print("local versus full",n,np.max(abs(local-full)))

# An excluded cell isolates two active sites with different loss rates.
barrier=np.array([[[2,0,1]]])
isolated=trajectories(barrier,spacing,[[0,0,0],[2,0,0]],masked=True)
np.testing.assert_allclose(isolated[:,0],np.exp(-.1*np.arange(17)/16),rtol=0,atol=4e-15)
np.testing.assert_allclose(isolated[:,1],1.,rtol=0,atol=4e-15)
with np.testing.assert_raises(ValueError):
    trajectories(barrier,spacing,[[1,0,0]],masked=True)
