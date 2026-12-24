"""Turns the sheets in assets/spin-sheets into clean 360 degree frames (public/sample/turn).

Each sheet has the same model five times: front, three-quarter, side, three-quarter back, back. The model is
cut out, put on one even backdrop at one size with the feet on one line, and the other three angles are mirrored.
Only for samples. A real piece uses real photos: npm run spin.

    python3 -m venv /tmp/turn && /tmp/turn/bin/pip install onnxruntime pillow numpy scipy
    curl -L -o /tmp/turn/isnet.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx
    /tmp/turn/bin/python scripts/clean-turn.py /tmp/turn/isnet.onnx bomber,satin

A sheet whose five figures are not at 0, 45, 90, 135, 180 degrees needs its own line in SHEETS.
"""
import sys,numpy as np,onnxruntime as ort
from PIL import Image,ImageFilter
from scipy import ndimage as nd
MODEL=sys.argv[1];ONLY=sys.argv[2].split(',')
o=ort.SessionOptions();o.intra_op_num_threads=1
net=ort.InferenceSession(MODEL,o);inp=net.get_inputs()[0].name
W,H=960,1200
SHEETS={'jeans-baggy':(0,315,90,135,180)}   # every other sheet: 0,45,90,135,180
def matte(im):
    a=np.asarray(im.resize((1024,1024),Image.LANCZOS),np.float32)/255-.5
    m=net.run(None,{inp:a.transpose(2,0,1)[None]})[0][0,0];m=(m-m.min())/(m.max()-m.min())
    return Image.fromarray((m*255).astype('uint8')).resize(im.size,Image.LANCZOS)
BG=np.full((H,W,3),(233,234,229),np.float32)   # one flat colour: a gradient shows as bands
for name in ONLY:
    ang=SHEETS.get(name,(0,45,90,135,180))
    sheet=Image.open(f"assets/spin-sheets/{name}.webp").convert("RGB");w,h=sheet.size
    rough=np.asarray(matte(sheet))>100
    lab,n=nd.label(nd.binary_closing(rough,iterations=3));boxes=[b for b in nd.find_objects(lab) if b[0].stop-b[0].start>h*.4]
    boxes.sort(key=lambda b:b[1].start);assert len(boxes)==5,(name,len(boxes))
    y0=min(b[0].start for b in boxes);y1=max(b[0].stop for b in boxes);fr={}
    for k,(b,a) in enumerate(zip(boxes,ang)):
        l=0 if k==0 else (boxes[k-1][1].stop+b[1].start)//2; r=(b[1].stop+boxes[k+1][1].start)//2 if k<4 else min(w,b[1].stop+24)
        l=max(l,b[1].start-24);r=min(r,b[1].stop+24)
        c=sheet.crop((l,max(0,y0-20),r,min(h,y1+20)));s=1060/(y1-y0)
        c=c.resize((round(c.width*s),round(c.height*s)),Image.LANCZOS)
        pad=Image.new("RGB",(W,H),sheet.getpixel((min(w-1,r),max(0,y0-20))));px=(W-c.width)//2;pad.paste(c,(px,0))
        m=np.asarray(matte(pad),np.float32)/255;
        for top_,ht in ((640,560),(880,320)):                       # white shoes on a light floor: look again, closer
            z=np.asarray(matte(pad.crop((200,top_,760,H))),np.float32)/255;z[:90]=0
            m[top_:,200:760]=np.maximum(m[top_:,200:760],z)
        lo=m[1000:];solid_=nd.binary_fill_holes(nd.binary_closing(lo>.3,iterations=7));solid_=nd.binary_erosion(solid_,iterations=2)
        m[1000:]=np.maximum(lo,nd.gaussian_filter(solid_.astype('float32'),1.0))
        m[:, :px+1]=0;m[:,px+c.width-1:]=0
        lb,_=nd.label(m>.3);sz=nd.sum(m>.3,lb,range(1,lb.max()+1));keep=nd.binary_dilation(lb==1+int(np.argmax(sz)),iterations=6);m=m*keep
        m=np.clip((m-.12)/.8,0,1)
        rgb=np.asarray(pad,np.float32)
        solid=m>.95;idx=nd.distance_transform_edt(~solid,return_distances=False,return_indices=True)
        edge=(m<.95);fg=rgb.copy();fg[edge]=rgb[idx[0][edge],idx[1][edge]]*.7+rgb[edge]*.3   # no grey fringe
        yy,xx=np.where(m>.5);top,bot=yy.min(),yy.max();band=(yy>top+(bot-top)*.03)&(yy<top+(bot-top)*.5)
        cx=(np.percentile(xx[band],1)+np.percentile(xx[band],99))/2 if a not in(90,) else np.median(xx[band])
        T=lambda A:nd.shift(A,(1130-bot,W/2-cx)+((0,) if A.ndim==3 else ()),order=1,mode='constant')
        m=T(m);fg=T(fg)
        feet=m.copy();feet[:1085]=0
        sh=nd.shift(nd.gaussian_filter(feet,(7,20)),(6,0))*.55+nd.gaussian_filter(feet,(16,60))*.5
        out=BG*(1-np.clip(sh,0,.6))[...,None]*(1-m[...,None])+fg*m[...,None]
        im=Image.fromarray(np.clip(out,0,255).astype('uint8')).filter(ImageFilter.UnsharpMask(1.2,50,2));fr[a]=im
    for i in range(8):
        a=i*45;im=fr.get(a) or fr[360-a].transpose(Image.FLIP_LEFT_RIGHT)
        im.save(f"public/sample/turn/{name}-{i}.webp",quality=84,method=6)
    print(name,ang,flush=True)
