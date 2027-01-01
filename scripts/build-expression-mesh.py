"""Bake the local eyelid and lip cuts for the V43 mesh. Requires numpy and Pillow.
Run after restore-assets.py. Source GLB, animation tracks and atlas stay intact.
"""
import hashlib
import json
import struct
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[1]
assets = root / 'www/assets'
data = (assets / 'veer.glb').read_bytes()
manifest = json.loads((root / 'asset-parts/manifest.json').read_text())
assert hashlib.sha256(data).hexdigest() == manifest['www/assets/veer.glb']['sha256']
size = struct.unpack_from('<I', data, 12)[0]
doc = json.loads(data[20:20+size])

def array(index):
    a = doc['accessors'][index]
    v = doc['bufferViews'][a['bufferView']]
    offset = size+28+v.get('byteOffset', 0)+a.get('byteOffset', 0)
    count = a['count']
    width = dict(VEC3=3, VEC2=2, VEC4=4, SCALAR=1)[a['type']]
    dtype = {5126:'<f4', 5123:'<u2', 5121:'u1'}[a['componentType']]
    return np.frombuffer(data, dtype, count*width, offset).reshape(count, width)

# Work in bind-space millimetres. Interpolate normals, UVs and joint
# influences on each source triangle independently to retain UV seams.
pos, normals, uv, joints, weights, indices = map(array, range(6))
xyz = pos.astype(float)*1000
triangles = indices.reshape(-1, 3)
skin = np.zeros((len(pos), 34))
np.add.at(skin, (np.arange(len(pos))[:, None], joints), weights)
source = np.column_stack((xyz,normals,uv,skin))
extra, lookup, kept, faces = [], {}, [], []

def split(poly, distance):
    low, high = [], []
    a = poly[-1]
    da = distance(a)
    for b in poly:
        db = distance(b)
        if da*db < 0:
            p = a + (b-a)*(da/(da-db))
            low.append(p)
            high.append(p)
        if db <= 0:
            low.append(b)
        if db >= 0:
            high.append(b)
        a, da = b, db
    return low, high

def vertex(v, region):
    # Duplicate only the control boundaries that must physically separate.
    key = (region, *v[:8].round(6))
    if key not in lookup:
        ids = np.argsort(-v[8:])[:4]
        w = v[8+ids]
        lookup[key] = len(pos)+len(extra)
        extra.append([*v[:8], *ids, *(w/w.sum()), region])
    return lookup[key]

def emit(poly, region=0):
    if len(poly)<3:
        return
    ids = [vertex(p,region) for p in poly]
    for j in range(1,len(ids)-1):
        tri = [ids[0],ids[j],ids[j+1]]
        if len(set(tri))==3:
            faces.append(tri)

def lip(x):
    return 1667.3 + 2.5*(1-(x/31)**2) - .65*np.exp(-(x/5)**2)

def lid(x, top):
    cx = -38 if x<0 else 37
    u = (x-cx)/20
    arc = max(0,1-u*u)**.72
    return (1741.5 if x<0 else 1742.25) + (.6 if x>0 else -.6)*u + (7.7 if top else -7.4)*arc

def strips(poly, xs, eye):
    # Piecewise linear curves let adjacent triangles share exact endpoints.
    for left,right in zip(xs,xs[1:]):
        if not poly:
            return
        piece,poly = split(poly,lambda p:p[0]-right)
        if len(piece)<3:
            continue
        def cut(part, fn):
            a,b = fn(left),fn(right)
            return split(part, lambda p:p[1]-a-(b-a)*(p[0]-left)/(right-left))
        if eye:
            below,above = cut(piece,lambda x:lid(x,True))
            lower,globe = cut(below,lambda x:lid(x,False)) if below else ([],[])
            # Extra loops for rolling lids and horizontal/vertical eye travel.
            for part,region,levels in [(above,1,[2.5,6,10]),(lower,-1,[-10,-6,-2.5]),(globe,2,[-3,0,3])]:
                for level in levels:
                    if not part:
                        break
                    lo,part = cut(part,lambda x:(1742 if region==2 else lid(x,region==1))+level)
                    emit(lo,region)
                emit(part,region)
        else:
            for offset in [-22,-12,-6,-2,0,2,5,10,15]:
                if not piece:
                    break
                lo,piece = cut(piece,lambda x:lip(x)+offset)
                emit(lo,-3 if offset<=0 else 3)
            emit(piece,3)
    emit(poly)

