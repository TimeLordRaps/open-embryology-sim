"use strict";
// Only the two earlier measurements and the requested stage enter the forecast.
function forecastSpread(a,b,targetStage){
 if(!a||!b||![a.stage,b.stage,targetStage].every(Number.isInteger)||
    !(a.stage<b.stage&&b.stage<targetStage)||![a.size,b.size].every(x=>Number.isFinite(x)&&x>0))return null;
 const steps=(targetStage-b.stage)/(b.stage-a.stage);
 const trend=b.size*Math.exp(steps*Math.log(b.size/a.size));
 // Sum of the per-stage multipliers 1/2, 1/4, ... through the target.
 const rate=Math.log(b.size/a.size)/(b.stage-a.stage);
 const damped=b.size*Math.exp(rate*(1-2**(b.stage-targetStage)));
 return [trend,damped].every(x=>x>0&&Number.isFinite(x))?{trend,last:b.size,damped}:null;
}

function spreadMeasurement(model,name){
 const v=model?.labels?.[name]?.extent;
 if(v?.length!==3||!v.every(x=>Number.isFinite(x)&&x>0))return null;
 const size=Math.hypot(...v);
 return Number.isFinite(size)?{stage:Number(model.case.slice(2,4)),size}:null;
}

function renderSpreadAudit(body,grids,models,bands,selected,diagnostics){
 diagnostics?.replaceChildren();
 const history=new Map(),keys=["trend","last","damped"];
 if(bands)bands.replaceChildren();
 body.replaceChildren();
 const stage=g=>Number(g.case.slice(2,4));
 const median=xs=>{
   const v=[...xs].sort((a,b)=>a-b),i=Math.floor(v.length/2);
   return v.length%2?v[i]:(v[i-1]+v[i])/2;
 };
 const unique=g=>{
   const names=Object.keys(g.names).filter(k=>+k>0&&g.counts[k]>0).map(k=>g.names[k]);
   return new Set(names.filter(n=>names.indexOf(n)===names.lastIndexOf(n)));
 };
 for(let i=2;i<grids.length;i++){
   const [a,b,t]=grids.slice(i-2,i+1);
   const gap=stage(t)-stage(b),prior=history.get(gap)||[];
   const summary=diagnostics?.insertRow();
   if(summary)summary.insertCell().textContent=t.case;
   const band=bands?.insertRow();
   const add=x=>{if(band)band.insertCell().textContent=x};
   add(t.case);
   add(prior.length+" / "+new Set(prior.map(r=>r.source)).size);
   const tr=body.insertRow();
   const cell=value=>tr.insertCell().textContent=value;
   cell(t.case);cell(stage(t)-stage(b));
   if(!models.has(a.case)||!models.has(b.case)){
     if(summary){const msg=summary.insertCell();msg.colSpan=5;msg.textContent="Missing earlier specimens"}
     if(band){const status=band.insertCell();status.colSpan=3;status.textContent="Missing earlier specimens"}
     const msg=tr.insertCell();msg.colSpan=9;msg.textContent="Load "+[a,b].filter(g=>!models.has(g.case)).map(g=>g.case).join(" and ");
     continue;
   }
   const earlier=unique(a),later=unique(t),errors=[],changes=[];
   const factors=keys.map(key=>{
     if(prior.length<10)return null;
     const values=prior.map(r=>r[key]).sort((x,y)=>x-y);
     return values[Math.ceil(.9*values.length)-1];
   });
   const current=[];
   let chosen=null;
   const candidates=[...unique(b)].filter(n=>earlier.has(n)).sort();
   for(const name of candidates){
     const f=forecastSpread(spreadMeasurement(models.get(a.case),name),spreadMeasurement(models.get(b.case),name),stage(t));
     if(!f)continue;
     changes.push({name,ratio:f.trend/f.last,change:Math.abs(Math.log(f.trend)-Math.log(f.last))});
     const actual=later.has(name)&&spreadMeasurement(models.get(t.case),name);
     if(name===selected)chosen=f;
     if(actual){
       const record={source:t.case,name,forecast:f,observed:actual.size};
       for(const key of keys)record[key]=Math.max(f[key]/actual.size,actual.size/f[key]);
       current.push(record);
     }
     if(actual)errors.push({trend:Math.abs(f.trend-actual.size),last:Math.abs(f.last-actual.size),damped:Math.abs(f.damped-actual.size),name});
   }
   if(summary&&(!current.length||!factors.every(Number.isFinite))){
     const msg=summary.insertCell();msg.colSpan=5;
     msg.textContent=!factors.every(Number.isFinite)?"Insufficient history":"No scored tissues";
   }
   for(const [j,key] of keys.entries()){
     const factor=factors[j];
     if(!Number.isFinite(factor)){add("Insufficient history");continue}
     const text=chosen?(chosen[key]/factor).toPrecision(6)+" to "+(chosen[key]*factor).toPrecision(6):"No forecast";
     const misses=current.filter(r=>r[key]>factor);
     const hits=current.length-misses.length;
     if(summary&&current.length&&factors.every(Number.isFinite)){
       const row=j?diagnostics.insertRow():summary;
       if(j)row.insertCell().textContent=t.case;
       const widths=current.map(r=>r.forecast[key]*(factor-1/factor));
       const outside=misses.map(r=>r.name.replaceAll("_"," ")+(r.observed>r.forecast[key]?" (above)":" (below)"));
       for(const value of [["Trend","Last","Damped"][j],hits+"/"+current.length,
         median(widths).toPrecision(6),(widths.reduce((a,b)=>a+b,0)/widths.length).toPrecision(6),
         outside.join(", ")||"None"])row.insertCell().textContent=value;
       row.lastElementChild.style.cssText="white-space:normal;min-width:12em";
     }
     add(text+" | factor "+factor.toPrecision(6)+" | "+(current.length?hits+"/"+current.length:"Unscored"));
   }
   history.set(gap,prior.concat(current));
   cell(errors.length+" / "+changes.length+" / "+candidates.length);
   for(const key of ["trend","last","damped"]){
     const xs=errors.map(e=>e[key]);
     cell(xs.length?(xs.reduce((a,b)=>a+b,0)/xs.length).toPrecision(6):"Unknown");
     cell(xs.length?median(xs).toPrecision(6):"Unknown");
   }
   const peak=changes.sort((a,b)=>b.change-a.change)[0];
   const worst=errors.sort((a,b)=>b.trend-a.trend)[0];
   cell(peak?peak.name.replaceAll("_"," ")+" × "+peak.ratio.toPrecision(6):"Unknown");
   cell(worst?worst.name.replaceAll("_"," ")+" · "+worst.trend.toPrecision(6):"Unknown");
 }
}

