"""Sensitivity to systematic sample origin, holding specimen and grid fixed."""
from stage_radial_test import cloud, grids, directions, extent, np

def replay():
    phases = [0.125, 0.375, 0.5, 0.625, 0.875]
    samples = [cloud(g, phases) for g in grids]
    names = sorted(samples[0][0])
    assert len(names) == 10
    for group in samples:
        for stage in group:
            assert sorted(stage) == names
            for name in names:
                item = stage[name]
                assert item['centre'] == group[0][name]['centre']
                assert len(item['points']) == 3 * min(item['count'], 6000)
    for mode in ('cube','edges','centres','table'):
        # Independently shift each specimen. No stage shares an acquisition origin.
        differences = []
        for name in names:
            a,b,c = [np.stack([directions(stage,name,extent(i,mode)) for stage in group])
                     for i,group in enumerate(samples)]
            a,b,c = a[:,None,None],b[None,:,None],c[None,None,:]
            def error(predicted):
                return np.sqrt(np.mean((predicted-c)**2,axis=(-2,-1)))
            differences.append(error((a+b)/2)-error(b))
        delta = np.stack(differences,axis=-1).reshape(-1,len(names))
        assert delta.shape == (len(phases)**3,10)
        assert np.isfinite(delta).all()
        means = delta.mean(axis=1)
        print(mode,'mean error difference range',means.min(),means.max(),flush=True)
        for name,values in zip(names,delta.T):
            print(name,round(values.min(),6),round(values.max(),6),sum(values<0),flush=True)

if __name__ == '__main__':
    replay()
