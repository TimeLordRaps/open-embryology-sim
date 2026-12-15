"use strict";
const assert=require("node:assert/strict");
const {rankBudget,costFrontier,timedPlan}=require("../src/observation_budget");
const {failureWeights}=require("../src/observation_probability");
const {study}=require("../src/observation_replay");
const {interleaveSites}=require("../src/observation_outage");
const {clusterRequests}=require("../src/observation_demand");
const base=interleaveSites(study()),cases=require("../fixtures/observation_backup.json");
const size=[19,20,21,22].map(id=>base.filter(x=>x.site===id).length);
const groups=require("../fixtures/observation_budget.json");
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,[a,b]);
const weights=failureWeights(.1,.2,.5);
for(const g of groups)for(const layer of Object.values(g.scores)){
 for(const [hits,total,max,...sites] of Object.values(layer)){
   assert.ok(hits>=0&&hits<=48&&max>=total/211);
   close(total,sites.reduce((s,v,i)=>s+v*size[i],0));
 }
 const ranked=rankBudget(layer,weights,.5,4);
 for(const p of ranked){
   close(p.mean,p.sites.reduce((n,v,i)=>n+v*size[i],0)/211);
   assert.ok(p.maximum+1e-8>=p.worstSite);
 }
 for(const cap of [0,1,2,6]){
   const costs=[2,2,1,1],plans=costFrontier(ranked,costs,cap);
   assert.equal(plans.length,[1,3,6,,,,16][cap]);
   for(const p of plans){
     assert.ok(p.cost<=cap);
     const dominates=q=>q.cost<=p.cost&&q.success>=p.success-1e-8&&q.mean<=p.mean+1e-8&&
       q.maximum<=p.maximum+1e-8&&q.worstSite<=p.worstSite+1e-8&&
       (q.cost<p.cost||q.success>p.success+1e-8||q.mean<p.mean-1e-8||q.maximum<p.maximum-1e-8||q.worstSite<p.worstSite-1e-8);
     assert.equal(p.frontier,!plans.some(dominates));
   }
 }
}
for(const costs of [[1],[0,-1,1,2],[1,NaN,1,2]])assert.throws(()=>costFrontier([],costs,2));
const g=groups.find(x=>x.sharing&&!x.expanded&&x.delay===12);
const rows=cases.map(c=>clusterRequests(base,c.site,c.start));
for(const [first,repaired] of [[15,12],[0,0],[6,2],[12,12]]){
 const totals=[0,0,0,0];let maximum=0;
 for(const [i,c] of cases.entries()){
   const plan=timedPlan(rows[i],c,g,first,repaired,6);
   const waits=plan.arrivals.map((t,j)=>t-j-1);
   maximum+=Math.max(...waits);
   waits.forEach((v,j)=>totals[rows[i][j].site-19]+=v);
 }
 const record=g.scores[6][16*first+repaired];
 assert.equal(record[2],maximum);
 totals.forEach((v,j)=>close(v/size[j],record[j+3]));
}
console.log("Site totals, 192 paired timing replays and cost comparisons passed");
