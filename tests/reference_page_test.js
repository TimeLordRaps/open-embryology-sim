"use strict";
// pages/reference.html: what it computes, what it refuses, and that nothing typed or
// computed reaches the page unescaped. Node only; tests/disclaimer_visible_test.py
// checks the page's notice and tests/reference_values_test.py the Python agreement.
const assert=require("node:assert/strict");
const dating=require("../src/crl_dating");
const {embryoVolume,parseLength,referenceValues}=require("../src/embryo_reference");
const {esc,renderReference,computeReference}=require("../src/reference_view");
const {earlyCrlBands}=require("../src/early_crl_bands");

// A stand-in table with the generated layout, so the drawing is tested even before
// src/early_crl_bands.js is generated; the real table is used too when present.
const stand={level:0.95,uncovered_stages:[19,20,21,22,23],stages:[13,14,15,16,17,18].map((stage,i)=>(
 {stage,n:4,embryos:7,mean:6+2*i,sd:1,mean_ci:[5+2*i,7+2*i],sd_ci:[0.6,3.7],prediction:[3+2*i,9+2*i],widening:1.8}))};
const tables=earlyCrlBands?[stand,earlyCrlBands]:[stand];

// 1. Typing: plain numbers only, refusals in words.
assert.deepEqual(parseLength(" 30.5 "),{ok:true,mm:30.5,text:"30.5"});
for(const bad of ["","  ","abc","30mm","-3","0","1e2","30,5","<img src=x onerror=alert(1)>","Infinity","NaN"]){
 const p=parseLength(bad);
 assert.equal(p.ok,false,bad);assert.match(p.reason,/[a-z]{3,}/);
}
assert.match(parseLength("30,5").reason,/type 30\.5, not 30,5/);

// 2. Dating is exactly src/crl_dating.js inside 15 to 95 mm, and refused outside.
for(const mm of [15,22.5,30,45,66,95]){
 const r=referenceValues(mm,dating,stand),i=dating.datingInterval(mm);
 assert.equal(r.dating.ok,true);
 assert.equal(r.dating.days,i.days);assert.equal(r.dating.low,i.low);assert.equal(r.dating.high,i.high);
 assert.equal(r.dating.weeks,dating.formatGestation(Math.round(i.days*100)/100));
 assert.ok(r.dating.low<r.dating.days&&r.dating.days<r.dating.high);
 if(r.dating.envelopeLow===null){
  // Past 105 days (above about 94.22 mm) the size-equation SD is not computed:
  // no wider range, and the page says UNKNOWN rather than printing 0.0 days.
  assert.ok(mm>94.22&&r.dating.days>105,mm);
  assert.equal(r.dating.envelopeHigh,null);assert.equal(r.dating.sdDisagreement,null);
  const html=renderReference(String(mm),computeReference(String(mm),dating,stand));
  assert.match(html,/UNKNOWN: this length dates past 105 days/);
  assert.doesNotMatch(html,/0\.0 to 0\.0 days|NaN/);
 }else assert.ok(r.dating.envelopeLow<=r.dating.low&&r.dating.envelopeHigh>=r.dating.high);
}
assert.notEqual(referenceValues(94,dating,stand).dating.envelopeLow,null);
for(const mm of [1,14.99,95.01,200]){
 const r=referenceValues(mm,dating,stand);
 assert.equal(r.dating.ok,false);assert.match(r.dating.reason,/15 to 95 mm.*does not extrapolate/);
 assert.equal(r.volumeFromAge.ok,false);
}
// 30 mm dates to 68.99 days, as open-perinatal-sim's bridge also checks.
assert.ok(Math.abs(referenceValues(30,dating,stand).dating.days-68.98671586552987)<1e-9);

// 3. Volumes: the Rousian equations within their ranges, refused outside.
assert.ok(Math.abs(embryoVolume.fromCrl(10)-10**(-3.56+2.72))<1e-15);
assert.ok(Math.abs(embryoVolume.fromDays(60)-10**(-16.10+9.03*Math.log10(60)))<1e-15);
assert.equal(referenceValues(70,dating,stand).volumeFromLength.ok,true);
assert.equal(referenceValues(70.01,dating,stand).volumeFromLength.ok,false);
assert.equal(referenceValues(1.99,dating,stand).volumeFromLength.ok,false);
assert.equal(referenceValues(2,dating,stand).volumeFromLength.ok,true);
// The age equation needs the dated age inside 40 to 90 days: about 66 mm is its top.
const top=referenceValues(66.5,dating,stand);
assert.ok(top.dating.days>90&&!top.volumeFromAge.ok&&/40 to 90 days/.test(top.volumeFromAge.reason));
assert.ok(referenceValues(30,dating,stand).volumeFromAge.ok);