function renderSpreadForecast(body,rows,models,name){
 body.replaceChildren();
 const stage=r=>Number(r.specimen.slice(2,4));
 function measurement(r){
   return r.id===null?null:spreadMeasurement(models.get(r.specimen),name);
 }
 for(let i=2;i<rows.length;i++){
   const [a,b,target]=rows.slice(i-2,i+1);
   const tr=body.insertRow();
   const cell=x=>tr.insertCell().textContent=typeof x==="number"?x.toPrecision(6):x;
   cell(target.specimen);
   cell(a.specimen+" / "+b.specimen);
   const prediction=forecastSpread(measurement(a),measurement(b),stage(target));
   if(!prediction){
     const msg=tr.insertCell();
     msg.colSpan=7;
     msg.textContent=[a,b].some(r=>r.id===null)?"No unique earlier label":
       [a,b].some(r=>!models.has(r.specimen))?"Load both earlier specimens":"Unknown earlier spread";
     continue;
   }
   cell(prediction.trend);
   cell(prediction.last);
   cell(prediction.damped);
   const observed=measurement(target);
   if(!observed){
     const msg=tr.insertCell();
     msg.colSpan=4;
     msg.textContent=target.id===null?"Unscored · no unique label":models.has(target.specimen)?"Unscored · invalid spread":"Unscored · specimen not loaded";
     continue;
   }
   cell(observed.size);
   cell(Math.abs(observed.size-prediction.trend));
   cell(Math.abs(observed.size-prediction.last));
   cell(Math.abs(observed.size-prediction.damped));
 }
}
if(typeof module!=="undefined")module.exports={forecastSpread,renderSpreadForecast};
