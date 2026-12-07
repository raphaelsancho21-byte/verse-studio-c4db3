const limit=(n,a,b,d)=>Number.isFinite(Number(n))?Math.max(a,Math.min(b,Number(n))):d;
function tempo(n){let a=[];while(n>2){a.push('atempo=2');n/=2;}while(n<.5){a.push('atempo=0.5');n*=2;}a.push('atempo='+n.toFixed(8));return a;}
export function audioPlan(p={},dur){
  const speed=limit(p.speed,.5,2,1),pitch=limit(p.pitch,-12,12,0),ratio=2**(pitch/12),filters=['aresample=44100'];
  if(pitch!==0)filters.push('asetrate='+Math.round(44100*ratio),'aresample=44100');
  filters.push(...tempo(speed/ratio));
  const volume=limit(p.volume,-24,12,0),bass=limit(p.bass,-12,12,0),treble=limit(p.treble,-12,12,0),reverb=limit(p.reverb,0,1,0);
  if(volume)filters.push('volume='+volume+'dB');if(bass)filters.push('bass=g='+bass);if(treble)filters.push('treble=g='+treble);
  if(reverb)filters.push('aecho=0.8:0.9:55|110:'+(.1*reverb)+'|'+(.07*reverb));
  const length=Math.max(.01,Number(dur)/speed),fi=Math.min(length,limit(p.fadein,0,10,0)),fo=Math.min(length,limit(p.fadeout,0,10,0));
  if(fi)filters.push('afade=t=in:st=0:d='+fi);if(fo)filters.push('afade=t=out:st='+Math.max(0,length-fo)+':d='+fo);
  return {filters,length};
}
