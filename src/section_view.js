"use strict";
const get=id=>document.getElementById(id);
const specimen=get("specimen"),structure=get("structure"),stride=get("stride");
// Tables derived from the de Bakker atlas are not redistributed (licence not cleared): they load
// from data/derived/ when built on this computer (build_local_data.py); otherwise a notice.
const sectionReady=derivedReady(document.querySelector("section.controls"),{"section_errors.js":typeof sectionErrors==="undefined"?undefined:sectionErrors,"section_middle.js":typeof sectionMiddle==="undefined"?undefined:sectionMiddle},"Section sampling tables");
const targetReady=sectionReady&&derivedReady("target",{"section_target.js":typeof sectionTarget==="undefined"?undefined:sectionTarget,"section_registration.js":typeof sectionRegistration==="undefined"?undefined:sectionRegistration,"section_sensitivity.js":typeof sectionSensitivity==="undefined"?undefined:sectionSensitivity,"section_bias.js":typeof sectionBias==="undefined"?undefined:sectionBias},"Guided sampling tables");
if(sectionReady){
for(const k of Object.keys(sectionErrors))specimen.add(new Option(k.slice(2).replace("-"," · "),k));
specimen.selectedIndex=1;
for(const k of Object.keys(sectionErrors[specimen.value].labels))structure.add(new Option(k.replaceAll("_"," "),k));
structure.value="Mesonephros";
}
for(const n of [1,2,4,8,16,32])stride.add(new Option(n===1?"All planes":"Every "+n+" planes",n));
stride.value="16";
const method=get("method"),distance=get("distance");
if(sectionReady){
for(const n of sectionErrors[specimen.value].targets)distance.add(new Option(String(n),n));
distance.value="480";
}
function transfer(){
 const first=specimen.value,other=Object.keys(sectionErrors).find(k=>k!==first);
 const label=structure.value;
 const errors=(key,j)=>sectionErrors[key].labels[label].budget.map(axis=>axis[j][0]);
 const show=(axis,error)=>"XYZ"[axis]+" "+error.toFixed(2)+"%";
 get("transferTitle").textContent=label.replaceAll("_"," ")+" · specimen "+first.split("-")[1]+" → "+other.split("-")[1];
 const body=get("budgetRows").tBodies[0];
 body.replaceChildren();
 let matches=0;
 sectionErrors[first].budgets.forEach((budget,j)=>{
   const source=errors(first,j);
   const chosen=source.indexOf(Math.min(...source));
   const test=errors(other,j),best=test.indexOf(Math.min(...test));
   const row=body.insertRow();
   row.insertCell().textContent=budget;
   row.insertCell().textContent=show(chosen,source[chosen]);
   const result=row.insertCell();
   result.textContent=show(chosen,test[chosen]);
   if(test[chosen]>test[best])result.className="penalty";
   else matches++;
   row.insertCell().textContent=show(best,test[best]);
 });
 get("transferSummary").textContent="The selected axis also gave the lowest error on the second specimen for "+matches+" of "+body.rows.length+" budgets.";
}
function selectAxis(a,b){
 const worst=a.map((x,i)=>Math.max(x,b[i]));
 return {axis:worst.indexOf(Math.min(...worst)),worst:Math.min(...worst)};
}

