"use strict";
const get=id=>document.getElementById(id);
let report=null,version=0;
function release(message){
 version++;report=null;
 document.querySelector("main").hidden=true;
 get("tissue").replaceChildren();get("chart").replaceChildren();
 get("model").value="linear";get("paired").checked=false;get("folds").replaceChildren();get("score").textContent=get("ranges").textContent="";
 get("horizons").replaceChildren();
 get("external").hidden=true;get("comparisons").replaceChildren();
 get("selection").textContent="";get("selection").hidden=true;
 get("coverage").textContent="";get("status").textContent=message;
}
function showWarning(item,t){
 if(!t.flagged)return;
 const warning=document.createElement("strong");
 warning.className="mark";
 warning.textContent=" Faster than recent changes (largest earlier step "+(100*t.maxStep).toFixed(4)+" percentage points).";
 item.append(warning);
}
function drawForecast(result){
 const {tests,trend,baseline,measured,covered,width}=result;
 const label=get("model").selectedOptions[0].text;
 const names={baseline:"Carry-forward",limited:"Limited slope",linear:"Linear trend",logistic:"Logistic curve"};
 const adaptive=result.method==="adaptive",c=result.comparison;
 const points=value=>(100*value).toFixed(4);
 const share=value=>points(value)+"%";
 get("score").textContent=tests.length?"Mean absolute error across "+tests.length+" withheld stages in percentage points. Carry-forward "+points(baseline)+" / "+label+" "+points(trend)+".":"Insufficient consecutive observations.";
 get("selection").hidden=!adaptive;
 get("selection").textContent=!adaptive?"":c.count?
   "After three earlier tests, "+c.count+" stages allowed a choice. Mean absolute error in percentage points was "+
   points(c.trend)+" for adaptive selection and "+points(c.baseline)+" for carry-forward.":
   "Too few consecutive tests to choose a model. Only carry-forward was used.";
 get("ranges").textContent=measured?"Model range covered all measured specimens at "+covered+" of "+measured+" eligible stages. Average width "+points(width)+" percentage points.":"Insufficient earlier tests for a range.";
 get("folds").replaceChildren();
 for(const t of tests){
   const entry=document.createElement("p");
   entry.dataset.stage=t.stage;
   entry.dataset.selected=t.selected;
   const model=adaptive?names[t.selected]+" ("+t.prior+" earlier tests)":label;
   entry.textContent="Stage "+t.stage+" ("+t.n+" measured) / carry-forward "+share(t.baseline)+
     " / "+model+" "+share(t.trend)+(t.fallback?" (carry-forward fallback)":"")+" / "+(t.interval?t.interval.map(share).join(" to ")+(t.covered?" (hit)":" (miss)"):"range unavailable");
   showWarning(entry,t);
   get("folds").append(entry);
 }
}
function drawHorizons(k){
 const panel=get("horizons"),method=get("model");
 const results=matchedHorizons(report.rows,k,get("paired").checked,method.value);
 const points=x=>(100*x).toFixed(4);
 panel.replaceChildren();
 if(!results[0].tests.length){
   panel.textContent="No common target stages for this selection.";
   return;
 }
 const targets=results[0].tests.map(t=>t.stage);
 panel.textContent="Shared targets ("+targets.length+") "+targets.join(", ")+".";
 for(const r of results){
   const line=document.createElement("p"),title=document.createElement("strong");
   const worst=r.tests.reduce((a,b)=>b.trendError>a.trendError?b:a);
   line.dataset.horizon=r.horizon;
   title.textContent=r.horizon===1?"One stage ahead":r.horizon+" stages ahead";
   line.append(title,document.createElement("br"),
     "Mean absolute error / "+method.selectedOptions[0].text+" "+points(r.trend)+
     " / carry-forward "+points(r.baseline)+". Largest stage error "+points(worst.trendError)+
     " at stage "+worst.stage+" using data through stage "+(worst.stage-r.horizon)+". "+
     (r.measured?"Range hits "+r.covered+" of "+r.measured+", mean width "+points(r.width)+".":"Range unavailable."));
   const audit=r.audit;
   line.append(document.createElement("br"),"Warnings "+audit.warnings+" / worse than carry-forward "+
     audit.worse+" / better "+audit.better+" / tied "+(audit.warnings-audit.worse-audit.better)+
     ". Worse without warning "+audit.missed+". Mean error if every warning used carry-forward "+points(audit.fallbackError)+".");
   panel.append(line);
   if(audit.warnings){
     const list=document.createElement("details"),heading=document.createElement("summary");
     heading.textContent="Inspect flagged predictions";
     list.append(heading);
     for(const t of r.tests.filter(t=>t.flagged)){
       const entry=document.createElement("p");
       entry.dataset.warning=r.horizon+"-"+t.stage;
       entry.textContent="Stage "+t.stage+" / predicted "+points(t.trend)+"% from "+points(t.baseline)+
         "% at stage "+(t.stage-r.horizon)+". Mean absolute error "+points(t.trendError)+" percentage points.";
       showWarning(entry,t);
       list.append(entry);
     }
     panel.append(list);
   }
 }
}
function drawExternal(k){
 const container=get("comparisons");
 container.replaceChildren();
 get("external").hidden=report.headings[k]!=="Hepatic diverticulum / liver";
 if(get("external").hidden)return;
 const paired=get("paired").checked,method=get("model").value;
 const label=get("model").selectedOptions[0].text;
 const percent=x=>(100*x).toFixed(3)+"%";
 const difference=x=>(x>0?"+":"")+(100*x).toFixed(3);
 for(const [stage,reference,spread] of [[14,.028,.8],[22,.057,.5],
     [23,stage23Reference.kyotoLiver/stage23Reference.kyotoWhole,null]]){
   const result=stageForecast(report.rows,k,paired,method,stage);
   const item=document.createElement("p");
   item.dataset.endpoint=stage;
   const title=document.createElement("strong");
   title.textContent="Stage "+stage+(spread===null?" / ratio of means ":" / mean share ")+percent(reference);
   item.append(title);
   if(spread!==null)item.append(" (standard deviation "+spread+" percentage points)");
   item.append(document.createElement("br"));
   if(result){
     item.dataset.gap=String(result.trend-reference);
     item.append("Stages "+(stage-3)+" through "+(stage-1)+" / carry-forward "+percent(result.baseline)+
       " / "+label+" "+percent(result.trend)+(result.fallback?" (carry-forward fallback)":"")+
       " / difference "+difference(result.trend-reference)+" percentage points.");
   }else item.append("Unavailable. Insufficient measurements in stages "+(stage-3)+" through "+(stage-1)+".");
   if(result)showWarning(item,result);
   container.append(item);
 }
}
function draw(){
 const k=get("tissue").selectedIndex,rows=report.rows;
 drawHorizons(k);
 drawExternal(k);
 drawForecast(stageForecast(rows,k,get("paired").checked,get("model").value));
 const values=rows.map(row=>row[3][k][1]).filter(x=>x!==null);
 const peak=Math.max(...values);
 get("coverage").textContent=values.length+" of "+rows.length+" observations matched both sheets. Largest share "+(100*peak).toFixed(3)+"%.";
 get("chart").replaceChildren();
 for(let stage=7;stage<=23;stage++){
   const line=document.createElement("div"),label=document.createElement("strong");
   line.className="row";label.textContent=stage;line.append(label);
   for(const [,name,days,measurements] of rows.filter(r=>r[0]===stage)){
     const [state,value]=measurements[k],item=document.createElement("div");
     const heading=document.createElement("small"),detail=document.createElement("b");
     heading.textContent=name+" / day "+days;item.append(heading,detail);
     if(["836","6524","9226"].includes(name))item.className="mark";
     item.dataset.state=state;
     if(state==="matched"){
       detail.textContent=(100*value).toFixed(3)+"%";
       const bar=document.createElement("i");
       bar.style.width=(peak?100*value/peak:0)+"%";item.append(bar);
     }else detail.textContent=state;
     line.append(item);
   }
   get("chart").append(line);
 }
}
get("model").onchange=draw;
get("paired").onchange=draw;
get("tissue").onchange=draw;
get("release").onclick=()=>{get("source").value="";release("Report released.")};
get("source").onchange=async()=>{
 const file=get("source").files[0];
 release("Checking workbook report...");
 const ticket=version;
 try{
   const verified=await readStageReport(file);
   if(ticket!==version)return;
   report=verified;
   for(const name of report.headings)get("tissue").add(new Option(name.replace(" incl "," including ").replace(" excl "," excluding ")));
   get("tissue").selectedIndex=2;draw();
   document.querySelector("main").hidden=false;
   get("status").textContent="Report matched. 34 specimens across 17 stages.";
 }catch{if(ticket===version)release("Unrecognized report. Check the source file.")}
};
