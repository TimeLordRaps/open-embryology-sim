"use strict";
// Input is the complete, sparse result of stageFaces.result() for a verified grid.
// A missing pair means zero only within a present, nonempty surface record.
function contactShares(entries,faces,pitch=[1,1,1]){
 if(!Array.isArray(pitch)||pitch.length!==3||!Array.from(pitch).every(x=>Number.isFinite(x)&&x>0))
   throw Error("Invalid pitch");
 // Face area divided by the common cell volume equals reciprocal normal pitch.

 const keys=Object.keys(entries).sort((a,b)=>entries[a].name<entries[b].name?-1:entries[a].name>entries[b].name?1:0);
 const names=keys.map(k=>entries[k].name);
 if(keys.length<2||new Set(names).size!==keys.length||names.some(n=>!n))throw Error("Invalid candidates");
 const count=row=>{
   if(!Array.isArray(row)||row.length!==3||!row.every(n=>Number.isSafeInteger(n)&&n>=0))
     throw Error("Invalid face counts");
   return row[0]/pitch[0]+row[1]/pitch[1]+row[2]/pitch[2];
 };
 const totals=keys.map(k=>{
   const sum=Object.values(faces[k]??{}).reduce((s,row)=>s+count(row),0);
   if(!Number.isFinite(sum)||!sum)throw Error("Missing surface");
   return sum;
 });
 const rows=[];
 for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
   const a=keys[i],b=keys[j],f=faces[a][b],g=faces[b][a];
   if(Boolean(f)!==Boolean(g)||f?.some((n,k)=>n!==g[k]))throw Error("Asymmetric interface");
   const shared=f?f[0]+f[1]+f[2]:0;
   rows.push({a:names[i],b:names[j],shared,share:f?count(f)/(totals[i]/2+totals[j]/2):0});
 }
 return rows;
}

function contactPrediction(early,middle){
 if(!early.length||early.length!==middle.length)throw Error("Incomplete history");
 return early.map(({a,b,share},i)=>{
   const m=middle[i];
   if(a!==m.a||b!==m.b||![share,m.share].every(x=>Number.isFinite(x)&&x>=0&&x<=1))
     throw Error("Incompatible history");
   return {a,b,early:share,baseline:m.share,trend:Math.min(1,Math.max(0,2*m.share-share))};
 });
}

function contactScore(frozen,observed){
 if(!frozen.length||frozen.length!==observed.length)throw Error("Incomplete comparison");
 let persistence=0,trend=0,gains=0,losses=0,retained=0;
 const rows=frozen.map((p,i)=>{
   const {a,b,share,shared}=observed[i];
   if(a!==p.a||b!==p.b||!Number.isFinite(share)||share<0||share>1)throw Error("Invalid outcome");
   const error=Math.abs(p.trend-share),baseError=Math.abs(p.baseline-share);
   persistence+=baseError;trend+=error;
   if(!p.baseline&&share)gains++;
   if(p.baseline&&!share)losses++;
   if(p.baseline&&share)retained++;
   return {...p,observed:share,shared,error,baseError};
 });
 return {rows,persistence:persistence/rows.length,trend:trend/rows.length,gains,losses,retained};
}

function contactMargins({rows}){
 const names=[...new Set(rows.flatMap(r=>[r.a,r.b]))].sort();
 const gap=list=>{
   if(!list.length)throw Error("No comparison pairs");
   return 100*list.reduce((s,r)=>s+r.error-r.baseError,0)/list.length;
 };
 return {full:gap(rows),omitted:names.map(name=>[name,gap(rows.filter(r=>r.a!==name&&r.b!==name))])};
}

