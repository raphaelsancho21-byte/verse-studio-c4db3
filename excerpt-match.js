// Locate the sung excerpt from independent word observations; never use LRC times.
const norm=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function findExcerpt(observed,lyrics){
 const ref=String(lyrics).trim().split(/\s+/).filter(w=>norm(w)),obs=observed.filter(w=>norm(w.text)&&Number.isFinite(w.start)&&Number.isFinite(w.end)),n=obs.length,m=ref.length;
 if(n<3||!m||n*m>4000000)throw Error('Não há palavras suficientes para identificar o recorte.');
 const a=obs.map(w=>norm(w.text)),b=ref.map(norm),cols=m+1,d=new Float32Array((n+1)*cols),trace=new Uint8Array(d.length);
 // Semi-global edit distance: free reference prefix and suffix, penalize missing observed words.
 for(let i=1;i<=n;i++){d[i*cols]=i;trace[i*cols]=2;for(let j=1;j<=m;j++){const k=i*cols+j,x=d[k-cols-1]+(a[i-1]===b[j-1]?0:1.25),y=d[k-cols]+1,z=d[k-1]+.9;d[k]=Math.min(x,y,z);trace[k]=d[k]===x?1:d[k]===y?2:3;}}
 const candidates=[];
 for(let j=1;j<=m;j++){let i=n,k=j,anchors=[];while(i>0&&k>0){const op=trace[i*cols+k];if(op===1){if(a[i-1]===b[k-1])anchors.push([i-1,k-1]);i--;k--;}else if(op===2)i--;else k--;}
 anchors.reverse();if(!anchors.length)continue;
 const first=anchors[0],last=anchors.at(-1),start=first[1],end=last[1]+1,coverage=anchors.length/n,precision=anchors.length/(end-start);
 if(anchors.length>=3&&coverage>=.55&&precision>=.55&&first[0]<=2&&n-1-last[0]<=2)candidates.push({start,end,coverage,precision,cost:d[n*cols+j],anchors});
 }
 candidates.sort((x,y)=>x.cost-y.cost||y.coverage-x.coverage||y.precision-x.precision);
 const best=candidates[0];if(!best)throw Error('Não foi possível identificar o trecho com confiança. Nenhuma letra foi alterada.');
 // Repeated occurrences with identical text are equivalent, different excerpts are not.
 const selected=ref.slice(best.start,best.end).join(' '),other=candidates.find(x=>x.cost<=best.cost+.5&&ref.slice(x.start,x.end).map(norm).join(' ')!==ref.slice(best.start,best.end).map(norm).join(' '));
 if(other)throw Error('Há mais de um trecho possível. Use a letra exata do recorte.');
 if(best.anchors[0][0]!==0||best.anchors.at(-1)[0]!==n-1)throw Error('Início ou fim do vocal incerto. Confira a letra do recorte.');
 return {text:selected,coverage:best.coverage,start:best.start,end:best.end,anchors:best.anchors.map(([i,j])=>[observed.indexOf(obs[i]),j])};
}
