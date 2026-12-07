// Align the supplied exact lyrics to chronological word observations. No invented words.
const norm=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function alignReference(old,reference){
 const ref=String(reference).trim().split(/\s+/).filter(Boolean), n=old.length,m=ref.length;
 if(!n||!m||n*m>4000000)throw Error('Referência vazia ou longa demais.');
 const a=old.map(w=>norm(w.text)),b=ref.map(norm),cols=m+1,dp=new Float32Array((n+1)*cols);
 for(let i=n;i>=0;i--)for(let j=m;j>=0;j--){if(i===n)dp[i*cols+j]=m-j;else if(j===m)dp[i*cols+j]=n-i;else dp[i*cols+j]=Math.min(dp[(i+1)*cols+j+1]+(a[i]===b[j]?0:1.2),1+dp[(i+1)*cols+j],1+dp[i*cols+j+1]);}
 let i=0,j=0,anchors=[],matched=0;
 while(i<n&&j<m){let same=a[i]===b[j],v=dp[i*cols+j];if(Math.abs(v-dp[(i+1)*cols+j+1]-(same?0:1.2))<.002){if(same){anchors.push({i,j});matched++;}i++;j++;}else if(Math.abs(v-1-dp[(i+1)*cols+j])<.002)i++;else j++;}
 const match=matched/Math.max(n,m);if(match<.25)throw Error('Letra pouco compatível com o trecho. Confira se colou somente a parte presente no áudio.');
 const words=[];let estimated=0;
 const boundaries=[{i:-1,j:-1},...anchors,{i:n,j:m}];
 for(let k=1;k<boundaries.length;k++){
 const l=boundaries[k-1],r=boundaries[k],count=r.j-l.j-1;
 if(count){let from=old[l.i+1]?.start??old.at(-1).end,to=old[r.i-1]?.end??from;
 if(r.i===l.i+1){from=l.i<0?old[0].start:old[l.i].end;to=r.i===n?old.at(-1).end:old[r.i].start;}
 if(r.i<n)to=Math.min(to,old[r.i].start);if(l.i>=0)from=Math.max(from,old[l.i].end);
 if(to-from<.005*count)throw Error('Não há espaço confiável para inserir palavras entre '+(ref[l.j]||'início')+' e '+(ref[r.j]||'fim')+'. Ajuste a referência ou os tempos existentes.');
 for(let q=0;q<count;q++)words.push({text:ref[l.j+1+q],start:from+(to-from)*q/count,end:from+(to-from)*(q+1)/count});estimated+=count;
 }
 if(r.j<m)words.push({...old[r.i],text:ref[r.j]});
 }
 return {words,estimated,match:Math.round(match*100)};
}
