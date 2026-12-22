import json
K,W="#09090b","#ffffff"; VI,GR,BL,LI,IN="#8f55a2","#5dbb5c","#46b1e6","#b48fc3","#5e66ae"
FPS=30; DUR=15; L=[]
OUT=(10,80); INN=(70,25)      # keyframe influence, AE style (speed 0)
def add(kind,name,t0,t1,**k): L.append(dict(kind=kind,name=name,t0=t0,t1=t1,**k))
def pop(t,d=.35,frm=0,to=1): return [[t,frm],[t+d,to]]
def rise(x,y,t,d=.45,dy=70): return [[t,[x,y+dy]],[t+d,[x,y]]]
def txt(name,s,fs,color,x,y,t,t1,font="Inter-ExtraBold",still=False,**k):
    add("text",name,t,t1,text=s,fs=fs,color=color,font=font,pos=[[t,[x,y]]] if still else rise(x,y,t),op=[[t,1]] if still else pop(t,.2),**k)
# 1. white street, the man, the logo's shapes drifting apart
add("rect","ground white",0,3.02,color=W,size=[1080,1920],pos=[[0,[540,960]]])
drift=[("rect",VI,210,1240,880,-190),("ellipse",GR,190,900,1130,-330),("tri",LI,220,330,850,-420),("rect",IN,170,1130,1430,-60),("rect",BL,200,160,1330,-560)]
for i,(k,c,s,x0,y,x1) in enumerate(drift):
    add(k,f"drift {i+1}",0,3.02,color=c,size=[s,s],pos=[[0,[x0,y]],[3,[x0+(x1-x0)*.75,y]]],rot=[[0,0],[3,-25 if i%2 else 18]],lin=1)
add("foot","salaryman walk",0,3.02,scale0=1.12,pos=[[0,[330,1210]],[1.4,[560,1210]]])
txt("line 1","Your business",128,K,80,250,0,3.02,still=True)
txt("line 2","is all over",128,K,80,385,.5,3.02)
txt("line 3","the place.",128,K,80,520,1.0,3.02)
def wipe(kind,color,t,xy,full,t1,name): add(kind,name,t-.4,t1,color=color,size=[200,200],pos=[[t-.4,xy]],scale=[[t-.4,0],[t,full]],ease=INN)
X=84
def beat(a,b,sub,t,c,fs=214):
    txt(a,a,fs,c,X,1220,t+.05,t+2.02); txt(b,b,fs,c,X,1220+int(fs*.93),t+.2,t+2.02)
    txt(sub,sub,64,c,X+4,1220+int(fs*.93)+110,t+.45,t+2.02,font="Inter-SemiBold")
# 2. CALLL HOME: rings out from the blue tile
wipe("rect",BL,3,[540,620],20,5.02,"wipe blue")
for i in range(4): add("ring",f"ring {i+1}",3.0+i*.45,5.02,color=K,size=[300,300],sw=16,pos=[[3,[540,620]]],scale=[[3+i*.45,.6],[4.5+i*.45,3.2]],op=[[3+i*.45,1],[4.4+i*.45,0]])
add("rect","phone tile",3,5.02,color=K,size=[190,330],pos=[[3,[540,620]]],scale=pop(3),rot=[[3,0]]+[[3.5+j*.06,(8 if j%2 else -8)] for j in range(8)]+[[4,0]],lin=1)
add("rect","phone screen",3,5.02,color=BL,size=[150,240],pos=[[3,[540,620]]],scale=pop(3.05),rot=[[3,0]]+[[3.5+j*.06,(8 if j%2 else -8)] for j in range(8)]+[[4,0]],lin=1)
beat("CALLL","HOME","Calls, texts and CRM.",3,K)
# 3. PABLO AI: three dots, thinking
wipe("ellipse",GR,5,[540,620],17,7.02,"wipe green")
add("ellipse","thought",5,7.02,color=W,size=[640,640],pos=[[5,[540,620]]],scale=pop(5,.4))
for i in range(3):
    b=5.3+i*.12; ks=[[b,[380+i*160,620]]]
    for j in range(2): ks+= [[b+.22+j*.6,[380+i*160,540]],[b+.44+j*.6,[380+i*160,620]]]+([[b+.6+j*.6,[380+i*160,620]]] if j==0 else [])
    add("ellipse",f"dot {i+1}",5.1+i*.08,7.02,color=K,size=[96,96],pos=ks,scale=pop(5.1+i*.08,.3),ease=(35,35))
