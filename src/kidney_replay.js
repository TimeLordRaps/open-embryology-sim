"use strict";
const el=id=>document.getElementById(id);
const tree=mountKidneyTree();
const labels=["Previous mean","Stage trend","Branching trend"];
for(const row of kidneyRows)el("stage").add(new Option(row.stage,row.stage));
function bar(parent,label,value){
 const line=document.createElement("div"),number=document.createElement("strong");
 number.textContent=value.toFixed(2)+"%";
 line.append(number,label);
 const track=document.createElement("div"),fill=document.createElement("div");
 track.className="bar";fill.style.width=value*10+"%";
 track.append(fill);parent.append(line,track);
}
function mix(){
 const {total,expanded,means:[early,late]}=kidneySplit;
 const n=Number(el("mix").value);
 const value=early+(late-early)*n/total;
 const embryos=kidneyRows.find(r=>r.stage===23).embryos;
 if(total!==2*embryos||!Number.isInteger(n)||n<0||n>total)throw Error("Invalid paired counts");
 const min=Math.ceil(n/2),max=Math.min(n,embryos);
 el("pairBounds").textContent="With two kidneys per embryo, "+(min===max?min:min+" to "+max)+
   " of "+embryos+" embryos could have at least one expanded kidney in this mix.";
 el("pairRows").replaceChildren();
 for(let both=Math.max(0,n-embryos);both<=Math.floor(n/2);both++){
   const one=n-2*both;
   const row=document.createElement("tr");
   for(const count of [embryos-one-both,one,both]){
     const cell=document.createElement("td");
     cell.textContent=count;
     row.append(cell);
   }
   el("pairRows").append(row);
 }
 el("organs").replaceChildren();
 for(let i=0;i<total;i++){
   const block=document.createElement("span");
   if(i<n)block.className="expanded";
   el("organs").append(block);
 }
 el("mixResult").textContent=(n===expanded?"Published mix":"Scenario")+" · "+n+" of "+total+
   " expanded · "+value.toFixed(3)+"% mean collecting-system share";
}
function resetMix(){
 el("mix").value=kidneySplit.expanded;
 mix();
}
el("mix").oninput=mix;
el("resetMix").onclick=resetMix;
function showTransition(){
 const {total,expanded,means:[early,late],previous,betweenShare}=kidneySplit;
 const shift=(late-early)*expanded/total;
 el("groups").textContent="The pre-expanded group averaged "+early.toFixed(2)+"% and the expanded group "+
   late.toFixed(2)+"%. The study found "+expanded+" expanded kidneys among "+total+".";
 el("decomposition").textContent="At the published mix, the pre-expanded mean was "+
   (early-previous).toFixed(2)+" percentage points above stage 22. Including the expanded group adds "+
   shift.toFixed(3)+" points. The resulting mean rounds to the reported stage 23 value. Between-group differences account for "+
   (100*betweenShare).toFixed(1)+"% of the total squared deviations from the stage 23 mean.";
 resetMix();
 el("transition").hidden=false;
}
function selectStage(){
 el("transition").hidden=true;
 const row=kidneyRows[el("stage").selectedIndex];
 tree.show(row.stage-1,row.tips,row.priorDepth,row.priorRegion);
 el("prior").textContent="Through stage "+(row.stage-1)+" · "+row.tips+" branch tips per kidney on average at that stage.";
 el("bars").replaceChildren();
 labels.forEach((label,i)=>bar(el("bars"),label,row.forecasts[i]));
 el("actual").replaceChildren();
 el("reveal").disabled=false;
 el("reveal").onclick=()=>{
   el("reveal").disabled=true;
   tree.show(row.stage,row.observedTips,row.observedDepth,row.observedRegion,row);
   if(row.stage===23)showTransition();
   bar(el("actual"),"Observed mean",row.observed);
   el("actual").append(row.organs+" kidney observations from "+row.embryos+" embryos.");
 };
}
function scores(){
 const rows=kidneyRows.filter(r=>el("last").checked||r.stage!==23);
 el("scores").replaceChildren();
 labels.forEach((label,i)=>{
   const p=document.createElement("p"),n=document.createElement("strong");
   n.textContent=Math.sqrt(rows.reduce((s,r)=>s+r.squared[i],0)/rows.length).toFixed(3);
   p.append(n,label);el("scores").append(p);
 });
}
el("last").onchange=scores;
el("stage").onchange=selectStage;
el("stage").value="23";
selectStage();scores();
