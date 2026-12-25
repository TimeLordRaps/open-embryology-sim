"use strict";
function selectShared(training,j){
 const candidates=[0,1,2].map(axis=>{
   const rows=training.map(g=>g.shared[axis][j]);
   return {axis,miss:Math.max(...rows.map(r=>1-r.misses[0]/r.misses.reduce((a,b)=>a+b,0))),
     error:Math.max(...rows.map(r=>r.average))};
 });
 return candidates.sort((a,b)=>a.miss-b.miss||a.error-b.error||a.axis-b.axis)[0].axis;
}
function mountShared(){
 const grids={"836":sectionErrors["CS13-836"],"6524":sectionMiddle,"9226":sectionErrors["CS23-9226"]};
 const el=id=>document.getElementById(id);
 const held=el("held"),inspect=el("inspect");
 const budgets=sectionMiddle.budgets;
 for(const k of budgets)inspect.add(new Option(k,k));
 inspect.value="16";
 function update(){
   const test=grids[held.value],keys=Object.keys(grids).filter(k=>k!==held.value);
   const training=keys.map(k=>grids[k]);
   el("training").textContent="Choose on "+keys.join(" and ")+". Evaluate on "+held.value+".";
   const body=el("sharedRows").tBodies[0];
   body.replaceChildren();
   budgets.forEach((k,j)=>{
     const axis=selectShared(training,j),n=test.dims[axis],record=test.shared[axis][j];
     const risk=1-record.misses[0]/n;
     const best=Math.min(...test.shared.map((rows,i)=>1-rows[j].misses[0]/test.dims[i]));
     const row=body.insertRow();
     for(const value of [k,"XYZ"[axis],(100*risk).toFixed(2)+"%",record.average.toFixed(2)+"%",(100*best).toFixed(2)+"%"])
       row.insertCell().textContent=value;
     if(risk>best)row.cells[2].className="penalty";
     if(Number(inspect.value)!==k)return;
     row.style.background="#214552";
     el("jointResult").textContent=k+" planes along "+"XYZ"[axis]+" · "+record.misses[0]+" of "+n+" starts capture all ten labels";
     const chart=el("missChart");
     chart.replaceChildren();
     record.misses.forEach((count,lost)=>{
       if(!count&&lost)return;
       const label=document.createElement("div"),track=document.createElement("div"),bar=document.createElement("div");
       label.textContent=lost+" missed · "+count+" starts";
       track.className="track";bar.style.width=100*count/n+"%";
       if(!lost)bar.style.background="#72e0cc";
       track.append(bar);chart.append(label,track);
     });
     const plan=record.adaptive[el("repeatPlanes").value];
     el("effort").textContent="Average "+plan.effort.toFixed(2)+" of "+k+" planes used along "+"XYZ"[axis]+
       ". Requirement unmet for "+plan.incomplete+" of "+n+" starts.";
     const stops=el("stopChart");
     stops.replaceChildren();
     [...plan.stops,plan.incomplete].forEach((count,index)=>{
       const incomplete=index===plan.stops.length;
       const text=document.createElement("div"),track=document.createElement("div"),bar=document.createElement("div");
       text.textContent=(incomplete?"Unmet at "+k:"Met at "+budgets[index])+" planes · "+count+" starts";
       track.className="track";bar.style.width=100*count/n+"%";
       if(!incomplete)bar.style.background="#72e0cc";
       track.append(bar);stops.append(text,track);
     });
     el("earlyError").textContent="Mean absolute volume error · "+plan.absolute.toFixed(2)+
       "% with early stopping versus "+record.average.toFixed(2)+"% using all "+k+" planes.";
     const peak=Math.max(...plan.bias.map(Math.abs));
     const index=plan.bias.findIndex(x=>Math.abs(x)===peak);
     el("earlyBias").textContent=peak===0?"No signed bias at the stored precision.":
       "Largest absolute bias · "+Object.keys(test.labels)[index].replaceAll("_"," ")+
       " averaged "+peak.toFixed(3)+"% "+(plan.bias[index]>0?"above":"below")+" its full-grid volume.";
     const partial=plan.partial,baseline=plan.completion.safe;
     if(partial.effort!==baseline.effort||partial.maxBias!==0)throw Error("Invalid matched comparison");
     const table=el("partialRows").tBodies[0];
     table.replaceChildren();
     for(const [name,cost,error] of [["Either block",baseline.effort,baseline.absolute],
       ["Keep early planes",partial.effort,partial.absolute],["Full budget",k,record.average]]){
       const tr=table.insertRow();
       for(const value of [name,cost.toFixed(2),error.toFixed(2)+"%"])tr.insertCell().textContent=value;
     }
     const diff=partial.absolute-baseline.absolute;
     el("partialResult").textContent=Math.abs(diff)<.005?"Errors agree within 0.005 percentage points.":
       "Keeping early planes "+(diff<0?"reduces":"increases")+" error by "+Math.abs(diff).toFixed(2)+" percentage points.";
     const mode=el("completionRule").value;
     const trial=plan.completion[mode];
     if(trial.maxBias!==0)throw Error("Unexpected residual bias");
     el("completionCost").textContent=trial.effort.toFixed(2)+" planes on average · "+
       (100*(1-trial.effort/k)).toFixed(1)+"% saved against the ceiling";
     el("completionAccuracy").textContent="Mean absolute error "+trial.absolute.toFixed(2)+
       "%. Compared with stopping early, "+trial.worse.toFixed(2)+"% of individual label estimates have greater absolute error.";
     el("completionRisk").textContent="At least one negative volume in "+trial.negative.toFixed(2)+
       "% of outcomes. Negative values are impossible physically and retained here to expose estimator failure.";
     el("completionRisk").style.color=trial.negative?"#ffbd76":"#83e5d6";
     el("completionMethod").textContent=mode==="safe"?
       "If selected, estimate from the added planes alone. Otherwise keep the early estimate. Each block is chosen in proportion to its plane count, keeping estimates nonnegative.":
       "If selected, add the difference between the full and early estimates divided by the completion probability to the early estimate. Otherwise keep the early estimate.";
     const prior=j?selectShared(training,j-1):axis;
     const comparison=el("sameAxis");
     comparison.hidden=prior===axis;
     comparison.textContent=prior===axis?"":"The axis changed from "+"XYZ"[prior]+" to "+"XYZ"[axis]+
       ". Keeping "+"XYZ"[prior]+" at "+k+" planes would give "+test.shared[prior][j].average.toFixed(2)+
       "% mean error instead of "+record.average.toFixed(2)+"%.";
     el("jointError").textContent="Taking the largest absolute percentage error among the ten labels at each start and averaging gives "+record.worstLabelMean.toFixed(2)+"%.";
   });
 }
 el("completionRule").onchange=el("repeatPlanes").onchange=held.onchange=inspect.onchange=update;
 update();
}
// The tables come from data/derived/ (build_local_data.py); without them, a notice.
if(derivedReady("shared",{"section_errors.js":typeof sectionErrors==="undefined"?undefined:sectionErrors,"section_middle.js":typeof sectionMiddle==="undefined"?undefined:sectionMiddle},"Shared-sample tables"))mountShared();
