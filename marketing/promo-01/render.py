import json,sys,math,subprocess,numpy as np,cairocffi as C,cv2,os
S=json.load(open("spec.json"));W,H,F=S["w"],S["h"],S["fps"]
def bez(p,a,b):
    x1,x2=a/100,1-b/100; lo,hi=0,1
    for _ in range(30):
        m=(lo+hi)/2; x=3*(1-m)**2*m*x1+3*(1-m)*m*m*x2+m**3
        lo,hi=(m,hi) if x<p else (lo,m)
    return 3*(1-m)*m*m+m**3
def val(ks,t,l,d):
    if not ks: return d
    if t<=ks[0][0]: return ks[0][1]
    for a,b in zip(ks,ks[1:]):
        if t<b[0]:
            p=(t-a[0])/(b[0]-a[0]); p=p if l.get("lin") else bez(p,*l.get("ease",(10,80)))
            u,v=a[1],b[1]; return [m+(n-m)*p for m,n in zip(u,v)] if isinstance(u,list) else u+(v-u)*p
    return ks[-1][1]
cap=cv2.VideoCapture("walk.mp4"); man=[]
while 1:
    ok,f=cap.read()
    if not ok: break
    h,w=f.shape[:2]; m=np.zeros((h+2,w+2),np.uint8); g=f.max(2); g3=cv2.GaussianBlur(g,(3,3),0).copy()
    for s in [(0,0),(w-1,0),(0,h-1),(w-1,h-1)]: cv2.floodFill(g3,m,s,0,9,9,4|(255<<8)|cv2.FLOODFILL_MASK_ONLY|cv2.FLOODFILL_FIXED_RANGE)
    a=255-m[1:-1,1:-1]; a=cv2.morphologyEx(a,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    n,lab,st,_=cv2.connectedComponentsWithStats(a); a=np.where(np.isin(lab,[i for i in range(1,n) if st[i,4]>1500]),255,0).astype(np.uint8)
    # legs enclose a black gap: clear big pure-black holes below the jacket
    hole=((g<8)&(a>0)).astype(np.uint8); hole[:int(h*.55)]=0; hole=cv2.morphologyEx(hole,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); n,lab,st,_=cv2.connectedComponentsWithStats(hole)
    for i in range(1,n):
        if st[i,4]>1200: a[lab==i]=0
    a=cv2.GaussianBlur(cv2.erode(a,np.ones((3,3),np.uint8)),(3,3),0)
    man.append(np.dstack([f,a]))
faces={}
def face(n):
    if n not in faces: faces[n]=C.ToyFontFace if 0 else n
    return n
def font(c,n,s):
    c.select_font_face("Inter ExtraBold" if "Extra" in n else "Inter SemiBold",C.FONT_SLANT_NORMAL,C.FONT_WEIGHT_NORMAL); c.set_font_size(s)
def rgb(h): return [int(h[i:i+2],16)/255 for i in (1,3,5)]
def frame(t):
    sf=C.ImageSurface(C.FORMAT_ARGB32,W,H); c=C.Context(sf); c.set_antialias(C.ANTIALIAS_BEST)
    c.set_source_rgb(0,0,0); c.paint()
    for l in S["layers"]:
        if not(l["t0"]-1e-6<=t<l["t1"]-1e-6): continue
        x,y=val(l["pos"],t,l,[0,0]); s=val(l.get("scale"),t,l,1); o=val(l.get("op"),t,l,1); r=val(l.get("rot"),t,l,0); sx=val(l.get("scalex"),t,l,1)
        if s<=0.001 or sx<=.001 or o<=0: continue
        c.save(); c.translate(x,y); c.rotate(math.radians(r)); c.scale(s*sx,s); k=l["kind"]
        if k=="foot":
            f=man[int(t*24)%len(man)] if FP==24 else man[int(t*FP)%len(man)]; a=f[:,:,3:]/255.; q=np.dstack([(f[:,:,:3]*a).astype(np.uint8),f[:,:,3]]).copy()
            im=C.ImageSurface.create_for_data(memoryview(q).cast("B") if 0 else bytearray(q.tobytes()),C.FORMAT_ARGB32,q.shape[1],q.shape[0],q.shape[1]*4)
            c.scale(l["scale0"],l["scale0"]); c.set_source_surface(im,-q.shape[1]/2,-q.shape[0]/2); c.get_source().set_filter(C.FILTER_BEST); c.paint(); c.restore(); continue
        c.set_source_rgba(*rgb(l["color"]),o)
        if k=="text":
            font(c,l["font"],l["fs"]); 
            if l.get("center"): c.translate(W/2-c.text_extents(l["text"])[4]/2-0,0)
            c.move_to(0,0); c.show_text(l["text"]); c.restore(); continue
        w,h=l["size"]
        if k=="rect": c.rectangle(-w/2,-h/2,w,h)
        elif k=="tri": c.move_to(0,-h/2); c.line_to(w/2,h/2); c.line_to(-w/2,h/2); c.close_path()
        else: c.save(); c.scale(w/2,h/2); c.arc(0,0,1,0,2*math.pi); c.restore()
        if k=="ring": c.set_line_width(l["sw"]/s); c.stroke()
        else: c.fill()
        c.restore()
    return sf
FP=round(cap.get(cv2.CAP_PROP_FPS))
if __name__=="__main__":
    if sys.argv[1]=="still":
        ims=[]
        for t in map(float,sys.argv[2:]):
            sf=frame(t); a=np.frombuffer(sf.get_data(),np.uint8).reshape(H,W,4)[:,:,:3]; ims.append(cv2.resize(a,(432,768),interpolation=cv2.INTER_AREA))
        n=5; rows=[np.hstack(ims[i:i+n]+[np.zeros_like(ims[0])]*(n-len(ims[i:i+n]))) for i in range(0,len(ims),n)]; cv2.imwrite("sheet.jpg",np.vstack(rows))
    elif sys.argv[1]=="man":
        p=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgra","-s",f"{man[0].shape[1]}x{man[0].shape[0]}","-r",str(FP),"-i","-","-c:v","prores_ks","-profile:v","4444","-pix_fmt","yuva444p10le","-qscale:v","11",sys.argv[2]],stdin=subprocess.PIPE)
        [p.stdin.write(m.tobytes()) for m in man[:int(3.2*FP)]]; p.stdin.close(); p.wait()
    else:
        a,b,o=int(float(sys.argv[2])*F),int(float(sys.argv[3])*F),sys.argv[4]
        p=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgra","-s",f"{W}x{H}","-r",str(F),"-i","-","-c:v","libx264","-crf","17","-preset","fast","-pix_fmt","yuv420p","-g","30","-video_track_timescale","30000","tmp_"+o],stdin=subprocess.PIPE)
        for i in range(a,b): p.stdin.write(bytes(frame(i/F).get_data()))
        p.stdin.close(); assert p.wait()==0; os.replace("tmp_"+o,o)