function compareSections(grids){
 const ids=Object.keys(grids);
 if(ids.length!==3)throw Error("Expected three specimens");
 const base=grids[ids[0]], names=Object.keys(base.labels).sort();
 const cases=names.flatMap(name=>base.budgets.map((budget,j)=>({name,budget,j})));
 if(!cases.length)throw Error("Empty comparison");
 const scores=ids.map(id=>{
   const g=grids[id];
   if(JSON.stringify(g.budgets)!==JSON.stringify(base.budgets)||
      JSON.stringify(Object.keys(g.labels).sort())!==JSON.stringify(names))throw Error("Incompatible specimens");
   return cases.map(({name,j})=>{
     const row=g.labels[name].budget.map(a=>a[j]?.[0]);
     if(row.length!==3||row.some(x=>!Number.isFinite(x)||x<0))throw Error("Invalid axis error");
     return row;
   });
 });
 const best=row=>row.indexOf(Math.min(...row));
 return ids.map((id,i)=>{
   const [a,b]=scores.filter((_,j)=>j!==i);
   const totals=a.map((row,j)=>row.map((x,k)=>x+b[j][k]));
   const fixed=best([0,1,2].map(k=>totals.reduce((s,t)=>s+t[k],0)));
   const picks=a.map((row,j)=>[selectAxis(row,b[j]).axis,best(totals[j]),fixed,0,1,2]);
   const results=picks[0].map((_,k)=>{
     const errors=picks.map((choices,j)=>scores[i][j][choices[k]]);
     return [errors.reduce((s,x)=>s+x,0)/errors.length,Math.max(...errors)];
   });
   const peaks=results.map(([,peak],k)=>{
     const j=picks.findIndex((choices,j)=>scores[i][j][choices[k]]===peak);
     return {...cases[j],axis:picks[j][k]};
   });
   return {id,fixed,picks,results,peaks};
 });
}
function showComparison(){
 const body=get("foldRows").tBodies[0];
 body.replaceChildren();
 get("foldPeak").textContent="Select an underlined error to locate the structure, plane budget and axis.";
 try{
   const grids={...sectionErrors,"CS18-6524":sectionMiddle};
   const folds=compareSections(grids);
   const headers=get("foldRows").tHead.rows[0].cells;
   folds.forEach(({id},i)=>headers[i+1].textContent=id.split("-")[1]);
   for(const [k,name] of ["Worst of two","Mean of two","One learned axis","Always X","Always Y","Always Z"].entries()){
     const row=body.insertRow();
     row.insertCell().textContent=name;
     for(const fold of folds){
       const [mean,largest]=fold.results[k];
       const cell=row.insertCell();
       cell.textContent=mean.toFixed(2)+"%";
       if(k===2)cell.append(" ("+"XYZ"[fold.fixed]+")");
       const detail=document.createElement("small");
       detail.textContent=largest.toFixed(1)+"%";
       const peak=fold.peaks[k], button=document.createElement("button");
       button.type="button";
       button.style.cssText="background:none;border:0;padding:3px;color:inherit;cursor:pointer;text-decoration:underline";
       button.setAttribute("aria-label","Locate largest error for "+name+" on "+fold.id+", "+detail.textContent);
       button.append(detail);
       button.onclick=()=>{
         get("foldPeak").textContent=name+" on specimen "+fold.id.split("-")[1]+" reached "+
           detail.textContent+" for "+peak.name.replaceAll("_"," ")+" at "+peak.budget+" planes along "+"XYZ"[peak.axis]+".";
       };
       cell.append(document.createElement("br"),button);
     }
   }
 }catch{
   body.replaceChildren();
   body.insertRow().insertCell().textContent="Comparison unavailable. Check labels, budgets and scores.";
 }
}
if(sectionReady)showComparison();