// Prepare the fixed counts once per grid. A new interface can appear even
// when the original pair has no shared faces or sample record.
function replacementReader(grid,{faces,samples,replacement},pitch){
 const d=grid.dims[2],zero=new Uint32Array(3*d);
 const keys=Object.keys(grid.entries).sort((a,b)=>grid.entries[a].name<grid.entries[b].name?-1:1);
 function measure(total,profile,bridge){
   if(profile.length!==3*d||bridge.length!==d)throw Error("Incomplete replacement counts");
   return (z,side)=>{
     const i=3*z,j=i+3*side;
     const x=total[0]+profile[j]-profile[i],y=total[1]+profile[j+1]-profile[i+1];
     const depth=total[2]+bridge[z]-profile[i+2]-profile[i+5];
     if(Math.min(x,y,depth)<0)throw Error("Negative surface");
     return x/pitch[0]+y/pitch[1]+depth/pitch[2];
   };
 }
 const surfaces=keys.map(k=>{
   const {profile,bridges}=replacement.surfaces[k];
   const total=[0,1,2].map(axis=>Object.values(faces[k]).reduce((s,f)=>s+f[axis],0));
   return measure(total,profile,bridges);
 });
 const pairs=[];
 for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
   const a=keys[i],b=keys[j],key=Math.min(a,b)*256+Math.max(a,b);
   const f=faces[a][b],profile=samples[key]?.profile;
   if(Boolean(f)!==Boolean(profile))throw Error("Missing interface profile");
   const area=measure(f??[0,0,0],profile??zero,replacement.bridges[key]??zero.subarray(0,d));
   pairs.push({i,j,area,a:grid.entries[a].name,b:grid.entries[b].name});
 }
 return (z,side)=>{
   if(!Number.isInteger(z)||z<1||z>=d-1||![-1,1].includes(side))throw Error("Invalid replacement");
   const totals=surfaces.map(fn=>fn(z,side));
   if(totals.some(t=>!Number.isFinite(t)||t<=0))return null;
   return pairs.map(({i,j,area,a,b})=>({a,b,share:2*area(z,side)/(totals[i]+totals[j])}));
 };
}

function replacementMargins(grids,outputs,pitches){
 const original=grids.map((g,i)=>contactShares(g.entries,outputs[i].faces,pitches[i]));
 return grids.map((g,i)=>{
   const read=replacementReader(g,outputs[i],pitches[i]);
   let min=null,max=null,unknown=0,n=0;
   for(let z=1;z<g.dims[2]-1;z++)for(const side of [-1,1]){
     const changed=read(z,side);
     if(!changed){unknown++;continue}
     const stages=original.slice();stages[i]=changed;
     const score=contactScore(contactPrediction(stages[0],stages[1]),stages[2]);
     const gap=100*(score.trend-score.persistence);
     const row={gap,plane:z+1,copy:z+1+side};
     if(!min||gap<min.gap)min=row;
     if(!max||gap>max.gap)max=row;
     n++;
   }
   return {min,max,n,unknown};
 });
}

