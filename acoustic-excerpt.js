// Local CTC substring alignment: reference text is a search space, never a clock.
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z']/g,'');
export function locateAcousticExcerpt(reference,emissions){
 const {labels,frames,duration}=emissions;
 if(!Array.isArray(labels)||labels[0]!=='-'||!Array.isArray(frames)||!frames.length||!Number.isFinite(duration)||duration<=0)throw Error('Saída do modelo acústico inválida.');
 const map=new Map(labels.map((x,i)=>[x,i]));
 const words=String(reference).trim().split(/\s+/).map(text=>({text,chars:[...normalize(text)]})).filter(w=>w.chars.length);
 if(!words.length||words.some(w=>w.chars.some(x=>!map.has(x))))throw Error('O modelo requer uma letra em alfabeto latino.');
 const chars=[],first=[],last=[],owners=[];
 words.forEach((w,i)=>{first.push(chars.length);for(const ch of w.chars){chars.push(map.get(ch));owners.push(i);}last.push(chars.length-1);});
 const T=frames.length,S=chars.length*2+1;
 if(T*S>24000000)throw Error('Letra ou áudio grande demais para a busca acústica local.');
 const state=new Int16Array(S),starts=new Uint8Array(S),ends=new Int32Array(S);ends.fill(-1);
 chars.forEach((v,i)=>state[2*i+1]=v);
 first.forEach(i=>starts[2*i+1]=1);last.forEach((i,j)=>ends[2*i+1]=j);
 const trace=new Uint8Array(T*S),peak=new Float32Array(words.length),peakT=new Int32Array(words.length);peak.fill(-Infinity);
 let prev=new Float32Array(S).fill(-Infinity),next=new Float32Array(S),evidence=0;
 const gains=new Float32Array(T),tops=new Int16Array(T);
 for(let t=0;t<T;t++){
  const f=frames[t];if(!Array.isArray(f)||f.length!==labels.length||f.some(x=>!Number.isFinite(x)))throw Error('Quadro acústico inválido.');
  let top=0;for(let k=1;k<f.length;k++)if(f[k]>f[top])top=k;
  const gain=Math.min(4,Math.max(0,f[top]-f[0]));gains[t]=gain;tops[t]=top;evidence+=gain;
  const best=f[top],blankPenalty=-.45*gain;next.fill(-Infinity);
  for(let s=1;s<S;s++){
   const token=state[s];let value=prev[s]+(token?Math.min(0,f[token]-best):blankPenalty),op=1;
   if(token){
    const emission=2.6+f[token]-best-Math.max(0,f[0]-f[token])*.35;
    let v=prev[s-1]+emission;if(v>value){value=v;op=2;}
    if(s>2&&state[s-2]!==token){v=prev[s-2]+emission;if(v>value){value=v;op=3;}}
    if(starts[s]&&emission-3>value){value=emission-3;op=4;}
   }else{const v=prev[s-1]+blankPenalty;if(v>value){value=v;op=2;}}
   if(value>0||Number.isFinite(value)){next[s]=value;trace[t*S+s]=op;}
   const e=ends[s];if(e>=0&&value>peak[e]){peak[e]=value;peakT[e]=t;}
  }
  [prev,next]=[next,prev];
 }
 if(evidence<4)throw Error('Não foi detectada evidência vocal suficiente.');
 const candidates=Array.from(peak,(score,i)=>({score,i})).filter(c=>c.score>0).sort((a,b)=>b.score-a.score).slice(0,40);
 function decode(c){
  let t=peakT[c.i],s=2*last[c.i]+1,matched=0;const hits=new Map();
  while(t>=0&&s>0){
   const op=trace[t*S+s];if(!op)return null;
   if(state[s]){const k=(s-1)>>1,p=Math.exp(frames[t][state[s]]);let h=hits.get(k);if(!h){h={start:t,end:t+1,peak:p};hits.set(k,h);}else{h.start=t;h.peak=Math.max(h.peak,p);}
    if(tops[t]===state[s])matched+=gains[t];
   }
   if(op===4)break;
   if(op===2)s--;else if(op===3)s-=2;t--;
  }
  if(!hits.size)return null;
  const begin=owners[(s-1)>>1],out=[],ratio=duration/T;
  if(!Number.isInteger(begin)||c.i<begin)return null;
  for(let i=begin;i<=c.i;i++){
   const letters=[];for(let k=first[i];k<=last[i];k++){const h=hits.get(k);if(!h)return null;letters.push(h);}
   const mean=letters.reduce((a,h)=>a+h.peak,0)/letters.length,good=letters.filter(h=>h.peak>=.12).length/letters.length;
   if(mean<.15||good<.55)return null;
   out.push({text:words[i].text,start:letters[0].start*ratio,end:letters.at(-1).end*ratio,score:mean});
  }
  if(out.length<Math.min(2,words.length)||matched/evidence<.50)return null;
  return {words:out,score:c.score,coverage:matched/evidence,text:out.map(w=>w.text).join(' ')};
 }
 const valid=candidates.map(decode).filter(Boolean);
 if(!valid.length)throw Error('A letra não corresponde aos vocais com confiança suficiente. Nenhuma timeline foi alterada.');
 const best=valid[0],key=x=>x.words.map(w=>normalize(w.text)).join(' ');
 if(valid.some(x=>x!==best&&x.score>=best.score-2&&key(x)!==key(best)&&!key(best).includes(key(x))&&!key(x).includes(key(best))))throw Error('Mais de um trecho da letra corresponde ao áudio. Selecione a versão correta.');
 return best;
}
