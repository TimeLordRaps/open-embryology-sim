"use strict";
(()=>{
 // Values derived from licence-uncleared sources load from data/derived/ (build_local_data.py).
 if(!derivedReady("paths",{"atlas_paths.js":typeof atlasPaths==="undefined"?undefined:atlasPaths,"atlas_joint.js":typeof atlasJoint==="undefined"?undefined:atlasJoint,"atlas_spacing.js":typeof atlasSpacing==="undefined"?undefined:atlasSpacing,"atlas_transport.js":typeof atlasTransport==="undefined"?undefined:atlasTransport,"atlas_identity.js":typeof atlasIdentity==="undefined"?undefined:atlasIdentity,"atlas_crop_hashes.js":typeof atlasCropHashes==="undefined"?undefined:atlasCropHashes,"section_errors.js":typeof sectionErrors==="undefined"?undefined:sectionErrors,"section_middle.js":typeof sectionMiddle==="undefined"?undefined:sectionMiddle,"shared_paths.js":typeof sharedPaths==="undefined"?undefined:sharedPaths,"subset_paths.js":typeof subsetPaths==="undefined"?undefined:subsetPaths,"atlas_convention.js":typeof atlasConvention==="undefined"?undefined:atlasConvention,"atlas_extension.js":typeof atlasExtension==="undefined"?undefined:atlasExtension,"atlas_boundary.js":typeof atlasBoundary==="undefined"?undefined:atlasBoundary,"atlas_distance.js":typeof atlasDistance==="undefined"?undefined:atlasDistance},"Path tables"))return;
 const el=id=>document.getElementById("path"+id);
 const names={bridge:"Invented",lost:"Lost",kept:"Preserved",absent:"Disconnected in both"};
 function fill(id,keys){
   const select=el(id),previous=select.value;
   select.replaceChildren(...keys.map(k=>new Option(names[k]||k,k)));
   if(keys.includes(previous))select.value=previous;
   select.disabled=!keys.length;
 }
 fill("Case",Object.keys(atlasPaths).sort());
 fill("Gap",Object.keys(atlasPaths[el("Case").value]));
 fill("Label",Object.keys(atlasPaths[el("Case").value][el("Gap").value]));
 function joint(example,a,t){
   atlasScene.reset();
   const select=el("Reveal"),panel=el("Scenario"),summary=el("Joint");
   const key=["Case","Gap","Label","Kind"].map(k=>el(k).value);
   const r=typeof atlasJoint==="undefined"?null:atlasJoint.cases[key[0]]?.[key[1]]?.[key[2]]?.[key[3]];
   const old=select.dataset.key===key.join("|")?select.selectedIndex:0;
   select.dataset.key=key.join("|");
   select.replaceChildren();
   panel.replaceChildren();
   select.onchange=null;
   select.disabled=true;
   summary.textContent="UNKNOWN · No matching replay.";
   if(!r||!example||!a||[a,example].some(x=>x.origin.join()!==r.origin.join()))return;
   const keys=["centres","edges","table"];
   if(!r.steps.length||r.steps.some(s=>keys.some(k=>{
     const v=s.bounds[k]?.[t];
     return !Number.isFinite(v)||v<0||v>1||v+1e-12<a.results[k][t];
   })))return;
   r.steps.forEach((s,i)=>select.add(new Option(i?i+" added · latest depth "+(s.offset+r.origin[2]):"End planes only",i)));
   select.disabled=false;
   select.selectedIndex=old>=0&&old<r.steps.length?old:0;
   const pct=x=>x===0?"0%":x<1e-12?"below 1e−10%":Number((100*x).toPrecision(4))+"%";
   const max0=Math.max(...keys.map(k=>r.steps[0].bounds[k][t]));
   select.onchange=()=>{
     panel.replaceChildren();
     const i=select.selectedIndex,full=i===Number(key[1])-1;
     const values=keys.map(k=>full?a.results[k][t]:r.steps[i].bounds[k][t]);
     atlasScene.update(key,r,a,t,i);
     const hi=Math.max(...values),lo=full?Math.min(...values):0;
     summary.textContent=(full?"Spacing scenarios only":hi===0?"Disconnection established":"Combined numerical range")+" · "+pct(lo)+" to "+pct(hi);
     values.forEach((v,j)=>{
       const row=document.createElement("p"),track=document.createElement("div"),bar=document.createElement("div");
       row.textContent=["Centre span","Edge span","Published depth"][j]+(full?" · ":" · Upper estimate ")+pct(v);
       track.className="track";
       bar.style.width=(max0?100*Math.min(1,v/max0):0)+"%";
       track.append(bar);
       panel.append(row,track);
     });
   };
   select.onchange();
 }
 function spacing(example){
   const c=typeof atlasSpacing==="undefined"?null:atlasSpacing.cases[el("Case").value];
   const gap=el("Gap").value;
   const a=c?.values[gap]?.[el("Label").value]?.[el("Kind").value];
   joint(example,a,el("Seconds").value==="1"?0:1);
   const panel=el("Scale");
   panel.replaceChildren();
   el("Alignment").textContent=c?c.planes+" file planes · "+c.sections+" published sections · "+
     (c.planes===c.sections?"Counts agree. Alignment unverified.":"Count mismatch. Plane correspondence unknown."):"UNKNOWN";
   if(!a||!example||a.origin.join()!==example.origin.join()){
     panel.textContent="UNKNOWN · No matching example.";
     return;
   }
   const t=el("Seconds").value==="1"?0:1;
   for(const [k,title] of Object.entries({centres:"Span between centres",edges:"Span between outer edges",table:"Published depth step"})){
     const row=document.createElement("article"),head=document.createElement("strong"),body=document.createElement("p");
     const h=c.pitches[k],f=a.results[k][t];
     head.textContent=title+" · "+(f===0?"0%":f<1e-12?"below 1e−10%":Number((100*f).toPrecision(4))+"%");
     body.textContent="Steps "+h.map(x=>Number(x.toPrecision(5))).join(" × ")+" micrometres · End separation "+Number((h[2]*gap).toPrecision(5))+" micrometres";
     row.append(head,body);
     panel.append(row);
   }
 }
 function transfer(example){
   const r=typeof atlasTransport==="undefined"?null:atlasTransport.cases[el("Case").value]?.[el("Gap").value]?.[el("Label").value]?.[el("Kind").value];
   const output=el("Transfer"),ref=el("Reference"),trace=el("Trace");
   trace.replaceChildren();
   ref.textContent="";
   if(!example||!r||r.origin.join()!==example.origin.join()||Math.abs(example.results[0][0]-r.reference)>1e-5){
     output.textContent="UNKNOWN · No matching replay.";
     return;
   }
   const pct=x=>Number((100*x).toPrecision(4))+"%";
   const scale=r.trace[0].upper;
   output.textContent="Initial upper estimate "+pct(scale)+" · Previous estimate "+pct(r.previous);
   ref.textContent="Independent complete-grid calculation "+pct(r.reference);
   for(const step of r.trace){
     const row=document.createElement("article"),line=document.createElement("p");
     const track=document.createElement("div"),upper=document.createElement("div"),witness=document.createElement("i");
     line.textContent=(step.plane===null?"End planes":"Added depth "+(step.plane+r.origin[2]))+
       " · Range "+pct(step.lower)+" to "+pct(step.upper)+" · Filled "+pct(step.full);
     track.className="track";
     upper.style.width=(scale?100*Math.min(1,step.upper/scale):0)+"%";
     witness.style.width=(step.upper?100*Math.min(1,step.full/step.upper):0)+"%";
     upper.append(witness);
     track.append(upper);
     row.append(line,track);
     trace.append(row);
   }
 }
 function identity(){
   const id=el("Case").value,name=el("Label").value;
   const record=typeof atlasIdentity==="undefined"?null:atlasIdentity[id];
   const r=record?.rows?.[name],source=typeof atlasCropHashes==="undefined"?null:atlasCropHashes[id];
   const tolerance=Number(el("Tolerance").value);
   el("ToleranceValue").textContent=tolerance;
   el("Convention").textContent=el("Ambiguity").textContent="";
   const meta=id==="CS18-6524"?sectionMiddle:sectionErrors[id];
   const crops=Object.values(source?.crops||{}).flatMap(group=>Object.values(group[name]||{}));
   if(!source||!r||record.am!==source.am||record.tif!==source.tif||meta?.labels?.[name]?.code!==r.code||
      crops.some(c=>c.code!==r.code)||!Number.isInteger(r.code)||!Number.isInteger(r.declared)||
      !Array.isArray(r.claimants)||!Number.isFinite(r.alternative)||r.alternative<=1||r.alternative>255||
      !Number.isFinite(r.error)||r.error<0||r.error>1){
     renderConvention(id,name,false);
     el("Identity").textContent="UNKNOWN · Candidate mapping evidence missing or inconsistent.";
     return;
   }
   renderConvention(id,name,true);
   el("Identity").textContent="Grid value "+r.code+" · Material position "+r.code+" · Declared identifier "+r.declared;
   const claim=r.claimants.length?"Material position "+r.claimants.join(", ")+" declares that grid value as its identifier.":"No material declares that grid value as its identifier.";
   el("Convention").textContent="The replay uses the grid value at the matching palette position. "+claim+
     " The largest channel difference for the selected match is "+r.error.toFixed(3)+" levels.";
   el("Ambiguity").textContent=(tolerance>=r.alternative?"Ambiguous color assignment":"Unique color assignment")+
     " · An alternative becomes possible at "+Math.ceil(r.alternative)+" whole channel levels.";
 }
 el("Tolerance").oninput=identity;
 function render(){
   identity();
   const r=atlasPaths[el("Case").value][el("Gap").value][el("Label").value];
   const n=r.bridge+r.lost+r.kept+r.absent;
   el("Counts").textContent=n+" eligible windows out of "+r.total.toLocaleString("en-US")+" examined.";
   el("Outcome").textContent=n?Object.keys(names).map(k=>names[k]+" "+r[k]).join(" · "):"UNKNOWN · No eligible windows";
   const c=r.comparison;
   el("Comparison").textContent=n?"Invented "+c.bridge+" · Lost "+c.lost+" · Corrected "+c.fixed+" · New errors "+c.introduced:"UNKNOWN · No eligible windows";
   el("Cells").textContent=n?"Of "+c.cells.toLocaleString("en-US")+" hidden cells, nearest plane (lower tie) misclassified "+c.nearest.toLocaleString("en-US")+" and signed distance misclassified "+c.shape.toLocaleString("en-US")+".":"";
   el("Evidence").replaceChildren(...Object.entries(r.observations||{}).map(([offset,count])=>{
     const line=document.createElement("p");
     line.textContent="Offset +"+offset+" · Connected "+count.connected+" · Disconnected "+count.disconnected+
       " · Unknown "+count.unknown+" · Bridges ruled out "+count.bridgesExcluded+" of "+r.bridge;
     return line;
   }));
   if(!n)el("Evidence").textContent="No eligible windows.";
   const gap=Number(el("Gap").value);
   fill("Budget",Array.from({length:gap-1},(_,i)=>String(i+1)));
   const budget=Number(el("Budget").value);
   const methods={adaptive:"Smaller face first",alternate:"Alternating ends",middle:"Midpoints"};
   el("Replay").replaceChildren(...Object.entries(r.replay||{}).map(([policy,bins])=>{
     const resolved=bins.slice(0,budget).reduce((a,b)=>a+b,0);
     const used=bins.reduce((a,b,i)=>a+b*Math.min(i+1,budget),0);
     const line=document.createElement("p");
     line.textContent=methods[policy]+" · Resolved "+resolved+" · Unknown "+(n-resolved)+" · Planes used "+used;
     return line;
   }));
   if(!n)el("Replay").textContent="No eligible windows.";
   const groups=sharedPaths[el("Case").value][gap];
   const sum=values=>values.reduce((a,b)=>a+b,0);
   const total=sum(groups.map(s=>sum(Object.values(s.labels))));
   const multi=groups.filter(s=>Object.keys(s.labels).length>1).length;
   el("Groups").textContent=total+" windows in "+groups.length+" groups · "+multi+" span multiple labels";
   const training=Object.entries(sharedPaths).filter(([id])=>id!==el("Case").value).map(([,data])=>data[gap]);
   const counts=groups.map(s=>s.labels);
   const choices={windows:chooseShared(training,counts,budget,false),labels:chooseShared(training,counts,budget,true)};
   const results={};
   el("Shared").replaceChildren(...Object.entries({windows:"Learned by window",labels:"Learned by label",vote:"Shared vote",alternate:"Alternating ends",middle:"Midpoints"}).map(([policy,title])=>{
     const planes=new Set();
     let done=0,selected=0;
     const fractions={};
     for(const [index,group] of groups.entries()){
       const {order,bins}=group.plans[choices[policy]?.[index]??policy];
       for(const [name,row] of Object.entries(bins)){
         const f=fractions[name]??=[0,0];
         f[0]+=sum(row.slice(0,budget));
         f[1]+=group.labels[name];
       }
       let remaining=sum(Object.values(group.labels));
       for(let i=0;i<budget&&remaining;i++){
         planes.add(group.start+order[i]);
         const count=sum(Object.values(bins).map(row=>row[i]));
         remaining-=count;
         done+=count;
         selected+=bins[el("Label").value]?.[i]||0;
       }
     }
     const card=document.createElement("article");
     const line=document.createElement("p"),track=document.createElement("div"),bar=document.createElement("div");
     line.textContent=title+" · "+planes.size+" sections · "+done+" resolved · "+(total-done)+" unknown · "+el("Label").value+" "+selected+" of "+n;
     const rows=Object.values(fractions);
     line.textContent+=" · Label mean "+(100*sum(rows.map(([a,b])=>a/b))/rows.length).toFixed(2)+"%";
     results[policy]={done,mean:sum(rows.map(([a,b])=>a/b))/rows.length};
     track.className="track";
     bar.style.width=(100*done/total)+"%";
     track.append(bar);
     card.append(line,track);
     return card;
   }));
   const limit=sharedCeiling(groups,budget);
   el("Ceiling").textContent="Best single schedule "+limit.single+" · Best group choices "+limit.windows+" of "+total+
     " · Additional windows from tailoring "+(limit.windows-limit.single);
   el("Balance").textContent="The learned window rule fell short of the group maximum by "+(limit.windows-results.windows.done)+
     " windows. The highest possible label mean was "+(100*limit.mean).toFixed(2)+"%, a gap of "+
     (100*Math.max(0,limit.mean-results.labels.mean)).toFixed(2)+" percentage points for the learned label rule.";
   renderSubsets(subsetPaths,el("Case").value,gap,budget,atlasPaths[el("Case").value][gap]);
   fill("Kind",Object.keys(names).filter(k=>r[k]));
   const a=r.examples[el("Kind").value];
   spacing(a);
   transfer(a);
   el("Example").textContent=a?"Origin (horizontal, vertical, depth) ("+a.origin.join(", ")+"). "+
      a.results.map(([f],i)=>["Complete grid","Lower plane wins ties","Upper plane wins ties"][i]+" "+Number((100*f).toPrecision(4))+"%").join(" · "):"No example available.";
 }
 for(const id of ["Case","Gap","Label","Kind","Budget","Seconds"])el(id).onchange=render;
 render();
})();
