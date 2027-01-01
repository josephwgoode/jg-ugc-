# tighten long pauses, 1.06x tempo, lay out lines, write voice track + word timings
import subprocess,numpy as np,json
SR=48000; T=1.12
txt=[["Pass.","Drive.","Wall.","Pass.","Drive.","Wall.","This","defense","feels","like","2K","on","Hall","of","Fame."],
["It's","called","the","pack","line.","And","somebody","on","your","team","is","standing","in","the","wrong","spot."],
["Picture","a","line,","16","feet","from","the","basket.","Only","one","defender","goes","outside","it:","the","one","on","the","ball.","Everybody","else","stays","inside."],
["So","who's","guarding","the","pass?","Nobody.","A","pass","doesn't","hurt","you.","A","drive","does."],
["One","pass","away?","Don't","hug","your","man.","Stand","in","the","gap,","halfway","to","the","ball,","where","you","can","see","both."],
["He","drives?","One","hard","step","at","him,","and","he","has","to","stop.","That's","a","stunt."],
["He","kicks","it","to","your","man?","Close","out.","Sprint.","Chop","your","feet.","Hand","up.","No","green","release."],
["On","the","ball?","Never","give","up","the","baseline.","There's","no","help","down","there.","Send","him","middle,","where","the","pack","is","waiting."],
["Give","up","the","pass.","Never","the","paint.","Send","this","to","the","teammate","who's","still","hugging","his","man."]]
W=json.load(open("words.json")); out=[];chunks=[];cur=0.35
chunks.append(np.zeros(int(cur*SR)))
for i in range(9):
    a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f"vo/{i}.mp3","-af",f"atempo={T}","-ar",str(SR),"-ac","1","-f","f32le","-"],capture_output=True).stdout,np.float32).astype(float)
    n=480; fr=len(a)//n; e=np.array([np.sqrt(np.mean(a[k*n:(k+1)*n]**2)) for k in range(fr)])
    q=e<0.022; keep=np.ones(fr,bool); k=0
    while k<fr:
        if q[k]:
            j=k
            while j<fr and q[j]: j+=1
            lim=4 if (k==0 or j==fr) else 17   # max 0.24s pause inside a line
            if j-k>lim: keep[k+lim//2:j-(lim-lim//2)]=False
            k=j
        else:k+=1
    cm=np.concatenate([[0],np.cumsum(keep)])*n/SR
    segs=[];
    b=np.concatenate([a[k*n:(k+1)*n] for k in range(fr) if keep[k]])
    f=lambda t:float(np.interp(t/T,np.arange(fr+1)*n/SR,cm))
    assert len(W[i])==len(txt[i]),(i,len(W[i]),len(txt[i]))
    for w,t in zip(W[i],txt[i]): out.append(dict(w=t,l=i,s=round(cur+f(w[1]),3),e=round(cur+f(w[2]),3)))
    chunks.append(b); cur+=len(b)/SR
    g=0.22 if i<8 else 1.6
    chunks.append(np.zeros(int(g*SR))); cur+=g
v=np.concatenate(chunks); v=v/np.abs(v).max()*0.89
v.astype(np.float32).tofile("voice.f32")
json.dump(dict(dur=cur,words=out),open("timeline.json","w"))
print("dur",cur)
for l in range(9): print(l,[(x["w"],x["s"]) for x in out if x["l"]==l])
