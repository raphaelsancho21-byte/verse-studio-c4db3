// Retiming is relative to the selected audio's timeline origin, not project zero.
export function retimeLyrics(clips,audio,speed,scope='auto'){
 if(!Number.isFinite(speed)||speed<=0)throw Error('Velocidade inválida.');
 if(scope==='off'||Math.abs(speed-1)<1e-9)return 0;
 const start=audio.start,end=start+audio.duration;
 const texts=clips.filter(c=>c.lane==='text');
 const linked=texts.filter(c=>c.lyricSource===audio.id);
 const inside=c=>c.start>=start-.05&&c.start+c.duration<=end+.05;
 const targets=scope==='linked'?linked:scope==='range'?texts.filter(inside):texts.filter(c=>c.lyricSource===audio.id||inside(c)&&(!c.lyricSource||!linked.length));
 for(const c of targets){
  c.start=Math.max(0,start+(c.start-start)/speed);
  c.duration/=speed;
  // Original (pre-translation) word timings must follow the same mapping.
  for(const words of new Set([c.words,c.originalLyrics?.words]))if(Array.isArray(words))for(const w of words){if(Number.isFinite(w.start))w.start/=speed;if(Number.isFinite(w.end))w.end/=speed;}
  // The selected audio now owns synchronization for these lyrics.
  c.lyricSource=audio.id;
 }
 return targets.length;
}
