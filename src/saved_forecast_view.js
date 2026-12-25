"use strict";
let activeProjection=null,visibleRecord=null;
function downloadReview(data,name){
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function showSavedForecast(){
 const panel=byId("savedResult");
 panel.replaceChildren();
 byId("saveScore").disabled=true;
 byId("sourceHistory").disabled=!activeProjection;
 if(!activeProjection||!visibleRecord)return;
 const {source,target}=activeProjection;
 const result=compareProjection(activeProjection,visibleRecord);
 const title=document.createElement("h3");
 title.textContent=source.snapshot.caseName+" · "+source.snapshot.metric+" · week "+target.week;
 const status=document.createElement("p");
 status.id="scoreStatus";status.textContent=result.status;
 panel.append(title,status);
 if(["Different case or measurement","Before saved forecast","Source history changed"].includes(result.status)){
   status.className="warn";
   return;
 }
 const info=document.createElement("p");
 info.textContent="Saved at "+dateLabel(source.absoluteHour)+" from week "+target.anchor+". "+target.spacing+" spacing of "+target.step+
   " weeks. Mean "+target.center.toFixed(2)+" millimetres. Middle 80% from "+target.low.toFixed(2)+" to "+target.high.toFixed(2)+" millimetres.";
 panel.append(info);
 if(result.status==="Scored"){
   const score=document.createElement("p");
   score.id="savedError";
   score.textContent="Released reading "+result.observed.toFixed(2)+" millimetres. Reading minus saved mean "+
     (result.error>0?"+":"")+result.error.toFixed(2)+" millimetres. "+(result.inside?"Inside":"Outside")+" the simulated middle 80%.";
   panel.append(score);
   byId("saveScore").disabled=false;
 }
}
function refreshSavedForecast(record){
 visibleRecord=record;
 const chooser=byId("futureWeek"),save=byId("saveForecast");
 const previous=chooser.value;
 chooser.replaceChildren();
 save.disabled=true;save.onclick=null;
 if(record){
   const weeks=current().visits.map(v=>v[0]);
   const choices=futureChoices(record,weeks);
   for(const c of choices){
     const option=document.createElement("option");
     option.value=c.week+"-"+c.step;
     option.textContent="Week "+c.week+" · "+c.step+" weeks · "+c.spacing+" · "+c.center.toFixed(2)+" millimetres";
     chooser.append(option);
   }
   if(choices.length){
     if(choices.some(c=>c.week+"-"+c.step===previous))chooser.value=previous;
     save.disabled=false;
     save.onclick=()=>{
       const choice=choices[chooser.selectedIndex];
       activeProjection=saveProjection(record,weeks,choice.week,choice.step);
       downloadReview(activeProjection,"forecast-"+record.snapshot.caseName+"-week-"+choice.week+".json");
       byId("forecastMessage").textContent="Forecast selected. Keep its download to reopen it.";
       showSavedForecast();
     };
   }else chooser.append(new Option("No eligible future visit",""));
 }
 chooser.disabled=save.disabled;
 showSavedForecast();
}
function bindForecastControls(){
byId("sourceHistory").onclick=()=>downloadReview(activeProjection.source,"forecast-source-history.json");
byId("saveScore").onclick=()=>{
 const result=compareProjection(activeProjection,visibleRecord);
 if(result.status==="Scored")downloadReview({format:"fictional-comparison-1",forecast:activeProjection,
   outcome:visibleRecord,result},"forecast-comparison.json");
};
byId("loadForecast").onchange=async e=>{
 const file=e.target.files[0];
 e.target.value="";
 if(!file)return;
 try{
   if(file.size>98304)throw Error("File too large");
   activeProjection=readProjection(await file.text(),cases,measurements,scanReading);
   byId("forecastMessage").textContent="Forecast matched local replay. Visit settings unchanged.";
 }catch(error){
   byId("forecastMessage").textContent="File rejected. Previous selection unchanged.";
 }
 showSavedForecast();
};

}
