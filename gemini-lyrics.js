import {makeTimedGroups,validatedWords} from './sync-validation.js';
export const MODEL='gemini-3.8-flash';
export const FIRST_PROMPT='Analise atentamente o áudio anexado e transcreva exatamente o que está sendo cantado.\n- Preserve todas as palavras, gírias e repetições.\n- Respeite o português brasileiro e o inglês.\n- Não traduza nem corrija a gramática do cantor.\n- Não invente palavras.\n- Marque como [inaudível] qualquer trecho que não conseguir compreender.\n- Ignore os instrumentos e ruídos de fundo.\nRetorne somente a letra reconhecida no áudio.';
export const SECOND_PROMPT='Agora analise novamente o áudio e utilize a letra que você acabou de reconhecer. Identifique o instante exato em que cada palavra começa e termina de ser cantada, em segundos. Preserve todas as repetições e pausas. Não distribua os tempos uniformemente: utilize a posição real da voz no áudio. Retorne um JSON contendo cada palavra com os campos "word", "start" e "end".';
const schema={type:'ARRAY',items:{type:'OBJECT',properties:{word:{type:'STRING'},start:{type:'NUMBER'},end:{type:'NUMBER'}},required:['word','start','end']}};
function normalize(s){return String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');}
export function parseGeminiWords(raw,duration,transcript='',short=false){
 const data=JSON.parse(raw.replace(/^\s*\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60\s*$/,''));
 if(!Array.isArray(data)||!data.length||data.length>10000)throw Error('Gemini não retornou palavras sincronizadas.');
 const all=data.map((w,i)=>{
  if(typeof w?.word!=='string'||!w.word.trim()||typeof w.start!=='number'||typeof w.end!=='number')throw Error('Palavra inválida no retorno Gemini: '+(i+1));
  return {text:w.word.trim(),start:w.start,end:w.end};
 });
 const words=validatedWords(all,duration+.20).filter(w=>normalize(w.text)!=='inaudível'&&w.start<duration).map(w=>({...w,end:Math.min(w.end,duration)}));
 if(!words.length)throw Error('Nenhuma voz identificada. As letras anteriores foram preservadas.');
 const parts=transcript.split(/\r?\n/).map(t=>t.trim().split(/\s+/).filter(Boolean)).filter(x=>x.length);
 const target=parts.flat().map(normalize).filter(x=>x&&x!=='inaudível'),observed=words.map(w=>normalize(w.text));
 const same=target.length===observed.length&&target.every((t,i)=>t===observed[i]);
 let groups=[],index=0;
 if(same&&!short){for(const p of parts){const n=p.map(normalize).filter(x=>x&&x!=='inaudível').length;if(n){groups.push({words:words.slice(index,index+n)});index+=n;}}}
 if(short){for(let i=0;i<words.length;i+=4)groups.push({words:words.slice(i,i+4)});}
 return {lines:makeTimedGroups(words,groups),provider:'Gemini 3.8 Flash',warning:same?'':'O texto da segunda análise difere da primeira; confira a prévia.',transcript};
}
const firstPassCache=new Map();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function requestWith503Retry(send,{onRetry=()=>{},wait=sleep,delays=[3000,6000]}={}){
 for(let attempt=0;;attempt++){
  const response=await send();
  if(response.status!==503||attempt>=delays.length)return response;
  onRetry(attempt+1,delays[attempt]);
  await wait(delays[attempt]);
 }
}
async function encode(file){const bytes=new Uint8Array(await file.arrayBuffer());if(!bytes.length||bytes.length>12*1024*1024)throw Error('Use um trecho de áudio de até 12 MB.');let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));const digest=await crypto.subtle.digest('SHA-256',bytes);return {data:btoa(s),hash:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')};}
export async function geminiLyrics(file,{key,duration,lang,phrases,onStage=()=>{},request=fetch}){
 if(!key)throw Error('Salve uma chave Gemini no painel IA.');
 if(!Number.isFinite(duration)||duration<=0)throw Error('Duração inválida.');
 const encoded=await encode(file),cacheKey=MODEL+'|'+(lang||'')+'|'+encoded.hash;
 const audio={inlineData:{mimeType:'audio/mpeg',data:encoded.data}};
 const user={role:'user',parts:[audio,{text:FIRST_PROMPT+(lang?'\nIdioma solicitado: '+lang+'.':'')}]};
 async function call(contents,generationConfig,stage){
  const r=await requestWith503Retry(()=>request('https://generativelanguage.googleapis.com/v1beta/models/'+MODEL+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents,generationConfig}),signal:AbortSignal.timeout(180000)}),{onRetry:(n,ms)=>onStage(stage+' · Google ocupado. Nova tentativa '+n+'/2 em '+ms/1000+' s…')});
  if(r.status===503)throw Error('Gemini temporariamente sobrecarregado (503). Tente novamente mais tarde. A etapa concluída será reaproveitada nesta aba.');
  const j=await r.json();if(!r.ok)throw Error('Gemini HTTP '+r.status+': '+(j.error?.message||'Falha na API.'));
  const candidate=j.candidates?.[0],parts=candidate?.content?.parts||[],result=parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('').trim();
  if(!result||candidate.finishReason!=='STOP')throw Error('Gemini não concluiu a análise ('+(candidate?.finishReason||j.promptFeedback?.blockReason||'sem resultado')+').');
  return {result,content:candidate.content};
 }
 let first=firstPassCache.get(cacheKey);
 if(!first){onStage('Gemini 3.8 Flash · reconhecendo a letra…');first=await call([user],{maxOutputTokens:8192},'Reconhecimento');firstPassCache.set(cacheKey,first);if(firstPassCache.size>8)firstPassCache.delete(firstPassCache.keys().next().value);}
 else onStage('Letra reconhecida em cache · retomando sincronização…');
 onStage('Gemini 3.8 Flash · localizando cada palavra…');
 const second=await call([user,first.content,{role:'user',parts:[{text:SECOND_PROMPT+'\nO recorte dura '+duration.toFixed(3)+' segundos. Os tempos começam em zero e não podem ultrapassar essa duração.'}]}],{responseMimeType:'application/json',responseSchema:schema,maxOutputTokens:32768},'Sincronização');
 return parseGeminiWords(second.result,duration,first.result,phrases==='short');
}
