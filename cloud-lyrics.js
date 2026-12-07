import {filenameQuery,bestReference,recoveryWindows,restoreRepeatedWindow} from './smart-lyrics.js';
import {makeTimedGroups} from './sync-validation.js';
const normal=t=>String(t||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function cleanWords(words,duration){
 let out=[];
 for(const w of (Array.isArray(words)?words:[]).filter(w=>w&&normal(w.text)&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>w.start&&w.end<=duration+.1).sort((a,b)=>a.start-b.start)){
  const start=Math.max(w.start,out.at(-1)?.end||0),end=Math.min(w.end,duration);
  if(end-start>=.025)out.push({...w,start,end});
 }return out;
}
export function validateResult(words,duration){
 if(!words.length)throw Error('Nenhuma palavra reconhecida. A timeline anterior foi preservada.');
 if(duration>=6&&words.length<3)throw Error('Reconhecimento insuficiente para este áudio. Nenhuma letra foi substituída. Informe a música ou ative Scribe nas integrações.');
 return words;
}
export function alignedWords(result,excerpt,duration,observed){
 const want=excerpt.split(/\s+/).map(normal).filter(Boolean);
 const raw=(result.words||[]).filter(w=>normal(w.text));const words=cleanWords(raw,duration);
 if(words.length!==want.length||words.some((w,i)=>normal(w.text)!==want[i]))return null;
 if(!Number.isFinite(result.loss)||result.loss>0.65||raw.some(w=>!Number.isFinite(w.loss)||w.loss>1.2))return null;
 // Check anchors independently of forced alignment; do not stretch arbitrary lyrics to fit.
 let hits=0;for(const w of observed)if(words.some(x=>normal(x.text)===normal(w.text)&&Math.abs(x.start-w.start)<.65))hits++;
 if(observed.length&&hits/observed.length<.65)return null;
 return words;
}
export async function cloudLyrics(input,ctx,dep){
 const duration=ctx.duration;if(!Number.isFinite(duration)||duration<=0)throw Error('Duração inválida.');
 const warnings=[],candidates=[],queries=new Set(),stage=dep.stage||(()=>{});
 let identity=null;
 if(dep.identify){stage('Identificando música pelo áudio · AudD…');try{identity=await dep.identify(input);}catch(e){warnings.push('AudD: '+e.message);}}
 async function search(query){
  query=String(query||'').trim().slice(0,150);if(query.length<3||queries.has(query.toLowerCase())||queries.size>=3)return;
  queries.add(query.toLowerCase());stage('Pesquisando letra original · LRCLIB…');
  try{const found=await dep.search(query);for(const c of found)if(c.lyrics&&!candidates.some(x=>x.title===c.title&&x.artist===c.artist&&x.lyrics===c.lyrics))candidates.push(c);}catch(e){warnings.push('LRCLIB: '+e.message);}
 }
 if(identity?.title)await search(identity.title+' '+identity.artist);
 await search(ctx.query||filenameQuery(ctx.name));
 if(ctx.reference?.trim())candidates.unshift({title:'Referência manual',artist:'',lyrics:ctx.reference});
 let words=[],provider='Groq';
 if(dep.scribe){stage('Reconhecendo vocais · Scribe na nuvem…');try{words=cleanWords(await dep.scribe(input),duration);provider='Scribe';}catch(e){warnings.push('Scribe: '+e.message);}}
 if(words.length<3&&dep.whisper){stage('Reconhecimento de voz · Groq…');try{const fallback=cleanWords(await dep.whisper(input),duration);if(fallback.length>words.length){words=fallback;provider='Groq';}}catch(e){warnings.push('Groq: '+e.message);}}
 let match=bestReference(words,candidates);
 if(!match&&words.length>=4&&dep.hypotheses){try{for(const q of await dep.hypotheses(words))await search(q);}catch{warnings.push('Pesquisa por contexto indisponível.');}}
 // A short independent pass is useful even when the first pass produced only one word.
 if(dep.relisten&&(provider==='Groq'||words.length<3)){
  const windows=recoveryWindows(duration).slice(0,8);
  for(let i=0;i<windows.length;i++){const w=windows[i];stage('Reouvindo trechos '+(i+1)+'/'+windows.length+' · repetições…');
   try{const extra=await dep.relisten(input,w);words=restoreRepeatedWindow(words,extra,duration);}catch(e){warnings.push('Reanálise: '+e.message);break;}
  }
 }
 words=cleanWords(words,duration);match=bestReference(words,candidates);
 if(match){
  stage('Conferindo letra original: '+match.candidate.title);
  const corrected=match.match.corrected;
  // A whole-song reference is never submitted to a short clip; require coverage and matching edges.
  const excerpt=match.match.excerpt,refTokens=excerpt.split(/\s+/).filter(Boolean);
  const first=normal(words[0]?.text),last=normal(words.at(-1)?.text);
  const eligible=dep.align&&match.match.score>=.70&&refTokens.length<=words.length*1.7&&normal(refTokens[0])===first&&normal(refTokens.at(-1))===last;
  if(eligible){stage('Alinhando somente o trecho identificado · ElevenLabs…');try{const aligned=alignedWords(await dep.align(input,excerpt),excerpt,duration,words);if(aligned)words=aligned;else{words=corrected;warnings.push('Alinhamento não confirmado; tempos reconhecidos preservados.');}}catch(e){words=corrected;warnings.push('Alinhamento: '+e.message);}}
  else words=corrected;
 }else if(identity)warnings.push('Música identificada, mas trecho da letra não confirmado.');
 else warnings.push('Letra original não confirmada.');
 words=validateResult(cleanWords(words,duration),duration);
 let semantic=[];if(dep.segment){stage('Organizando frases sem alterar tempos…');try{semantic=await dep.segment(words);}catch{warnings.push('Segmentação local utilizada.');}}
 return {lines:makeTimedGroups(words,semantic),warning:warnings.join(' '),reference:match?{title:match.candidate.title,artist:match.candidate.artist}:null,identity,provider};
}
