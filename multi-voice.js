// Merge independently timed channels without guessing words or speaker identities.
const norm=t=>String(t).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const overlap=(a,b)=>Math.max(0,Math.min(a.end,b.end)-Math.max(a.start,b.start));
const same=(a,b)=>norm(a.text)===norm(b.text)&&(overlap(a,b)>.025||Math.abs(a.start-b.start)<.22);
const good=(w,d)=>w.text&&norm(w.text)&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>w.start&&w.end<=d+.08;
export function mergeVoices(main,left,right,duration){
 const clean=ws=>ws.filter(w=>good(w,duration)).map(w=>({...w,end:Math.min(w.end,duration)})).filter(w=>w.end>w.start).sort((a,b)=>a.start-b.start);
 let primary=clean(main),secondary=[];
 const channels=[clean(left),clean(right)];
 // Require multiple adjacent independently recognized words for an extra overlapping phrase.
 for(const channel of channels){
  let runs=[],run=[];
  for(const w of channel){
   if(primary.some(p=>same(p,w))||secondary.some(p=>same(p,w))){if(run.length)runs.push(run);run=[];continue;}
   if(run.length&&w.start-run.at(-1).end>.55){runs.push(run);run=[];}
   run.push(w);
  }if(run.length)runs.push(run);
  for(const r of runs){
   const conflict=r.some(w=>primary.some(p=>overlap(p,w)>.06));
   if(conflict){
    if(r.length<2)continue;
    // Distinct channel evidence: don't turn two alternative renderings of the same phrase into a duet.
    const matched=channel.filter(w=>primary.some(p=>same(p,w))).length;
    if(matched>channel.length*.8)continue;
    for(const w of r)if(!secondary.some(p=>same(p,w)||overlap(p,w)>.06))secondary.push(w);
   }else{
    for(const w of r)if(!primary.some(p=>same(p,w)||overlap(p,w)>.025))primary.push(w);
   }
  }
 }
 primary.sort((a,b)=>a.start-b.start);secondary.sort((a,b)=>a.start-b.start);
 return {primary,secondary};
}
