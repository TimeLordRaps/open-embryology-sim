"use strict";
const assert=require("node:assert/strict");
const {networkRoads}=require("../src/staff_network");
const {localStaffStudy}=require("../src/local_staff");
const {queueTransfers,trafficStudy}=require("../src/staff_traffic");
const samples=Array.from({length:2000},(_,i)=>({score:i%37,absent:[2,3,4],present:[1,2,3]}));
const settings={radius:60,deadline:55,delay:10,fee:1};
const id=(a,b)=>[a,b].sort().join("-");
const distances=Object.fromEntries(networkRoads.map(([a,b,d])=>[id(a,b),d]));
// Independently advance individual units, releasing at most capacity per road per epoch.
function reference(transfers,{capacity,road,background}){
 const units=transfers.flatMap(({via,units},index)=>Array.from({length:units},()=>({via,index,ready:10,k:0})));
 const result=transfers.map(()=>[]);
 const queues=Object.fromEntries(Object.keys(distances).map(k=>[k,[]]));
 queues[road]=Array(background).fill(null);
 for(let minute=10;units.some(u=>!u.done);minute+=5){
   assert.ok(minute<=3000);
   for(const u of units)if(u.ready===minute){
     if(u.k===u.via.length-1){
       result[u.index].push(minute);
       u.done=true;
     }else queues[id(u.via[u.k],u.via[u.k+1])].push(u);
   }
   for(const [key,q] of Object.entries(queues))for(const u of q.splice(0,capacity))if(u){
     u.ready=minute+distances[key];
     u.k++;
   }
 }
 return result;
}
const transfers=[[1,2,3,4],[4,3,2,1],[3,2],[2,3,4],[1,3,2],[2,4]].map((via,i)=>({via,units:i*3+3}));
const fixture={current:{plan:{},settings,transfers},roads:networkRoads,closed:[]};
let runs=0;
for(const road of Object.keys(distances))for(const capacity of [1,2,5,17,2000])for(const background of [0,3,19]){
 const controls={road,capacity,background};
 const replay=queueTransfers(fixture,controls);
 const expected=reference(transfers,controls);
 for(const [i,t] of replay.summaries.entries()){
   assert.equal(t.first,Math.min(...expected[i]));
   assert.equal(t.last,Math.max(...expected[i]));
   assert.equal(t.onTime,expected[i].filter(x=>x<=55).length);
   assert.equal(t.onTime+t.late,t.units);
 }
 for(const entries of Object.values(replay.ledger)){
   const loads={};
   for(const e of entries){
     assert.ok(e.enter>=e.ready);
     loads[e.enter]=(loads[e.enter]||0)+e.units;
     assert.ok(loads[e.enter]<=capacity);
   }
 }
 runs++;
}
const config={credits:500,cost:3,limit:100,minimum:50};
const study=(closed,shifts=[6,0,1,1])=>localStaffStudy(samples,73,500,config,shifts,50,50,settings,closed).network;
const detour=study(["1-2"]);
const replay=(capacity,background)=>trafficStudy(detour,samples,{road:"1-3",capacity,background});
const free=replay(50,0);
assert.equal(free.completed.length,250);
assert.deepEqual(free.completed,detour.current.selected);
const queued=replay(25,10);
assert.equal(queued.completed.length,215);
assert.deepEqual(queued.shortfall,[0,35,0,0]);
assert.equal(queued.spent,detour.current.plan.spent);
assert.deepEqual(queued.summaries.map(t=>[t.first,t.last]),[[55,65]]);
assert.equal(new Set(queued.completed).size,215);
assert.ok(Math.abs(queued.errors[0][0]-(2-215/2000))<1e-10);
assert.equal(replay(25,25).missed,50);
for(const [capacity,background] of [[0,1],[2,-1],[2.5,1],[1,2001]])assert.throws(()=>replay(capacity,background),RangeError);
assert.throws(()=>trafficStudy(detour,samples,{road:"1-2",capacity:25,background:0}),RangeError);
const isolated=study(Object.keys(distances),[2,2,2,2]);
assert.equal(trafficStudy(isolated,samples,{road:null,capacity:1,background:0}).missed,0);
console.log(runs,"unit-level comparisons, bidirectional limits, competing load, delivery scoring and isolation passed");

// Check route choice against exact small cases and a harmful diversion.
const single={road:"1-2",capacity:1,background:0};
function compare(transfers,adaptive=true,radius=60,closed=[],controls=single){
 return queueTransfers({...fixture,closed,current:{plan:{},settings:{...settings,deadline:70,radius},transfers}},controls,adaptive);
}
const junction=[{via:[1,2,4],units:1},{via:[4,2],units:8}];
const changed=compare(junction).summaries.find(t=>t.transfer===0);
assert.deepEqual(changed.via,[1,2,3,4]);
assert.equal(changed.first,70);
assert.deepEqual(compare(junction,true,59).summaries.find(t=>t.transfer===0).via,[1,2,4]);
const competing=[{via:[1,2],units:9},{via:[1,3],units:8}];
const total=adaptive=>compare(competing,adaptive).summaries.reduce((n,t)=>n+t.onTime,0);
assert.equal(total(false),17);
assert.equal(total(true),16);
const load={road:"1-2",capacity:5,background:50};
const open=study([]);
const routed=trafficStudy(open,samples,load,true);
assert.equal(routed.rerouted,30);
assert.equal(routed.completed.length,205); // 55 minute deadline
assert.equal(routed.spent,500);
assert.deepEqual(routed.shortfall,[0,45,0,0]);
assert.equal(compare([{via:[1,2],units:50}],true,60,["1-3"],load).rerouted,0);
assert.throws(()=>queueTransfers({...fixture,roads:[[1,2,11]]},single,true),RangeError);
for(const road of Object.keys(distances))for(const capacity of [1,2,5,17,2000])for(const background of [0,3,19]){
 const controls={road,capacity,background};
 const result=compare(transfers,true,60,[],controls);
 assert.deepEqual(result,compare(transfers,true,60,[],controls));
 const totals=transfers.map(()=>0);
 let legs=background;
 for(const t of result.summaries){
   const planned=transfers[t.transfer].via;
   assert.equal(t.via[0],planned[0]);
   assert.equal(t.via.at(-1),planned.at(-1));
   assert.equal(new Set(t.via).size,t.via.length);
   assert.ok(t.via.slice(1).reduce((sum,v,i)=>sum+distances[id(t.via[i],v)],0)<=60);
   assert.equal(t.onTime+t.late,t.units);
   totals[t.transfer]+=t.units;
   legs+=t.units*(t.via.length-1);
 }
 assert.deepEqual(totals,transfers.map(t=>t.units));
 for(const entries of Object.values(result.ledger)){
   const loads={};
   for(const e of entries){
     assert.ok(e.enter>=e.ready);
     loads[e.enter]=(loads[e.enter]||0)+e.units;
     assert.ok(loads[e.enter]<=capacity);
     legs-=e.units;
   }
 }
 assert.equal(legs,0);
}
console.log("Adaptive routing, junction change, adverse example and 75 conservation checks passed");
