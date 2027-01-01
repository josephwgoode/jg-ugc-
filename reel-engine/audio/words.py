import subprocess,numpy as np,json
from faster_whisper import WhisperModel
m=WhisperModel("small.en",compute_type="int8"); out=[]
for i in range(9):
    a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f"vo/{i}.mp3","-ar","16000","-ac","1","-f","f32le","-"],capture_output=True).stdout,np.float32)
    w=[(x.word.strip(),round(float(x.start),2),round(float(x.end),2)) for s in m.transcribe(a,beam_size=3,word_timestamps=True)[0] for x in s.words]
    env=np.abs(a); nz=np.where(env>0.02)[0]
    print(i,round(len(a)/16000,2),"voice",round(nz[0]/16000,2),round(nz[-1]/16000,2),w); out.append(w)
json.dump(out,open("words.json","w"))