function showTarget(){
 const grids={...sectionErrors,"CS18-6524":sectionMiddle};
 const body=get("targetRows").tBodies[0], note=get("targetNote");
 const mode=get("alignment").value, aligned=mode==="aligned", locations=get("locationRows");
 locations.replaceChildren();
 get("locations").hidden=true;
 get("targetOrder").textContent=aligned?"guided regions before and after alignment":"even spacing to guided regions";
 const sharedShift=mode==="bias"||mode==="spread";
 get("biasControls").hidden=!sharedShift;
 const experiment={
   bias:["original alignment to shifted alignment","the shared shift","The shift preserves distances between landmarks, so the fit alone cannot detect this error."],
   spread:["shifted alignment to broadened guidance","broadening","At the same measured shift, average each projected profile over eleven possible corrections from minus to plus five percent in one percent steps. Both plans use four sections."],
   resample:["original guidance to resampling alone","resampling","Both use the original file coordinates. The second redistributes each source cell between neighbouring grid centres."],
   matched:["resampling alone to landmark alignment","alignment","Both use the same resampling. Alignment additionally uses eight or nine known landmark centres and assigns outlying mass to the grid edge."],
   ...Object.fromEntries(["1","5"].map(level=>[level,["original alignment to perturbed alignment","landmark noise",
      "Each of 32 synthetic trials shifts each evaluation landmark coordinate independently by up to "+level+"% of its axis length in either direction, uniformly, then clips to the grid. Results average the trials. These bounds are experimental assumptions."]]))
 }[mode];
 const info=get("sensitivityInfo");
 info.hidden=!experiment;
 if(experiment){
   get("targetOrder").textContent=experiment[0];
   info.textContent=experiment[2];
 }
 body.replaceChildren();
 note.textContent="Comparison unavailable. Check specimen and score data.";
 try{
   const folds=compareSections(grids);
   const names=Object.keys(sectionMiddle.labels).sort();
   let worse=0,missed=0,count=0;
   for(const fold of folds){
     const g=grids[fold.id], rows=[];
     if(sectionTarget.sources[fold.id]!== (g.source||g.sources.am)||g.budgets[0]!==4)throw Error("Source mismatch");
     names.forEach((name,j)=>{
       if(get("targetLabel").value && name!==get("targetLabel").value)return;
       const axis=fold.picks[j*g.budgets.length][0];
       const [error,,zeros]=g.labels[name].budget[axis][0];
       const miss=100*zeros/g.dims[axis];
       const [guided,empty]=sectionTarget.scores[fold.id][name][axis];
       if(![error,miss,guided,empty].every(x=>Number.isFinite(x)&&x>=0)||empty>100||miss>100)
         throw Error("Invalid scores");
       if(experiment){
         const row=sectionSensitivity.scores[fold.id][name];
         const reference=sectionRegistration.scores[fold.id][name].axes[axis];
         if(sectionSensitivity.sources[fold.id]!==sectionTarget.sources[fold.id]||
            sectionRegistration.sources[fold.id]!==sectionTarget.sources[fold.id]||
            sectionSensitivity.runs!==32||row.axis!==axis||row.aligned.some((v,k)=>v!==reference[k]))
           throw Error("Sensitivity data mismatch");
         let comparison;
         if(sharedShift){
           const item=sectionBias.scores[fold.id][name];
           if(sectionBias.sources[fold.id]!==sectionTarget.sources[fold.id]||item.axis!==axis||
              JSON.stringify(item.runs[0][0])!==JSON.stringify(reference))throw Error("Shift source mismatch");
           const pair=item.runs[get("biasOffset").value];
           comparison=mode==="bias"?[reference,pair[0]]:pair;
         }
         const [before,after]=sharedShift?comparison:mode==="resample"?[[guided,empty],row.matched]:
           mode==="matched"?[row.matched,row.aligned]:[row.aligned,row[mode]];
         if(![before,after].every(r=>r.length===2&&r.every(x=>Number.isFinite(x)&&x>=0)&&r[1]<=100))
           throw Error("Invalid sensitivity score");
         rows.push([before[0],after[0],before[1],after[1],axis]);
       }else if(aligned){
         if(sectionRegistration.sources[fold.id]!==sectionTarget.sources[fold.id])throw Error("Alignment source mismatch");
         const record=sectionRegistration.scores[fold.id][name];
         const [volume,zero]=record.axes[axis];
         if(record.distance.length!==2||![volume,zero,...record.distance,record.outside].every(x=>Number.isFinite(x)&&x>=0)
             ||zero>100||record.outside>1)throw Error("Alignment data invalid");
         rows.push([guided,volume,empty,zero,axis,...record.distance,record.outside]);
       }else rows.push([error,guided,miss,empty,axis]);
       const last=rows.at(-1);
       worse+=last[1]>last[0]+1e-6;
       missed+=last[3]>last[2]+1e-6;
       count++;
     });
     const tr=body.insertRow();
     tr.insertCell().textContent=fold.id.split("-")[1]+(rows.length===1?" / "+"XYZ"[rows[0][4]]:"");
     const mean=i=>rows.reduce((s,r)=>s+r[i],0)/rows.length;
     if(aligned){
       const line=locations.insertRow();
       line.insertCell().textContent=fold.id.split("-")[1];
       const cell=line.insertCell();
       cell.textContent=mean(5).toFixed(3)+" \u2192 "+mean(6).toFixed(3);
       if(mean(6)>mean(5))cell.className="penalty";
       line.insertCell().textContent=(100*Math.max(...rows.map(r=>r[7]))).toFixed(2)+"%";
     }
     for(const j of [0,2]){
       const td=tr.insertCell(), a=mean(j), b=mean(j+1);
       td.textContent=a.toFixed(2)+"% \u2192 "+b.toFixed(2)+"%";
       if(b>a+1e-6)td.className="penalty";
     }
   }
   if(sharedShift){
     for(const [id,label,offset,delta,alt] of sectionBias.discrepancies){
       if(offset!==Number(get("biasOffset").value)||(get("targetLabel").value&&get("targetLabel").value!==label))continue;
       info.textContent+=" Rounding sensitivity for "+label.replaceAll("_"," ")+" on "+id.split("-")[1]+
         ". Refitting after the shift moved a boundary by "+delta+" plane and gave "+alt[0].toFixed(2)+
         "% volume error and "+alt[1].toFixed(2)+"% misses. The table applies the shift directly to the fitted translation.";
     }
   }
   get("locations").hidden=!aligned;
   note.textContent="Across "+count+" specimen and structure pairs, "+(experiment?experiment[1]:aligned?"alignment":"guided sampling")+" increased volume error in "+worse+" and increased the chance of a miss in "+missed+".";
 }catch{body.replaceChildren();}
}
if(targetReady){
for(const name of Object.keys(sectionMiddle.labels).sort())get("targetLabel").add(new Option(name.replaceAll("_"," "),name));
get("biasOffset").onchange=get("alignment").onchange=get("targetLabel").onchange=showTarget;
showTarget();
}
function thirdGrid(){
 const body=get("middleRows").tBodies[0];
 body.replaceChildren();
 let total=0,hits=0,local=0;
 const sums=[0,0,0,0];
 const format=(axis,value)=>"XYZ"[axis]+" "+value.toFixed(2)+"%";
 get("middleLabel").textContent=structure.value.replaceAll("_"," ")+" · mean absolute percentage errors";
 get("middleHashes").textContent=Object.values(sectionMiddle.sources).join(" · ");
 for(const [name,label] of Object.entries(sectionMiddle.labels)){
   sectionMiddle.budgets.forEach((k,j)=>{
     const inputs=Object.values(sectionErrors).map(g=>{
       if(g.budgets[j]!==k)throw Error("Budget mismatch");
       return g.labels[name].budget.map(axis=>axis[j][0]);
     });
     const {axis,worst}=selectAxis(...inputs);
     const test=label.budget.map(a=>a[j][0]);
     const best=test.indexOf(Math.min(...test)),match=test[axis]===test[best];
     total++;hits+=Number(match);
     [...test,test[axis]].forEach((v,i)=>sums[i]+=v);
     if(name!==structure.value)return;
     local+=Number(match);
     const row=body.insertRow();
     row.insertCell().textContent=k;
     row.insertCell().textContent=format(axis,worst);
     const score=row.insertCell();
     score.textContent=format(axis,test[axis]);
     if(!match)score.className="penalty";
     row.insertCell().textContent=format(best,test[best]);
   });
 }
 get("middleSummary").textContent="Lowest error on 6524 for "+local+" of "+body.rows.length+" budgets for this structure.";
 const [x,y,z,selected]=sums.map(v=>(v/total).toFixed(2)+"%");
 get("middleBaseline").textContent="Equal weight per structure and budget gives an average error of "+selected+" for this rule. Always using X gives "+x+", Y gives "+y+" and Z gives "+z+".";
 get("middleOverall").textContent="Across all structures the rule matched the lowest error in "+hits+" of "+total+" comparisons. These repeated measurements share a single evaluation specimen.";
}
function render(){
 thirdGrid();
 transfer();
 const entry=sectionErrors[specimen.value],step=Number(stride.value);
 const pitch=entry.pitches[method.value];
 get("distanceLabel").hidden=get("warning").hidden=!pitch;
 get("strideLabel").hidden=!!pitch;
 const steps=pitch?pitch.map(dx=>Math.max(1,Math.round(Number(distance.value)/dx))):[step,step,step];
 const rows=entry.labels[structure.value].axes.map((a,i)=>a[entry.steps[i].indexOf(steps[i])]);
 const ceiling=Math.max(1,Math.ceil(Math.max(...rows.map(a=>a[1]))));
 const errors=rows.map(a=>a[0]);
 get("headline").textContent="Mean absolute error across directions ranges from "+Math.min(...errors).toFixed(2)+"% to "+Math.max(...errors).toFixed(2)+"%.";
 get("grid").textContent="Grid "+entry.dims.join(" × ")+" cells · "+(pitch?"target "+distance.value+" micrometres":step+" starting "+(step===1?"offset":"offsets")+" per axis");
 get("chart").replaceChildren();
 rows.forEach(([average,worst,misses],i)=>{
   const row=document.createElement("article"),track=document.createElement("div"),bar=document.createElement("div"),fill=document.createElement("i");
   row.textContent="XYZ"[i]+" axis · "+average.toFixed(2)+"% mean · "+worst.toFixed(2)+"% worst · "+misses+" of "+steps[i]+" offsets missed the label";
   if(pitch){
     const detail=document.createElement("p");
     detail.textContent=steps[i]+" grid intervals · "+(steps[i]*pitch[i]).toFixed(2)+" micrometres assumed";
     row.append(detail);
   }
   track.className="track";bar.style.width=100*worst/ceiling+"%";
   fill.style.width=(worst?100*average/worst:0)+"%";
   bar.append(fill);track.append(bar);row.append(track);get("chart").append(row);
 });
 get("scale").textContent="Scale 0–"+ceiling+"% absolute error";
 const code=document.createElement("code");code.textContent=entry.source;
 get("source").replaceChildren("Amira label file · Secure Hash Algorithm 256-bit fingerprint ",code);
}
if(sectionReady){
for(const control of [specimen,structure,stride,method,distance])control.onchange=render;
render();
}
