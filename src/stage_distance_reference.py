"""Independent time integration on browser-equivalent, in-memory component graphs."""
from atlas_boundary import ROOT,fetch,load,json,np,subprocess
from atlas_6524 import read
import sys
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import expm_multiply

js=r"""
const {indexSections}=require('./middle_index'),{bandPieces}=require('./stage_components');
const {pieceGraph}=require('./stage_piece_graph'),{slices}=require('./slice_decode');
const {dims,entries}=JSON.parse(process.argv[1]),raw=require('fs').readFileSync(0);
const marker=Buffer.from('\n# Data section follows\n@1\n'),i=raw.indexOf(marker);
if(i<0)throw Error("Missing payload");
const n=Number(raw.subarray(0,i).toString('latin1').match(/byte Labels \} @1\(HxByteRLE,(\d+)\)/)[1]);
const start=i+marker.length;
const {result}=indexSections(raw.subarray(start,start+n),dims,entries,slices);
const ctx=require("node:vm").createContext({pieceGraph,bandPieces});
require("node:vm").runInContext(require("fs").readFileSync("stage_blocks.js","utf8"),ctx);
const side=Number(process.argv[2].split("-")[1]||3);
const {nodes,links}=process.argv[2].startsWith("blocks")?ctx.blockGraph(result,dims,side):
 pieceGraph(result,dims,bandPieces,Number(process.argv[2]));
let parents;
if(side>3)parents=ctx.nestedParents(ctx.blockGraph(result,dims,side/2),{nodes,links,side});
console.log(JSON.stringify({nodes,links,parents}));
"""

g=next(iter(load('guided_middle.js')['catalog'].values()))
assert g['specimen']=='CS18-6524'
if '--specimen' in sys.argv:
    case=sys.argv[sys.argv.index('--specimen')+1]
    if '--nested' not in sys.argv:
        raise ValueError('Specimen selection requires --nested')
    g=next(item for item in load('guided_catalog.js')['catalog'].values() if item['specimen']==case)
    raw=fetch(case,'am')
else:
    raw=read('am')
