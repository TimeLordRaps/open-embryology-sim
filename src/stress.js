"use strict";
const fs=require("node:fs"), assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
process.chdir(__dirname);
const hash=()=>createHash("sha256").update(fs.readFileSync("trajectory.js")).update(fs.readFileSync("stress.js")).digest("hex");
const digest=hash();
const {simulate,cases}=require("./trajectory.js");
const folder=".exercise-"+process.pid;
fs.mkdirSync(folder);
const status={pid:process.pid,digest,passed:0,state:"running"};
function save(){
 fs.writeFileSync(folder+"/next",JSON.stringify(status,null,2));
 fs.renameSync(folder+"/next",folder+"/status.json");
}
function step(){
 try{
  if(fs.existsSync(folder+"/stop")||digest!==hash()){
   status.state="stopped";save();return;
  }
  const n=status.passed, index=n%4, seed=n+1;
  const p={...cases[Math.floor(n/4)%2],seed};
  const settings={drift:(n%21-10)/20,spread:(n%11)/10,noise:(n%17)/8,onset:12+n%29};
  status.latest={seed,index,name:p.name,settings};
  const a=simulate(p,index,2000,{...settings,drift:0});
  const b=simulate({...p,visits:p.visits.slice(0,index+1)},index,2000,settings);
  for(const [i,[week,l,m,h]] of b.band.entries()){
   assert(l<=m&&m<=h);
   const shift=settings.drift*Math.max(0,week-Math.max(b.now,settings.onset));
   for(let k=1;k<=3;k++)assert(Math.abs(b.band[i][k]-a.band[i][k]-shift)<1e-8);
  }
  status.passed++;
  save();
  setTimeout(step,2000);
 }catch(e){status.state="failed";status.error=String(e);save();process.exitCode=1;}
}
step();
