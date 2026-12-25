"use strict";
const {study,modes}=require("./observation_replay");
const {population,evaluate}=require("./observation_coverage");
const cases=study(),draws=50;
const rounds=Array.from({length:20},(_,i)=>{
 const seed=81007+101*i;
 const samples=population(cases,seed);
 return {seed,queues:Object.fromEntries(modes.map(mode=>[mode,evaluate(cases,samples,mode,draws)]))};
});
console.log(JSON.stringify({draws,rounds},null,2));
