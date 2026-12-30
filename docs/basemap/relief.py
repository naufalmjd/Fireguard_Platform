"""Shaded relief in Web Mercator for the 2D base map, graded for both themes."""
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS=None
from pathlib import Path
T=str(Path(__file__).resolve().parents[2]/"frontend/public/textures")+"/"
day=np.asarray(Image.open(T+"day_4k.jpg").convert("RGB"),float)/255; sur=np.asarray(Image.open(T+"surface_4k.jpg").convert("RGB"),float)/255
H,W=day.shape[:2]; N=4096
lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*(np.arange(N)+.5)/N)))); y=(90-lat)/180*H-.5
y0=np.clip(np.floor(y).astype(int),0,H-2); f=(y-y0)[:,None,None]
warp=lambda a:a[y0]*(1-f)+a[y0+1]*f
d,s=warp(day),warp(sur)
land=np.clip((s[...,1]-.28)/.34,0,1); bump=np.asarray(Image.fromarray((s[...,0]*255).astype("uint8")).filter(ImageFilter.GaussianBlur(.6)),float)/255
gy,gx=np.gradient(bump); k=np.cos(np.radians(lat))[:,None]; hill=np.clip((-gx-gy)*7,-1,1)     # light from the north-west
lum=d@np.array([.3,.59,.11]); tint=d-lum[...,None]
hexa=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)])/255
def ramp(t,stops):
    p=[a for a,_ in stops]; c=np.array([hexa(b) for _,b in stops]); return np.stack([np.interp(t,p,c[:,i]) for i in range(3)],-1)
print("land lum pct",np.percentile(lum[land>.8],[5,25,50,75,95]),"sea",np.percentile(lum[land<.1],[5,50,95]))
for name,L,S,ti,hs in (("dark",[(0,"#121C30"),(.3,"#18253C"),(.6,"#21314D"),(1,"#324564")],[(0,"#080E1C"),(.25,"#0B1324"),(.6,"#111D33")],.10,.16),("light",[(0,"#D8D5CE"),(.3,"#E6E3DC"),(.6,"#F2F0EA"),(1,"#FDFCF9")],[(0,"#C6CFD9"),(.25,"#D2D9E1"),(.6,"#DFE4E9")],.10,.13)):
    a=ramp(np.clip(lum*1.15,0,1),L)+tint*ti+hill[...,None]*hs; b=ramp(lum,S)
    o=np.clip(b*(1-land[...,None])+a*land[...,None],0,1); im=Image.fromarray((o*255).astype("uint8")); im.save(T+f"relief_{name}_4k.jpg",quality=84,optimize=True,progressive=True); im.resize((2048,2048),Image.LANCZOS).save(T+f"relief_{name}_2k.jpg",quality=84,optimize=True,progressive=True)