beat("PABLO","AI","Talk it through.",5,K)
# 4. PABLO PRIME: nine jobs ticking themselves off
wipe("tri",LI,7,[540,620],34,9.02,"wipe lilac")
for i in range(9):
    x,y=540+(i%3-1)*216,620+(i//3-1)*216; t=7.02+i*.02
    add("rect",f"job {i+1}",t,9.02,color=K,size=[190,190],pos=[[t,[x,y]]],scale=pop(t,.3))
    add("rect",f"done {i+1}",7.45+i*.13,9.02,color=W,size=[190,190],pos=[[7,[x,y]]],scale=pop(7.45+i*.13,.22))
beat("PABLO","PRIME","Let it run.",7,K,fs=206)
# 5. HEMINGWAY and 1999: a page typed, a sequencer stepping
wipe("rect",IN,9,[540,620],20,11.02,"wipe indigo")
rows=[800,640,860,420]
for i,w in enumerate(rows): add("rect",f"typed line {i+1}",9.05+i*.2,11.02,color=W,size=[w,44],pos=[[9.05+i*.2,[104,330+i*84]],[9.35+i*.2,[104+w/2,330+i*84]]],scalex=pop(9.05+i*.2,.3),ease=(5,5))
for r in range(2):
    for i in range(8):
        on=(i%2==0) if r==0 else i in(1,3,4,6); x,y=104+45+i*111.5,760+r*112
        add("rect",f"step {r+1}-{i+1}",9.1+i*.03,11.02,color=W,size=[90,90],pos=[[9,[x,y]]],scale=pop(9.1+i*.03,.25),op=[[9,.28]])
        if on: add("rect",f"hit {r+1}-{i+1}",9.5+i*.125,11.02,color=GR if r else W,size=[90,90],pos=[[9,[x,y]]],scale=[[9.5+i*.125,1.25],[9.7+i*.125,1]])
beat("HEMINGWAY","1999","Write it. Score it.",9,W,fs=138)
# 6. the shapes come back together: the logo
wipe("rect",K,11,[540,960],20,15,"wipe black")
cells=[("rect",VI),("rect",W),("ellipse",GR),("rect",W),("rect",BL),("rect",W),("tri",LI),("rect",W),("rect",IN)]
S,P=190,212; src=[(-300,200),(540,-300),(1400,300),(-300,900),(540,2200),(1400,800),(-300,1700),(300,2300),(1400,1800)]
for i,(k,c) in enumerate(cells):
    x,y=540+(i%3-1)*P,680+(i//3-1)*P; t=11.0+i*.055; s=S if k=="rect" else (154 if k=="ellipse" else 178)
    add(k,f"logo {i+1}",t,15,color=c,size=[s,s*(.86 if k=="tri" else 1)],pos=[[t,list(src[i])],[t+.6,[x,y+(4 if k!="rect" else 0)]]],rot=[[t,90 if i%2 else -90],[t+.6,0]])
txt("SALARYMAN","SALARYMAN",140,W,0,1210,12.0,15,center=1)
txt("tagline","Your whole business in one office.",54,W,0,1310,12.5,15,font="Inter-SemiBold",center=1)
txt("url","salaryman.io",72,BL,0,1480,13.0,15,font="Inter-ExtraBold",center=1)
json.dump(dict(w=1080,h=1920,fps=FPS,dur=DUR,layers=L),open("spec.json","w"))
