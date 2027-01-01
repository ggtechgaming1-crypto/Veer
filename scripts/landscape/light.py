"""Run from repo root after restore-assets.py. Requires g++, scipy, Pillow."""
import json, subprocess, tempfile
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
from PIL import Image
from pathlib import Path

data=Path('www/assets/village.glb').read_bytes()
size=int.from_bytes(data[12:16],'little')
glb=json.loads(data[20:20+size])
fit=json.loads(Path('www/assets/village-fit.json').read_text())
def read(i,width):
    a=glb['accessors'][i]
    v=glb['bufferViews'][a['bufferView']]
    return np.frombuffer(data,{5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],
        a['count']*width,size+28+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,width)
p=read(0,3)*fit['scale']+fit['offset']
tri=np.column_stack([p,read(3,2)])[read(4,1).ravel()].astype('<f4')
with tempfile.TemporaryDirectory() as tmp:
    exe=tmp+'/bake'
    subprocess.run(['g++','-O3','-std=c++17',str(Path(__file__).with_suffix('.cpp')),'-o',exe],check=True)
    raw=subprocess.check_output([exe],input=tri.tobytes())
a=np.frombuffer(raw,'<f4').reshape(1536,1536)
# Pad islands before filtering to avoid seams at the mip boundaries.
a=a[tuple(distance_transform_edt(a==0,return_distances=False,return_indices=True))]
a=gaussian_filter(a,.85)
Image.fromarray(np.uint8(np.clip(255*a,0,255))).save('www/assets/landscape/light.png')
