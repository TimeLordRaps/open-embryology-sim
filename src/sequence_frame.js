"use strict";
function sequenceFrame(models,target,angle){
 const ref=models.get("CS16-6517");
 if(!ref||models.size<2)throw Error("Missing reference");
 const {stageFit:fit,transformStage:move}=typeof module!=="undefined"?require("./stage_geometry"):{stageFit,transformStage};
 const all=[...models.values()];
 const shared=Object.keys(ref.labels).filter(k=>all.every(m=>Object.hasOwn(m.labels,k))).sort();
 if(target&&!shared.includes(target))throw Error("Candidate not shared");
 const keys=shared.filter(n=>n!==target);
 if(keys.length<4)throw Error("Too few shared centres");
 const transforms=new Map(),gaps=new Map();
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 const ca=Math.cos(angle),sa=Math.sin(angle);
 for(const m of all){
   const f=m===ref?null:fit(m.labels,ref.labels,keys,"rotation");
   transforms.set(m.case,f);
   function include(p){
     const [x,y,z]=f?move(f,p):p;
     const u=x*ca+z*sa,v=y*.94-(-x*sa+z*ca)*Math.sqrt(1-.94**2);
     left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
   }
   if(target){
     const id=Object.keys(m.names).find(k=>m.names[k]===target);
     if(!m.points[id]?.length)throw Error("Missing sample");
     const [w,h]=m.dims;
     for(const j of m.points[id])include([(j%w)*m.step[0],(Math.floor(j/w)%h)*m.step[1],Math.floor(j/(w*h))*m.step[2]]);
     if(f){
       const q=move(f,m.labels[target].centre);
       gaps.set(m.case,Math.hypot(...q.map((v,i)=>v-ref.labels[target].centre[i])));
     }
   }else{
     for(let mask=0;mask<8;mask++)include(m.step.map((s,k)=>mask&(1<<k)?s*(m.dims[k]-1):0));
   }
 }
 if(![left,right,top,bottom].every(Number.isFinite))throw Error("Invalid frame");
 return {keys,transforms,gaps,left,right,top,bottom};
}
if(typeof module!=="undefined")module.exports={sequenceFrame,sequenceGapSensitivity,sequenceCentreCheck,relativeOmissions,localExtentFrame};

function localExtentFrame(windowModels,target){
 if(windowModels.length!==3||!target||!windowModels.every(m=>m&&Object.hasOwn(m.labels,target)))return null;
 const keys=Object.keys(windowModels[1].labels).filter(k=>k!==target&&
   windowModels.every(m=>Object.hasOwn(m.labels,k))).sort();
 return {keys,transforms:new Map()};
}

function relativeOmissions(models,frame,id,target){
 if(!frame||frame.keys.length<5||frame.keys.includes(target))return null;
 const margins=[];
 for(const omitted of frame.keys){
   const keys=frame.keys.filter(k=>k!==omitted);
   const check=sequenceCentreCheck(models,{...frame,keys},id,target,"relative");
   if(!check)return null;
   margins.push({omitted,early:check.nearestEarly-check.linear,late:check.nearestLate-check.linear});
 }
 return margins;
}

// Predict only the omitted tissue centre. Other landmarks in the middle specimen are observed.
function sequenceCentreCheck(models,frame,id,target,extent=false){
 const stages=[13,15,16,17,18,23],stage=Number(id.slice(2,4)),i=stages.indexOf(stage);
 if(!target||!frame||frame.keys.includes(target)||i<=0||i===stages.length-1)return null;
 const move=typeof module!=="undefined"?require("./stage_geometry").transformStage:transformStage;
 function point(s){
   const matches=[...models.values()].filter(m=>Number(m.case.slice(2,4))===s);
   if(matches.length!==1)return null;
   const m=matches[0],p=m.labels[target]?.centre,f=frame.transforms.get(m.case);
   if(extent){
     const v=m.labels[target]?.extent;
     if(v?.length!==3||!v.every(x=>Number.isFinite(x)&&x>0))return null;
     if(extent===true)return v;
     if(extent!=="relative"||frame.keys.length<4)return null;
     const points=frame.keys.map(k=>m.labels[k]?.centre);
     if(points.some(q=>q?.length!==3||!q.every(Number.isFinite)))return null;
     const mean=[0,1,2].map(j=>points.reduce((sum,q)=>sum+q[j],0)/points.length);
     const radius=Math.sqrt(points.reduce((sum,q)=>sum+q.reduce((s,x,j)=>s+(x-mean[j])**2,0),0)/points.length);
     return radius>0&&Number.isFinite(radius)?v.map(x=>x/radius):null;
   }
   if(!p||p.length!==3||!p.every(Number.isFinite)||f===undefined)return null;
   return f?move(f,p):p;
 }
 const a=point(stages[i-1]),b=point(stages[i+1]),actual=point(stage);
 if(!a||!b||!actual)return null;
 const weight=(stage-stages[i-1])/(stages[i+1]-stages[i-1]);
 const distance=p=>Math.hypot(...p.map((v,j)=>v-actual[j]));
 const prediction=a.map((v,j)=>v+(b[j]-v)*weight);
 const result={linear:distance(prediction),left:distance(a),right:distance(b)};
 if(extent){
   const radius=Math.hypot(...actual);
   for(const [key,v] of Object.entries({linear:prediction,left:a,right:b})){
     const size=Math.hypot(...v);
     result[key+"Size"]=Math.abs(size-radius);
     result[key+"Proportion"]=Math.hypot(...v.map((x,j)=>x/size-actual[j]/radius));
   }
 }
 result.nearestEarly=weight<=0.5?result.left:result.right;
 result.nearestLate=weight<0.5?result.left:result.right;
 result.nearestExpected=(result.nearestEarly+result.nearestLate)/2;
 result.midpoint=distance(a.map((x,j)=>(x+b[j])/2));
 result.previousStage=stages[i-1];
 result.nextStage=stages[i+1];
 if(!Object.values(result).every(Number.isFinite))return null;
 if(extent)result.spreads={actual:[...actual],prediction};
 return result;
}

// Refit only the displayed specimen. The selected centre stays out of every fit.
function sequenceGapSensitivity(models,frame,id,target){
 const base=frame.gaps.get(id),src=models.get(id)?.labels,dst=models.get("CS16-6517")?.labels;
 if(!Number.isFinite(base)||frame.keys.length<5||!src?.[target]||!dst?.[target])return null;
 const {stageFit:fit,transformStage:move}=typeof module!=="undefined"?require("./stage_geometry"):{stageFit,transformStage};
 let peak=null;
 for(const omitted of frame.keys){
   const anchors=frame.keys.filter(k=>k!==omitted);
   let transform;
   try{transform=fit(src,dst,anchors,"rotation")}catch{return null}
   const q=move(transform,src[target].centre);
   const gap=Math.hypot(...q.map((v,i)=>v-dst[target].centre[i]));
   const change=Math.abs(gap-base);
   if(!Number.isFinite(change))return null;
   if(!peak||change>peak.change)peak={change,omitted};
 }
 return peak;
}
