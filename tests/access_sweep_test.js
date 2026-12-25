"use strict";
const assert=require("node:assert/strict");
const {accessSweep}=require("../src/access_sweep");
const {hospitalStudy}=require("../src/joint_sites");
const samples=Array.from({length:2000},(_,i)=>({score:(i*43)%71,
 absent:[i%11,3,1],present:[2,i%7,1]}));
const config={credits:500,cost:3,limit:100,minimum:50};
function compare(slots,options,axis,size,all=false){
 const rows=accessSweep(samples,73,slots,options,axis);
 assert.equal(rows.length,size);
 for(const [i,row] of rows.entries()){
   if(i)assert.equal(row[axis],rows[i-1][axis]+1);
   if(!all&&i>5&&i<size-5&&i%101)continue;
   const direct=hospitalStudy(samples,73,slots,{...options,[axis]:row[axis]}).policies.guaranteed;
   assert.deepEqual(row.counts,direct.counts);
   assert.equal(row.spent,direct.spent);
   assert.equal(row.scans,direct.selected.length);
   for(const [j,group] of row.errors.entries())group.forEach((x,m)=>assert.ok(Math.abs(x-direct.errors[j][m])<1e-10));
 }
 console.log(axis,size,"matched",all?"all":"sampled", "direct allocations");
}
compare(500,config,"minimum",84,true);
compare(500,config,"credits",3701,true);
compare(2000,{...config,credits:4000,cost:5,limit:500},"minimum",501,true);
compare(2000,{...config,minimum:0,cost:5,limit:500},"credits",4001);
compare(0,config,"minimum",1,true);
compare(199,config,"credits",0,true);
compare(500,{...config,limit:49},"credits",0,true);
compare(2000,{...config,cost:5,limit:500,minimum:500},"credits",1,true);
assert.throws(()=>accessSweep(samples,73,500,config,"cost"),RangeError);
