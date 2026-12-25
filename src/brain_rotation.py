"""Estimate one proper rotation per atlas pair, then score each centred, volume-matched boundary."""
import math
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from brain_shape import describe,template,manifest,root,json,np,cKDTree,fixed,cube_root,moved

def eigen(matrix):
    """Eigenvalues and eigenvectors (columns) of a symmetric 4 x 4 matrix: cyclic Jacobi rotations in
    plain Python floats, so that every computer gets the same digits (a LAPACK solver does not)."""
    a=[[float(x) for x in row] for row in matrix]
    v=[[float(i==j) for j in range(4)] for i in range(4)]
    for sweep in range(64):
        off=math.fsum(a[i][j]*a[i][j] for i in range(4) for j in range(4) if i!=j)
        scale=math.fsum(a[i][i]*a[i][i] for i in range(4))
        if off<=1e-60*scale:
            break
        for p in range(3):
            for q in range(p+1,4):
                if a[p][q]==0.0:
                    continue
                theta=(a[q][q]-a[p][p])/(2*a[p][q])
                t=(1.0 if theta>=0 else -1.0)/(abs(theta)+math.sqrt(theta*theta+1))
                c=1/math.sqrt(t*t+1)
                s=t*c
                for k in range(4):
                    a[k][p],a[k][q]=c*a[k][p]-s*a[k][q],s*a[k][p]+c*a[k][q]
                for k in range(4):
                    a[p][k],a[q][k]=c*a[p][k]-s*a[q][k],s*a[p][k]+c*a[q][k]
                for k in range(4):
                    v[k][p],v[k][q]=c*v[k][p]-s*v[k][q],s*v[k][p]+c*v[k][q]
    return [a[i][i] for i in range(4)],v

def fit(a,b):
    """The proper rotation R that best maps the centred rows of a onto those of b ((a-mean)@R ~ b-mean):
    the same optimum as the singular value decomposition of the cross-covariance (Kabsch, with the
    reflection removed), found as the largest eigenvector of Horn's 4 x 4 quaternion matrix."""
    if a.shape!=b.shape or a.ndim!=2 or a.shape[1]!=3 or not np.isfinite([a,b]).all():
        raise ValueError("Invalid landmark sets")
    cross=(a-a.mean(0)).T@(b-b.mean(0))
    if np.linalg.matrix_rank(cross)<3:
        raise ValueError("Degenerate landmark configuration")
    a=[[float(x) for x in row] for row in a]
    b=[[float(x) for x in row] for row in b]
    ma=[math.fsum(r[j] for r in a)/len(a) for j in range(3)]
    mb=[math.fsum(r[j] for r in b)/len(b) for j in range(3)]
    s=[[math.fsum((p[j]-ma[j])*(q[k]-mb[k]) for p,q in zip(a,b)) for k in range(3)] for j in range(3)]
    (xx,xy,xz),(yx,yy,yz),(zx,zy,zz)=s
    values,vectors=eigen([[xx+yy+zz,yz-zy,zx-xz,xy-yx],
                          [yz-zy,xx-yy-zz,xy+yx,zx+xz],
                          [zx-xz,xy+yx,yy-xx-zz,yz+zy],
                          [xy-yx,zx+xz,yz+zy,zz-xx-yy]])
    largest=max(range(4),key=lambda i:values[i])
    if sum(values[i]==values[largest] for i in range(4))>1:
        raise ValueError("Ambiguous rotation")
    w,x,y,z=(vectors[k][largest] for k in range(4))
    norm=math.sqrt(math.fsum([w*w,x*x,y*y,z*z]))
    w,x,y,z=w/norm,x/norm,y/norm,z/norm
    # The rotation of column vectors a -> b is Q; rows are mapped by R = Q transposed.
    q=[[w*w+x*x-y*y-z*z,2*(x*y-w*z),2*(x*z+w*y)],
       [2*(y*x+w*z),w*w-x*x+y*y-z*z,2*(y*z-w*x)],
       [2*(z*x-w*y),2*(z*y+w*x),w*w-x*x-y*y+z*z]]
    return [[q[j][i] for j in range(3)] for i in range(3)]

def angle(r):
    """Rotation angle in degrees from atan2 of the sine and cosine parts (well conditioned near 0)."""
    cosine=(math.fsum([r[0][0],r[1][1],r[2][2]])-1)/2
    parts=[r[2][1]-r[1][2],r[0][2]-r[2][0],r[1][0]-r[0][1]]
    sine=math.sqrt(math.fsum([d*d for d in parts]))/2
    return math.degrees(math.atan2(sine,cosine))

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    extra=derived_json('brain_centres.js')
    weeks=range(26,39)
    refs={w:extra.get(str(w),manifest[str(w)]) for w in weeks}
    assert all(refs[w]['pin']==manifest[str(w)]['pin'] for w in weeks)
    # Convert landmark coordinates from x,y,z to the array's z,y,x order.
    centres={w:np.array([refs[w]['centres'][str(c)] for c in [*range(1,83),86,87]])[:,::-1] for w in weeks}
    maps={w:template(w) for w in weeks}
    records={h:{} for h in [1,2,4]}
    for h,windows in records.items():
        for w in range(26,39-h):
            rot=fit(centres[w],centres[w+h])
            # The angle is the fitted rotation's; the rounded rotation is the one written and the one
            # every distance below (and in brain_sectors.py and brain_ventricles.py) uses.
            windows[w]=dict(angle=fixed(angle(rot)),rotation=[[fixed(v) for v in row] for row in rot],distances={})
    for c in [1,2,3,5,6,7,8,9]:
        shapes={w:describe(maps[w],c) for w in weeks}
        for h,windows in records.items():
            for w,row in windows.items():
                a,n,x=shapes[w]
                b,m,y=shapes[w+h]
                points=moved(x-a,row['rotation'],cube_root(m,n),b)
                d=cKDTree(points).query(y)[0].mean()+cKDTree(y).query(points)[0].mean()
                row['distances'][c]=fixed(manifest[str(w)]['step']*d/2)
        print(c,flush=True)
    return dict(pins=[refs[w]['pin'] for w in weeks],companions=[refs[w]['companion'] for w in weeks],records=records)

if __name__=='__main__':
    data=build()
    (root/'src/brain_rotation_data.js').write_text('const rotationAtlas='+json.dumps(data,separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
