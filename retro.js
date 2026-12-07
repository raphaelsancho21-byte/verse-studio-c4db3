export const DEFAULT_RETRO={a:'#320908',b:'#f7d9a2',textA:'#f7d9a2',textB:'#320908'};
export function retroSettings(raw={}){raw=raw||{};const out={...DEFAULT_RETRO};for(const k of ['a','b','textA','textB'])if(/^#[0-9a-f]{6}$/i.test(raw[k]||''))out[k]=raw[k];return out;}

export function paintRetro(ctx,clip,w,h,elapsed,words,current,wordStart){
 const d=retroSettings(clip.retro);
 const word=words[Math.max(0,current)]||'';
 const strong=current>=0 && (words.length===1 || (word.replace(/[^\p{L}\p{N}]/gu,'').length>=4 && (current===words.length-1 || current%2===1)));
 const useB=strong && ((clip.wordOffset||0)+current)%3!==0;
 const bg=useB?d.b:d.a,fg=useB?d.textB:d.textA;
 ctx.save();ctx.resetTransform();ctx.globalAlpha=1;ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);ctx.restore();
 if(current<0)return;
 const scale=Math.max(.05,clip.scale||1),factor=(clip.size||80)/80;
 const text=strong?word.toLocaleUpperCase():words.slice(0,current+1).join(' ');
 const family=strong?'Impact, "Arial Black", sans-serif':'"Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
 const compression=strong?.72:1;
 let size=Math.min(h*(clip.lyricSource?.32:.47)/scale,Math.min(w,h)*(strong?(clip.lyricSource?.32:.48):.075)*factor/scale);
 ctx.save();ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${strong?900:700} ${size}px ${family}`;
 size*=Math.min(1,w*.83/scale/Math.max(1,ctx.measureText(text).width*compression));
 ctx.font=`${strong?900:700} ${size}px ${family}`;
 const age=Math.max(0,elapsed-wordStart(current)),ease=1-(1-Math.min(1,age/.12))**3;
 ctx.scale(compression*(.94+.06*ease),.94+.06*ease);
 ctx.fillText(text,0,0);
 ctx.restore();
}
