"use strict";
const assert=require("node:assert/strict");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const read=name=>JSON.parse(html.split("const "+name+"=")[1].split(";")[0]);
const prior=read("stressStudy"),tables=read("corrections");
const rules=["equal","adaptive","quarter","half"];
let cells=0;
for(const [i,share] of [0,.5,.9].entries())for(const [j,scale] of [3,6].entries()){
 const original=prior[2*i+j],group=tables[scale+"/"+share];
 for(const n of new Set([3,scale]))for(const q of new Set([0,share])){
   if(n===3&&q===0)continue;
   const row=group[n+"/"+q];
   assert.deepEqual(row.seeds,original.seeds);
   for(const start of ["0.6","-0.6"])for(const state of ["prior","updated","laterOnly","both"]){
     const batches=row.results[start][state];
     assert.equal(batches.length,5);
     const independent=n===3?original:group[n+"/0"];
     for(let b=0;b<5;b++)for(let m=0;m<3;m++)for(const rule of rules){
       const values=batches[b][m][rule];
       assert(values.length===7&&values[0]>0);
       for(const k of [1,3,5]){
         assert(Number.isInteger(values[k])&&values[k]>=0&&values[k]<=2000);
         assert(Number.isFinite(values[k+1])&&values[k+1]>=values[0]);
         cells++;
       }
       if(state!=="both"){
         const control=(state==="prior"?original:independent).results[start][state][b][m][rule];
         values.forEach((x,k)=>assert(Math.abs(x-control[k])<1e-7));
       }
     }
   }
 }
}
console.log(cells,"additional outcomes checked");
for(const row of [prior[5],...Object.values(tables["6/0.9"])]){
 const batches=row.results["0.6"].both;
 console.log(batches[0][0].quarter.map((_,j)=>(batches.reduce((n,b)=>n+b[0].quarter[j],0)/(j%2?100:5)).toFixed(2)).join(" "));
}
