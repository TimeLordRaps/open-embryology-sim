"""Independent time integration on browser-equivalent, in-memory component graphs."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_boundary import ROOT,fetch,load,json,np,subprocess
from atlas_6524 import read
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import expm_multiply

js=r"""
const {indexSections}=require('./src/middle_index'),{bandPieces}=require('./src/stage_components');
const {pieceGraph}=require('./src/stage_piece_graph'),{slices}=require('./src/slice_decode');
const {dims,entries}=JSON.parse(process.argv[1]),raw=require('fs').readFileSync(0);
const marker=Buffer.from('\n# Data section follows\n@1\n'),i=raw.indexOf(marker);
if(i<0)throw Error("Missing payload");
const n=Number(raw.subarray(0,i).toString('latin1').match(/byte Labels \} @1\(HxByteRLE,(\d+)\)/)[1]);
const start=i+marker.length;
const {result}=indexSections(raw.subarray(start,start+n),dims,entries,slices);
const {nodes,links}=pieceGraph(result,dims,bandPieces);
console.log(JSON.stringify({nodes,links}));
"""
solve=r"""
const {pieceSolve,pieceNetwork}=require('./src/stage_piece_graph');
const {faceArea}=require('./src/stage_faces');
const {graph,grid}=JSON.parse(require('fs').readFileSync(0));
const keys=Object.values(grid.entries).map(e=>e.name);
graph.pieces=Object.fromEntries(Object.keys(grid.entries).map(k=>[k,{sampleIds:[]}]));
const net=pieceNetwork(graph,grid,[1,1,1],{keys,clouds:keys.map(()=>[])},'Stomach',faceArea);
const results=[64,128,256,512].map(n=>pieceSolve(net,.1,.1,.1,n).concentration);
const {pieceEvolution}=require('./src/stage_evolution');
const current=pieceEvolution(net,.1,.1,.1);
if(current.mode!=='series')throw Error('Expected uniformization');
results.push(current.concentration);
console.log(JSON.stringify(results));
"""
catalog={**load('guided_catalog.js')['catalog'],**load('guided_middle.js')['catalog']}
for g in sorted(catalog.values(),key=lambda g:g['specimen']):
    case=g['specimen']
    raw=read('am') if case=='CS18-6524' else fetch(case,'am')
    graph=json.loads(subprocess.check_output(['node','-e',js,json.dumps(g)],input=raw,cwd=ROOT))
    nodes=graph['nodes']
    dims=np.array(g['dims'])
    volumes=np.array([n['count'] for n in nodes])/dims.prod()
    initial=np.array([float(g['entries'][str(n['code'])]['name']=='Stomach') for n in nodes])
    i,j,f=zip(*graph['links'])
    rates=np.array(f)@dims/dims.prod()*.1
    a=coo_matrix((rates,(i,j)),shape=(len(nodes),len(nodes))).tocsr()
    a=a+a.T
    q=diags(1/volumes)@(a-diags(np.asarray(a.sum(1)).ravel()))
    ref=expm_multiply(.1*q,initial)
    assert abs(volumes@ref/(volumes@initial)-1)<1e-10
    print(case,len(nodes),'peak duration',max(-q.diagonal())*.1,flush=True)
    results=json.loads(subprocess.check_output(['node','-e',solve],input=json.dumps(dict(graph=graph,grid=g)).encode(),cwd=ROOT))
    err=np.max(np.abs(np.array(results)-ref),axis=1)
    print(case,'maximum errors',err.tolist(),flush=True)
    assert np.all(err[1:4]<err[:3]) and err[-1]<1e-10
