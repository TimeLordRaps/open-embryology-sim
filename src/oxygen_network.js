"use strict";
const networkDependencies={controls:typeof module!=="undefined"?require("./oxygen_balance").oxygenControls:oxygenControls};
// Flood one face-connected component at a time. Each cross-label interface
// is counted from the later component toward the already completed one.
function compartmentGrid(data,dims,counts,excluded){
 const [w,h,d]=dims,plane=w*h;
 if(dims.length!==3||!dims.every(n=>Number.isInteger(n)&&n>0)||plane*d!==data.length)
   throw RangeError("Invalid compartment grid");
 const labels=[],sizes=[],seeds=[],edges=new Map(),grid=new Uint16Array(data.length);
 const skip=new Set([0,...excluded]);
 // The queue retains only the current wavefront.
 let queue=new Uint32Array(1024),head=0,pending=0,label,component;
 function enqueue(k){
   if(pending===queue.length){
     const bigger=new Uint32Array(2*pending);
     bigger.set(queue.subarray(head));bigger.set(queue.subarray(0,head),pending-head);
     queue=bigger;head=0;
   }
   queue[(head+pending++)%queue.length]=k;
   grid[k]=component;
 }
 function visit(k,axis){
   const previous=grid[k];
   if(previous===component)return;
   if(data[k]===label){enqueue(k);return}
   if(!previous)return;
   const key=previous*65536+component;
   let edge=edges.get(key);
   if(!edge){
     if(edges.size>=262144)throw RangeError("More than 262144 interfaces");
     edge={i:previous-1,j:component-1,faces:[0,0,0]};
     edges.set(key,edge);
   }
   edge.faces[axis]++;
 }
 for(let seed=0;seed<data.length;seed++){
   if(grid[seed]||skip.has(data[seed]))continue;
   if(labels.length>=65535)throw RangeError("More than 65535 connected regions");
   label=data[seed];
   component=labels.push(label);
   seeds.push([seed%w,Math.floor(seed/w)%h,Math.floor(seed/plane)]);
   enqueue(seed);
   let size=0;
   while(pending){
     const k=queue[head];
     head=(head+1)%queue.length;pending--;size++;
     const x=k%w,y=Math.floor(k/w)%h;
     if(x)visit(k-1,0);
     if(x+1<w)visit(k+1,0);
     if(y)visit(k-w,1);
     if(y+1<h)visit(k+w,1);
     if(k>=plane)visit(k-plane,2);
     if(k+plane<data.length)visit(k+plane,2);
   }
   sizes.push(size);
 }
 if(labels.length<2)throw RangeError("Requires at least two connected regions");
 const totals=new Map();
 labels.forEach((id,i)=>totals.set(id,(totals.get(id)||0)+sizes[i]));
 for(const [id,count] of totals)if(counts[id]!==count)throw RangeError("Component count mismatch");
 return {grid,labels,seeds,counts:sizes,edges:[...edges.values()].sort((a,b)=>a.i-b.i||a.j-b.j)};
}
function solveNetwork(graph,spacing,selected,p,steps){
 const {labels,edges,counts}=graph;
 if(!labels.includes(selected)||!Number.isInteger(steps)||steps<1||steps>4096||
    spacing.length!==3||spacing.some(x=>!Number.isFinite(x)||x<1e-6||x>1e6))throw RangeError("Invalid geometry");
 for(const [key,,,max] of networkDependencies.controls)if(!Number.isFinite(p[key])||p[key]<0||p[key]>max)throw RangeError(key);
 const [x,y,z]=spacing,dt=p.seconds/steps;
 const nodes=labels.map((label,i)=>{
   const volume=counts[i]*x*y*z,focus=label===selected;
   const initial=volume*(focus?p.a:p.b)*.001;
   return {label,component:i+1,seedXYZ:graph.seeds?.[i]??null,volume,initial,remaining:initial,consumed:0,net:0,
     loss:-Math.expm1(-(focus?p.ka:p.kb)*dt/2)};
 });
 const links=edges.map(({i,j,faces:[a,b,c]})=>{
   const area=a*y*z+b*x*z+c*x*y;
   const u=nodes[i].volume,v=nodes[j].volume;
   return {i,j,area,netToFirst:0,share:u/(u+v),other:v/(u+v),
     fraction:-Math.expm1(-area*p.speed*(1/u+1/v)*dt/2)};
 });
 function consume(){
   for(const n of nodes){
     const loss=n.remaining*n.loss;
     n.remaining-=loss;n.consumed+=loss;
   }
 }
 function exchange(e){
   const a=nodes[e.i],b=nodes[e.j];
   const moved=e.fraction*(b.remaining*e.share-a.remaining*e.other);
   a.remaining+=moved;b.remaining-=moved;
   a.net+=moved;b.net-=moved;e.netToFirst+=moved;
 }
 for(let k=0;k<steps;k++){
   consume();
   for(const e of links)exchange(e);
   for(let j=links.length-1;j>=0;j--)exchange(links[j]);
   consume();
 }
 let initial=0,remaining=0,consumed=0,maxResidual=0;
 for(const n of nodes){
   initial+=n.initial;remaining+=n.remaining;consumed+=n.consumed;
   maxResidual=Math.max(maxResidual,Math.abs(n.remaining+n.consumed-n.initial-n.net));
   n.concentration=n.remaining*1000/n.volume;
   if(!(n.remaining>=0&&Number.isFinite(n.concentration)))throw RangeError("Invalid inventory");
   delete n.loss;
 }
 const residual=remaining+consumed-initial;
 if(!(Math.max(maxResidual,Math.abs(residual))<=initial*1e-10))throw RangeError("Inventory imbalance");
 return {steps,nodes,links:links.map(({i,j,area,netToFirst})=>({first:i+1,second:j+1,firstLabel:labels[i],secondLabel:labels[j],area,netToFirst})),
   initial,remaining,consumed,residual,maxResidual};
}
function networkTrial(graph,spacing,selected,params,steps=128){
 if(!Number.isInteger(steps)||steps<2||steps%2||steps>4096)throw RangeError("Invalid refinement steps");
 const coarse=solveNetwork(graph,spacing,selected,params,steps/2);
 const fine=solveNetwork(graph,spacing,selected,params,steps);
 const tolerance=1e-4, multiplicity=new Map(), coupled=new Set();
 let peak=0,singletons=0,voxels=0;
 for(const [i,n] of fine.nodes.entries()){
   peak=Math.max(peak,n.initial/n.volume);
   multiplicity.set(n.label,1+(multiplicity.get(n.label)||0));
   voxels+=graph.counts[i];
   if(graph.counts[i]===1)singletons++;
 }
 for(const {i,j} of graph.edges){coupled.add(i);coupled.add(j)}
 const geometry={singletons,singletonVolumeFraction:singletons/voxels,
   isolated:fine.nodes.length-coupled.size,
   fragmentedLabels:[...multiplicity.values()].filter(x=>x>1).length};
 let difference=0,localMaximum=0,worstComponent=null,unresolved=0;
 for(const [i,n] of fine.nodes.entries()){
   const delta=Math.max(...["remaining","consumed"].map(key=>Math.abs(n[key]-coarse.nodes[i][key])));
   difference=Math.max(difference,delta);
   n.localChange=delta===0?0:delta/(peak*n.volume);
   if(!Number.isFinite(n.localChange))throw RangeError("Undefined local refinement");
   if(n.localChange>localMaximum){localMaximum=n.localChange;worstComponent=n.component}
   if(n.localChange>tolerance)unresolved++;
 }
 const globalWithin=difference<=fine.initial*tolerance;
 return {model:"synthetic-closed-network-3",humanRequirements:"UNKNOWN",selected,params,
   geometry,tolerance,globalWithin,localMaximum,worstComponent,unresolved,
   parameterUnits:Object.fromEntries(networkDependencies.controls.map(([key,,,,unit])=>[key,unit])),
   units:{amount:"attomole",volume:"cubic micrometre",area:"square micrometre",concentration:"micromoles per litre"},
   fine,difference,refinement:globalWithin&&unresolved===0?"WITHIN_TOLERANCE":"UNRESOLVED"};
}
if(typeof module!=="undefined")module.exports={compartmentGrid,solveNetwork,networkTrial};
function networkPanel(root,values,dims,counts,exterior){
 root.innerHTML=`<summary>Experimental oxygen network · synthetic only</summary>
 <p>Each face-connected piece of a nonzero label is a separate well-mixed region. Declared exterior is excluded. Shared faces allow exchange. All pieces of the selected label share settings and keep separate inventories. Every other label shares the same invented settings. Click a visible region to locate its inventory. No external supply. Human requirements remain unknown.</p>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:16px">
 <section><canvas width="600" height="400" style="height:auto;cursor:auto;touch-action:auto" aria-label="Synthetic concentration by region"></canvas>
 <p>Violet to gold · 0 to 10 micromoles per litre</p>
 <div style="height:10px;background:linear-gradient(to right,rgb(74,54,150),rgb(255,222,90))"></div>
 <label>Orbit in degrees<input type="range" min="-180" max="180" value="32"></label>
 <label>Depth slices retained<input type="range" min="1" max="${dims[2]}" value="${dims[2]}"></label></section>
 <section></section></div>
 <label>Time steps for refinement <select><option value="128">64 → 128</option><option value="256">128 → 256</option><option value="512">256 → 512</option></select></label>
 <output role="status"></output>
 <div id="networkPages" hidden><button type="button">Previous</button> <span></span> <button type="button">Next</button></div><div style="overflow:auto;max-height:300px"><table style="width:100%;text-align:right">
 <thead><tr><th>Region</th><th>Label</th><th>Remaining</th><th>Consumed</th><th>Net received</th><th>Concentration</th><th>Local change (%)</th></tr></thead><tbody></tbody></table></div>`;
 const [display,controls]=root.querySelectorAll("section"),inputs={};
 const canvas=display.querySelector("canvas"),ctx=canvas.getContext("2d");
 const [angle,depth]=display.querySelectorAll("input");
 const resolution=root.querySelector("select");
 resolution.onchange=update;
 const status=root.querySelector("output"),table=root.querySelector("tbody");
 let graph,selection,report,projection,page=0;
 const pages=root.querySelector("#networkPages"),size=100;
 const [prev,next]=pages.querySelectorAll("button");
 prev.onclick=()=>{page--;drawTable()};
 next.onclick=()=>{page++;drawTable()};
 for(const [key,title,value,max,unit] of oxygenControls){
   const label=document.createElement("label");
   label.innerHTML=title.replace("context","other labels").replace("Context consumption","Other labels’ consumption")+" · 0–"+max+" "+unit+' <strong></strong><input type="range" min="0" step="0.01">';
   const input=inputs[key]=label.querySelector("input");
   input.max=max;input.value=value;
   controls.append(label);
 }
 function render(){
   projection=null;
   ctx.clearRect(0,0,600,400);
   if(!report)return;
   canvas.setAttribute("aria-label","Synthetic oxygen concentration by region, first "+depth.value+" slices");
   const colors=report.fine.nodes.map(n=>{
     const t=Math.min(1,n.concentration/10);
     return [74+181*t,54+168*t,150-60*t];
   });
   projection=drawAssembly(ctx,graph.grid,dims,selection.spacingMicrometresXYZ,null,+angle.value*Math.PI/180,+depth.value,null,null,"",graph.grid,colors);
 }
 function update(){
   report=null;pages.hidden=true;
   table.replaceChildren();
   render();
   const params={};
   for(const [key,input] of Object.entries(inputs)){
     params[key]=input.valueAsNumber;
     input.previousElementSibling.textContent=input.value;
   }
   if(!selection?.spacingMicrometresXYZ||!selection.label||exterior.includes(selection.label)){
     status.textContent="UNKNOWN · Select a nonzero interior label and supply documented spacing above.";return;
   }
   try{
     graph??=compartmentGrid(values,dims,counts,exterior);
     report=networkTrial(graph,selection.spacingMicrometresXYZ,selection.label,params,+resolution.value);
   }catch(error){status.textContent="UNKNOWN · "+error.message;return}
   const r=report.fine,fmt=x=>x.toPrecision(5);

   status.textContent=r.nodes.length+" regions · "+r.links.length+" interfaces · selection "+report.selected+
     ". Amounts in attomoles, concentrations in micromoles per litre. Initial "+fmt(r.initial)+
     ", remaining "+fmt(r.remaining)+", consumed "+fmt(r.consumed)+", residual "+fmt(r.residual)+
     ". Maximum change from "+(r.steps/2)+" to "+r.steps+" steps "+fmt(report.difference)+" · "+report.refinement+
     ". Local change exceeds 0.01% of region volume × peak starting concentration in "+report.unresolved+
     " regions. Maximum "+fmt(report.localMaximum*100)+"%"+(report.worstComponent?" in region "+report.worstComponent:"")+
     ". Single-voxel regions "+report.geometry.singletons+" ("+fmt(100*report.geometry.singletonVolumeFraction)+
     "% of volume). Isolated regions "+report.geometry.isolated+". Fragmented labels "+report.geometry.fragmentedLabels+".";
   drawTable();render();
 }
 function drawTable(){
   const nodes=report.fine.nodes,fmt=x=>x.toPrecision(5);
   table.replaceChildren();
   page=Math.max(0,Math.min(page,Math.floor((nodes.length-1)/size)));
   const start=page*size,end=Math.min(start+size,nodes.length);
   pages.hidden=nodes.length<=size;
   pages.querySelector("span").textContent="Regions "+(start+1)+"–"+end+" of "+nodes.length;
   prev.disabled=start===0;next.disabled=end===nodes.length;
   for(const n of nodes.slice(start,end)){
     const row=table.insertRow();
     for(const value of [String(n.component),String(n.label),fmt(n.remaining),fmt(n.consumed),fmt(n.net),fmt(n.concentration),fmt(n.localChange*100)+(n.localChange>report.tolerance?" ⚠":"")])
       row.insertCell().textContent=value;
   }
   table.parentElement.parentElement.scrollTop=0;
 }
 canvas.style.cursor="crosshair";
 canvas.onclick=e=>{
   if(!projection||!report)return;
   const {hits,w,h}=projection;
   const x=Math.floor(e.offsetX*w/canvas.clientWidth),y=Math.floor(e.offsetY*h/canvas.clientHeight);
   if(x<0||x>=w||y<0||y>=h)return;
   const id=hits[y*w+x];
   for(const row of table.rows)row.style.background="";
   if(id){
     page=Math.floor((id-1)/size);
     drawTable();
     const row=table.rows[(id-1)%size];
     row.style.background="#275868";
     row.scrollIntoView({block:"nearest"});
   }
 };
 controls.oninput=()=>{
   if(graph&&graph.labels.length>1000){
     status.textContent="Release control to recalculate.";
     report=null;pages.hidden=true;table.replaceChildren();render();
   }else update();
 };
 controls.onchange=()=>{if(graph&&graph.labels.length>1000)update()};
 display.oninput=render;
 root.ontoggle=()=>{if(root.open)update()};
 return {bind:m=>{
   const changed=m.label!==selection?.label||String(m.spacingMicrometresXYZ)!==String(selection?.spacingMicrometresXYZ);
   selection=m;
   if(changed){report=null;if(root.open)update()}
 },read:()=>root.open&&report?{...report,view:{depthSlices:+depth.value,orbitDegrees:+angle.value},excludedLabels:[0,...exterior]}:null};
}
