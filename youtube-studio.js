import {videoId,captionRows,clipCaptions} from './youtube-captions.js';
let apiPromise;
function iframeApi(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 if(apiPromise)return apiPromise;
 apiPromise=new Promise((resolve,reject)=>{
 const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.referrerPolicy='strict-origin-when-cross-origin';
 const previous=window.onYouTubeIframeAPIReady;
 const fail=()=>{clearTimeout(timer);script.remove();apiPromise=null;reject(Error('Player do YouTube indisponível.'));};
 const timer=setTimeout(fail,15000);
 window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);try{previous?.();}finally{resolve(window.YT);}};script.onerror=fail;document.head.append(script);
 });return apiPromise;
}
export function setupYouTube({addLines,pause,say}){
 const $=id=>document.getElementById(id),dialog=$('ytDialog'),status=t=>$('ytStatus').textContent=t;
 const keyName='verse.youtube.key';let player=null,selected=null,rows=[],choices=[],timer=0,generation=0,preview=false,ready=false;
 const range=()=>({start:Number($('ytStart').value),end:Number($('ytEnd').value),offset:Number($('ytOffset').value)});
 const stop=()=>{preview=false;try{player?.pauseVideo?.();}catch{}clearInterval(timer);timer=0;};
 function setReady(value){ready=value;for(const id of ['ytSetStart','ytSetEnd','ytPreview','ytStop'])$(id).disabled=!value;}
 setReady(false);
 function seconds(s){const m=String(s||'').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0;}
 async function metadata(id){const key=localStorage.getItem(keyName);if(!key)return null;const p=new URLSearchParams({part:'snippet,contentDetails,status',id,key});const r=await fetch('https://www.googleapis.com/youtube/v3/videos?'+p,{signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok)throw Error(j.error?.message||'Metadados indisponíveis.');return j.items?.[0]||null;}
 function errorMessage(code){return ({2:'ID inválido.',5:'Falha de reprodução HTML5.',100:'Vídeo removido, privado ou indisponível.',101:'O proprietário não permite reprodução incorporada.',150:'O proprietário não permite reprodução incorporada.',153:'Identificação do player bloqueada. Confira os Shields do Brave para este site.'})[code]||'Vídeo indisponível no player.';}
 function resetLyrics(){rows=[];choices=[];$('ytLyricsResults').replaceChildren(new Option('Selecione a letra',''));$('ytLine').textContent='Nenhuma letra selecionada';}
 function setRows(value){rows=value;$('ytLine').textContent=rows.length?'Legenda pronta · '+rows.length+' linhas':'Nenhuma legenda sincronizada';}
 async function selectVideo(item){
  const n=++generation;stop();setReady(false);resetLyrics();selected=item;if(player){player.destroy();player=null;}$('ytMount').replaceChildren();$('ytTitle').textContent=item.title;$('ytSong').value=item.title.replace(/\([^)]*(official|lyrics|video|audio)[^)]*\)/gi,'').replace(/\[[^\]]*\]/g,'').replace(/\b(?:official (?:music )?video|official audio|lyrics video|lyric video)\b/gi,'').trim();$('ytStart').value=0;$('ytEnd').value=16;$('ytOffset').value=0;status('Consultando vídeo…');
  $('ytExternal').href='https://www.youtube.com/watch?v='+item.id;$('ytExternal').hidden=false;
  let meta=null;try{meta=await metadata(item.id);}catch(e){if(n===generation)status(e.message);}if(n!==generation||!dialog.open)return;
  if(meta){item.title=meta.snippet?.title||item.title;selected=item;$('ytTitle').textContent=item.title;$('ytSong').value=item.title.replace(/\([^)]*(official|lyrics|video|audio)[^)]*\)/gi,'').replace(/\[[^\]]*\]/g,'').trim();const d=seconds(meta.contentDetails?.duration);if(d>0)$('ytEnd').value=Math.min(16,d);if(meta.status?.embeddable===false){$('ytMount').textContent='Este vídeo não permite reprodução em outros sites.';status('Escolha outra versão da música. Você ainda pode buscar as letras.');return;}}
  status('Carregando player…');
  try{const YT=await iframeApi();if(n!==generation||!dialog.open)return;
   $('ytMount').replaceChildren();const node=document.createElement('iframe');node.title=item.title;node.referrerPolicy='strict-origin-when-cross-origin';node.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';node.allowFullscreen=true;
   const params=new URLSearchParams({enablejsapi:'1',origin:location.origin,playsinline:'1',controls:'1',cc_load_policy:'1'});node.src='https://www.youtube.com/embed/'+item.id+'?'+params;$('ytMount').append(node);
   player=new YT.Player(node,{events:{onReady:e=>{if(n!==generation)return;const d=e.target.getDuration();if(d>0)$('ytEnd').value=Math.min(16,d);setReady(true);status('Player pronto. Selecione o trecho e busque a letra.');},onError:e=>{if(n===generation){stop();setReady(false);status(errorMessage(e.data)+' (código '+e.data+'). Você pode buscar outra versão ou abrir no YouTube.');}},onStateChange:e=>{if(e.data===0)stop();}}});
  }catch(e){if(n===generation)status(e.message);}
 }
 $('openYouTube').onclick=()=>{pause();dialog.showModal();$('ytKeyState').textContent=localStorage.getItem(keyName)?'Chave salva neste navegador.':'Informe a chave para pesquisar; links diretos não precisam dela.';};
 $('ytClose').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{++generation;stop();setReady(false);$('ytExternal').hidden=true;if(player){player.destroy();player=null;}selected=null;resetLyrics();$('ytTitle').textContent='Nenhum vídeo selecionado';});
 $('ytSaveKey').onclick=()=>{const k=$('ytKey').value.trim();if(!k)return status('Informe a chave YouTube Data API v3.');localStorage.setItem(keyName,k);$('ytKey').value='';$('ytKeyState').textContent='Chave salva neste navegador.';};
 $('ytClearKey').onclick=()=>{localStorage.removeItem(keyName);$('ytKeyState').textContent='Chave removida.';};
 $('ytSearch').onclick=async()=>{
  const query=$('ytQuery').value.trim(),id=videoId(query);if(id){await selectVideo({id,title:'Vídeo '+id});return;}
  const key=localStorage.getItem(keyName);if(!query||!key)return status('Digite a música e salve sua chave do YouTube, ou cole um link.');
  const n=++generation,btn=$('ytSearch');btn.disabled=true;status('Pesquisando no YouTube…');
  try{const params=new URLSearchParams({part:'snippet',type:'video',q:query,maxResults:'10',videoEmbeddable:'true',videoSyndicated:'true',key});if($('ytOnlyCC').checked)params.set('videoCaption','closedCaption');
   const r=await fetch('https://www.googleapis.com/youtube/v3/search?'+params,{signal:AbortSignal.timeout(15000)}),j=await r.json();if(!r.ok)throw Error(j.error?.message||'Falha na pesquisa.');
   if(n!==generation||!dialog.open)return;
   const list=$('ytResults');list.replaceChildren();for(const v of j.items||[]){if(!videoId(v.id?.videoId))continue;const b=document.createElement('button'),title=document.createElement('strong'),channel=document.createElement('small');b.className='yt-result';title.textContent=v.snippet.title;channel.textContent=v.snippet.channelTitle;b.append(title,channel);b.onclick=()=>selectVideo({id:v.id.videoId,title:v.snippet.title});list.append(b);}
   status(list.children.length?'Escolha um vídeo.':'Nenhum resultado. Tente desativar o filtro de legendas.');
  }catch(e){if(n===generation)status(e.message);}finally{btn.disabled=false;}
 };
 $('ytFindLyrics').onclick=async()=>{
  const query=$('ytSong').value.trim(),n=generation;if(!query)return status('Informe o título e o artista.');const b=$('ytFindLyrics');b.disabled=true;status('Buscando letras sincronizadas…');
  try{const r=await fetch('/.netlify/functions/lyrics-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(16000)}),j=await r.json();if(!r.ok)throw Error(j.error||'Busca falhou.');if(n!==generation)return;choices=(j.results||[]).filter(x=>x.synced);$('ytLyricsResults').replaceChildren(new Option('Selecione a versão correta',''));choices.forEach((x,i)=>$('ytLyricsResults').add(new Option(x.title+' — '+x.artist+' ('+Math.round(x.duration||0)+'s)',i)));rows=[];status(choices.length?'Escolha a versão correta da letra.':'Nenhuma letra sincronizada encontrada. Importe SRT, VTT ou LRC.');}catch(e){status(e.message);}finally{b.disabled=false;}
 };
 $('ytLyricsResults').onchange=()=>{const v=$('ytLyricsResults').value;setRows(v===''?[]:captionRows(choices[+v]?.synced,'lrc',choices[+v]?.duration||Infinity));};
 $('ytCaptionFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const format=f.name.split('.').pop().toLowerCase();if(!['lrc','srt','vtt'].includes(format)||f.size>2000000)throw Error('Use SRT, VTT ou LRC de até 2 MB.');setRows(captionRows(await f.text(),format));status(rows.length?'Legendas importadas.':'Arquivo sem legendas válidas.');}catch(e){status(e.message);}finally{e.target.value='';}};
 $('ytSetStart').onclick=()=>{if(ready&&player?.getCurrentTime)$('ytStart').value=player.getCurrentTime().toFixed(2);};
 $('ytSetEnd').onclick=()=>{if(ready&&player?.getCurrentTime)$('ytEnd').value=player.getCurrentTime().toFixed(2);};
 function tick(){if(!player?.getCurrentTime)return;const t=player.getCurrentTime(),{end,offset}=range();$('ytClock').textContent=t.toFixed(2)+' s';const active=rows.filter(r=>t>=r.start+offset&&t<r.end+offset);$('ytLine').textContent=active.map(r=>r.text).join('\n')||' ';if(preview&&t>=end)stop();}
 $('ytPreview').onclick=()=>{try{const {start,end}=range(),d=player?.getDuration?.();if(!ready||!player?.seekTo||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||(d>0&&end>d+.1))throw Error('Selecione um vídeo e um intervalo válido.');stop();preview=true;player.seekTo(start,true);player.playVideo();timer=setInterval(tick,100);}catch(e){status(e.message);}};
 $('ytStop').onclick=stop;
 $('ytAdd').onclick=()=>{try{const {start,end,offset}=range(),d=player?.getDuration?.();if(d>0&&end>d+.1)throw Error('O fim ultrapassa a duração do vídeo.');const lines=clipCaptions(rows,start,end,offset);if(!lines.length)throw Error('Nenhuma legenda nesse intervalo.');addLines(lines,{title:selected?.title||'Legenda',duration:end-start});stop();dialog.close();say(lines.length+' linhas adicionadas. Importe uma mídia autorizada para exportar com áudio.');}catch(e){status(e.message);}};
}