function contactStudy(root,grids,faces,inspect,spans,outputs){
 root.replaceChildren();
 try{
   const read=i=>contactShares(grids[i].entries,faces[i]);
   const frozen=contactPrediction(read(0),read(1));
   const result=contactScore(frozen,read(2));
   const make=tag=>document.createElement(tag),panel=make("details"),title=make("summary");
   const note=make("p"),score=make("p"),table=make("table"),wrap=make("div");
   title.textContent="Stage 23 anatomy test · Which interfaces changed?";
   note.textContent="Each pair’s share is twice its shared grid faces divided by both labels’ total boundary faces, including file edges. Each face counts equally regardless of physical size. The trend repeats the change from stage 13 to 18 once, clipped to 0–100%. Persistence keeps stage 18 unchanged. The ten candidates were selected across all three specimens. Stage 23 face counts enter only scoring. Grid resolution and segmentation can alter contacts. This retrospective comparison cannot predict individual growth.";
   const fmt=n=>n===0?"0":(100*n).toPrecision(4);
   score.textContent="Mean absolute error across "+result.rows.length+" pairs in percentage points · Trend "+fmt(result.trend)+" · Persistence "+fmt(result.persistence)+". From stage 18 to 23, "+result.retained+" pairs retained contact, "+result.gains+" gained it, "+result.losses+" lost it and "+(result.rows.length-result.retained-result.gains-result.losses)+" had none at either stage.";
   score.dataset.scores=JSON.stringify([result.trend,result.persistence,result.retained,result.gains,result.losses]);
   const caption=table.createCaption();
   caption.textContent="Largest trend errors first. View pair selects both candidates in the three-dimensional comparison.";
   const head=table.createTHead().insertRow(),body=table.createTBody();
   for(const text of ["Candidate pair","13 (%)","18 (%)","23 trend (%)","23 observed (%)","23 faces","Inspect"]){
     const th=make("th");th.scope="col";th.textContent=text;head.append(th);
   }
   for(const row of result.rows.sort((a,b)=>b.error-a.error)){
     const tr=body.insertRow(),button=make("button");
     tr.dataset.pair=JSON.stringify([row.a,row.b]);
     tr.dataset.shares=JSON.stringify([row.early,row.baseline,row.trend,row.observed,row.shared]);
     const pair=make("th");pair.scope="row";
     pair.textContent=(row.a+" / "+row.b).replaceAll("_"," ");tr.append(pair);
     for(const value of [row.early,row.baseline,row.trend,row.observed])tr.insertCell().textContent=fmt(value);
     tr.insertCell().textContent=String(row.shared);
     button.type="button";button.textContent="View pair";button.setAttribute("aria-label","View pair "+pair.textContent);button.onclick=()=>inspect(row.a,row.b);
     tr.insertCell().append(button);
   }
   wrap.style.cssText="overflow:auto;max-height:24rem";wrap.append(table);
   const sensitivity=make("div");
   sensitivity.append("Extra trend error in percentage points. Positive values favor persistence. Ranges omit each candidate’s pairs in turn, keeping original surfaces. Area estimates depend on assumed spacing.");
   for(const [model,label] of [["equal","Equal faces"],["edges","Header edges"],["centres","Header centres"],["table","Table depth"]]){
     const readWeighted=i=>{
       const g=grids[i],extent=stageExtent(g,spans[i],atlasSpacing.cases[g.specimen],model,"length");
       return contactShares(g.entries,faces[i],extent.map((x,k)=>x/g.dims[k]));
     };
     const stats=contactMargins(model==="equal"?result:contactScore(contactPrediction(readWeighted(0),readWeighted(1)),readWeighted(2)));
     const gaps=stats.omitted.map(x=>x[1]),line=make("div");
     line.dataset.margin=JSON.stringify({model,...stats});
     line.textContent=label+" · "+stats.full.toFixed(4)+" · omission range "+Math.min(...gaps).toFixed(4)+" to "+Math.max(...gaps).toFixed(4);
     const reversals=stats.omitted.filter(([,v])=>v*stats.full<0).map(([n])=>n.replaceAll("_"," "));
     if(reversals.length)line.textContent+=" · Winner reverses when omitting "+reversals.join(" or ");
     sensitivity.append(line);
   }
   const stress=make("details"),heading=make("summary");
   heading.textContent="Would one missing section change the forecast winner?";
   stress.append(heading,"Each test copies one adjacent plane over an interior plane in one specimen. All pair shares include the changed tissue boundaries. Positive error gaps favor persistence. Stage 23 changes affect scoring only. Values in percentage points.");
   panel.append(title,score,note,sensitivity,stress,wrap);root.append(panel);
   try{
     for(const [model,label] of [["equal","Equal faces"],["edges","Header edges"],["centres","Header centres"],["table","Table depth"]]){
       const pitches=grids.map((g,i)=>model==="equal"?[1,1,1]:stageExtent(g,spans[i],atlasSpacing.cases[g.specimen],model,"length").map((x,k)=>x/g.dims[k]));
       const results=replacementMargins(grids,outputs,pitches),line=make("div");
       line.dataset.replacements=JSON.stringify({model,results});
       line.textContent=label+" · "+results.map(({min,max,n,unknown},i)=>
         "Stage "+[13,18,23][i]+" · "+(n?min.gap.toFixed(5)+" to "+max.gap.toFixed(5):"unavailable")+" ("+n+" tested, "+unknown+" unknown)").join(" / ");
       stress.append(line);
     }
   }catch{stress.replaceChildren(heading,"Replacement comparison unavailable.")}
 }catch{root.textContent="Contact comparison unavailable. Check candidate and surface coverage."}
}
if(typeof module!=="undefined")module.exports={contactShares,contactPrediction,contactScore,contactMargins,replacementReader,replacementMargins};
