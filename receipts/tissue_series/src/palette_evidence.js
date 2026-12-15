"use strict";
// Reproduce using atlas_836_check.py on both catalog pairs.
// Only derived match indices are retained. No names or colors are bundled.
function paletteEvidence(hash,volume){
 const records={
  "d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7":{
   reference:"f72d07b20ce13baeaf5e3f4f728eed2b36350c5ea3df313de1ecc58efd46176b",
   size:59,unique:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,28,30,32,33,34,35,39,42,46,47,51,52,53,54]},
  "900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e":{
   reference:"c38835c0c2552669ca5f951bdc50723bbb611617cef3fbc4aba92c8270a1dd5c",
   size:123,unique:[2,4,17,18,54,55,57,58,59,60,61,62,66,68,69,70,71,74,76,77,79,80,81,83,84,88,90,91,92,93,94,95,96,97,98,99,100,104,105,108,109,122]}
 };
 const r=records[hash];
 if(!r||!volume.mapping.orderPossible||volume.ordered.size!==r.size)return null;
 return {reference:r.reference,names:new Map(r.unique.map(i=>[i,volume.ordered.get(i)]))};
}
if(typeof module!=="undefined")module.exports={paletteEvidence};

// Numeric observations from de Bakker supplementary workbook 1, Absolute volumes.
// Each mapping is a candidate. The workbook and labels share an atlas source.
const atlasVolumeRows=[
 ["P","Oesophagus",3795871.3,3513628400],
 ["Q","Stomach",3371050.3,13138015000],
 ["T","Liver",68989576,223394890000],
 ["AA","Mesonephros",51452088,920846660],
 ["AJ","Surrounding_mesenchyme_and_mesentery",185879020,12484008000],
 ["AR","Thyroid_gland",370869,564026300],
 ["AW","Myocardium",190771630,24162263000],
 ["AZ","Heart_lumen",218464130,16339105000],
 ["BE","Neural_tube",696696900,386091810000],
 ["BF","Neural_canal",605723840,188101720000]
];
function atlasVolumeComparison(scale,names,counts){
 const {specimen,centres,edges,publishedDepth}=scale;
 if(![836,9226].includes(specimen))return null;
 const rows=atlasVolumeRows.map(([column,name,early,late])=>{
   const matches=[...names].filter(([,candidate])=>candidate===name);
   const cell=column+(specimen===836?16:36),value=specimen===836?early:late;
   if(matches.length!==1||!counts[matches[0][0]])return {cell,name,status:"UNKNOWN"};
   const label=matches[0][0],voxels=counts[label],perCell=value/voxels;
   const difference=spacing=>100*(spacing.reduce((a,b)=>a*b,1)/perCell-1);
   return {cell,name,label,voxels,value,status:"CONDITIONAL",
     impliedSquarePitchMicrometres:Math.sqrt(perCell/centres[2]),
     differencePercent:{centres:difference(centres),edges:difference(edges),publishedDepth:difference(publishedDepth)}};
 });
 const compartments=atlasCompartments(specimen,names,counts,rows);
 return {specimen,rows,compartments,identity:"UNKNOWN",independentCalibration:"UNKNOWN",
   assumedUnit:"cubic micrometres",sheet:"Absolute volumes",workbook:"Supplementary Excel 1.xls",
   workbookSHA256:"55f97def1f79d9923076260a183931be5a76d7597109cbb2fab7ba198cb73538",
   archive:"https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip"};
}
if(typeof module!=="undefined")Object.assign(module.exports,{atlasVolumeRows,atlasVolumeComparison});

