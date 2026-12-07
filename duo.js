export const DEFAULT_DUO={a:'#210f09',b:'#a58eb5',textA:'#a58eb5',textB:'#210f09',mode:'phrase',animation:'fade',align:'center'};
export function duoSettings(raw={}){raw=raw||{};const out={...DEFAULT_DUO};for(const k of ['a','b','textA','textB'])if(/^#[0-9a-f]{6}$/i.test(raw[k]||''))out[k]=raw[k];for(const [k,values] of Object.entries({mode:['phrase','word','split','beat'],animation:['fade','pop','slide'],align:['center','top','bottom']}))if(values.includes(raw[k]))out[k]=raw[k];return out;}
export function paintDuo(ctx,clip,w,h,elapsed,words,current,wordStart,family){
 const d=duoSettings(clip.duo),alt=(d.mode==='word'?(clip.wordOffset||0)+Math.max(0,current):d.mode==='beat'?Math.floor((clip.start+elapsed)*2):(clip.phraseOffset||0))%2;
 ctx.save();ctx.resetTransform();ctx.globalAlpha=1;ctx.fillStyle=alt?d.b:d.a;ctx.fillRect(0,0,w,h);if(d.mode==='split'){ctx.fillStyle=d.b;ctx.fillRect(w/2,0,w/2,h);}ctx.restore();
 if(current<0)return;
 const scale=Math.max(.05,clip.scale||1),base=clip.size*Math.min(w,h)/1080*1.65;
 // Compact mixed-size typographic composition, stable positions throughout each phrase.
 const entries=words.map((text,i)=>({text,i,size:base*(text.length<=2?.52:text.length<=3?.72:i%3===1?1.35:1)}));
 const rows=[];let row=[],width=0;const max=w*.76/scale;
 for(const e of entries){ctx.font=`400 ${e.size}px ${family}`;e.width=ctx.measureText(e.text).width;const gap=row.length?base*.1:0;if(row.length&&(row.length>=3||width+gap+e.width>max)){rows.push(row);row=[];width=0;}row.push(e);width+=(row.length>1?base*.1:0)+e.width;}if(row.length)rows.push(row);
 const metrics=rows.map(r=>({r,width:r.reduce((s,e)=>s+e.width,0)+base*.1*(r.length-1),height:Math.max(...r.map(e=>e.size))*.94}));
 const total=metrics.reduce((s,r)=>s+r.height,0),fit=Math.min(1,max/Math.max(...metrics.map(r=>r.width)),h*.62/scale/total);ctx.scale(fit,fit);ctx.textAlign='left';ctx.textBaseline='middle';let y=-total/2+(d.align==='top'?-h*.23/scale/fit:d.align==='bottom'?h*.23/scale/fit:0);
 for(const r of metrics){let x=-r.width/2;for(const e of r.r){if(e.i<=current){const t=Math.min(1,Math.max(0,(elapsed-wordStart(e.i))/.16)),ease=1-(1-t)**3;ctx.save();ctx.translate(x+e.width/2,y+r.height/2);if(d.animation==='slide')ctx.translate(0,(1-ease)*e.size*.3);if(d.animation==='pop')ctx.scale(.8+.2*ease,.8+.2*ease);ctx.globalAlpha*=ease;ctx.font=`400 ${e.size}px ${family}`;ctx.fillStyle=d.mode==='split'?(x+e.width/2<0?d.textA:d.textB):alt?d.textB:d.textA;ctx.fillText(e.text,-e.width/2,0);ctx.restore();}x+=e.width+base*.1;}y+=r.height;}
}
