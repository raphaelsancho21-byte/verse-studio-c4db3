import sys,json,wave,unicodedata,re,os
try:
 import torch,torchaudio
except ImportError:
 sys.exit("Instale o alinhador usando INSTALAR-ALINHADOR.bat")
def main():
 torch.set_num_threads(min(2,os.cpu_count() or 2))
 # No implicit downloads during editing. The installer prepares the cache.
 def no_download(*args,**kwargs):
  raise RuntimeError('Modelo ausente no cache. Execute INSTALAR-ALINHADOR.bat.')
 torch.hub.download_url_to_file=no_download
 with open(sys.argv[2],encoding="utf-8") as f: lines=json.load(f)
 words=[w for line in lines for w in line.split()]
 normalized=[re.sub(r"[^a-z']","",unicodedata.normalize("NFKD",w.lower())) for w in words]
 search=len(sys.argv)>3 and sys.argv[3]=="emissions"
 if not search and (not words or any(not w for w in normalized)): raise ValueError("Use letras em alfabeto latino, sem numeros ou simbolos isolados.")
 with wave.open(sys.argv[1],"rb") as f:
  assert f.getframerate()==16000 and f.getnchannels()==1 and f.getsampwidth()==2
  audio=torch.frombuffer(bytearray(f.readframes(f.getnframes())),dtype=torch.int16).float().unsqueeze(0)/32768
 bundle=torchaudio.pipelines.MMS_FA
 model=bundle.get_model(with_star=False).eval()
 with torch.inference_mode(): emissions,_=model(audio)
 if search:
  print(json.dumps(dict(labels=list(bundle.get_labels(star=None)),frames=emissions[0].cpu().tolist(),duration=audio.shape[-1]/16000),allow_nan=False))
  return
 spans=bundle.get_aligner()(emissions[0],bundle.get_tokenizer()(normalized))
 ratio=audio.shape[-1]/16000/emissions.shape[1]
 result=[]
 for word,parts in zip(words,spans):
  if not parts: raise ValueError("Palavra sem alinhamento")
  score=sum(p.score*(p.end-p.start) for p in parts)/sum(p.end-p.start for p in parts)
  result.append(dict(text=word,start=parts[0].start*ratio,end=parts[-1].end*ratio,score=score))
 if len(result)!=len(words) or sum(w["score"] for w in result)/len(result)<0.25: raise ValueError("Confianca baixa: confira se a letra corresponde exatamente ao recorte.")
 groups=[];i=0
 for line in lines:
  n=len(line.split()); group=result[i:i+n];i+=n
  if group: groups.append(dict(text=line,start=group[0]["start"],end=group[-1]["end"],words=group))
 print(json.dumps(groups,ensure_ascii=True))
if __name__=="__main__":
 try: main()
 except Exception as e: sys.exit(str(e))
