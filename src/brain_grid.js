"use strict";
// The template grid of the CHN fetal brain atlas (its size along x, y and z) is not written in this
// repository: values of that atlas are not redistributed, because its licence is not cleared
// (docs/grounding_sources.md section 15). The size is read at run time from the NIfTI-1 header of
// the label map that was downloaded or opened (niftiGrid), and set with setBrainGrid; every brain
// module sizes itself from brainGrid(). Before a label map has been read the size is unknown, and
// brainGrid() throws.
let brainGridDims=null;
// Header of an uncompressed NIfTI-1 file (ArrayBuffer, typed array or Node Buffer): the grid size
// dim[1..3], the data offset vox_offset, the datatype and the byte order.
function niftiGrid(raw){
 const bytes=raw instanceof ArrayBuffer?new Uint8Array(raw):new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength);
 if(bytes.length<348)throw RangeError("Not a NIfTI-1 file");
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const little=view.getInt32(0,true)===348;
 if(!little&&view.getInt32(0,false)!==348)throw RangeError("Not a NIfTI-1 header");
 const rank=view.getInt16(40,little),dims=[1,2,3].map(k=>view.getInt16(40+2*k,little));
 if(rank<3||rank>7||!dims.every(n=>Number.isInteger(n)&&n>1)||
    Array.from({length:rank-3},(_,k)=>view.getInt16(48+2*k,little)).some(n=>n!==1))
   throw RangeError("Not a single three-dimensional volume");
 return {dims,offset:view.getFloat32(108,little),datatype:view.getInt16(70,little),bitpix:view.getInt16(72,little),little};
}
// Set the grid size [x, y, z] that the brain modules use; returns brainGrid().
function setBrainGrid(dims){
 if(!Array.isArray(dims)||dims.length!==3||!dims.every(n=>Number.isInteger(n)&&n>1))throw RangeError("Invalid grid size");
 brainGridDims=Object.freeze(dims.slice());
 return brainGrid();
}
function brainGridKnown(){return brainGridDims!==null}
// {dims, width, height, depth, plane: width*height, size: width*height*depth}
function brainGrid(){
 if(!brainGridDims)throw Error("Brain atlas grid size unknown: it is read from the header of a label map, so load one first");
 const [width,height,depth]=brainGridDims;
 return {dims:brainGridDims,width,height,depth,plane:width*height,size:width*height*depth};
}
if(typeof module!=="undefined"){
 module.exports={niftiGrid,setBrainGrid,brainGrid,brainGridKnown};
 // Node: the brain modules call these as globals, as the pages do.
 Object.assign(globalThis,module.exports);
}
