"use strict";
// Ratios cancel a common cell volume. Both encodings use identical pairs.
function conventionScores(rows){
 const keys=Object.keys(rows);
 const eligible=keys.filter(k=>{
   const r=rows[k];
   return Number.isFinite(r.volume)&&r.volume>0&&[r.code,r.declared].every(n=>Number.isSafeInteger(n)&&n>0);
 });
 const pairs=[];
 for(const [i,a] of eligible.entries())for(const b of eligible.slice(i+1)){
   const x=rows[a],y=rows[b],target=x.volume/y.volume;
   const fold=k=>Math.max(x[k]/y[k]/target,target/(x[k]/y[k]));
   pairs.push({a,b,code:fold("code"),declared:fold("declared")});
 }
 const median=k=>{
   const v=pairs.map(p=>p[k]).sort((x,y)=>x-y);
   return v.length?(v[Math.floor(v.length/2)]+v[Math.floor((v.length-1)/2)])/2:null;
 };
 return {pairs,eligible,code:median("code"),declared:median("declared"),
   wins:pairs.filter(p=>p.code<p.declared).length,losses:pairs.filter(p=>p.code>p.declared).length};
}
function renderExtension(id,valid){
 const el=k=>document.getElementById("extra"+k);
 const rows=typeof atlasExtension==="undefined"?null:atlasExtension.cases[id];
 const select=el("Pair"),last=select.value;
 select.replaceChildren();
 select.disabled=true;
 select.onchange=null;
 el("Exceptions").replaceChildren();
 el("Coverage").textContent=el("Result").textContent=el("Excluded").textContent="";
 el("Score").textContent="UNKNOWN · No matching evidence.";
 if(!valid||!rows||typeof atlasConvention==="undefined"||atlasExtension.workbook!==atlasConvention.workbook||
    atlasExtension.archive!==atlasConvention.archive)return;
 const included={},excluded=new Map();
 for(const [cell,row] of Object.entries(rows)){
   if(row.status==="eligible")included[cell]=row;
   else{
     if(!excluded.has(row.status))excluded.set(row.status,[]);
     excluded.get(row.status).push(cell);
   }
 }
 const s=conventionScores(included);
 if(s.eligible.length!==Object.keys(included).length)return;
 const describe=key=>included[key].name+" ("+key+")";
 const fmt=v=>Number(v.toPrecision(9));
 el("Coverage").textContent=s.eligible.length+" eligible of "+(Object.keys(rows).length-(excluded.get("original")?.length||0))+
   " additional columns · "+(s.eligible.map(describe).join(", ")||"none");
 for(const [status,cells] of excluded){
   const line=document.createElement("p");
   line.textContent=(status==="original"?"Original panel":status)+" ("+cells.length+") · "+cells.join(", ");
   el("Excluded").append(line);
 }
 if(!s.pairs.length){
   el("Score").textContent="UNKNOWN · Fewer than two eligible additional structures.";
   return;
 }
 el("Score").textContent="Position closer in "+s.wins+" of "+s.pairs.length+" pairs · Identifier closer in "+s.losses+
   " · Tied "+(s.pairs.length-s.wins-s.losses)+". Median discrepancy "+fmt(s.code)+"× by position and "+fmt(s.declared)+"× by identifier.";
 if(s.losses){
   const note=document.createElement("p");
   note.textContent="Pairs favoring the declared identifier · Select a pair to inspect it.";
   el("Exceptions").append(note);
   for(const pair of s.pairs.filter(p=>p.declared<p.code)){
     const button=document.createElement("button");
     button.type="button";
     button.textContent=included[pair.a].name+" / "+included[pair.b].name;
     button.onclick=()=>{select.value=pair.a+"-"+pair.b;select.onchange()};
     el("Exceptions").append(button);
   }
 }
 for(const p of s.pairs)select.add(new Option(describe(p.a)+" / "+describe(p.b),p.a+"-"+p.b));
 if([...select.options].some(o=>o.value===last))select.value=last;
 select.disabled=false;
 select.onchange=()=>{
   const pair=s.pairs[select.selectedIndex];
   el("Result").textContent="Position discrepancy "+fmt(pair.code)+"× · Identifier discrepancy "+fmt(pair.declared)+"×";
 };
 select.onchange();
}
function renderConvention(id,name,valid){
 renderExtension(id,valid);
 renderBoundary(id,valid&&typeof atlasExtension!=="undefined"&&typeof atlasConvention!=="undefined"&&atlasExtension.workbook===atlasConvention.workbook&&atlasExtension.archive===atlasConvention.archive);
 const byId=k=>document.getElementById("volume"+k);
 const rows=typeof atlasConvention==="undefined"?null:atlasConvention.cases[id];
 const select=byId("Other"),last=select.value;
 select.replaceChildren();
 select.disabled=true;
 select.onchange=null;
 byId("Detail").textContent=byId("Row").textContent="";
 byId("Score").textContent="UNKNOWN · No matching assignment evidence.";
 if(!valid||!rows?.[name])return;
 const r=rows[name],s=conventionScores(rows);
 const fmt=v=>Number(v.toPrecision(6));
 byId("Row").textContent="Workbook cell "+r.cell+" · Grid cells by position "+r.code.toLocaleString("en-US")+
   " · By declared identifier "+r.declared.toLocaleString("en-US");
 if(!s.pairs.length)return;
 byId("Score").textContent="Median discrepancy · Position "+fmt(s.code)+"× · Identifier "+fmt(s.declared)+
   "×. Position closer in "+s.wins+" of "+s.pairs.length+" matched pairs. "+(Object.keys(rows).length-s.eligible.length)+" labels excluded.";
 const exceptions=s.pairs.filter(p=>p.declared<p.code);
 if(exceptions.length)byId("Score").textContent+=" Identifier closer for "+exceptions.map(p=>p.a+" / "+p.b).join(", ")+".";
 if(!s.eligible.includes(name)){
   byId("Detail").textContent=r.volume>0&&r.declared===0?"Conflict · The workbook reports a positive volume but the declared identifier selects zero grid cells. Pair ratios are undefined.":"UNKNOWN · A positive count or volume is unavailable.";
   return;
 }
 for(const key of s.eligible)if(key!==name)select.add(new Option(key.replaceAll("_"," "),key));
 if(s.eligible.includes(last)&&last!==name)select.value=last;
 select.disabled=false;
 select.onchange=()=>{
   const other=rows[select.value];
   byId("Detail").textContent="Selected label divided by comparison label · Workbook "+fmt(r.volume/other.volume)+
     " · Position "+fmt(r.code/other.code)+" · Identifier "+fmt(r.declared/other.declared)+".";
 };
 select.onchange();
}
if(typeof module!=="undefined")module.exports={conventionScores};
