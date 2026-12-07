// Recover only independently recognized words in uncovered time intervals.
export const faithfulPrompt='Transcribe the actual sung or spoken words in their original language. This is music. Write every audible occurrence of repeated words, refrains and phrases separately, even when identical. Never summarize or collapse repetitions. Do not invent words, subtitles or generic video outros. Leave silence and instrumental passages untranscribed.';
export function gaps(words,duration,minGap=.85,maxWindows=6){
 if(!Number.isFinite(duration)||duration<=0)return [];
 const out=[];let cursor=0;
 const add=(start,end)=>{if(end-start<minGap)return;for(let a=start;a<end;a+=12){let b=Math.min(end,a+12);if(b-a>=minGap)out.push({start:a,end:b});}};
 for(const w of [...words].sort((a,b)=>a.start-b.start)){add(cursor,Math.min(duration,w.start));cursor=Math.max(cursor,w.end);if(cursor>=duration)break;}
 add(cursor,duration);
 return out.sort((a,b)=>(b.end-b.start)-(a.end-a.start)).slice(0,maxWindows).sort((a,b)=>a.start-b.start);
}
export function insertGapWords(words,candidates,gap){
 const accepted=[];
 for(const w of [...candidates].sort((a,b)=>a.start-b.start)){
  if(!w.text||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.end<=w.start||w.start<gap.start-.06||w.end>gap.end+.06)continue;
  const start=Math.max(w.start,gap.start),end=Math.min(w.end,gap.end);
  if(end-start<.035||[...words,...accepted].some(x=>Math.min(x.end,end)-Math.max(x.start,start)>.025))continue;
  accepted.push({...w,start,end});
 }
 return [...words,...accepted].sort((a,b)=>a.start-b.start);
}
export function credibleRecovery(j,words){
 const segments=j.segments||[];
 // Silence / low-confidence rejection applies ONLY to gap recovery, not primary lyrics.
 if(!segments.length)return [];
 return words.filter(w=>segments.some(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&& (w.start+w.end)/2>=s.start&&(w.start+w.end)/2<=s.end&&Number.isFinite(s.no_speech_prob)&&s.no_speech_prob<.55&&Number.isFinite(s.avg_logprob)&&s.avg_logprob> -1));
}
