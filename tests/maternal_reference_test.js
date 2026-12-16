"use strict";
// Offline cross-check of the maternal haemoglobin centiles in src/maternal.js against
// the fitted equations of the paper they were copied from: Ohuma EO et al.,
// "International values for haemoglobin distributions in healthy pregnant women",
// EClinicalMedicine 2020;29-30:100660 (doi:10.1016/j.eclinm.2020.100660, PMC7788439).
// maternal.js holds the 10th, 50th and 90th columns of Table 3 ("Smoothed centiles for
// maternal haemoglobin (in g/L) according to exact gestational age (in weeks)").
// The paper also prints the fractional polynomials behind that table, in g/dL:
//   mean = 12.43805 - 0.0001386961*GA^3 + 0.0936269*((GA/10)^3*ln(GA/10))
//   SD   = 0.9853879 + 0.0033721*GA
// and says "Any desired centiles can be calculated as mean ± z × SD where
// z = -1.88, -1.645, -1.28, 0, 1.28, 1.645 and 1.88". Those equations are an
// independent route to the same numbers.
const assert=require("node:assert/strict");
const {maternalReference}=require("../src/maternal");

const mean=ga=>12.43805-0.0001386961*ga**3+0.0936269*((ga/10)**3*Math.log(ga/10));
const sd=ga=>0.9853879+0.0033721*ga;
// The paper's own rounded z values. With the exact normal quantile (1.28155...) the
// 90th centile at 21 weeks comes out 131.505 and would round to 132, while the
// paper prints 131; with z = 1.28 every printed cell is reproduced.
const Z=[-1.28,0,1.28];
const centiles=(ga,coefficients={mean,sd})=>Z.map(z=>10*(coefficients.mean(ga)+z*coefficients.sd(ga)));

function compare(table,coefficients){
 const misses=[];let margin=Infinity;
 table.forEach((row,i)=>{
  const ga=14+i;
  centiles(ga,coefficients).forEach((value,j)=>{
   margin=Math.min(margin,0.5-Math.abs(value-Math.round(value)));
   if(Math.round(value)!==row[j])misses.push({ga,column:j,table:row[j],equation:value});
  });
 });
 return {misses,margin};
}

// 1. Shape: exact weeks 14 to 40, three ordered centiles per week.
assert.equal(maternalReference.length,27);
for(const row of maternalReference){
 assert.equal(row.length,3);
 assert.ok(row[0]<row[1]&&row[1]<row[2],"centiles out of order: "+row);
}

// 2. Every one of the 81 cells equals the equations rounded to a whole g/L.
const result=compare(maternalReference,{mean,sd});
assert.deepEqual(result.misses,[],JSON.stringify(result.misses));
console.log("maternal.js matches Ohuma et al. 2020 Table 3 equations (81 centiles; closest cell is",
 result.margin.toFixed(4),"g/L from a rounding boundary)");

// 3. Falsification: a one-unit slip in any single copied cell is caught.
let caught=0;
for(let i=0;i<maternalReference.length;i++)for(let j=0;j<3;j++)for(const step of [-1,1]){
 const table=maternalReference.map(row=>row.slice());
 table[i][j]+=step;
 if(compare(table,{mean,sd}).misses.length)caught++;
}
assert.equal(caught,27*3*2);

// 4. Falsification: a small change in any one coefficient is caught. The three mean
// terms and the SD intercept are pinned to 0.5%. The SD slope moves the 10th and
// 90th centiles by only 1.28*0.0033721*GA*change g/dL (about 0.017 g/L per 1% at 40 weeks), so with whole-g/L cells it is
// pinned to 3% (it first slips at about 1.3% upward and 2.7% downward).
const meanTerms=[12.43805,-0.0001386961,0.0936269], sdTerms=[0.9853879,0.0033721];
const build=(m,s)=>({
 mean:ga=>m[0]+m[1]*ga**3+m[2]*((ga/10)**3*Math.log(ga/10)),
 sd:ga=>s[0]+s[1]*ga});
assert.deepEqual(compare(maternalReference,build(meanTerms,sdTerms)).misses,[]);
let changes=0;
for(const dir of [-1,1]){
 meanTerms.forEach((_,k)=>{const m=meanTerms.slice();m[k]*=1+dir*0.005;changes++;
  assert.ok(compare(maternalReference,build(m,sdTerms)).misses.length,`mean term ${k} ${dir*0.5}% not caught`)});
 sdTerms.forEach((_,k)=>{const s=sdTerms.slice();s[k]*=1+dir*(k===0?0.005:0.03);changes++;
  assert.ok(compare(maternalReference,build(meanTerms,s)).misses.length,`SD term ${k} not caught`)});
}
assert.equal(changes,10);
console.log("falsification: 162 one-unit cell slips and 10 coefficient changes all caught");
