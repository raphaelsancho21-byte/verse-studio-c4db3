// SRT/VTT cue timestamps are authoritative. Matching never uses LRC timestamps.
const norm=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const tokens=s=>String(s).trim().split(/\s+/).filter(t=>norm(t));
const clock=s=>s.replace(',','.').split(':').map(Number).reduce((a,b)=>a*60+b,0);
export function parseSubtitle(input){
 const raw=String(input).replace(/^\uFEFF/,'').replace(/\r/g,'');
 if(raw.length>2000000)throw Error('Arquivo maior que 2 MB.');
 const rows=[];let invalid=0;
 for(const block of raw.split(/\n[ \t]*\n/)){
  const lines=block.split('\n'),i=lines.findIndex(x=>x.includes('-->'));if(i<0)continue;
  const m=lines[i].match(/((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})/);
  if(!m){invalid++;continue;}
  const start=clock(m[1]),end=clock(m[2]),text=lines.slice(i+1).join(' ').replace(/<[^>]*>/g,'').replace(/\{\\[^}]*\}/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start){invalid++;continue;}
  if(text)rows.push({start,end,text});
 }
 if(invalid)throw Error('Há '+invalid+' intervalo(s) inválido(s) no arquivo. Corrija antes de importar.');
 if(!rows.length||rows.length>5000)throw Error('Nenhuma legenda válida ou arquivo com mais de 5000 trechos.');
 return rows.sort((a,b)=>a.start-b.start);
}
export function cleanFilename(name){
 return String(name||'').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/(?:ssstik\.io|snapinsta|download|tiktok|vocals?|slowed|sped up|speed up|official (?:video|audio)|lyrics|reverb)/gi,' ').replace(/\b\d{8,}\b/g,' ').replace(/[_()[\]{}]+/g,' ').replace(/\s+/g,' ').trim().slice(0,150);
}
// Semi-global sequence alignment: entire observed clip against a substring of the reference.
// Exact anchors constrain corrections; unanchored text is never replaced blindly.
export function alignSubtitle(rows,reference){
 const obs=rows.flatMap((row,cue)=>tokens(row.text).map(text=>({text,cue}))),ref=tokens(reference);
 const n=obs.length,m=ref.length;if(n<4||!m||n*m>2000000)return null;
 const a=obs.map(x=>norm(x.text)),b=ref.map(norm),cols=m+1;
 const dp=new Float32Array((n+1)*cols),trace=new Uint8Array(dp.length);
 for(let i=1;i<=n;i++){dp[i*cols]=-2*i;trace[i*cols]=2;}
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
  const k=i*cols+j;let best=dp[k-cols-1]+(a[i-1]===b[j-1]?3:-1.5),op=1;
  if(dp[k-cols]-2>best){best=dp[k-cols]-2;op=2;}
  if(dp[k-1]-2>best){best=dp[k-1]-2;op=3;}
  dp[k]=best;trace[k]=op;
 }
 const ends=Array.from({length:m+1},(_,j)=>j).sort((x,y)=>dp[n*cols+y]-dp[n*cols+x]);
 function traceback(end){
  let i=n,j=end;const anchors=[];
  while(i>0){const op=trace[i*cols+j];if(j&&op===1){if(a[i-1]===b[j-1])anchors.push([i-1,j-1]);i--;j--;}else if(op===3&&j)j--;else i--;}
  anchors.reverse();return {anchors,start:j,end};
 }
 const best=traceback(ends[0]),anchors=best.anchors,coverage=anchors.length/n,distinct=new Set(anchors.map(([i])=>a[i])).size;
 if(anchors.length<Math.min(5,n)||distinct<3||coverage<.50)return null;
 const changes=rows.map(r=>({...r})),byCue=rows.map(r=>tokens(r.text)),replacements=[];
 const positions=[];for(let i=0;i<rows.length;i++)for(let k=0;k<byCue[i].length;k++)positions.push(k);
 // Replace only bounded differences wholly inside one cue. Never move a word across time boundaries.
 for(let k=1;k<anchors.length;k++){
  const [l,p]=anchors[k-1],[r,q]=anchors[k],old=obs.slice(l+1,r),fresh=ref.slice(p+1,q);
  if(!old.length||!fresh.length||old.length>5||fresh.length>6||Math.abs(old.length-fresh.length)>3)continue;
  if(old.some(w=>w.cue!==old[0].cue))continue;
  if(old.map(w=>norm(w.text)).join(' ')===fresh.map(norm).join(' '))continue;
  replacements.push({cue:old[0].cue,at:positions[l+1],count:old.length,text:fresh});
 }
 // A repeated chorus can have several matching positions. Report ambiguity when their text differs.
 const runner=ends.slice(1,30).find(j=>Math.abs(j-best.end)>Math.max(3,Math.round(n*.20))&&dp[n*cols+j]>=dp[n*cols+best.end]-1);
 const alternate=runner===undefined?null:traceback(runner);
 const ambiguous=!!alternate&&ref.slice(best.start,best.end).map(norm).join(' ')!==ref.slice(alternate.start,alternate.end).map(norm).join(' ');
 if(!ambiguous){for(const edit of replacements.reverse())byCue[edit.cue].splice(edit.at,edit.count,...edit.text);
  for(const cue of new Set(replacements.map(x=>x.cue)))changes[cue].text=byCue[cue].join(' ');
 }
 const first=anchors[0],last=anchors.at(-1);
 return {coverage,matched:anchors.length,ambiguous,excerpt:ref.slice(first[1],last[1]+1).join(' '),rows:changes,changed:changes.filter((r,i)=>r.text!==rows[i].text).length,referenceStart:first[1],referenceEnd:last[1]};
}
export function rankReferences(rows,candidates){
 return candidates.slice(0,20).map(candidate=>({candidate,match:alignSubtitle(rows,candidate.lyrics)})).filter(x=>x.match).sort((a,b)=>b.match.coverage-a.match.coverage||b.match.matched-a.match.matched);
}
export function fitCues(rows,duration,origin=0){
 if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(origin))throw Error('Intervalo inválido.');
 return rows.flatMap(r=>{const start=Math.max(0,r.start-origin),end=Math.min(duration,r.end-origin);return r.text.trim()&&end>start?[{...r,start,end}]:[];});
}
