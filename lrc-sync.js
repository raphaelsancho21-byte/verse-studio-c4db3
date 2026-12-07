// LRC timestamps are line starts; individual word times are estimates.
export function parseLrc(text){
 const offset=Number(String(text).match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
 const rows=[];for(const line of String(text||'').split(/\r?\n/)){
 const tags=[...line.matchAll(/\[(\d+):(\d{2}(?:[.:]\d{1,3})?)\]/g)];const words=line.replace(/\[[^\]]*\]/g,'').trim();
 for(const t of tags){const sec=Number(t[1])*60+Number(t[2].replace(':','.'))+offset;if(Number.isFinite(sec))rows.push({start:Math.max(0,sec),text:words});}
 }return rows.sort((a,b)=>a.start-b.start);
}
export function lrcTimeline(text,{origin=0,speed=1,duration,songDuration=Infinity}={}){
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(speed)||speed<=0||!Number.isFinite(duration)||duration<=0)throw Error('Confira início, velocidade e duração.');
 const rows=parseLrc(text);if(!rows.length)throw Error('Esta letra não possui timestamps LRC.');
 const result=[];for(let i=0;i<rows.length;i++){const row=rows[i];if(!row.text)continue;const end=Math.min(rows[i+1]?.start??Math.min(songDuration,row.start+4),songDuration);if(end<=row.start)continue;
 const start=(row.start-origin)/speed,stop=(end-origin)/speed;if(stop<=0||start>=duration)continue;
 const tokens=row.text.split(/\s+/),weights=tokens.map(t=>Math.max(1,[...t].length)),total=weights.reduce((a,b)=>a+b,0);let cursor=start;
 const words=tokens.flatMap((text,j)=>{const a=cursor;cursor+=(stop-start)*weights[j]/total;return cursor>0&&a<duration?[{text,start:Math.max(0,a),end:Math.min(duration,cursor)}]:[];});
 if(words.length)result.push({text:words.map(w=>w.text).join(' '),start:words[0].start,end:words.at(-1).end,words});
 }return result;
}
