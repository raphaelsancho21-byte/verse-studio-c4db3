import {parseSubtitle,cleanFilename,rankReferences,alignSubtitle,fitCues} from './subtitle-engine.js';
export function setupSubtitleStudio({getMedia,commit,seek,pause,say,busy,setBusy}){
 const $=id=>document.getElementById(id);let rows=[],draft=[],results=[],fileName='',generation=0,referenceMatch=null;
 const status=s=>{$('subStatus').textContent=s;say(s);};
 const toggle=()=>{$('subApply').disabled=!draft.length;$('subSearch').disabled=!rows.length;$('subCompare').disabled=!rows.length;$('subOriginal').disabled=!rows.length;};
 function update(){
  $('subCount').textContent=rows.length?rows.length+' trechos · '+rows.at(-1).end.toFixed(2)+' s':'Nenhum SRT importado';
  $('subChanges').textContent=rows.length?draft.filter((r,i)=>r.text!==rows[i]?.text).length+' trechos modificados':'';
  const list=$('subRows');list.replaceChildren();
  draft.forEach((r,i)=>{
   const box=document.createElement('div');box.className='subtitle-row';if(r.text!==rows[i]?.text)box.classList.add('corrected');
   const time=document.createElement('button');time.type='button';time.className='cue-time';time.textContent=r.start.toFixed(2)+' – '+r.end.toFixed(2)+' s';time.title='Ir para este trecho';
   time.onclick=()=>{try{const media=getMedia();pause();seek(media.start+Math.max(0,r.start-origin(media)));}catch(e){status(e.message);}};
   const field=document.createElement('textarea');field.rows=2;field.value=r.text;field.setAttribute('aria-label','Texto do trecho '+(i+1));field.onchange=()=>{r.text=field.value.trim();box.classList.toggle('corrected',r.text!==rows[i]?.text);$('subChanges').textContent=draft.filter((x,j)=>x.text!==rows[j]?.text).length+' trechos modificados';};
   box.append(time,field);if(r.text!==rows[i]?.text){const original=document.createElement('small');original.textContent='Original: '+rows[i].text;box.append(original);}
   list.append(box);
  });toggle();
 }
 function origin(media){return $('subOrigin').value==='source'?media.in:0;}
 function compare(reference){
  if(!rows.length)return status('Importe o SRT primeiro.');
  const match=alignSubtitle(rows,reference);
  if(!match){draft=rows.map(r=>({...r}));update();status('Não encontrei correspondência confiável. Confira a música ou cole a letra correta.');return false;}
  if(match.ambiguous){draft=rows.map(r=>({...r}));update();status('Há trechos parecidos na referência. Nenhuma correção automática aplicada.');return false;}
  referenceMatch=match;draft=match.rows.map(x=>({...x}));update();
  status('Correspondência textual: '+Math.round(match.coverage*100)+'% · '+match.changed+' trechos corrigidos. Confira as alterações antes de aplicar.');return true;
 }
 $('subFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f||busy())return;
  const g=++generation;try{if(f.size>2000000)throw Error('Arquivo maior que 2 MB.');const next=parseSubtitle(await f.text());if(g!==generation)return;rows=next;draft=rows.map(x=>({...x}));fileName=f.name;referenceMatch=null;results=[];$('subResults').replaceChildren(new Option('Nenhuma referência selecionada',''));$('subReference').value='';let name='';try{name=cleanFilename(getMedia().name);}catch{}$('subQuery').value=name||cleanFilename(f.name);update();status('Legenda importada. Busque uma referência ou aplique os tempos originais.');if(name&&name.length>=3&&!/^\d+$/.test(name))$('subSearch').click();}catch(err){status(err.message);}
 };
 $('subSearch').onclick=async()=>{
  if(busy()||!rows.length)return;const q=$('subQuery').value.trim();if(!q)return status('Informe título/artista. O LRCLIB não pesquisa trechos cantados.');
  const g=++generation;setBusy(true);$('subSearch').disabled=true;
  try{
   status('Consultando LRCLIB…');
   const response=await fetch('/.netlify/functions/lyrics-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q}),signal:AbortSignal.timeout(18000)});const data=await response.json();if(!response.ok)throw Error(data.error||'LRCLIB indisponível.');
   if(g!==generation)return;
   const all=Array.isArray(data.results)?data.results:[],ranked=rankReferences(rows,all);
   results=ranked.concat(all.filter(c=>!ranked.some(x=>x.candidate===c)).map(candidate=>({candidate,match:null})));
   $('subResults').replaceChildren(new Option('Escolha a versão da música',''));results.forEach((x,i)=>$('subResults').add(new Option(x.candidate.title+' — '+x.candidate.artist+(x.match?' · '+Math.round(x.match.coverage*100)+'%':' · sem match'),String(i))));
   if(ranked.length&& !ranked[0].match.ambiguous && ranked[0].match.coverage>=.65 && (!ranked[1]||ranked[0].match.coverage-ranked[1].match.coverage>=.08||ranked[0].match.excerpt===ranked[1].match.excerpt)){
    $('subResults').value='0';$('subReference').value=ranked[0].candidate.lyrics;compare(ranked[0].candidate.lyrics);
   }else status(results.length?'Selecione a versão correta para comparar.':'Nenhum resultado. Cole a letra correta ou use outra pesquisa.');
  }catch(e){status(e.message);}finally{setBusy(false);toggle();}
 };
 $('subResults').onchange=()=>{const i=$('subResults').value;if(i==='')return;const item=results[Number(i)];if(!item)return;$('subReference').value=item.candidate.lyrics;compare(item.candidate.lyrics);};
 $('subCompare').onclick=()=>{const ref=$('subReference').value.trim();if(!ref)return status('Selecione uma referência ou cole a letra.');compare(ref);};
 $('subOriginal').onclick=()=>{draft=rows.map(r=>({...r}));referenceMatch=null;update();status('Texto original restaurado.');};
 $('subIdentify').onclick=()=>{if(!rows.length)return status('Importe um SRT primeiro.');const query=rows.slice(0,3).map(x=>x.text).join(' ').split(/\s+/).slice(0,16).join(' ');window.open('https://www.google.com/search?q='+encodeURIComponent(query+' letra música'),'_blank','noopener,noreferrer');status('Busca de identificação aberta. Informe o título encontrado no campo da música.');};
 $('subApply').onclick=()=>{try{if(busy())return;const media=getMedia(),fitted=fitCues(draft,media.duration,origin(media));if(!fitted.length)throw Error('Nenhuma legenda dentro do recorte da faixa.');commit(media,fitted,{fileName,timing:$('subTiming').value});status(fitted.length+' trechos na timeline. '+(draft.length-fitted.length)+' fora do recorte.');}catch(e){status(e.message);}};
 update();return {reset(){++generation;rows=[];draft=[];results=[];referenceMatch=null;fileName='';$('subQuery').value='';$('subReference').value='';$('subResults').replaceChildren(new Option('Nenhuma referência selecionada',''));update();}};
}
