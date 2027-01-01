import numpy as np, subprocess,json
sr=48000;D=51.1;N=int(D*sr);rng=np.random.default_rng(3)
def read(f):
    return np.fromfile(f,np.float32)
vo=read('vo/voice.f32');vo=np.pad(vo,(0,max(0,N-len(vo))))[:N]
def fft_band(x,lo,hi):
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/sr);g=1/(1+(lo/np.maximum(f,1))**4)*1/(1+(f/hi)**4);return np.fft.irfft(X*np.sqrt(g),len(x))
fx=np.zeros((N,2));bed=np.zeros((N,2));mus=np.zeros((N,2))
def put(b,t,s,g=1,pan=0):
    i=int(t*sr);
    if i<0 or i>=N:return
    s=s[:N-i]*g;b[i:i+len(s),0]+=s*np.cos((pan+1)*np.pi/4)*1.2;b[i:i+len(s),1]+=s*np.sin((pan+1)*np.pi/4)*1.2
tt=lambda d:np.arange(int(d*sr))/sr
def thud():
    t=tt(.22);f=70+95*np.exp(-t*45);return np.sin(2*np.pi*np.cumsum(f)/sr)*np.exp(-t*24)+.35*fft_band(rng.normal(size=len(t)),500,2200)*np.exp(-t*90)
def squeak(f0,d=.13):
    t=tt(d);f=f0*(1+.25*np.sin(np.pi*t/d)+.02*rng.normal());p=2*np.pi*np.cumsum(np.ones_like(t)*f)/sr;return (np.sin(p)+.5*np.sin(2.01*p)+.3*np.sin(3*p))*np.sin(np.pi*t/d)**1.5*(1+.4*np.sin(2*np.pi*95*t))*.5
def whoosh(d=.5,lo=300,hi=3500):
    t=tt(d);return fft_band(rng.normal(size=len(t)),lo,hi)*np.sin(np.pi*(t/d)**.7)**3
def slap():
    t=tt(.09);return fft_band(rng.normal(size=len(t)),250,2600)*np.exp(-t*60)*1.3
def chime():
    t=tt(1.1);s=0
    for i,f in enumerate([659.3,987.8,1318.5,1975.5]):
        o=i*.055;q=np.clip(t-o,0,None);s=s+np.sin(2*np.pi*f*q)*np.exp(-q*5)*(t>o)
    return s*.3
def tick():
    t=tt(.05);return np.sin(2*np.pi*(1900-9000*t)*t)*np.exp(-t*110)
drib=[('o3',1.0,1.75),('o1',2.7,3.4),('o1',7.3,9.0),('o1',28.9,31.35),('o4',40.5,43.85)]
for _,a,b in drib:
    n=max(1,round((b-a)/.56));p=(b-a)/n
    for i in range(n):put(fx,a+p*(i+.5),thud(),.50,0)
for a,b in [(.3,.9),(2.15,2.7),(34.15,34.95),(39.0,39.65),(44.8,45.5)]:
    put(fx,a,whoosh(.3,600,4000),.10);put(fx,b,slap(),.5)
steps=json.load(open('vo/steps.json'))
for t,sp,x in steps:
    put(fx,t,fft_band(rng.normal(size=2400),180,1400)*np.exp(-np.arange(2400)/420),min(.20,.02*sp),x/25)
    if sp>5.5 and rng.random()<.42: put(fx,t-.02,squeak(rng.uniform(1700,2900),rng.uniform(.06,.14)),.045,x/25)
for t,f in [(3.42,2100),(30.62,2500),(31.3,1900),(41.3,2300),(42.5,2000),(43.8,2450)]:put(fx,t,squeak(f,.15),.10)
for i in range(7):put(fx,36.72+i*.13,squeak(1900+rng.uniform(0,800),.06),.07)
for t in [7.2,11.95,19.2,23.75,29.15,34.0,39.15,44.55,46.7]:put(fx,t-.08,whoosh(.6),.16)
for t in [4.95,28.5,37.5,41.2,45.0]:put(fx,t+.18,chime(),.20)
for t in [14.3,17.35,17.45,17.55,17.65,20,22.45,24.95,26.3,28.3,30.3,32.35,33.3,35.45,36.68,37.46,39.4,41,42.7]:put(fx,t,tick(),.07)
t=tt(.9);put(fx,48.0,np.sin(2*np.pi*np.cumsum(48+70*np.exp(-t*14))/sr)*np.exp(-t*4),.55)
# crowd bed
env=np.interp(np.arange(N)/sr,[0,.4,3,4,6,8,28,37,38.2,40,44.5,46,48,50,51.1],[.5,.8,.8,1.5,1.2,.6,.6,.8,1.5,.7,.9,1.7,1.5,1.2,.0])
for c in (0,1):
    n=fft_band(rng.normal(size=N),220,1500);m=1+.25*np.interp(np.arange(N),np.arange(0,N,sr//3),rng.normal(size=len(range(0,N,sr//3))));bed[:,c]=n/n.std()*.5*env*m
# light 92 bpm beat
bt=60/92
def kick():
    t=tt(.3);return np.sin(2*np.pi*np.cumsum(46+120*np.exp(-t*38))/sr)*np.exp(-t*11)
def snare():
    t=tt(.2);return fft_band(rng.normal(size=len(t)),900,7000)*np.exp(-t*22)*.8+np.sin(2*np.pi*190*t)*np.exp(-t*30)*.5
def hat(d=.05):
    t=tt(d);return fft_band(rng.normal(size=len(t)),6500,14000)*np.exp(-t*80)
notes=[43.65,43.65,51.91,38.89]
for k in range(int(D/bt)+1):
    b=k%4;T=k*bt;bar=k//4
    if T>49.6:break
    if b==0:
        put(mus,T,kick(),1);put(mus,T+1.5*bt,kick(),.7);put(mus,T+2.5*bt,kick(),.85)
        f=notes[bar%4];t=tt(bt*3.4);put(mus,T,np.tanh(2*np.sin(2*np.pi*f*t))*np.minimum(1,t*60)*np.exp(-t*1.1)*.5)
        for h in [f*4,f*4*1.1892,f*6]:
            t=tt(bt*4);put(mus,T,(np.sin(2*np.pi*h*t)+.3*np.sin(4*np.pi*h*t))*np.minimum(1,t*3)*np.exp(-t*.9)*.09,rng.uniform(-.5,.5))
    if b==2:put(mus,T,snare(),.75)
    for s in range(4):put(mus,T+s*bt/4,hat(),.22 if s%2==0 else .12,.2)
venv=np.sqrt(np.convolve(vo**2,np.ones(4800)/4800,'same'));duck=1-.45*np.clip(venv/.08,0,1);k=np.hanning(9600);duck=np.convolve(duck,k/k.sum(),'same')[:,None]
fade=np.clip((D-np.arange(N)/sr)/1.2,0,1)[:,None]
r=lambda x:np.sqrt((x**2).mean());print('rms',r(vo),r(fx),r(bed),r(mus))
out=vo[:,None]*1.0+fx*.55*(.6+.4*duck)+bed*.030*duck/.5*fade+mus*.085*duck*fade
out.astype(np.float32).tofile('vo/mix.f32')
subprocess.run('ffmpeg -loglevel error -y -f f32le -ar 48000 -ac 2 -i vo/mix.f32 -af loudnorm=I=-14:TP=-1.2:LRA=9 -ar 48000 vo/mix.wav',shell=True,check=True)
subprocess.run('ffmpeg -hide_banner -i vo/mix.wav -af ebur128=peak=true -f null - 2>&1 | tail -12',shell=True)