for i,tri in enumerate(triangles):
    p = xyz[tri]
    x,y,z = p.min(0)
    X,Y,Z = p.max(0)
    if Y<1620 or y>1770 or X<-64 or x>64 or Z<79 or z<38:
        kept.append(i)
        continue
    rest = list(source[tri])
    # Restrict the edits to the front of the head.
    for limit,axis,sign in [(74,2,1),(1620,1,1),(1770,1,-1)]:
        if not rest:
            break
        outer,rest = split(rest,lambda v:sign*(v[axis]-limit))
        emit(outer)
    if not rest:
        continue
    mouth,eyes = split(rest,lambda v:v[1]-1700)
    if mouth:
        outside,mouth = split(mouth,lambda v:v[0]+31)
        emit(outside)
        strips(mouth,np.linspace(-31,31,21),False)
    for center in [-38,37]:
        if not eyes:
            break
        outer,eyes = split(eyes,lambda v:v[0]-center+20)
        emit(outer)
        if eyes:
            part,eyes = split(eyes,lambda v:v[0]-center-20)
            strips(part,np.linspace(center-20,center+20,17),True)
    emit(eyes)

# Conform the subdivided patch to the surrounding skin. Each new vertex
# lying inside an old edge must be shared by BOTH faces across that edge.
points = np.asarray(extra)[:, :3]
def read(i):
    if i < len(pos):
        return source[i]
    v = np.asarray(extra[i-len(pos)])
    s = np.zeros(34)
    s[v[8:12].astype(int)] = v[12:16]
    return np.r_[v[:8], s]

def conform(tri, region):
    corners = [read(i) for i in tri]
    border = []
    for a,b in zip(corners,corners[1:]+corners[:1]):
        border.append(a)
        d = b[:3]-a[:3]
        length = d@d
        if length < 1.e-12:
            continue
        rel = points-a[:3]
        t = (rel@d)/length
        residual = rel-t[:,None]*d
        inside = (t>1.e-6)&(t<1-1.e-6)&(np.sum(residual**2,axis=1)<1.e-11)
        for f in np.unique(t[inside].round(8)):
            border.append(a+(b-a)*f)
    if len(border)==3:
        return False
    center = vertex(np.mean(corners,axis=0),region)
    loop = [vertex(v,region) for v in border]
    for j,k in zip(loop,loop[1:]+loop[:1]):
        if j!=k:
            faces.append([center,j,k])
    return True

old, faces = faces, []
for tri in old:
    if not conform(tri,extra[tri[0]-len(pos)][-1]):
        faces.append(tri)
original,kept = kept,[]
for i in original:
    tri = triangles[i]
    p = xyz[tri]
    if p[:,1].max()<1590 or p[:,2].max()<36 or not conform(tri,0):
        kept.append(i)

out = assets/'veer-expression.bin'
with out.open('wb') as f:
    f.write(struct.pack('<4I',len(pos),len(extra),len(kept),len(faces)))
    f.write(np.asarray(extra,'<f4').tobytes())
    f.write(np.asarray(kept,'<u2').tobytes())
    f.write(np.asarray(faces,'<u2').tobytes())
print(len(extra),'new vertices,',len(faces)+len(kept)-len(triangles),'added triangles,',out.stat().st_size,'bytes')

# Sample the source atlas only at existing hair vertices. Merge seam copies
# by bind position so an island boundary cannot split when a curl swings.
from PIL import Image
import io
view = doc['bufferViews'][doc['images'][1]['bufferView']]
start = size+28+view['byteOffset']
atlas = np.asarray(Image.open(io.BytesIO(data[start:start+view['byteLength']])))
coords = (uv*np.array(atlas.shape[:2][::-1])).astype(int)
dark = atlas[coords[:,1]%len(atlas),coords[:,0]%atlas.shape[1],:3].max(1)<65
hair = set()
for i,(x,y,z) in enumerate(xyz):
    if dark[i] and (y>1802 or (y>1600 and z<-55) or (y>1660 and abs(x)>84 and z<42) or (y>1772 and x<-54)):
        hair.add(tuple(xyz[i].round(2)))
mask = np.array([tuple(p.round(2)) in hair for p in xyz],dtype='u1')
with out.open('ab') as f:
    f.write(mask.tobytes())
print(mask.sum(),'hair vertices')
