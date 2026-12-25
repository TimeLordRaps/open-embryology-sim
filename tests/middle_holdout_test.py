"""Verify finite-population limits independently by exact enumeration."""
import json
import math
import subprocess
from pathlib import Path

script="""
const {middleHoldoutPlan:plan,middleHoldoutFaces:draw,middleUpperCount:limit,middleHoldoutCheck:check}=require('./src/middle_holdout');
const assert=require('node:assert/strict');
const sites=[{face:2},{face:5}];
assert.deepEqual(draw(5,sites),[1,3,4]);
assert.deepEqual(draw(1,[{face:1}]),[]);
assert.throws(()=>draw(10,[{face:0}]));
assert.throws(()=>draw(10,[{face:1},{face:1}]));
const words=[2**32-1,1,4,0,0,...Array.from({length:101},(_,i)=>i)];
const picked=draw(101,sites,()=>words.shift());
assert.equal(picked[0],1);
assert.equal(new Set(picked).size,95);
assert(!picked.includes(2)&&!picked.includes(5));
const run=(lo,hi)=>({cases:Object.fromEntries(['centres','edges','table'].map(key=>[key,{history:[
 {intervals:[{label:1,low:0,high:1},{label:2,low:lo,high:hi}]}
]}]))});
const original=[run(.2,.3),run(.7,.8)];
const tests=[run(.4,.5),run(.1,.21),run(.9,.95),run(.4,.5)];
tests[3].cases.edges=run(0,.1).cases.edges;
const audit=check(6,1,original,[3,4,5,6],tests);
assert.deepEqual(audit.definite,[5,6]);
assert.deepEqual(audit.possible,[4,5,6]);
assert.equal(audit.upper,3);
assert.equal(check(2,1,original,[],[]).upper,0);
assert.throws(()=>check(6,1,original,[3],tests));
assert.throws(()=>check(6,1,original,[3,4,4,6],tests));
assert.equal(audit.targetStatus,'NOT_ESTABLISHED');
const sample=Array.from({length:298},(_,i)=>i+3);
const clean=sample.map(()=>run(.4,.6));
assert.equal(check(750653,1,original,sample,clean).targetStatus,'WITHIN_TARGET');
clean[9]=run(.79,.9);
assert.equal(check(750653,1,original,sample,clean).targetStatus,'NOT_ESTABLISHED');
const cases=JSON.parse(require('fs').readFileSync(0));
console.log(JSON.stringify([cases.map(c=>limit(...c)),cases.map(([N])=>plan(N).samples)]));
"""
cases=[(N,n,x) for N in range(1,26) for n in range(N+1) for x in range(n+1)]
cases.extend((750651,96,x) for x in [0,1,5,48,95,96])
cases.extend((N,299,x) for N in (300,450,750651,2**32) for x in (0,1,3,17,149,290,298,299))
cases.extend((N,1,0) for N in [95,96,97,98,99,100,101,199,200,201,999,1000,1001,10000,100000])
results,plans=json.loads(subprocess.check_output(['node','-e',script],input=json.dumps(cases).encode(),cwd=Path(__file__).parent.parent))
for (N,n,x),upper in zip(cases,results,strict=True):
    def accepts(count):
        return 20*sum(math.comb(count,i)*math.comb(N-count,n-i) for i in range(x+1))>=math.comb(N,n)
    assert accepts(upper) and (upper==N or not accepts(upper+1))
for (N,_,_),n in zip(cases,plans,strict=True):
    if N<=96:
        assert n==N
        continue
    cutoff=N//100+1
    def enough(k):
        return 20*math.comb(N-cutoff,k)<math.comb(N,k)
    assert enough(n) and not enough(n-1)
print('PASS',len(cases),'exact limit comparisons, census, disjoint sampling and interval ambiguity')
