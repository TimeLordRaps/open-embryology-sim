"""Independent matrix exponential for the dimensionless label network."""
import json,subprocess
from pathlib import Path
import numpy as np
from scipy.linalg import expm

rng=np.random.default_rng(59)
cases=[]
for n in [2,3,6,10]:
    for i in range(10):
        v=10**rng.uniform(-3,-1,n)
        edges=[[j,j+1,float(rng.uniform(.01,.1))] for j in range(n-1)]
        if n>3:edges.append([0,n-1,.2])
        cases.append([v.tolist(),edges,i%n,float(rng.uniform(0,2)),.7])
cases.extend([[[1,1,1,1],[[0,1,1],[1,2,1]],0,1,1],
              [[1,1,1],[],0,2,1],[[1,2],[[0,1,1]],0,1e6,1]])
script="""const {stageNetwork}=require('./src/stage_network');
const cases=JSON.parse(require('fs').readFileSync(0));
console.log(JSON.stringify(cases.map(args=>stageNetwork(...args))))"""
output=json.loads(subprocess.check_output(['node','-e',script],cwd=Path(__file__).parent.parent,input=json.dumps(cases).encode()))
worst=0
for (v,edges,source,t,k),s in zip(cases,output,strict=True):
    v=np.array(v)
    lap=np.zeros((len(v),len(v)))
    for i,j,a in edges:
        lap[i,j]=lap[j,i]=a
    lap-=np.diag(lap.sum(1))
    expected=expm(t*k*lap/v[:,None])[:,source] if t<1e6 else np.full(2,1/3)
    worst=max(worst,float(np.max(abs(expected-s['concentration']))))
    np.testing.assert_allclose(expected,s['concentration'],atol=1e-11,rtol=0)
    np.testing.assert_allclose(expected*v/v[source],s['mass'],atol=1e-11,rtol=0)
    assert abs(sum(s['mass'])-1)<1e-12
assert output[-3]['mass'][2]>0 and output[-3]['mass'][3]==0
assert output[-2]['mass']==[1,0,0]
print('PASS',len(output),'cases, maximum absolute concentration difference',worst)

# Integrate concentrations and the two cumulative consumptions independently.
uptake_cases=[[v,edges,list(range(len(v))),t,k,dict(index=i,ratio=r)]
              for v,edges,i,t,k in cases[:-1] for r in (0,1,2,10)]
results=json.loads(subprocess.check_output(['node','-e',script],cwd=Path(__file__).parent.parent,input=json.dumps(uptake_cases).encode()))
worst=0
for (v,edges,_,t,k,u),result in zip(uptake_cases,results,strict=True):
    v=np.array(v)
    n=len(v)
    operator=np.zeros((n+2,n+2))
    for i,j,area in edges:
        for a,b in [(i,j),(j,i)]:
            operator[a,b]+=k*area/v[a]
            operator[a,a]-=k*area/v[a]
    for i in range(n):
        selected=i==u['index']
        loss=u['ratio'] if selected else 1
        operator[i,i]-=loss
        operator[n if selected else n+1,i]=loss*v[i]/v.sum()
    expected=expm(t*operator)@np.r_[np.ones(n),0,0]
    actual=np.r_[result['concentration'],result['selected'],result['other']]
    worst=max(worst,float(np.max(abs(expected-actual))))
    np.testing.assert_allclose(actual,expected,atol=1e-11,rtol=0)
    assert abs(result['remaining']-expected[:n]@v/v.sum())<1e-11
print('PASS',len(results),'uptake cases, maximum absolute difference',worst)

# The sparse solver works with cell counts. Compare individual pieces, including
# separated pieces of one label, with a dense exponential on small graphs.
samples=[]
for n in [3,7,13]:
    for repeat in range(20):
        sizes=rng.integers(1,120,n).tolist()
        codes=[1 if i%2==0 else 2 for i in range(n)]
        left=list(range(n-2))
        graph=dict(sizes=sizes,codes=codes,regions=[0]*(n-1)+[1],left=left,
                   right=[i+1 for i in left],weights=rng.uniform(.01,300,n-2).tolist(),
                   target=1,initial=sum(sizes[::2]))
        samples.append([graph,float(rng.uniform(0,3)),float(rng.uniform(0,1)),repeat%5])
samples.append([dict(sizes=[1,10000,10000],codes=[1,1,2],regions=[0,1,0],
                     left=[0],right=[2],weights=[10000],target=1,initial=10001),1,.7,2])
sparse_script=script.replace('stageNetwork','sparsePiecePool')
rows=json.loads(subprocess.check_output(['node','-e',sparse_script],cwd=Path(__file__).parent.parent,input=json.dumps(samples).encode()))
worst=0
for (g,t,k,r),row in zip(samples,rows,strict=True):
    v=np.array(g['sizes'])
    selected=np.array(g['codes'])==1
    n=len(v)
    # Use amounts as the state, with one absorbing state for selected consumption.
    m=np.zeros((n+1,n+1))
    for i,j,w in zip(g['left'],g['right'],g['weights'],strict=True):
        for a,b in [(i,j),(j,i)]:
            m[b,a]+=k*w/v[a]
            m[a,a]-=k*w/v[a]
    for i in range(n):
        m[i,i]-=r if selected[i] else 1
        if selected[i]:m[n,i]=r
    end=expm(t*m)@np.r_[v,0.]
    ref=np.r_[end[:n][selected]/v[selected],end[:n].sum()/v.sum(),end[n]/v.sum(),end[:n][selected].sum()/v[selected].sum()]
    actual=np.r_[row['local'],row['remaining'],row['selected'],row['concentration']]
    worst=max(worst,float(np.max(abs(ref-actual))))
    np.testing.assert_allclose(ref,actual,atol=1e-10,rtol=0)
    assert row['residual']<1e-9 and max(row['delta'])<=1e-6
