// Locate an excerpt by matching observed words; search results never supply timing.
const norm=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function filenameQuery(name){
 return String(name||'').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/\b(?:slowed|reverb|sped up|speed up|nightcore|lyrics|lyric video|official audio|official video|vocals|tiktok|edit|remix|audio)\b/gi,' ').replace(/^\d{8,}\s*[-_]?\s*/,'').replace(/[_()[\]{}]+/g,' ').replace(/\s+/g,' ').trim().slice(0,150);
}
export function matchReference(words,lyrics){
 const ref=String(lyrics||'').split(/\s+/).filter(t=>norm(t)),obs=words.filter(w=>norm(w.text));
 const n=obs.length,m=ref.length;if(n<4||!m||n*m>2000000)return null;
 const a=obs.map(w=>norm(w.text)),b=ref.map(norm),cols=m+1,dp=new Float32Array((n+1)*cols),trace=new Uint8Array(dp.length);
 let best=0,bi=0,bj=0;
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
 const k=i*cols+j,eq=a[i-1]===b[j-1];let x=dp[k-cols-1]+(eq?2:-1.3),op=1;
 if(dp[k-cols]-1.1>x){x=dp[k-cols]-1.1;op=2;}if(dp[k-1]-1.1>x){x=dp[k-1]-1.1;op=3;}
 if(x<=0){x=0;op=0;}dp[k]=x;trace[k]=op;if(x>best){best=x;bi=i;bj=j;}
 }
 let i=bi,j=bj,anchors=[];while(i&&j&&trace[i*cols+j]){let op=trace[i*cols+j];if(op===1){if(a[i-1]===b[j-1])anchors.push([i-1,j-1]);i--;j--;}else if(op===2)i--;else j--;}
 anchors.reverse();const count=anchors.length,distinct=new Set(anchors.map(([k])=>a[k])).size;
 if(count<Math.min(6,n)||distinct<3||count/n<.48||count/Math.max(1,bj-j)<.48)return null;
 const corrections=new Map();
 for(let k=1;k<anchors.length;k++){const [l,p]=anchors[k-1],[r,q]=anchors[k];if(r-l===2&&q-p===2&&a[l+1]!==b[p+1])corrections.set(obs[l+1],ref[p+1]);}
 return {score:count/n,matched:count,excerpt:ref.slice(j,bj).join(' '),corrected:words.map(w=>corrections.has(w)?{...w,text:corrections.get(w)}:w)};
}
export function bestReference(words,candidates){
 const ranked=candidates.map(c=>({candidate:c,match:matchReference(words,c.lyrics)})).filter(x=>x.match).sort((a,b)=>b.match.matched-a.match.matched||b.match.score-a.match.score);
 if(!ranked.length)return null;const best=ranked[0],other=ranked.find(x=>norm(x.candidate.title)!==norm(best.candidate.title)&&norm(x.match.excerpt)!==norm(best.match.excerpt));
 if(other&&other.match.matched>=best.match.matched-1)return null;
 return best;
}
export function recoveryWindows(duration){
 if(!Number.isFinite(duration)||duration<=0)return [];
 const windows=[];for(let s=0;s<duration;s+=6){const e=Math.min(duration,s+8);if(e-s>=.5)windows.push({start:s,end:e});if(e===duration)break;}
 return windows.slice(0,16);
}
export function mergeWindowWords(base,candidates,duration){
 const out=base.map(w=>({...w}));
 for(const w of candidates.sort((a,b)=>a.start-b.start)){
 if(!norm(w.text)||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end>duration+.08||w.end<=w.start)continue;
 const overlap=x=>Math.min(x.end,w.end)-Math.max(x.start,w.start);
 if(out.some(x=>overlap(x)>.035||(norm(x.text)===norm(w.text)&&Math.abs(x.start-w.start)<.14)))continue;
 out.push({...w,end:Math.min(duration,w.end)});
 }
 return out.sort((a,b)=>a.start-b.start);
}

// Replace a collapsed repeated phrase only when an independently recognized window
// contains the phrase twice, with distinct timestamps and a compatible primary observation.
export function restoreRepeatedWindow(base,candidates,duration){
 const clean=candidates.filter(w=>norm(w.text)&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>w.start&&w.end<=duration+.08).sort((a,b)=>a.start-b.start);
 const tokens=clean.map(w=>norm(w.text));let result=base;
 for(let i=0;i<tokens.length;i++)for(let n=2;n<=8&&i+2*n<=tokens.length;n++){
  if(tokens.slice(i,i+n).join(' ')!==tokens.slice(i+n,i+2*n).join(' '))continue;
  const span=clean.slice(i,i+2*n),start=span[0].start,end=span.at(-1).end;
  if(span.some((w,k)=>k&&w.start<span[k-1].end-.025))continue;
  const inside=result.filter(w=>w.start>=start-.12&&w.end<=end+.12);
  if(inside.length!==n||inside.map(w=>norm(w.text)).join(' ')!==tokens.slice(i,i+n).join(' '))continue;
  if(result.some(w=>!inside.includes(w)&&Math.min(end,w.end)-Math.max(start,w.start)>.035))continue;
  result=[...result.filter(w=>!inside.includes(w)),...span].sort((a,b)=>a.start-b.start);
 }
 return mergeWindowWords(result,clean,duration);
}
