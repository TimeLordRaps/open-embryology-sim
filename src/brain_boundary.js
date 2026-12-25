"use strict";
// Boundary samples are centres of occupied cells with at least one exposed
// face. The outside of the finite grid is empty. Tolerance is one grid step.
function brainBoundary(a,b,code,width=brainGrid().width,height=brainGrid().height){
 const stride=width*height,n=a.length;
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||b.length!==n||
    ![width,height,n/stride].every(v=>Number.isSafeInteger(v)&&v>0)||
    !Number.isInteger(code)||code<0||code>9)throw RangeError("Invalid boundary grid");
 // Padding prevents row wrap and allows the same six offsets on every face.
 const w=width+2,s=w*(height+2),marks=new Uint8Array(s*(n/stride+2));
 function mark(grid,bit){
   for(let i=0;i<n;i++){
     const v=grid[i];
     if(code?v!==code:!v)continue;
     const x=i%width,y=Math.floor(i/width)%height,z=Math.floor(i/stride);
     if(x&&x<width-1&&y&&y<height-1&&i>=stride&&i<n-stride){
       const all=code?grid[i-1]===v&&grid[i+1]===v&&grid[i-width]===v&&grid[i+width]===v&&
         grid[i-stride]===v&&grid[i+stride]===v:
         grid[i-1]&&grid[i+1]&&grid[i-width]&&grid[i+width]&&grid[i-stride]&&grid[i+stride];
       if(all)continue;
     }
     marks[x+1+(y+1)*w+(z+1)*s]|=bit;
   }
 }
 mark(a,1);mark(b,2);
 let first=0,second=0,hits=0;
 for(let j=0;j<marks.length;j++){
   const m=marks[j];
   if(!m)continue;
   const near=m|marks[j-1]|marks[j+1]|marks[j-w]|marks[j+w]|marks[j-s]|marks[j+s];
   if(m&1){first++;if(near&2)hits++}
   if(m&2){second++;if(near&1)hits++}
 }
 return {first,second,hits,score:first&&second?hits/(first+second):null};
}
if(typeof module!=="undefined")module.exports={brainBoundary};
