"use strict";
function stagePairMetrics(grid,samples,names,pitch){
 const ids=names.map(name=>{
   const matches=Object.keys(grid.entries).filter(k=>grid.entries[k].name===name);
   if(matches.length!==1)throw Error("Unknown tissue identity");
   return +matches[0];
 });
 if(ids[0]===ids[1]||pitch.length!==3||!pitch.every(x=>Number.isFinite(x)&&x>0))throw Error("Invalid pair or spacing");
 const sample=samples[Math.min(...ids)*256+Math.max(...ids)];
 if(!sample)return null;
 const counts=[0,7,14].map(i=>sample.moments[i]);
 if(!counts.every(n=>Number.isSafeInteger(n)&&n>=0)||counts.reduce((a,b)=>a+b,0)!==sample.count)throw Error("Inconsistent contact count");
 return counts.reduce((a,n,i)=>a+n*pitch[(i+1)%3]*pitch[(i+2)%3],0)/1e6;
}
function stageStrip(root,source,rows,current,names,key,select){
 const {output,hashes,catalog}=source;
 root.replaceChildren();
 const title=document.createElement("p");
 title.textContent="Carnegie stages · "+names.join(" / ").replaceAll("_"," ");
 root.append(title);
 const stages=hashes.map((hash,i)=>{
   const grid=catalog[hash],pitch=rows.find(r=>r.digest===hash).pitches[key];
   const extent=grid.dims.map((n,k)=>n*pitch[k]);
   const labels=Object.fromEntries(Object.entries(output[i].labels).map(([k,v])=>
     [k,{centre:v.centre.map((x,j)=>x*extent[j])}]));
   return {labels,extent,specimen:grid.specimen};
 });
 let fits=null;
 try{fits=registerPair(stages,names)}catch{ /* Keep native previews available. */ }
 const toggle=document.createElement("input"),control=document.createElement("label");
 toggle.type="checkbox";toggle.id="lensAligned";toggle.style.width="auto";
 toggle.disabled=!fits;toggle.checked=!!fits&&root.dataset.frame!=="native";
 control.append(toggle, fits?" Register to stage 18 at a shared scale":" Registration unavailable · file views only");
 control.style.cssText="display:flex;gap:8px;align-items:center";root.append(control);
 const panels=[];
 const list=document.createElement("div");
 list.className="stageChoices";root.append(list);
 for(const [i,hash] of hashes.entries()){
   const grid=catalog[hash],data=output[i],cases=rows.filter(r=>r.digest===hash);
   const pitch=cases[0].pitches[key];
   const options=cases.filter(r=>names.includes(grid.entries[r.selected].name));
   const candidate=options.length===1?options[0]:null;
   const card=document.createElement("div"),heading=document.createElement("strong");
   heading.textContent="Stage "+grid.specimen.slice(2,4)+" · "+grid.specimen.split("-")[1];
   card.append(heading);list.append(card);
   const canvas=document.createElement("canvas");canvas.width=440;canvas.height=150;
   canvas.setAttribute("aria-label","Sampled candidate tissues in file orientation");
   card.append(canvas);
   const ctx=canvas.getContext("2d"),layers=names.map(n=>data.labels[n].points);
   const native=layers.map(a=>{
     const out=[];
     for(let j=0;j<a.length;j+=3)out.push(stages[i].extent.map((v,k)=>a[j+k]*v));
     return out;
   });
   const report=document.createElement("small");
   panels.push({native,aligned:fits&&native.map(layer=>layer.map(fits[i].project)),ctx,canvas,report});
   const area=stagePairMetrics(grid,data.samples,names,pitch);
   const measure=document.createElement("span");
   measure.textContent=area===null?"Contact unknown":area.toPrecision(4)+" square millimetres";
   card.append(measure,report);
   const button=document.createElement("button");
   button.disabled=!candidate||candidate===current;
   button.textContent=candidate?(candidate===current?"Current":"Open")+" · source "+grid.entries[candidate.selected].name.replaceAll("_"," "):"No matching replay";
   if(candidate)button.onclick=()=>select(rows.indexOf(candidate),names);
   card.append(button);
 }
 const note=document.createElement("small");
 function paint(){
   const aligned=toggle.checked&&fits;
   const groups=panels.map(p=>aligned?p.aligned:p.native);
   function bounds(layers){
     let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
     for(const layer of layers)for(const [x,y] of layer){
       l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
     }
     return {x:(l+r)/2,y:(t+b)/2,scale:Math.min(410/(r-l),136/(b-t))};
   }
   const shared=aligned&&bounds(groups.flat());
   panels.forEach(({ctx,canvas,report},i)=>{
     const {x,y,scale}=shared||bounds(groups[i]);
     canvas.setAttribute("aria-label",aligned?"Shared stage 18 frame":"Individual file frame");
     ctx.clearRect(0,0,440,150);
     groups[i].forEach((layer,j)=>{
       ctx.fillStyle=j?"#c69aff77":"#55ccb977";
       for(const [u,v] of layer)ctx.fillRect(218+(u-x)*scale,73+(v-y)*scale,4,4);
     });
     const f=fits?.[i];
     report.textContent=!aligned?"Individual fit":f.reference?"Reference specimen":
       "Centre gaps · "+f.errors.map(v=>v.toFixed(1)).join(" / ")+" micrometres. Maximum shift · "+
       (f.sensitivity===null?"unknown":f.sensitivity.toFixed(1)+" micrometres");
   });
   note.textContent=(aligned?"Eight other tissue centres determine rotation and translation. Gaps compare the two withheld centres with stage 18 in label order. Maximum shift omits one landmark at a time. This measures sensitivity only. ":"Each reconstruction fits its own frame in file orientation. ")+
   "Separate specimens. Teal and violet follow label order. Areas use all shared grid faces under the chosen spacing. Calibration unknown. Switching resets the experiment.";
 }
 toggle.onchange=()=>{root.dataset.frame=toggle.checked?"aligned":"native";paint()};paint();
 root.append(note);
 const details=document.createElement("details"),summary=document.createElement("summary");
 details.id="lensAudit";summary.textContent="Compare registration methods and omitted landmarks";
 details.append(summary);root.append(details);
 details.ontoggle=()=>{
   if(!details.open||details.childElementCount>1)return;
   const info=document.createElement("p");
   info.textContent="Distances in micrometres. The preview uses rigid rotation. Each comparison withholds the two displayed tissues. The broader check withholds every pair of the ten labels in turn. These checks reuse the same specimens.";
   details.append(info);
   for(const [method,title] of [["rotation","Rigid rotation"],["proper","Axis rotations"],["regional","Regional adjustment"]]){
     const section=document.createElement("div"),heading=document.createElement("h4");
     heading.textContent=title;section.append(heading);details.append(section);
     for(const s of stages){
       if(s.specimen==="CS18-6524")continue;
       const data=auditRegistration(s,stages.find(t=>t.specimen==="CS18-6524"),names,method);
       const line=document.createElement("p"),f=data.fit;
       const fmt=v=>v.toFixed(1),pretty=k=>k.replaceAll("_"," ");
       line.textContent="Stage "+s.specimen.slice(2,4)+" · "+(f?"gaps "+f.errors.map(fmt).join(" / "):"fit unknown")+
        (f?.worst?" · largest shift "+fmt(f.worst.shift)+" for "+pretty(f.worst.target)+" when omitting "+pretty(f.worst.drop):" · maximum unknown")+
        " · mean gap across pairs "+(data.mean===null?"unknown":fmt(data.mean))+" ("+data.valid+"/45 fits)";
       section.append(line);
       if(f){
         const items=document.createElement("details"),label=document.createElement("summary");
         label.textContent="All omissions · "+names.map(pretty).join(" / ");items.append(label);
         for(const {drop,shifts} of f.omissions){
           const entry=document.createElement("div");
           entry.textContent=pretty(drop)+" · "+(shifts?shifts.map(fmt).join(" / "):"unknown");
           items.append(entry);
         }
         section.append(items);
       }
     }
   }
 };
}
if(typeof module!=="undefined")module.exports={stagePairMetrics};
function registerPair(stages,names,method="rotation"){
 if(!["rotation","regional","proper"].includes(method))throw Error("Unsupported comparison");
 const {stageFit:fit,transformStage:move}=typeof module!=="undefined"?require("./stage_geometry"):{stageFit,transformStage};
 const ref=stages.find(s=>s.specimen==="CS18-6524");
 if(!ref||new Set(names).size!==2)throw Error("Missing comparison reference");
 const anchors=Object.keys(ref.labels).filter(k=>!names.includes(k));
 if(anchors.length!==8)throw Error("Incomplete landmarks");
 const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
 return stages.map(s=>{
   if(s===ref)return {project:p=>p,reference:true};
   const solve=keys=>fit(s.labels,ref.labels,keys,method);
   const f=solve(anchors),project=p=>move(f,p);
   const targets=names.map(n=>s.labels[n].centre);
   const errors=targets.map((p,i)=>distance(project(p),ref.labels[names[i]].centre));
   const omissions=anchors.map(drop=>{
     try{
       const reduced=solve(anchors.filter(k=>k!==drop));
       const shifts=targets.map(p=>distance(project(p),move(reduced,p)));
       if(shifts.every(Number.isFinite))return {drop,shifts};
     }catch{ /* Keep partial diagnostics without certifying the maximum. */ }
     return {drop,shifts:null};
   });
   const worst=omissions.every(o=>o.shifts)?omissions.flatMap(o=>o.shifts.map((shift,i)=>({
     shift,drop:o.drop,target:names[i]
   }))).reduce((a,b)=>a.shift>=b.shift?a:b):null;
   return {project,errors,sensitivity:worst?.shift??null,omissions,worst};
 });
}
function auditRegistration(stage,ref,names,method){
 const keys=Object.keys(ref.labels).sort();
 if(keys.length!==10||stage.specimen===ref.specimen)throw Error("Invalid comparison cohort");
 let valid=0,total=0,fit=null;
 for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
   const selected=names.includes(keys[i])&&names.includes(keys[j]);
   try{
     const f=registerPair([stage,ref],selected?names:[keys[i],keys[j]],method)[0];
     if(!f.errors.every(Number.isFinite))continue;
     if(selected)fit=f;
     valid++;total+=(f.errors[0]+f.errors[1])/2;
   }catch{ /* Missing fits make the all-pair mean unknown. */ }
 }
 return {fit,valid,mean:valid===45?total/45:null};
}
if(typeof module!=="undefined")Object.assign(module.exports,{registerPair,auditRegistration});
