from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, colorsys, os
BASE=os.path.dirname(os.path.abspath(__file__))
im=Image.open(os.path.join(BASE,"tex_diffuse.jpg")).convert("RGB")
W,H=im.size
a=np.asarray(im).astype(np.float32)/255.0
mx=a.max(2); mn=a.min(2); d=mx-mn
sat=np.where(mx>0,d/np.maximum(mx,1e-6),0)
# hue degrees
r,g,b=a[...,0],a[...,1],a[...,2]
dd=np.maximum(d,1e-6)
hue=np.where(mx==r,(60*((g-b)/dd)+360)%360,np.where(mx==g,60*((b-r)/dd)+120,60*((r-g)/dd)+240))
hue=np.where(d>0,hue,0)
lum=0.299*r+0.587*g+0.114*b
out=a.copy()
# red body -> dusty cream white, preserve shading
red=((hue<14)|(hue>338))&(sat>0.32)&(mx>0.22)
shade=np.clip(0.55+lum*0.85,0.45,1.05)
cream=np.array([0.88,0.84,0.76])
out[red]=cream*shade[red,None]
# yellow band -> Haryana royal blue
yel=(hue>32)&(hue<68)&(sat>0.45)&(mx>0.35)
blue=np.array([0.10,0.26,0.62])
bshade=np.clip(0.45+lum*0.95,0.4,1.15)
out[yel]=blue*bshade[yel,None]
glass=(sat<0.16)&(mx>0.42)&(mx<0.92)&(b>=r-0.03)
out[glass]=np.array([0.32,0.38,0.42])*(0.6+lum[glass,None]*0.7)
im=Image.fromarray((np.clip(out,0,1)*255).astype('uint8'))
# --- markings on the two long side bands (atlas coords, 2048px) ---
# bands were yellow strips: A y~1005-1145, B y~1395-1535, x~60-985
font_path="/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf"
if not os.path.exists(font_path):
    import glob; font_path=sorted(glob.glob("/usr/share/fonts/truetype/noto/NotoSansDevanagari*.ttf"))[-1]
def band_text(y0,y1,rotate=False):
    h=y1-y0
    fs=int(h*0.60)
    fh=ImageFont.truetype(font_path,fs)
    fe=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",int(fs*0.82))
    hindi="हरियाणा रोडवेज़"; eng="  •  HARYANA ROADWAYS"
    tmp=Image.new("RGBA",(2800,h),(0,0,0,0)); dr=ImageDraw.Draw(tmp)
    w1=dr.textlength(hindi,font=fh); w2=dr.textlength(eng,font=fe); x=(2800-w1-w2)/2
    dr.text((x,h*0.10),hindi,font=fh,fill=(245,243,235,255))
    dr.text((x+w1,h*0.16),eng,font=fe,fill=(245,243,235,255))
    tmp=tmp.resize((int(2800*0.42),h),Image.LANCZOS)
    if rotate: tmp=tmp.transpose(Image.ROTATE_180)
    im.paste(tmp,(70,y0),tmp)
band_text(1012,1138,rotate=False)
band_text(1402,1528,rotate=True)
# front plate area (was yellow front band x20-505 y1190-1285): white plate
dr=ImageDraw.Draw(im)
dr.rounded_rectangle([205,1218,330,1262],8,fill=(240,238,228))
f2=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",32)
dr.text((222,1224),"HR 38",font=f2,fill=(20,20,20))
plate=im.crop((205,1218,330,1262)).transpose(Image.FLIP_LEFT_RIGHT); im.paste(plate,(205,1218))
im.save(os.path.join(BASE,"tex_haryana_clean.png"))
# --- rust / dust weathering ---
a=np.asarray(im).astype(np.float32)
rng=np.random.default_rng(11)
noise=np.zeros((H,W),np.float32)
for s,amp in [(8,1),(16,.7),(32,.5),(64,.35),(128,.25),(256,.18)]:
    n=rng.random((s,s)).astype(np.float32)
    n=np.asarray(Image.fromarray((n*255).astype('uint8')).resize((W,H),Image.BICUBIC)).astype(np.float32)/255
    noise+=n*amp
noise/=noise.max()
rust=np.clip((noise-0.52)*3.0,0,1)**1.6*0.75
dust=np.clip((0.48-noise)*2.4,0,1)*0.42
rust_col=np.array([98,54,28],np.float32); dust_col=np.array([178,152,112],np.float32)
a=a*(1-rust[...,None]*0.8)+rust_col*(rust[...,None]*0.8)
a=a*(1-dust[...,None])+dust_col*dust[...,None]
# grime streaks: vertical-ish smears via shifted noise columns
streak=np.asarray(Image.fromarray((rng.random((64,W))*255).astype('uint8')).resize((W,H),Image.BICUBIC)).astype(np.float32)/255
grime=np.clip((streak-0.62)*2.2,0,1)*0.18
a*= (1-grime[...,None])
sp=rng.random((H,W)); a[sp>0.9985]*=0.5
im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
im=im.resize((1024,1024),Image.LANCZOS)
im.save(os.path.join(BASE,"tex_haryana_rusty.jpg"),quality=88)
print("saved",im.size,"font",font_path)
