const assert=require("node:assert/strict");
const {cases,simulate,access,defaults}=require("../src/trajectory.js");
for(const p of cases) for(let i=0;i<p.visits.length;i++){
 const base=simulate(p,i);
 const truncated={...p,visits:p.visits.slice(0,i+1)};
 assert.deepEqual(base,simulate(truncated,i));
 assert.equal(base.count,2000);
 assert.equal(base.band.at(-1)[0],40);
 for(const [w,l,m,h] of base.band)assert(l<=m && m<=h);
 const changed=simulate(p,i,2000,{...defaults,drift:0.25,onset:20});
 for(const [j,[w,...values]] of changed.band.entries()){
   values.forEach((v,k)=>assert(Math.abs(v-base.band[j][k+1]-0.25*Math.max(0,w-Math.max(20,base.now)))<1e-9));
 }
 const fixed=simulate(p,i,20,{...defaults,spread:0,noise:0});
 for(const [,l,m,h] of fixed.band)assert(l===m&&m===h);
}
assert.deepEqual(simulate(cases[0],1).band,simulate(cases[0],2).band);
assert.deepEqual(simulate({seed:1,visits:[[12,null]]},0).band,[]);
assert.equal(access("Valley",24)[2].status,"Unavailable");
assert.equal(access("Valley",24)[1].status,"Late");
assert.equal(access("Valley",36)[1].status,"Within window");
assert.throws(()=>simulate(cases[0],0,1,{...defaults,noise:NaN}));
assert.throws(()=>access("missing",8));
console.log("Passed truncated-history replay, paired effects, missingness and site access checks");
const {replay}=require("../src/trajectory.js");
for(const p of cases){
 const rows=replay(p,3);
 console.log(p.name,rows.map(r=>[r.week,r.error.toFixed(2)]));
 assert.equal(rows.length,p.visits.slice(1).filter(v=>v[1]!==null).length);
 for(let j=1;j<=3;j++){
   if(p.visits[j][1]===null)continue;
   const altered=structuredClone(p);
   altered.visits[j][1]+=100;
   assert.equal(replay(altered,j).at(-1).median,replay(p,j).at(-1).median);
 }
}
const {challenge}=require("../src/trajectory.js");
for(const p of cases){
 const scores=challenge(p,3);
 const altered=structuredClone(p);
 altered.visits[3][1]+=100;
 assert.equal(challenge(altered,3).at(-1).prediction,scores.at(-1).prediction);
 assert.equal(challenge(altered,3).at(-1).selected,scores.at(-1).selected);
 console.log(p.name, scores.map(r=>[r.week,r.selected,r.error]));
}
assert.equal(challenge(cases[1],3).at(-1).selected,"Fixed slope");
