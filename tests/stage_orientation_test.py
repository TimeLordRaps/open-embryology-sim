"""Check viewer landmark alignment against planar orthogonal Procrustes fits."""
from itertools import combinations
from stage_radial_test import grids,cloud,node,extent,json,np

def reference(stages,target,axis):
    coords=[]
    keys=sorted(set(stages[0])-{target,axis})
    for stage in stages:
        origin=stage[target]
        n=stage[axis]-origin
        n/=np.linalg.norm(n)
        u=np.cross(n,np.eye(3)[np.argmin(abs(n))])
        u/=np.linalg.norm(u)
        rays=np.array([stage[k]-origin for k in keys])
        rays/=np.linalg.norm(rays,axis=1)[:,None]
        coords.append(rays@np.array([u,np.cross(n,u)]).T)
    coords=np.array(coords)
    norms=np.linalg.norm(coords,axis=2)
    eligible=np.flatnonzero(norms.min(axis=0)>=0.1)
    order=eligible[np.argsort(-norms.min(axis=0)[eligible],kind="stable")]
    if len(order)<3:return None
    unit=coords[:,order]/norms[:,order,None]
    errors=[]
    flips=[]
    for held in range(len(order)):
        train=np.delete(unit,held,axis=1)
        methods=[]
        for landmarks in (train[:,:1],train):
            test=[]
            for i in range(3):
                left,_,right=np.linalg.svd(landmarks[i].T@landmarks[0])
                correction=np.diag([1,np.linalg.det(left@right)])
                test.append(unit[i,held]@left@correction@right)
            methods.append([np.degrees(np.arctan2(abs(np.linalg.det([a,b])),a@b))
                            for a,b in combinations(test,2)])
        reflected=[]
        signs=[]
        for i in range(3):
            left,singular,right=np.linalg.svd(train[i].T@train[0])
            assert i==0 or 2*singular[-1]/len(train[i])>1e-10
            mapping=left@right if i else np.eye(2)
            reflected.append(unit[i,held]@mapping)
            signs.append(np.linalg.det(mapping)<0)
        methods.append([np.degrees(np.arctan2(abs(np.linalg.det([a,b])),a@b))
                        for a,b in combinations(reflected,2)])
        flips.append([a!=b for a,b in combinations(signs,2)])
        errors.append(methods)
    return np.column_stack((np.mean(errors,axis=0).T,np.sum(flips,axis=0)))

def replay():
    original=[{k:np.array(v['centre']) for k,v in cloud(g).items()} for g in grids]
    for mode in ('cube','edges','centres','table'):
        stages=[{k:v*extent(i,mode) for k,v in s.items()} for i,s in enumerate(original)]
        payload=[{k:dict(centre=v.tolist()) for k,v in s.items()} for s in stages]
        actual=json.loads(node(r"""
const {sectionGuides,checkSectionGuides}=require('./src/stage_cut');
const stages=JSON.parse(require('fs').readFileSync(0)),names=Object.keys(stages[0]),out=[];
for(const t of names)for(const a of names)if(t!==a){
 const result=checkSectionGuides(sectionGuides(stages,t,a));
 out.push([t,a,result?.map(r=>[r.single,r.multi,r.optional,r.reversed])??null]);
}
console.log(JSON.stringify(out));
""",json.dumps(payload).encode()))
        assert len({(t,a) for t,a,_ in actual})==90
        results=[]
        for t,a,observed in actual:
            expected=reference(stages,t,a)
            if expected is None:
                assert observed is None
                continue
            np.testing.assert_allclose(observed,expected,rtol=0,atol=1e-8)
            results.append(expected)
        scores=np.stack(results)
        print('Parity',mode,'mean by pair',scores[:,:,:3].mean(axis=0).tolist(),
              'wins',np.sum(scores[:,:,2]<scores[:,:,1]-1e-8),'losses',np.sum(scores[:,:,2]>scores[:,:,1]+1e-8),flush=True)
        print('PASS',mode,len(results),'mean degrees',scores[:,:,:3].mean(axis=(0,1)),
              'mean opposite fits',scores[:,:,3].mean(),
              'multi wins',np.sum(scores[:,:,1]<scores[:,:,0]),'of',len(results)*3,flush=True)

if __name__=='__main__':
    replay()
