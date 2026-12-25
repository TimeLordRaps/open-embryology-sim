"use strict";
function termUptake(flow,difference){
 if(![flow,difference].every(v=>Number.isFinite(v)&&v>=0))throw RangeError("Invalid scenario");
 const value=flow/1000*difference;
 if(!Number.isFinite(value))throw RangeError("Unrepresentable uptake");
 return value;
}
function contentAt(flow,uptake){
 if(!Number.isFinite(flow)||flow<=0||!Number.isFinite(uptake)||uptake<0)return null;
 const result=uptake/(flow/1000);
 return Number.isFinite(result)?result:null;
}
if(typeof module!=="undefined")module.exports={termUptake,contentAt};
if(typeof document!=="undefined"){
 const get=id=>document.getElementById(id),plot=get("plot"),flow=get("flow"),diff=get("difference");
 function add(tag,attrs,label){
   const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
   for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
   if(label!==undefined)node.textContent=label;
   plot.append(node);return node;
 }
 const x=q=>64+2*(q-50),y=v=>274-40*v;
 for(let v=0;v<=6;v++){
   add("line",{x1:64,x2:464,y1:y(v),y2:y(v),stroke:"#32565b"});
   add("text",{x:51,y:y(v)+5,"text-anchor":"end"},v);
 }
 for(let q=50;q<=250;q+=50)add("text",{x:x(q),y:296,"text-anchor":"middle"},q);
 add("line",{x1:x(134),x2:x(134),y1:34,y2:274,stroke:"#bed0cf","stroke-dasharray":"5 6"});
 const means=[.25,.29];
 means.forEach((u,i)=>add("polyline",{fill:"none",stroke:["#9debc8","#ffc289"][i],"stroke-width":3,
   points:Array.from({length:201},(_,j)=>x(50+j)+","+y(contentAt(50+j,u))).join(" ")}));
 const point=add("circle",{r:7,stroke:"#09181a","stroke-width":2,fill:"white"});
 function draw(){
   const q=Number(flow.value),v=Number(diff.value),u=termUptake(q,v);
   get("flowValue").value=q;get("differenceValue").value=v.toFixed(2);
   get("uptake").textContent=u.toFixed(5);
   get("formula").textContent=q+" ÷ 1,000 × "+v.toFixed(2)+" = "+u.toFixed(5);
   get("inverse").textContent="At this flow, matching the two means would require content differences of "+
     means.map(m=>contentAt(q,m).toFixed(3)).join(" and ")+" millimoles per litre, respectively.";
   point.setAttribute("cx",x(q));point.setAttribute("cy",y(v));
 }
 flow.oninput=diff.oninput=draw;
 get("reset").onclick=()=>{flow.value=flow.defaultValue;diff.value=diff.defaultValue;draw()};
 draw();
}
