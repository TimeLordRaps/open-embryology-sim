"use strict";
async function readStageReport(file){
 if(!file||file.size!==10413)throw Error("Unexpected report size");
 const bytes=await file.arrayBuffer();
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("")!=="e2a350c547b10bad7bfdd0745afcd220a1e873af7b29c00d39f2dd90beaa924e")
   throw Error("Unrecognized report");
 return JSON.parse(new TextDecoder().decode(bytes));
}
function specimenPrediction(report,grid,target,method,horizon,paired){
 const headings={Oesophagus:"Oesophagus incl lumen",Stomach:"Stomach incl lumen",
    Liver:"Hepatic diverticulum / liver",Neural_tube:"Neural tube excl lumen"};
 const heading=headings[target]??target.replaceAll("_"," ");
 const match=/^CS(13|18|23)-([0-9]+)$/.exec(grid.specimen);
 const column=report.headings.indexOf(heading);
 if(!match||column<0||report.headings.lastIndexOf(heading)!==column||
    Object.values(grid.entries).filter(item=>item.name===target).length!==1)return null;
 const stage=Number(match[1]),id=match[2];
 const matches=report.rows.filter(r=>r[0]===stage&&r[1]===id);
 if(matches.length!==1)return null;
 const [state,observed]=matches[0][3][column];
 if(state!=="matched"||!Number.isFinite(observed)||observed<0||observed>1)return null;
 const cutoff=stage-horizon;
 const training=report.rows.filter(r=>r[0]<=cutoff);
 const counts=[cutoff-2,cutoff-1,cutoff].map(s=>training.filter(r=>r[0]===s&&r[3][column][0]==="matched").length);
 const forecast=stageForecast(training,column,paired,method,stage,horizon);
 return {stage,id,heading,observed,cutoff,counts,forecast};
}
function showSpecimenPrediction(card,record){
 if(!record){card.append("Workbook match unavailable.");return}
 const {stage,id,heading,observed,cutoff,counts,forecast}=record;
 const share=x=>(100*x).toFixed(3)+"%";
 card.dataset.specimen=id;
 card.dataset.observed=String(observed);
 const label=document.createElement("strong");
 label.textContent="Stage "+stage+" / "+id;
 card.append(label,"Workbook share "+share(observed),document.createElement("br"),
   "Stages "+(cutoff-2)+" to "+cutoff+" / measured specimens "+counts.join(", ")+". ");
 if(!forecast){card.append("Prediction unavailable for this training window.");return}
 const {trend,selected,interval,flagged,fallback}=forecast;
 card.dataset.prediction=String(trend);
 const model={baseline:"Carry-forward",limited:"Limited slope",linear:"Linear trend",logistic:"Logistic curve"}[selected];
 const delta=100*(trend-observed);
 card.append(document.createElement("br"),model+(fallback?" (carry-forward fallback)":"")+" "+share(trend)+
    " / difference "+(delta>0?"+":"")+delta.toFixed(3)+" percentage points.");
 const track=document.createElement("div");
 track.className="shareTrack";
 track.setAttribute("aria-hidden","true");
 for(const v of [observed,trend]){
   const bar=document.createElement("div");
   bar.style.width=(v*100)+"%";
   track.append(bar);
 }
 card.append(track,interval?"Historical range "+interval.map(share).join(" to ")+".":"Historical range unavailable.");
 if(flagged)card.append(" Warning: faster than recent changes.");
}
