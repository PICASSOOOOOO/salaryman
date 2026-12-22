import numpy as np,wave
R=48000;N=15*R;t=np.arange(N)/R;m=np.zeros(N);wet=np.zeros(N);rg=np.random.default_rng(4)
def put(b,at,x,g=1):
    i=int(at*R);x=x[:max(0,N-i)];b[i:i+len(x)]+=x*g
def env(d,a=.004,k=5):
    n=int(d*R);u=np.arange(n)/R;return u,np.minimum(1,u/a)*np.exp(-u*k/d)
def kick():
    u,e=env(.32,.002,6);return np.sin(2*np.pi*(48*u+ (120/30)*(1-np.exp(-30*u))))*e
def noise(d,k,hp=True):
    u,e=env(d,.001,k);x=rg.standard_normal(len(u));x=np.diff(x,prepend=0) if hp else x;return x*e
def note(f,d,k=4):
    u,e=env(d,.006,k);return sum(np.sin(2*np.pi*f*h*u)/h**1.6 for h in (1,2,3,4))*e
mid=lambda n:440*2**((n-69)/12)
roots=[45,45,45,41,41,48,48,43,43,45,45,45,45,45,45] # one a second
for s in range(15):
    for b in (0,.5):
        T=s+b
        if 1<=T<11 or 12<=T<14: put(m,T,kick(),.75)
    for q in range(4):
        T=s+q*.25
        if 3<=T<11 or 12<=T<13.5: put(m,T+.125 if q%2 else T+.25 if 0 else T,noise(.05,7),.05 if q%2 else .028)
        if T<11 or 12<=T<14: put(m,T,note(mid(roots[s]-(0 if q!=3 else -12)),.24,4),.2)
    if 3<=s<11 or s in(12,13): put(m,s+.5,noise(.18,8,False),.11)
arp=[0,7,12,15,19,15,12,7]
for i in range(int(8*8)):
    T=3+i*.125; s=int(T); put(wet,T,note(mid(roots[s]+24+arp[i%8]),.3,6),.055)
for T in (3,5,7,9,11): # wipes: rising air into a hit
    n=int(.4*R);x=np.convolve(rg.standard_normal(n),np.ones(24)/24,"same")*np.linspace(0,1,n)**2;put(m,T-.4,x,.5);put(wet,T,note(mid(57),.5,5),.12)
for i in range(4): put(wet,3+i*.45,note(mid(81),.18,3),.06)          # ring
for i in range(9): put(wet,7.45+i*.13,note(mid(69+[0,3,5,7,10,12,15,17,19][i]),.2,5),.08) # ticks
for i in range(9): put(wet,11.5+i*.055,note(mid(69+[0,3,5,7,10,12,15,17,19][i]),.35,4),.08)
for n in (45,57,64,69,72): put(wet,12.0,note(mid(n),2.9,3),.13)
out=m.copy();L,Q=wet.copy(),wet.copy()
for d,g in((.19,.35),(.375,.22),(.56,.12)):
    k=int(d*R);L[k:]+=wet[:-k]*g*1.1;k2=int((d+.011)*R);Q[k2:]+=wet[:-k2]*g
st=np.stack([out+L,out+Q],1);st=np.tanh(st*1.25);f=np.ones(N);f[-int(.5*R):]=np.linspace(1,0,int(.5*R));st*=f[:,None];st*=.84/abs(st).max()
w=wave.open("salaryman_promo_music.wav","wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(R);w.writeframes((st*32767).astype("<i2").tobytes())