nested='--nested' in sys.argv
for n in (('blocks','blocks-6','blocks-12') if nested else ('blocks',) if '--blocks' in sys.argv else (3,6,12,'blocks') if '--all' in sys.argv else (3,6,12)):
    graph=json.loads(subprocess.check_output(['node','-e',js,json.dumps(g),str(n)],input=raw,cwd=ROOT))
    nodes=graph['nodes']
    dims=np.array(g['dims'])
    volumes=np.array([p['count'] for p in nodes])/dims.prod()
    initial=np.array([float(g['entries'][str(p['code'])]['name']=='Stomach') for p in nodes])
    i,j,f=zip(*graph['links'])
    rates=np.array(f)@dims/dims.prod()*.1
    for k,(u,v) in enumerate(zip(i,j)):
        x,y=nodes[u],nodes[v]
        if x['code']==y['code']:
            if str(n).startswith('blocks'):
                axis,=np.flatnonzero(f[k])
                rates[k]*=dims[axis]/abs(x['sum'][axis]/x['count']-y['sum'][axis]/y['count'])
                continue
            rates[k]*=dims[2]/abs(x['sumDepth']/x['count']-y['sumDepth']/y['count'])
    a=coo_matrix((rates,(i,j)),shape=(len(nodes),len(nodes))).tocsr()
    a=a+a.T
    q=diags(1/volumes)@(a-diags(np.asarray(a.sum(1)).ravel()))
    ref=expm_multiply(.1*q,initial)
    assert abs(volumes@ref/(volumes@initial)-1)<1e-9
    transfer=(volumes*(1-initial))@ref/(volumes@initial)
    calc=r'''
const {pieceEvolution}=require('./stage_evolution'),{axialNetwork}=require('./stage_distance');
const {pieceNetwork}=require('./stage_piece_graph'),{faceArea}=require('./stage_faces');
const {graph,grid,previous,coarse}=JSON.parse(require('fs').readFileSync(0));
const keys=Object.values(grid.entries).map(e=>e.name);
graph.pieces=Object.fromEntries(Object.keys(grid.entries).map(k=>[k,{sampleIds:[]}]));
const net=pieceNetwork(graph,grid,[1,1,1],{keys,clouds:keys.map(()=>[])},'Stomach',faceArea);
const s=pieceEvolution(axialNetwork(net,graph.nodes,grid.dims,[1,1,1]),.1,.1,.1);
if(graph.parents){
 const ctx=require("node:vm").createContext({});
 require("node:vm").runInContext(require("fs").readFileSync("stage_blocks.js","utf8"),ctx);
 const {contactNetwork}=require('./stage_adaptive');
 const start=performance.now();
 const mixed=contactNetwork(graph,coarse,net.codes[net.source[0]],grid.dims,[1,1,1],faceArea);
 const build=performance.now()-start;
 const full=axialNetwork(net,graph.nodes,grid.dims,[1,1,1]);
 const times=[[],[]];
 let trial;
 for(let k=0;k<6;k++)for(const id of (k%2?[1,0]:[0,1])){
   const t=performance.now(),out=pieceEvolution(id?mixed:full,.1,.1,.1);
   if(k)times[id].push(performance.now()-t);
   if(id)trial=out;
 }
 const gap=ctx.spatialDifference(net.volumes,mixed.projection,s.concentration,trial.concentration);
 s.adaptive={build,times,gap,refined:mixed.refined,residual:trial.residual,
    sizes:[full,mixed].map(n=>[n.codes.length,n.edges.length]),degrees:[s.degree,trial.degree],
    mapping:mixed.projection,values:trial.concentration,network:mixed};
 s.labels=ctx.spatialLabels(net,graph.parents,s.concentration,previous);
 s.diff=ctx.spatialDifference(net.volumes,graph.parents,s.concentration,previous);
}
console.log(JSON.stringify(s));
'''
    state=json.loads(subprocess.check_output(['node','-e',calc],input=json.dumps(dict(graph=graph,grid=g,coarse=prior_graph if 'parents' in graph else None,previous=previous if 'parents' in graph else None)).encode(),cwd=ROOT))
    print('Peak duration',.1*max(-q.diagonal()),'degree',state.get('degree'),flush=True)
    if nested or '--all' in sys.argv:
        if g['specimen']=='CS18-6524':
            assert state['mode']=='chebyshev'
        assert max(abs(ref-state['concentration']))<1e-9
    print(n,state['mode'],transfer,abs(transfer-(1-initial)@state['mass']),max(abs(ref-state['concentration'])),flush=True)
    if nested:
        if 'parents' in graph:
            parent=np.array(graph['parents'])
            weight=np.bincount(parent,weights=volumes)
            np.testing.assert_allclose(weight,prior_volume,rtol=1e-12,atol=0)
            mean=np.bincount(parent,weights=volumes*ref)/weight
            shift=np.average((mean-prior)**2,weights=weight)
            spread=np.average((ref-mean[parent])**2,weights=volumes)
            total=np.average((ref-prior[parent])**2,weights=volumes)
            np.testing.assert_allclose(shift+spread,total,rtol=1e-11,atol=0)
            print('shift spread weighted shift share',np.sqrt(shift),np.sqrt(spread),np.sqrt(total),shift/total,flush=True)
            for key,value in [('shift',shift),('spread',spread),('weighted',total)]:
                np.testing.assert_allclose(state['diff'][key],np.sqrt(value),rtol=0,atol=1e-11)
            trial=state['adaptive']
            from stage_adaptive_reference import verify_mixed
            network=trial.pop('network')
            print('Mixed reference',g['specimen'],n,verify_mixed(graph,dims,nodes[np.argmax(initial)]['code'],
                  {**trial,**network}),flush=True)
            mapped=np.array(trial.pop('values'))[trial.pop('mapping')]
            gap=np.sqrt(np.average((mapped-ref)**2,weights=volumes))
            np.testing.assert_allclose(gap,trial['gap']['weighted'],atol=1e-11,rtol=0)
            assert abs(volumes@mapped/(volumes@initial)-1)<1e-9
            print('Adaptive',n,trial,'median milliseconds',np.median(trial['times'],axis=1),flush=True)
            contributions=volumes*(ref-prior[parent])**2
            by_label=np.bincount([p['code'] for p in nodes],weights=contributions)
            codes=np.array([p['code'] for p in nodes])
            contact=(a@initial>0)&(initial==0)
            # Every surviving fine source contact must have a coarse counterpart.
            inherited=prior_contact[parent]
            assert not np.any(contact&~inherited)
            for row in state['labels']:
                mask=codes==row['code']
                part=contributions[mask].sum()
                expected=[volumes[mask].sum()/volumes.sum(),part/contributions.sum(),
                          np.sqrt(part/volumes[mask].sum()),volumes[mask&contact].sum()/volumes[mask].sum()]
                actual=[row[k] for k in ('volume','share','magnitude','contactVolume')]
                np.testing.assert_allclose(actual,expected,rtol=0,atol=1e-10)
                if part>1e-16:
                    np.testing.assert_allclose(row['contactShare'],contributions[mask&contact].sum()/part,atol=1e-9,rtol=0)
                if row['share']>.005:
                    # Children that no longer share their parent's source contact
                    # were pooled with touching siblings in the coarser solve.
                    separated=mask&inherited&~contact
                    print('Separated',row['code'],volumes[separated].sum()/volumes[mask].sum(),
                          contributions[separated].sum()/part,flush=True)
            for code in np.argsort(-by_label)[:3]:
                print('Contribution',g['entries'][str(code)]['name'],by_label[code]/contributions.sum(),flush=True)
        prior_graph=dict(nodes=nodes,links=graph['links'])
        prior_contact=(a@initial>0)&(initial==0)
        previous=state['concentration']
        prior,prior_volume=ref,volumes
