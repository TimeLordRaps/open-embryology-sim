"""Reconstruct admissible exchanges and check held-out overlap and connectivity."""
from brain_time_test import root,template,np,subprocess,GRID_JS
from brain_joint_time_test import invariants

script=GRID_JS+"""
const fs=require('fs'),vm=require('vm');
for(const file of ['brain_centres','brain_weeks','brain_trend','brain_scale','brain_constrain'])
 vm.runInThisContext((Object.hasOwn(require('./src/derived_registry'),file+'.js')?require('./src/derived').derivedSource(file+'.js'):fs.readFileSync('src/'+file+'.js','utf8')));
const w=+process.argv[1],h=+process.argv[2],input=new Uint8Array(fs.readFileSync(0));
const read=i=>{
 if(i>w||i<w-3)throw Error('Outside historical window');
 return (brainCentres[i]??brainWeeks[i]).centres;
};
const result=forecastVentricularExchange(input,read,w,h);
process.stdout.write(Buffer.from(new Uint32Array([result.changed,result.requested,...result.counts]).buffer));
for(const grid of [forecastTissue(input,read,w,h).data,forecastTissue(input,read,w,h,null,true).data,result.data])
 process.stdout.write(grid);
"""

def overlap(x,y):
    table=np.bincount((x*10+y).ravel(),minlength=100).reshape(10,10)
    return (2*table.diagonal()/(table.sum(0)+table.sum(1)))[[1,2,3,5,6,7,8,9]]

def run():
    maps={w:template(w) for w in range(26,39)}
    for h in (1,2,4):
        scores=[]
        totals=np.zeros(2,dtype=int)
        for w in range(26,39-h):
            raw=subprocess.check_output(['node','-e',script,str(w),str(h)],input=maps[w].tobytes(),cwd=root)
            changed,requested,*counts=np.frombuffer(raw,'<u4',count=12)
            a,b,c=np.frombuffer(raw,np.uint8,offset=48).reshape(3,*maps[w].shape)
            allowed=(a!=b)&((a==5)|(b==5))&(a!=0)&(b!=0)&(a!=4)&(b!=4)
            assert allowed.sum()==requested and (a!=c).sum()==changed
            assert np.all((a==c)|(allowed&(b==c)))
            assert np.array_equal(np.bincount(c.ravel()),counts)
            assert invariants(a)==invariants(c),(w,h)
            totals+=[changed,requested]
            scores.append([overlap(grid,maps[w+h]) for grid in (a,b,c)])
        v=np.array(scores)
        print(h,totals,'overall',v.mean(axis=(0,2)),'ventricles',v[:,:,3].mean(axis=0),
              'wins',sum(v[:,2,3]>v[:,0,3]),'of',len(v),'per tissue change',(v[:,2]-v[:,0]).mean(axis=0),flush=True)

if __name__=='__main__':
    run()