// Workbook columns AV through AZ. Blank measurements are not treated as zero.
function atlasCompartments(specimen,names,counts,rows){
 const early=specimen===836,suffix=early?"16":"36";
 const reference=rows.find(r=>r.name==="Stomach");
 function extra(name,column,value){
   const matches=[...names].filter(([,candidate])=>candidate===name);
   const meta={name,cell:column+suffix,value};
   if(matches.length!==1||!counts[matches[0][0]])return {...meta,status:"UNKNOWN"};
   const label=matches[0][0];
   return {...meta,label,voxels:counts[label],status:"CONDITIONAL"};
 }
 function group(parts,total,cell){
   const observed=parts.map(p=>({name:p.name,cell:p.cell,status:p.status,label:p.label,voxels:p.voxels,value:p.value}));
   if(reference?.status!=="CONDITIONAL"||parts.some(p=>p.status!=="CONDITIONAL"))
     return {status:"UNKNOWN",parts:observed,cell,total};
   const voxels=parts.reduce((sum,p)=>sum+p.voxels,0);
   const sum=parts.reduce((sum,p)=>sum+p.value,0);
   if(total!==null&&sum!==total)throw Error("Workbook component sum mismatch.");
   const target=sum/reference.value*reference.voxels;
   for(const p of observed){
     p.expectedCells=p.value/reference.value*reference.voxels;
     p.excessCells=p.voxels-p.expectedCells;
   }
   return {status:"CONDITIONAL",parts:observed,cell,total,sum,voxels,target,
     differencePercent:100*(voxels/target-1),referenceCell:reference.cell};
 }
 const byName=name=>rows.find(r=>r.name===name);
 return {
   heart:group([byName("Myocardium"),byName("Heart_lumen"),
     early?extra("Cardiac_jelly","AX",73749752):extra("Cushion_tissue","AY",546633470)],
     early?482985512:41048001470,"AV"+suffix),
   renal:group([byName("Mesonephros"),extra("Mesonephric_duct","AC",early?12794512:50137644)],null,null)
 };
}

// Diagnostic only. Never modify the source or assign a tissue identity.
function auditLabelShape(values,dims,row,reference){
 const [w,h,d]=dims,plane=w*h,N=values.length;
 if(dims.length!==3||!dims.every(n=>Number.isSafeInteger(n)&&n>0)||plane*d!==N||
    row.status!=="CONDITIONAL"||reference?.status!=="CONDITIONAL"||
    ![row.voxels,reference.voxels].every(n=>Number.isSafeInteger(n)&&n>0&&n<=N)||
    ![row.value,reference.value].every(n=>Number.isFinite(n)&&n>0))
   throw Error("Invalid comparison domain.");
 const seen=new Uint8Array(Math.ceil(N/8)),queue=new Uint32Array(row.voxels);
 let eroded=0,dilated=row.voxels,components=0,total=0,tail=0,interior=false,clipped=false;
 const largest=[],contacts=new Map();
 const point=i=>[i%w,Math.floor(i/w)%h,Math.floor(i/plane)];
 function visit(i,from,axis){
   if(i<0){clipped=true;interior=false;return}
   const same=values[i]===row.label;
   if(!same){
     interior=false;
     const label=values[i];
     if(!contacts.has(label))contacts.set(label,{label,facesXYZ:[0,0,0],insideXYZ:point(from),outsideXYZ:point(i)});
     contacts.get(label).facesXYZ[axis]++;
   }
   const bit=1<<(i&7);
   if(seen[i>>3]&bit)return;
   seen[i>>3]|=bit;
   if(same){
     if(tail>=queue.length)throw Error("Candidate count mismatch.");
     queue[tail++]=i;
   }
   else dilated++;
 }
 for(let seed=0;seed<N;seed++){
   if(values[seed]!==row.label||(seen[seed>>3]&(1<<(seed&7))))continue;
   components++;tail=0;visit(seed);
   for(let head=0;head<tail;head++){
     const i=queue[head],x=i%w,y=Math.floor(i/w)%h;
     interior=true;
     visit(x?i-1:-1,i,0);visit(x+1<w?i+1:-1,i,0);
     visit(y?i-w:-1,i,1);visit(y+1<h?i+w:-1,i,1);
     visit(i>=plane?i-plane:-1,i,2);visit(i+plane<N?i+plane:-1,i,2);
     if(interior)eroded++;
   }
   total+=tail;
   if(largest.length<3||tail>largest[2].cells){
     const k=queue[Math.floor(tail/2)];
     largest.push({cells:tail,indexXYZ:[k%w,Math.floor(k/w)%h,Math.floor(k/plane)]});
     largest.sort((a,b)=>b.cells-a.cells);
     largest.length=Math.min(3,largest.length);
   }
 }
 if(total!==row.voxels)throw Error("Candidate count mismatch.");
 const target=row.value/reference.value*reference.voxels;
 const difference=n=>100*(n/target-1);
 return {components,largest,clipped,eroded,dilated,contacts:[...contacts.values()],referenceCell:reference.cell,
   targetCellsAtReferenceRatio:target,relativeDifferencePercent:difference(total),
   largestOnlyDifferencePercent:difference(largest[0].cells),
   oneLayerBracketsTarget:eroded<=target&&target<=dilated};
}
if(typeof module!=="undefined")module.exports.auditLabelShape=auditLabelShape;
