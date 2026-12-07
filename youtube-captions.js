import {parseLrc} from './lrc-sync.js';
export function videoId(value){
 const s=String(value||'').trim();if(/^[\w-]{11}$/.test(s))return s;
 const m=s.match(/^https?:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|(?:shorts|embed|live)\/)|youtu\.be\/)([\w-]{11})(?=$|[?&#/])/i);
 return m?.[1]||null;
}
const clock=s=>s.replace(',','.').split(':').map(Number).reduce((a,b)=>a*60+b,0);
export function captionRows(source,format='lrc',duration=Infinity){
 if(format==='lrc'){const rows=parseLrc(source);return rows.flatMap((r,i)=>{const end=Math.min(duration,rows[i+1]?.start??r.start+4);return r.text&&end>r.start?[{...r,end}]:[]});}
 const out=[];for(const block of String(source).replace(/\r/g,'').split(/\n\s*\n/)){
 const lines=block.split('\n'),i=lines.findIndex(x=>x.includes('-->'));if(i<0)continue;
 const m=lines[i].match(/((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})/);if(!m)continue;
 const start=clock(m[1]),end=Math.min(duration,clock(m[2])),text=lines.slice(i+1).join(' ').replace(/<[^>]+>/g,'').trim();
 if(text&&Number.isFinite(start)&&end>start)out.push({start,end,text});
 }return out.sort((a,b)=>a.start-b.start);
}
export function clipCaptions(rows,start,end,offset=0){
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(offset)||start<0||end<=start)throw Error('Confira o intervalo selecionado.');
 return rows.flatMap(r=>{const a=Math.max(start,r.start+offset),b=Math.min(end,r.end+offset);return b>a?[{text:r.text,start:a-start,end:b-start}]:[];});
}
