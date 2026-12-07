// Validation before touching the timeline. No reconstructed or rescaled word times.
export function validatedWords(words,duration){
 if(!Number.isFinite(duration)||duration<=0||!Array.isArray(words)||!words.length)throw Error('Nenhuma palavra válida para sincronizar.');
 let end=0;
 return words.map((w,i)=>{
  if(typeof w.text!=='string'||!w.text.trim()||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>duration+.025||w.start<end-.001)throw Error('Tempos acústicos inválidos na palavra '+(i+1)+'.');
  end=w.end;
  return {...w};
 });
}
export function makeTimedGroups(words,semantic=[]){
 const flat=Array.isArray(semantic)?semantic.flatMap(l=>l.words||[]):[];
 const faithful=flat.length===words.length&&flat.every((w,i)=>w.text===words[i].text&&w.start===words[i].start&&w.end===words[i].end);
 const boundaries=new Set();if(faithful){let n=0;for(const l of semantic){n+=l.words.length;boundaries.add(n);}}
 const out=[];let group=[];
 function flush(){if(!group.length)return;out.push({text:group.map(w=>w.text).join(' '),start:group[0].start,end:group.at(-1).end,words:group});group=[];}
 for(let i=0;i<words.length;i++){
  const w=words[i],p=group.at(-1),len=group.map(x=>x.text).join(' ').length+w.text.length+1;
  // Preserve semantic boundaries, but never carry text across a substantial silence.
  if(p&&(boundaries.has(i)||w.start-p.end>.5||(!faithful&&(/[.!?;]$/.test(p.text)||len>48||group.length>=9))))flush();
  group.push(w);
 }flush();return out;
}
