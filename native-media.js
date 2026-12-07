// Local media I/O only. No AI SDK or remote inference dependencies.
export async function audioEffects(file,p={},dur,start=0){
 const params=new URLSearchParams({start:String(start),duration:String(dur)});
 for(const key of ['speed','pitch','volume','bass','treble','reverb','fadein','fadeout'])if(p[key]!=null)params.set(key,String(p[key]));
 const r=await fetch('/api/local-effects?'+params,{method:'POST',headers:{'X-Verse-Local':'1','Content-Type':'application/octet-stream'},body:file,signal:AbortSignal.timeout(135000)});
 if(!r.ok||!r.headers.get('content-type')?.includes('audio/mpeg')){let error;try{error=(await r.json()).error}catch{}throw Error(error||'FFmpeg nativo indisponível.');}
 return new File([await r.blob()],file.name.replace(/\.[^.]+$/,'')+'-verse.mp3',{type:'audio/mpeg'});
}
export async function finalizeVideo(recording,duration,format){
 if(format==='webm')return recording;
 const r=await fetch('/api/local-export?'+new URLSearchParams({format,duration:String(duration)}),{method:'POST',headers:{'X-Verse-Local':'1','Content-Type':'application/octet-stream'},body:recording,signal:AbortSignal.timeout(1800000)});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('video/')){let error;try{error=(await r.json()).error}catch{}throw Error(error||'FFmpeg nativo indisponível.');}
 return r.blob();
}
