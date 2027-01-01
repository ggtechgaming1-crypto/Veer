"""Offline V43 landscape textures. Run from repo root with numpy, scipy, Pillow."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image


out = Path('www/assets/landscape')
out.mkdir(exist_ok=True)
rng = np.random.default_rng(5913)

def noise(h,w,k,stretch=1):
    y,x=np.mgrid[:h,:w].astype('f')
    grid=rng.standard_normal((max(2,round(h/k*stretch)),round(w/k)),dtype='f')
    return map_coordinates(grid,[y*(grid.shape[0]/h),x*(grid.shape[1]/w)],order=3,mode='grid-wrap')

def mix(a,b,t):
    t=np.clip(t,0,1)[...,None]
    return np.array(a,dtype='f')*(1-t)+np.array(b,dtype='f')*t

def image(x):
    return Image.fromarray(np.clip(x,0,255).astype('uint8'))

def horizon():
    # Cylindrical projection. One texel in either direction spans the same
    # distance at the horizon. Each ridge is the visible envelope of a
    # radial height field, shaded from the same side as the temple.
    w,h=4096,1024
    y,x=np.mgrid[:h,:w].astype('f')
    alt=(838-y)*2*np.pi/w
    theta=x*2*np.pi/w
    glow=np.maximum(0,np.cos(theta-4.2))
    sky=mix([248,220,181],[94,149,189],1-np.exp(-np.maximum(0,alt)*2.15))
    sky+=glow[...,None]**9*np.array([31,18,6])
    clouds=sum(noise(h,w,k,2.7)*a for k,a in [(256,.6),(96,.35),(48,.19),(20,.105),(9,.06),(3,.035)])
    sky=mix(sky,[255,246,224],(clouds-.17)*.54*np.exp(-((alt-.65)/.42)**2))
    del x,y,theta,clouds,glow,alt
    n=448
    x=np.arange(w)
    az=2*np.pi*x/w
    t=np.linspace(0,1,n,dtype='f')[:,None]
    for layer,(base,amp,haze) in enumerate([(.44,.31,.76),(.30,.31,.54),(.13,.23,.32)]):
        broad=noise(n,w,256)
        ridge=np.zeros_like(broad)
        for k in [128,64,32,16,8,4,2]:
            crags=.78-np.abs(noise(n,w,k,.75))
            ridge+=crags*(k/128)**.89
        mask=np.exp(-((t-.64)/.34)**2)
        elevation=mask*(base+amp*(.44*broad+.19*ridge+.16*noise(n,w,96))) - .13*(1-t)
        elevation=np.maximum(elevation,.015*t-.055)
        # Eroded ledges, rubble and fine rock grain.
        elevation+=.003*np.sin(elevation*152+3*noise(n,w,35))*mask
        dz,dx=np.gradient(elevation*652)
        dz=dz*1.25+elevation
        length=np.sqrt(1+dz**2+dx**2)
        light=np.clip((.94-dx*np.sin(4.2-az)+dz*np.cos(4.2-az))/length,0,1)
        grass=.35+.52*noise(n,w,45)+.25*noise(n,w,8)-.38*(length-1)
        soil=mix([174,131,89],[103,113,57],grass)
        rock=mix(soil,[138,109,87],(length-1.38)*1.7)
        rock*=((.55+.57*light+.065*noise(n,w,2))[...,None])
        colors=mix(rock,[188,193,190],haze+.085*t)
        colors+=np.array([-11,0,14])*haze
        # Paint from the camera outwards, keeping nearer occluders.
        top=np.full(w,h if layer<2 else 850)
        for i in range(n):
            row=np.clip(np.rint(838-652*elevation[i]).astype(int),0,h)
            for j in range(int((top-row).max(initial=0))):
                sel=x[row+j<top]
                sky[row[sel]+j,sel]=colors[i,sel]
            top=np.minimum(row,top)
    sky[850:]=[145,132,107]
    image(sky).save(out/'aravalli.jpg',quality=94,subsampling=0)

def dust():
    n=512
    f=lambda s:noise(n,n,s)
    pits=np.maximum(0,-f(4)-1.5)
    stone=sum(f(k)*a for k,a in [(64,.32),(24,.18),(10,.13),(4,.09),(2,.065),(1,.06)])-.23*pits
    y,x=np.gradient(stone)
    image(np.stack([128+110*x,128+110*y,136+68*stone],axis=2)).save(out/'dust.png')
    ground=stone*34+f(1)*12+f(5)*5
    image(np.array([158,146,117])+ground[...,None]).save(out/'earth.jpg',quality=93)

if __name__=='__main__':
    horizon()
    dust()
