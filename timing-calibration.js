// Shift a single linked set of lyrics. Relative word timing and text stay unchanged.
export function planLyricShift(clips,sourceId,deltaMs){
 if(!Number.isFinite(deltaMs)||Math.abs(deltaMs)>5000)throw Error('Informe um ajuste de -5000 a +5000 ms.');
 const source=clips.find(c=>c.id===sourceId&&c.lane!=='text');
 const targets=clips.filter(c=>c.lane==='text'&&c.lyricSource===sourceId);
 if(!source||!targets.length)throw Error('Selecione uma faixa com letras geradas por IA.');
 const earliest=Math.min(...targets.map(c=>c.start));
 const delta=Math.max(deltaMs/1000,source.start-earliest);
 const changes=targets.map(c=>({id:c.id,start:Math.max(0,c.start+delta)}));
 const tail=Math.max(...targets.map(c=>c.start+c.duration+delta));
 return {changes,deltaMs:Math.round(delta*1000),overhang:Math.max(0,tail-source.start-source.duration)};
}
