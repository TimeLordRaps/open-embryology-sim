"use strict";
// Plane selection is cyclic. Physical adjacency never wraps across the field boundary.
function observeContact(values,dims,axis,indices,selection,context,paired){
 const n=dims[axis],stride=[1,dims[0],dims[0]*dims[1]];
 if(!Number.isInteger(axis)||axis<0||axis>2||dims.length!==3||
    dims.some(d=>!Number.isInteger(d)||d<1)||values.length!==dims[2]*stride[2]||
    !indices.length||new Set(indices).size!==indices.length||
    indices.some(i=>!Number.isInteger(i)||i<0||i>=n)||
    ![selection,context].every(x=>Number.isInteger(x)&&x>0)||selection===context)
   throw RangeError("Invalid contact experiment");
 const chosen=new Set(indices);
 if(paired)for(const i of indices)chosen.add((i+1)%n);
 const planes=[...chosen].sort((a,b)=>a-b);
 const pairs=planes.filter(i=>i+1<n&&chosen.has(i+1)).length;
 const cyclic=pairs+Number(n>1&&chosen.has(0)&&chosen.has(n-1));
 const faces=[0,0,0],cells=[0,0];
 const u=(axis+1)%3,v=(axis+2)%3;
 for(const p of planes)for(let j=0;j<dims[v];j++){
   let index=p*stride[axis]+j*stride[v];
   for(let i=0;i<dims[u];i++,index+=stride[u]){
     const label=values[index];
     if(label!==selection&&label!==context)continue;
     cells[Number(label===context)]++;
     const other=label===selection?context:selection;
     if(i+1<dims[u]&&values[index+stride[u]]===other)faces[u]++;
     if(j+1<dims[v]&&values[index+stride[v]]===other)faces[v]++;
     if(p+1<n&&chosen.has(p+1)&&values[index+stride[axis]]===other)faces[axis]++;
   }
 }
 const estimatedFaces=faces.map((f,d)=>d===axis&&n>1?(cyclic?f*n/cyclic:null):f*n/planes.length);
 return {axis,selection,context,paired,planes,pairs,cyclic,cells,faces,estimatedFaces,planeCount:n};
}

function contactTrial(obs,spacing,base,solve){
 const unknown=reason=>({status:"UNKNOWN",reason,observation:obs,humanRequirements:"UNKNOWN"});
 if(!base||!Array.isArray(spacing)||spacing.length!==3||spacing.some(x=>!Number.isFinite(x)||x<=0)||
    base.geometry.selectionLabel!==obs.selection||base.geometry.contextLabel!==obs.context)
   return unknown("Matching oxygen model and spacing required.");
 if(obs.cells.includes(0))return unknown("A region is absent from the sampled planes.");
 if(obs.planeCount>1&&!obs.pairs)return unknown("No adjacent planes observed. Try adding neighbours.");
 if(obs.planes.length<obs.planeCount&&!obs.faces.some(Boolean))
   return unknown("Sparse planes show no contact. Absence is unconfirmed.");
 if(base.refinement!=="WITHIN_TOLERANCE")return unknown("Full-grid refinement unresolved.");
 const cellVolume=spacing.reduce((a,b)=>a*b);
 const [selectionVolume,contextVolume]=obs.cells.map(c=>c*obs.planeCount/obs.planes.length*cellVolume);
 const sharedArea=obs.estimatedFaces.reduce((s,f,i)=>s+f*cellVolume/spacing[i],0);
 const geometry={selectionLabel:obs.selection,contextLabel:obs.context,selectionVolume,contextVolume,sharedArea};
 try{
   const trial=solve(geometry,base.params);
   if(trial.refinement!=="WITHIN_TOLERANCE")return unknown("Sampled refinement unresolved.");
   return {model:"sparse-contact-1",status:"SYNTHETIC",humanRequirements:"UNKNOWN",geometry,
     observation:obs,spacingMicrometres:spacing.slice(),fine:trial.fine,difference:trial.difference,
     consumedChange:trial.fine.consumed[0]-base.fine.consumed[0],
     transferChange:trial.fine.netIntoSelection-base.fine.netIntoSelection,
     amountUnit:trial.amountUnit,volumeUnit:trial.volumeUnit,areaUnit:trial.areaUnit};
 }catch{return unknown("Numerical checks failed.")}
}
if(typeof module!=="undefined")module.exports={observeContact,contactTrial};
