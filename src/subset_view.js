"use strict";
function subsetComparison(data,target,gap,budget){
 const rows=data[target][gap],others=Object.keys(data).filter(k=>k!==target);
 const sum=a=>a.reduce((x,y)=>x+y,0);
 const options=Array.from({length:2**(gap-1)},(_,i)=>i)
   .filter(i=>i.toString(2).split("1").length-1===budget);
 const total=rs=>sum(rs.map(r=>r.hits.at(-1)));
 const count=(rs,i)=>sum(rs.map(r=>r.hits[i]));
 // Choose by mean training fraction. Ascending bit masks break ties.
 const train=options.map(i=>sum(others.map(k=>count(data[k][gap],i)/total(data[k][gap]))));
 const chosen=options[train.indexOf(Math.max(...train))];
 const shared=sum(rows.map(r=>Math.max(...options.map(i=>r.hits[i]))));
 const separate=sum(rows.map(r=>sum(r.private.slice(0,budget+1))));
 return {options,chosen,shared,separate,total:total(rows),hits:options.map(i=>count(rows,i))};
}
function renderSubsets(data,target,gap,budget,labels){
 const r=subsetComparison(data,target,gap,budget);
 const id=k=>document.getElementById("subset"+k);
 const describe=i=>Array.from({length:gap-1},(_,k)=>k+1).filter(k=>i&(1<<(k-1))).join(", ");
 const select=id("Choice"),old=Number(select.value);
 const key=[target,gap,budget].join("/");
 select.replaceChildren(...r.options.map(i=>new Option(describe(i),i)));
 select.value=String(select.dataset.key===key&&r.options.includes(old)?old:r.chosen);
 select.dataset.key=key;
 select.onchange=()=>{
   const hits=r.hits[r.options.indexOf(Number(select.value))];
   id("Result").textContent=hits+" resolved · "+(r.total-hits)+" unknown across "+r.total+" eligible windows";
 };
 select.onchange();
 id("Training").textContent="The other two specimens selected offsets "+describe(r.chosen)+". That choice resolved "+
   r.hits[r.options.indexOf(r.chosen)]+" windows here.";
 id("Limits").textContent="Best fixed set "+Math.max(...r.hits)+" · Best per group "+r.shared+" · Best per window "+r.separate;
 const connected=Object.values(labels).reduce((n,row)=>n+row.kept+row.lost,0);
 id("Reasons").textContent=budget===gap-1?"All intervening sections are visible. Every path is determined.":
   "Sharing reduces the maximum by "+(r.separate-r.shared)+" windows. Even with separate choices, "+
   connected+" connected windows and "+(r.total-r.separate-connected)+" disconnected windows remain uncertain. A hidden plane could always be empty.";
}
if(typeof module!=="undefined")module.exports={subsetComparison};