print('PASS',len(samples),'sparse networks, maximum absolute difference',worst)

# Joint runs with two assigned codes and a background compartment.
joint_cases=[]
for g,t,k,r in samples[:-1]:
    codes=[1+i%3 for i in range(len(g['sizes']))]
    rates=[r,0.5 if r else 3]
    targets=[dict(target=j,rate=rate,initial=sum(v for v,c in zip(g['sizes'],codes) if c==j))
             for j,rate in enumerate(rates,1)]
    joint_cases.append([{**g,'codes':codes,'initial':targets[0]['initial']},t,k,1,targets[::-1]])
joint_rows=json.loads(subprocess.check_output(['node','-e',sparse_script],cwd=Path(__file__).parent.parent,input=json.dumps(joint_cases).encode()))
worst=0
for (g,t,k,_,targets),outputs in zip(joint_cases,joint_rows,strict=True):
    codes=np.array(g['codes'])
    v=np.array(g['sizes'])
    n=len(v)
    rates={x['target']:x['rate'] for x in targets}
    m=np.zeros((n+3,n+3))
    for i,j,w in zip(g['left'],g['right'],g['weights'],strict=True):
        for a,b in [(i,j),(j,i)]:
            m[b,a]+=k*w/v[a]
            m[a,a]-=k*w/v[a]
    for i,code in enumerate(codes):
        rate=rates.get(code,1)
        m[i,i]-=rate
        m[n+code-1,i]=rate
    end=expm(t*m)@np.r_[v,0.,0.,0.]
    for item,row in zip(targets,outputs,strict=True):
        mask=codes==item['target']
        ref=np.r_[end[:n][mask]/v[mask],end[:n][mask].sum()/v[mask].sum(),end[n+item['target']-1]/v.sum(),end[-1]/v.sum(),end[:n].sum()/v.sum()]
        actual=np.r_[row['local'],row['concentration'],row['selected'],row['background'],row['remaining']]
        np.testing.assert_allclose(actual,ref,atol=1e-10,rtol=0)
        worst=max(worst,float(np.max(abs(actual-ref))))
        assert row['joint'] and row['change']<=1e-6 and max(row['delta'])<=1e-6
print('PASS',len(joint_cases),'joint networks, maximum absolute difference',worst)


# Joint with exactly one non-background rate must reproduce the individual
# solver for that code, and equal rates must decay uniformly at exp(-rate*t).
equiv_cases=[]
for g,t,k,r in samples[:-1]:
    codes=[1+i%3 for i in range(len(g['sizes']))]
    for target,rate in [(1,r),(2,0.5),(3,3)]:
        initial=sum(v for v,c in zip(g['sizes'],codes) if c==target)
        if not initial:continue
        equiv_cases.append([{**g,'codes':codes,'target':target,'initial':initial},t,k,rate,
                            [dict(target=target,rate=rate,initial=initial)]])
equiv_rows=json.loads(subprocess.check_output(['node','-e',sparse_script],cwd=Path(__file__).parent.parent,input=json.dumps(equiv_cases).encode()))
worst=0
for (g,t,k,rate,targets),outputs in zip(equiv_cases,equiv_rows,strict=True):
    assert len(outputs)==1
    row=outputs[0]
    ref=np.r_[row['local'],row['concentration'],row['selected'],row['background'],row['remaining']]
    # Individual solver on the same graph must agree on every reported field.
    single=json.loads(subprocess.check_output(['node','-e',sparse_script],cwd=Path(__file__).parent.parent,
        input=json.dumps([[g,t,k,rate]]).encode()))[0]
    actual=np.r_[single['local'],single['concentration'],single['selected'],
                1-single['selected']-single['remaining'],single['remaining']]
    worst=max(worst,float(np.max(abs(ref-actual))))
    np.testing.assert_allclose(ref,actual,atol=1e-12,rtol=0)
    assert row['joint'] and row['change']<=1e-6
print('PASS',len(equiv_cases),'joint-single-rate equivalence cases, maximum absolute difference',worst)

uniform_cases=[]
for g,t,k,r in samples[:-1]:
    codes=[1+i%3 for i in range(len(g['sizes']))]
    for rate in [0,0.5,1,2,7]:
        targets=[dict(target=j,rate=rate,initial=sum(v for v,c in zip(g['sizes'],codes) if c==j)) for j in (1,2,3)]
        if any(not x['initial'] for x in targets):continue
        uniform_cases.append([{**g,'codes':codes,'initial':targets[0]['initial']},t,k,1,targets])
uniform_rows=json.loads(subprocess.check_output(['node','-e',sparse_script],cwd=Path(__file__).parent.parent,input=json.dumps(uniform_cases).encode()))
worst=0
for (g,t,k,_,targets),outputs in zip(uniform_cases,uniform_rows,strict=True):
    rate=targets[0]['rate']
    expected=float(np.exp(-rate*t))
    for row in outputs:
        worst=max(worst,abs(row['concentration']-expected),abs(row['remaining']-expected),
                  float(np.max(np.abs(np.array(row['local'])-expected))))
        assert row['background']==0 and row['change']<=1e-6
    total_selected=sum(row['selected'] for row in outputs)
    assert abs(total_selected-(1-expected))<1e-9,total_selected
print('PASS',len(uniform_cases),'uniform-rate decay cases, maximum absolute difference',worst)
