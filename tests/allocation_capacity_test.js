"use strict";
const assert=require("node:assert/strict");
const {allocate,evaluate}=require("../src/allocation_capacity");
const data=require("../fixtures/allocation_capacity.json");
for(const group of data.groups){
 const visible=group.rows.map(({observed,predicted})=>new Proxy({observed,predicted},{
   get(target,key){assert.ok(Object.hasOwn(target,key));return target[key];}
 }));
 for(const policy of ["nearest","order"]){
   let prev=[];
   for(let budget=0;budget<=8;budget++){
     const selected=allocate(visible,budget,policy);
     assert.deepEqual(selected.slice(0,prev.length),prev);
     assert.ok(selected.length<=budget);
     for(const mode of ["separate","shared"]){
       const masked=group.rows.map((r,i)=>new Proxy(r,{get(target,key){
         if(["separate","shared"].includes(key))assert.ok(key===mode&&selected.includes(i));
         return target[key];
       }}));
       assert.deepEqual(evaluate(masked,budget,policy,mode).selected,selected);
     }
     prev=selected;
   }
 }
}
const tied=Array.from({length:8},()=>({predicted:[0,0,0],observed:[3,3,3]}));
assert.deepEqual(allocate(tied,2,"nearest"),[0,1]);
for(const b of [-1,.5,9])assert.throws(()=>allocate(tied,b,"order"),RangeError);
console.log("Pre-repeat input isolation, unselected reading isolation, ties and capacity checks passed");