// 4. Stage table: n is carried, "holds" means inside the one-embryo range only.
for(const table of tables){
 const r=referenceValues(8,dating,table);
 assert.equal(r.stages.ok,true);assert.equal(r.stages.rows.length,6);
 for(const row of r.stages.rows){
  assert.ok(Number.isInteger(row.n)&&row.n>=2&&row.n<=row.embryos);
  assert.equal(row.containsLength,row.prediction[0]<=8&&8<=row.prediction[1]);
 }
 const html=renderReference("8",computeReference("8",dating,table));
 assert.match(html,/Embryos measured \(n\)/);assert.match(html,/not a staging method/);
 assert.match(html,/fixed specimens/);assert.match(html,/UNKNOWN/);
}
assert.match(referenceValues(8,dating,null).stages.reason,/not been generated/);

// 5. Escaping: every inserted value passes through esc(), and refusals are words.
assert.equal(esc(`<a href="x">'&`),"&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
for(const typed of ["<img src=x onerror=alert(1)>","\"><script>alert(1)</script>","30<b>","12","30","100"]){
 const html=renderReference(typed,computeReference(typed,dating,stand));
 assert.ok(!/<img|<script|onerror|<a /i.test(html),typed);
 // Only the page's own tags appear.
 for(const tag of html.match(/<\/?([a-z0-9]+)/gi)||[])
  assert.ok(/^<\/?(h2|h3|section|table|thead|tbody|tr|th|td|b|p)$/i.test(tag),tag);
}
const outside=renderReference("100",computeReference("100",dating,stand));
assert.match(outside,/No date is given/);assert.match(outside,/No volume from length/);
assert.match(renderReference("30",computeReference("30",dating,stand)),/no interval is given/);
console.log("PASS reference page: dating equals crl_dating.js in 15-95 mm and is refused outside, volumes in range only, n shown, every value escaped");

// A range for one more embryo that reaches below 0 mm (CS14 has n = 3) is shown as
// "below 0" with a note, never as a negative length.
{
 const neg={...stand,stages:stand.stages.map((s,i)=>i===1?{...s,prediction:[-2.62,19.34]}:s)};
 const html=renderReference("30",computeReference("30",dating,neg));
 assert.ok(!/>-2\.62/.test(html) && !/-2\.62 to/.test(html),"no negative length printed");
 assert.ok(/below 0\* to 19\.34/.test(html),"shown as below 0*");
 assert.ok(/A lower end below 0 mm is not a possible length/.test(html),"with its note");
 if(earlyCrlBands){
  const real=renderReference("30",computeReference("30",dating,earlyCrlBands));
  assert.ok(!/<td>-\d/.test(real) && !/>-\d+\.\d+ to/.test(real),"the generated table prints no negative length");
 }
}
console.log("PASS reference page: a range below 0 mm is shown as below 0");

// Second review: units, extremes, and days that agree with weeks+days.
assert.match(parseLength("-5").reason,/more than 0 mm/);
assert.match(parseLength("1,000").reason,/without a comma: 1000 .* or 1\.000/);
assert.equal(parseLength("9".repeat(401)).ok,false,"a 401-digit number is refused, not passed on as Infinity");
assert.match(parseLength("1000.1").reason,/more than 1000 mm/);
assert.equal(parseLength("1000").ok,true);
assert.match(parseLength("0.0009").reason,/less than 0.001 mm/);
assert.equal(parseLength("0.001").ok,true);
for(const t of tables){
 const r=referenceValues(1.2,dating,t);
 assert.equal(r.stages.ok,false,"1.2 mm (12 mm typed in cm) gets a units refusal, not a stage");
 assert.match(r.stages.reason,/Check the units/);
 const big=referenceValues(150,dating,t);
 assert.equal(big.stages.ok,false,"150 mm (15 mm typed ten times too large) gets a units refusal");
}
if(earlyCrlBands){
 // The smallest stage mean is 6.44 mm, so the cut is 2.15 mm: 2.2 mm is answered (stage 14's wide range).
 assert.equal(referenceValues(2.2,dating,earlyCrlBands).stages.ok,true);
 assert.equal(referenceValues(2.1,dating,earlyCrlBands).stages.ok,false);
}
const near=renderReference("94.22",computeReference("94.22",dating,stand));
assert.ok(near.includes("<b>15+0</b>")&&near.includes("(105.00 days"),"94.22 mm (104.9965 days): shown as 105.00 days and 15+0, which agree");
const below=renderReference("94.21",computeReference("94.21",dating,stand));
assert.ok(below.includes("<b>14+6</b>")&&/\(104\.9\d days/.test(below),"94.21 mm: 14+6 and 104.9x days agree");
const thirty=renderReference("30",computeReference("30",dating,stand));
assert.ok(thirty.includes("68.99 days")&&thirty.includes("63.16 to 74.81 days"),"30 mm: ages to 0.01 day");
console.log("PASS reference page: units refusals, typed extremes, days to 0.01");
