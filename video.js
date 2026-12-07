import {findExcerpt} from './excerpt-match.js';
import {parseLrc,lrcTimeline} from './lrc-sync.js';
import {listProjects,saveProject,openProject,deleteProject} from './projects.js';
import {retimeLyrics} from './lyric-retime.js';
import {webFetch,audioEffects,finalizeVideo} from './web.js';
import {FONTS,STYLES,normalizeStyle,paintLyrics} from './typography.js';
import {addFontOptions,setupDesign} from './design-controls.js';
const $=id=>document.getElementById(id),canvas=$('canvas'),ctx=canvas.getContext('2d'),LANES=[['text','Texto'],['video','Vídeo 1'],['video2','Vídeo 2'],['audio','Áudio 1'],['audio2','Áudio 2']],LEFT=94;
let playGeneration=0,starting=false,masterId=null;
let assets=[],clips=[],selected=null,time=0,playing=false,recording=false,px=65,snap=true,filter='all',history=[],future=[],last=0,ac=null,mix=null,raf=0;
const uid=()=>crypto.randomUUID(),clone=x=>JSON.parse(JSON.stringify(x)),say=x=>$('status').textContent=x,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),length=()=>Math.max(0,...clips.map(c=>c.start+c.duration)),asset=id=>assets.find(a=>a.id===id),chosen=()=>clips.find(c=>c.id===selected),fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+(t%60).toFixed(2).padStart(5,'0');
const design=setupDesign({checkpoint,render,draw,pause,clips:()=>clips,chosen,recording:()=>recording,say});
function snapshot(){return {clips:clone(clips),design:clone(design.settings)};}
function checkpoint(){history.push(snapshot());if(history.length>50)history.shift();future=[];}
function restore(stack,other){
  if(recording||!stack.length)return;
  pause();other.push(snapshot());
  const saved=stack.pop();
  clips=saved.clips;design.restore(saved.design);
  selected=null;render();
}
function download(blob,name){let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}
async function importFiles(files){if(recording||projectBusy)return;importing++;try{for(const f of files){let kind=f.type.split('/')[0];if(!['audio','video','image'].includes(kind)){let ext=f.name.split('.').pop().toLowerCase();kind=/^(mp3|wav|m4a|aac|ogg|flac|opus)$/.test(ext)?'audio':/^(mp4|webm|mov|mkv|m4v)$/.test(ext)?'video':/^(png|jpe?g|webp|gif|bmp)$/.test(ext)?'image':kind;}if(!['audio','video','image'].includes(kind)){say('Formato não reconhecido: '+f.name);continue;}let url=URL.createObjectURL(f),a={id:uid(),name:f.name,kind,url,file:f,duration:5};try{if(kind==='image'){let im=new Image();im.src=url;await im.decode();a.image=im;}else{let el=document.createElement(kind);el.preload='metadata';el.src=url;await new Promise((res,rej)=>{let timer=setTimeout(()=>rej(Error('Tempo limite')),15000);el.onloadedmetadata=()=>{clearTimeout(timer);res()};el.onerror=()=>{clearTimeout(timer);rej(Error('Formato incompatível'))};});a.duration=el.duration;el.removeAttribute('src');el.load();if(!Number.isFinite(a.duration)||a.duration<=0)throw Error('Duração inválida');}assets.push(a);}catch(e){URL.revokeObjectURL(url);say(f.name+': '+e.message);}}renderAssets();}finally{importing--;}}
function renderAssets(){$('emptyMedia').hidden=assets.length>0;$('assets').replaceChildren();for(const a of assets.filter(a=>filter==='all'||a.kind===filter)){let row=document.createElement('div');row.className='asset';row.draggable=true;row.ondragstart=e=>e.dataTransfer.setData('text/plain',a.id);let name=document.createElement('span');name.textContent=a.name;name.title=a.name;let d=document.createElement('small');d.textContent=fmt(a.duration);let b=document.createElement('button');b.textContent='+';b.onclick=()=>addAsset(a);row.append(name,d,b);$('assets').append(row);}}
function compatible(a,lane){return a.kind==='audio'?lane.startsWith('audio'):lane.startsWith('video');}
function addAsset(a,lane=a.kind==='audio'?'audio':'video',start=null){if(recording||!compatible(a,lane))return;pause();checkpoint();let end=Math.max(0,...clips.filter(c=>c.lane===lane).map(c=>c.start+c.duration));let c={id:uid(),asset:a.id,lane,start:start??end,duration:a.duration,in:0,x:0,y:0,scale:1,rotation:0,opacity:1,volume:1};clips.push(c);selected=c.id;render();}
function addText(text='Seu texto',start=time,duration=3){let c={id:uid(),lane:'text',text,start,duration,in:0,x:0,y:0,scale:1,rotation:0,opacity:1,volume:0,color:'#ffffff',size:80,style:design.settings.style,font:design.settings.font,layout:design.settings.layout};clips.push(c);return c;}
function render(){time=clamp(time,0,length());renderTimeline();inspector();draw();}
function renderTimeline(){let max=Math.max(15,Math.ceil(length()+5));$('tracks').style.width=(LEFT+max*px)+'px';$('tracks').style.setProperty('--px',px+'px');$('ruler').replaceChildren();let step=px<35?5:px<70?2:1;for(let i=0;i<=max;i+=step){let el=document.createElement('span');el.className='tick';el.style.left=(LEFT+i*px)+'px';el.textContent=fmt(i).slice(0,5);$('ruler').append(el);}$('lanes').replaceChildren();for(let [lane,label] of LANES){let el=document.createElement('div');el.className='lane';el.dataset.lane=lane;let name=document.createElement('div');name.className='laneLabel';name.textContent=label;el.append(name);el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();let a=asset(e.dataTransfer.getData('text/plain'));if(a)addAsset(a,lane,Math.max(0,(e.clientX-el.getBoundingClientRect().left-LEFT)/px));};el.onclick=e=>{if(e.target===el){selected=null;seek((e.clientX-el.getBoundingClientRect().left-LEFT)/px);inspector();renderTimeline();}};for(let c of clips.filter(c=>c.lane===lane)){let b=document.createElement('div');b.className='clip '+(lane.startsWith('audio')?'audio':lane==='text'?'text':'')+(c.id===selected?' selected':'');b.style.left=(LEFT+c.start*px)+'px';b.style.width=Math.max(3,c.duration*px)+'px';let name=document.createElement('span');name.textContent=c.text||asset(c.asset)?.name||'Mídia ausente';let l=document.createElement('i'),r=document.createElement('i');l.className='handle left';r.className='handle right';b.append(name,l,r);b.onpointerdown=e=>drag(e,c,b,e.target===l?'left':e.target===r?'right':'move');el.append(b);}$('lanes').append(el);}updateClock();}
function drag(e,c,b,mode){if(recording||e.button!==0)return;e.stopPropagation();pause();selected=c.id;inspector();showRight('props');document.querySelectorAll('.clip.selected').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');let old=clone(c),x=e.clientX,y=e.clientY,changed=false;b.setPointerCapture(e.pointerId);const quant=v=>snap?Math.round(v*10)/10:v;b.onpointermove=ev=>{let delta=(ev.clientX-x)/px;if(!changed&&Math.abs(ev.clientX-x)<3&&Math.abs(ev.clientY-y)<3)return;if(!changed){checkpoint();changed=true;}let a=asset(c.asset),max=a&&a.kind!=='image'?a.duration:36000;if(mode==='move'){let next=Math.max(0,quant(old.start+delta));if(snap){for(let q of clips.filter(q=>q.id!==c.id)){for(let edge of [q.start,q.start+q.duration]){if(Math.abs(next-edge)<8/px)next=edge;if(Math.abs(next+c.duration-edge)<8/px)next=Math.max(0,edge-c.duration);}}}c.start=next;}else if(mode==='left'){let d=clamp(quant(delta),-Math.min(old.start,old.in),old.duration-.1);c.start=old.start+d;c.in=old.in+d;c.duration=old.duration-d;if(c.lane==='text')sliceTextClip(c,old,d,old.duration);}else{c.duration=clamp(quant(old.duration+delta),.1,max-old.in);if(c.lane==='text')sliceTextClip(c,old,0,c.duration);}b.style.left=(LEFT+c.start*px)+'px';b.style.width=Math.max(3,c.duration*px)+'px';draw();};b.onpointerup=ev=>{b.onpointermove=null;b.onpointerup=null;b.onpointercancel=null;if(mode==='move'&&changed){let lane=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.lane')?.dataset.lane,a=asset(c.asset);if(lane&&a&&compatible(a,lane))c.lane=lane;}render();};b.onpointercancel=()=>{b.onpointermove=null;render();};}

function sliceWords(text,words,oldDuration,from,to){
 const tokens=String(text||'').trim().split(/\s+/).filter(Boolean);
 const timed=Array.isArray(words)&&words.length===tokens.length&&words.every(w=>Number.isFinite(w.start)&&Number.isFinite(w.end));
 const source=timed?words:tokens.map((text,i)=>({text,start:i*oldDuration/tokens.length,end:(i+1)*oldDuration/tokens.length}));
 const result=source.filter(w=>w.start<to&&w.end>from).map(w=>({...w,start:Math.max(0,w.start-from),end:Math.min(to-from,w.end-from)}));
 return {text:result.map(w=>w.text).join(' '),words:result};
}
function sliceTextClip(clip,old,from,to){
 Object.assign(clip,sliceWords(old.text,old.words,old.duration,from,to));
 if(old.originalLyrics)clip.originalLyrics=sliceWords(old.originalLyrics.text,old.originalLyrics.words,old.duration,from,to);
}

function inspector(){let c=chosen(),p=$('properties');p.replaceChildren();$('selection').textContent=c?(c.text||asset(c.asset)?.name||'Clipe'):'Nenhum clipe';if(!c)return;function field(label,key,type='number',step='.01',min=null,max=null){let l=document.createElement('label'),i=document.createElement(type==='textarea'?'textarea':'input');l.textContent=label;if(type!=='textarea')i.type=type;i.value=c[key];if(type==='number'){i.step=step;if(min!==null)i.min=min;if(max!==null)i.max=max;}i.onchange=()=>{if(recording)return;pause();let v=type==='number'?Number(i.value):i.value;if(type==='number'&&!Number.isFinite(v))return;if(min!==null)v=Math.max(min,v);if(max!==null)v=Math.min(max,v);checkpoint();c[key]=v;if(key==='text'){delete c.words;delete c.originalLyrics;delete c.translationLanguage;}let a=asset(c.asset);if(a&&a.kind!=='image'){c.in=clamp(c.in,0,Math.max(0,a.duration-.1));c.duration=clamp(c.duration,.1,Math.max(.1,a.duration-c.in));}render();};l.append(i);p.append(l);}field('Início na timeline (s)','start','number','.01',0);field('Duração (s)','duration','number','.01',.1);if(c.lane!=='text'&&asset(c.asset)?.kind!=='image')field('Início na mídia (s)','in','number','.01',0);if(c.lane==='text'){field('Texto','text','textarea');if(c.words?.length){let lab=document.createElement('label');lab.textContent='Sincronização individual (início em ms no trecho)';let pick=document.createElement('select'),ms=document.createElement('input'),apply=document.createElement('button');c.words.forEach((w,i)=>pick.add(new Option(w.text||String(i+1),i)));ms.type='number';ms.step='10';const refresh=()=>ms.value=Math.round(c.words[+pick.value].start*1000);pick.onchange=refresh;refresh();apply.textContent='Ajustar palavra';apply.onclick=()=>{if(recording)return;let i=+pick.value,v=Number(ms.value)/1000;if(!Number.isFinite(v))return;let lo=i?c.words[i-1].start:0,hi=Math.min(c.words[i+1]?.start??c.duration,c.words[i].end??c.duration);pause();checkpoint();c.words[i].start=clamp(v,lo,Math.max(lo,hi));refresh();draw();say('Tempo da palavra ajustado.');};lab.append(pick,ms,apply);p.append(lab);}field('Cor','color','color');field('Tamanho','size','number','1',10,400);let st=document.createElement('select');for(const [id,style] of Object.entries(STYLES))st.add(new Option(style.name,id));st.value=normalizeStyle(c.style);st.onchange=()=>design.applyTheme(st.value,true);let styleLabel=document.createElement('label');styleLabel.textContent='Modelo deste trecho';styleLabel.append(st);p.append(styleLabel);
    const fontSelect=document.createElement('select');
    addFontOptions(fontSelect);
    fontSelect.value=Object.hasOwn(FONTS,c.font)?c.font:'auto';
    fontSelect.onchange=()=>{
      if(recording)return;
      pause();checkpoint();c.font=fontSelect.value;render();
    };
    const fontLabel=document.createElement('label');
    fontLabel.textContent='Fonte deste trecho';
    fontLabel.append(fontSelect);p.append(fontLabel);}if(!c.lane.startsWith('audio')){field('Posição X (%)','x','number','1',-200,200);field('Posição Y (%)','y','number','1',-200,200);field('Escala','scale','number','.05',.05,5);field('Rotação (°)','rotation','number','1',-360,360);field('Opacidade','opacity','number','.05',0,1);}if(c.lane!=='text'&&asset(c.asset)?.kind!=='image')field('Volume','volume','number','.05',0,1);}
const players=new Map();
function player(c){let p=players.get(c.id),a=asset(c.asset);if(!a||a.kind==='image')return null;if(p&&p.asset!==a.id){p.el.pause();p.node?.disconnect();p.gain?.disconnect();players.delete(c.id);p=null;}if(!p){let el=document.createElement(a.kind);el.src=a.url;el.preload='auto';el.playsInline=true;el.onseeked=()=>{if(!playing)draw();};el.onloadeddata=()=>{if(!playing)draw();};p={el,asset:a.id};players.set(c.id,p);}if(ac&&!p.node){p.node=ac.createMediaElementSource(p.el);p.gain=ac.createGain();p.node.connect(p.gain);p.gain.connect(ac.destination);p.gain.connect(mix);}return p;}
function audioMaster(){return clips.filter(c=>c.lane.startsWith('audio')&&asset(c.asset)?.kind==='audio'&&time>=c.start&&time<c.start+c.duration).sort((a,b)=>a.lane.localeCompare(b.lane)||a.start-b.start)[0]||clips.find(c=>asset(c.asset)?.kind==='video'&&time>=c.start&&time<c.start+c.duration);}
function synchronize(){const master=audioMaster();let active=new Set();for(let c of clips){let a=asset(c.asset);if(!a||a.kind==='image'||time<c.start||time>=c.start+c.duration)continue;let p=player(c);if(!p)continue;active.add(c.id);let target=c.in+time-c.start;if(p.el.readyState>=1&&!p.el.seeking&&(!playing||c.id!==master?.id||masterId!==c.id)&&Math.abs(p.el.currentTime-target)>(playing?.12:.025))p.el.currentTime=target;if(p.gain){p.gain.gain.value=c.volume;p.el.volume=1;}else p.el.volume=c.volume;if(playing&&p.el.paused&&!p.pending){p.pending=true;p.el.play().catch(()=>{}).finally(()=>{p.pending=false;});}if(!playing&&!p.el.paused)p.el.pause();}for(let [id,p] of players){if(!active.has(id))p.el.pause();if(!clips.some(c=>c.id===id)){p.node?.disconnect();p.gain?.disconnect();p.el.removeAttribute('src');p.el.load();players.delete(id);}}}
function draw(){
  let wordOffset=0,phraseOffset=0;for(const clip of clips.filter(c=>c.lane==='text').sort((a,b)=>a.start-b.start)){clip.wordOffset=wordOffset;clip.phraseOffset=phraseOffset++;wordOffset+=String(clip.text||'').trim().split(/\s+/).filter(Boolean).length;}
  const previewOnly=!clips.length && !recording;
  $('previewMode').textContent=previewOnly?'Amostra do modelo':'Composição do projeto';
  synchronize();
  const w=canvas.width,h=canvas.height;
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,w,h);
  if(previewOnly) drawSample(w,h);
  for(const lane of ['video','video2','text']){
    for(const c of clips.filter(c=>c.lane===lane&&time>=c.start&&time<c.start+c.duration)){
      ctx.save();
      ctx.globalAlpha=c.opacity;
      ctx.translate(w*(.5+c.x/100),h*(.5+c.y/100));
      ctx.rotate(c.rotation*Math.PI/180);
      ctx.scale(c.scale,c.scale);
      if(lane==='text') paintLyrics(ctx,{...c,duo:design.settings.duo,retro:design.settings.retro,layout:c.layout??design.settings.layout},w,h,time-c.start);
      else {
        const a=asset(c.asset), im=a?.kind==='image'?a.image:players.get(c.id)?.el;
        const iw=im?.videoWidth||im?.naturalWidth, ih=im?.videoHeight||im?.naturalHeight;
        if(iw&&ih&&(a.kind==='image'||im.readyState>=2)){
          const fit=Math.min(w/iw,h/ih);
          ctx.drawImage(im,-iw*fit/2,-ih*fit/2,iw*fit,ih*fit);
        }
      }
      ctx.restore();
    }
  }
  design.paint(ctx,w,h);
  updateClock();
}

function drawSample(w,h){
  const {style,font}=design.settings;
  const u=Math.min(w,h)/1080;
  const accent='#b5a3ff';
  const gradient=ctx.createRadialGradient(w*.68,h*.40,0,w*.62,h*.48,Math.max(w,h)*.68);
  gradient.addColorStop(0,accent+'57');
  gradient.addColorStop(.6,'#1c1a35');
  gradient.addColorStop(1,'#0c0d19');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,w,h);
  ctx.save();
  ctx.translate(w*.5,h*.5);
  ctx.rotate(-.22);
  ctx.strokeStyle=accent+'35';
  ctx.lineWidth=u*1.5;
  for(let ring=0;ring<10;ring++){
    ctx.beginPath();
    ctx.ellipse(0,0,(310+ring*65)*u,(110+ring*38)*u,0,0,Math.PI*2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(w*.5,h*.5);
  const sample={duo:design.settings.duo,retro:design.settings.retro,start:0,text:'O som vira luz',size:116,duration:4,scale:1,style,font,layout:design.settings.layout,color:'#ffffff'};
  paintLyrics(ctx,sample,w,h,3.8);
  ctx.restore();
}
function updateClock(){$('clock').textContent=fmt(time)+' / '+fmt(length());$('seek').max=length();$('seek').value=time;$('cursor').style.left=(LEFT+time*px)+'px';}
function seek(t){time=clamp(t,0,length());masterId=null;for(const c of clips){const p=players.get(c.id);if(p&&time>=c.start&&time<c.start+c.duration&&p.el.readyState>=1)p.el.currentTime=c.in+time-c.start;}draw();}
function hasPlayableMedia(){return clips.some(c=>['video','audio'].includes(asset(c.asset)?.kind));}
async function setupAudio(){if(!ac){ac=new AudioContext();mix=ac.createMediaStreamDestination();}await ac.resume();}
function frame(now){if(!playing)return;const delta=Math.max(0,(now-last)/1000);last=now;const master=audioMaster(),p=master&&players.get(master.id);if(master){if(masterId!==master.id){masterId=null;synchronize();masterId=master.id;}if(p&&p.el.readyState>=2&&!p.el.seeking&&!p.el.paused){time=clamp(master.start+p.el.currentTime-master.in,master.start,master.start+master.duration);}else if(p?.el.ended){time=master.start+master.duration;}}else{masterId=null;time+=delta;const next=clips.filter(c=>['audio','video'].includes(asset(c.asset)?.kind)&&c.start>=time-delta&&c.start<time).sort((a,b)=>a.start-b.start)[0];if(next)time=next.start;}time=Math.min(length(),time);if(time>=length()){if(!recording)draw();else updateClock();pause();return;}draw();raf=requestAnimationFrame(frame);}
async function play(){if(!length()||playing||starting)return;starting=true;const generation=++playGeneration;try{if(time>=length())time=0;if(hasPlayableMedia())await setupAudio();if(generation!==playGeneration)return;cancelAnimationFrame(raf);masterId=null;playing=true;last=performance.now();$('play').textContent='Ⅱ';draw();raf=requestAnimationFrame(frame);}finally{if(generation===playGeneration)starting=false;}}
function pause(){++playGeneration;starting=false;masterId=null;playing=false;cancelAnimationFrame(raf);$('play').textContent='▶';for(let p of players.values())p.el.pause();}
$('files').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';importFiles(files);};$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();importFiles(e.dataTransfer.files);};document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderAssets();});
$('addText').onclick=()=>{if(recording)return;pause();checkpoint();selected=addText().id;render();showRight('props');};$('play').onclick=()=>{if(recording)return;(playing||starting)?pause():play().catch(e=>say(e.message));};$('start').onclick=()=>{if(!recording){pause();seek(0);}};$('end').onclick=()=>{if(!recording){pause();seek(Math.max(0,length()-.001));}};$('seek').oninput=e=>{if(!recording)seek(+e.target.value);};$('ruler').onclick=e=>{if(!recording)seek((e.clientX-$('ruler').getBoundingClientRect().left-LEFT)/px);};$('ratio').onchange=e=>{if(recording)return;[canvas.width,canvas.height]=e.target.value.split('x').map(Number);draw();};$('zoom').oninput=e=>{px=+e.target.value;renderTimeline();};$('snap').onclick=()=>{snap=!snap;$('snap').classList.toggle('active',snap);$('snap').setAttribute('aria-pressed',snap);};
$('split').onclick=()=>{let c=chosen();if(recording||!c||time<=c.start+.05||time>=c.start+c.duration-.05)return say('Posicione o cursor dentro do clipe selecionado.');pause();checkpoint();let d=time-c.start,n={...c,id:uid(),start:time,in:c.in+d,duration:c.duration-d};if(c.lane==='text'){const old=clone(c);sliceTextClip(c,old,0,d);sliceTextClip(n,old,d,old.duration);n.in=0;}c.duration=d;clips.push(n);selected=n.id;render();};$('delete').onclick=()=>{if(recording||!chosen())return;pause();checkpoint();clips=clips.filter(c=>c.id!==selected);selected=null;render();};$('undo').onclick=()=>restore(history,future);$('redo').onclick=()=>restore(future,history);
let projectId=null,lastSaved='',savePending=null,projectBusy=false,saveFailed=false,importing=0;
const projectState=()=>({version:2,name:$('projectName').value.trim()||'Projeto sem título',ratio:$('ratio').value,design:clone(design.settings),assets:assets.map(({id,name,kind,duration})=>({id,name,kind,duration})),clips:clone(clips),zoom:px,snap,exportFormat:$('exportFormat').value});
const workBusy=()=>recording||asWorking||translating||importing>0||$('lyrics').disabled||$('reviseLyrics').disabled||$('referenceApply').disabled;
function saveLabel(s){$('saveState').textContent=s;}
async function flushProject(force=false){
 if(savePending){await savePending;return flushProject(force);}
 if(!force&&!projectId&&!assets.length&&!clips.length)return;
 const state=projectState(),key=JSON.stringify(state);if(key===lastSaved&&!saveFailed)return;
 projectId??=uid();const id=projectId,media=assets.slice();saveLabel('Salvando…');
 savePending=(async()=>{try{await saveProject({...state,id,updated:Date.now()},media);lastSaved=key;saveFailed=false;saveLabel('Salvo neste dispositivo');}catch(e){saveFailed=true;saveLabel('Falha ao salvar');throw e;}})();
 try{await savePending;}finally{savePending=null;}
}
function clearComposition(){pause();for(const p of players.values()){p.el.pause();p.node?.disconnect();p.gain?.disconnect();p.el.removeAttribute('src');p.el.load();}players.clear();for(const a of assets)URL.revokeObjectURL(a.url);assets=[];clips=[];selected=null;history=[];future=[];time=0;asInvalidate();transcriptionCache.clear();}
async function showProjects(){const list=$('projectList');list.replaceChildren();for(const p of await listProjects()){
 const row=document.createElement('div'),info=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small'),open=document.createElement('button'),del=document.createElement('button');row.className='projectRow';info.className='projectInfo';name.textContent=p.name;detail.textContent=new Date(p.updated).toLocaleString('pt-BR')+' · '+p.clips.length+' clipes · '+p.assets.length+' mídias';info.append(name,detail);open.textContent=p.id===projectId?'Atual':'Abrir';open.disabled=p.id===projectId;open.onclick=()=>switchProject(p.id);del.textContent='Excluir';del.disabled=p.id===projectId;del.onclick=async()=>{if(projectBusy||!confirm('Excluir '+p.name+' deste dispositivo?'))return;try{await deleteProject(p.id);await showProjects();}catch(e){say(e.message);}};row.append(info,open,del);list.append(row);}
 if(!list.children.length)list.textContent='Nenhum projeto salvo ainda.';
}
async function switchProject(id){if(projectBusy||workBusy())return say('Aguarde a operação atual terminar.');projectBusy=true;let loaded=[];try{
 await flushProject();let result=id?await openProject(id):null;
 if(result){for(let i=0;i<result.project.assets.length;i++){const a=result.project.assets[i],file=result.files[i],url=URL.createObjectURL(file);const item={...a,file,url};loaded.push(item);if(a.kind==='image'){const im=new Image();im.src=url;await im.decode();item.image=im;}}}
 clearComposition();projectId=id;lastSaved='';saveFailed=false;
 if(result){const p=result.project;assets=loaded;loaded=[];clips=p.clips;design.restore(p.design);$('projectName').value=p.name;$('ratio').value=p.ratio;px=p.zoom||65;snap=p.snap!==false;$('exportFormat').value=p.exportFormat||'mp4';lastSaved=JSON.stringify(projectState());saveLabel('Salvo neste dispositivo');}
 else{design.restore({});$('projectName').value='Projeto sem título';$('ratio').value='1920x1080';px=65;snap=true;saveLabel('Novo projeto');}
 $('zoom').value=px;$('snap').classList.toggle('active',snap);$('snap').setAttribute('aria-pressed',snap);$('ratio').onchange({target:$('ratio')});renderAssets();render();$('projectsDialog').close();say(id?'Projeto restaurado com todas as mídias.':'Novo projeto criado.');
 }catch(e){for(const a of loaded)URL.revokeObjectURL(a.url);say(e.message);alert(e.message);}finally{projectBusy=false;}}
$('save').onclick=async()=>{if(projectBusy||recording)return;try{await flushProject(true);say('Composição salva com suas mídias.');}catch(e){say('Não foi possível salvar: '+e.message);}};
$('load').onclick=async()=>{if(projectBusy||workBusy())return say('Aguarde a operação atual terminar.');pause();try{await flushProject();await showProjects();$('projectsDialog').showModal();}catch(e){say(e.message);}};
$('closeProjects').onclick=()=>$('projectsDialog').close();$('newProject').onclick=()=>switchProject(null);$('legacyProject').onclick=()=>{$('projectsDialog').close();$('projectFile').click();};
$('backupProject').onclick=()=>{const p=projectState();download(new Blob([JSON.stringify({...p,version:1},null,2)],{type:'application/json'}),(p.name.replace(/[^\p{L}\p{N} _-]/gu,'_')||'verse')+'.json');say('JSON exportado. Para transferir, guarde também as mídias originais.');};
setInterval(()=>{if(!projectBusy&&!workBusy()&&!savePending&&!saveFailed)flushProject().catch(e=>say('Autosave: '+e.message));},2000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!projectBusy&&!workBusy())flushProject().catch(()=>{});});
window.addEventListener('beforeunload',e=>{if(savePending||saveFailed||((projectId||assets.length||clips.length)&&JSON.stringify(projectState())!==lastSaved)){e.preventDefault();e.returnValue='';}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();$('save').click();}});
$('projectFile').onchange=async e=>{try{if(recording||!e.target.files.length)return;let j=JSON.parse(await e.target.files[0].text());if(recording)return;if(j.version!==1||!Array.isArray(j.clips)||!Array.isArray(j.assets))throw Error('Projeto inválido');let mapping=new Map();for(let a of j.assets){let current=assets.find(x=>x.name===a.name&&x.kind===a.kind&&Math.abs(x.duration-a.duration)<.2);if(!current)throw Error('Importe o arquivo original antes de abrir: '+a.name);mapping.set(a.id,current.id);}pause();await flushProject();projectId=null;lastSaved='';history=[];future=[];design.restore(j.design);if(typeof j.name==='string')$('projectName').value=j.name;clips=j.clips.map(c=>({...c,style:c.lane==='text'?normalizeStyle(c.style):c.style,asset:c.asset?mapping.get(c.asset):undefined}));if(['1920x1080','1080x1920','1080x1080'].includes(j.ratio)){$('ratio').value=j.ratio;$('ratio').onchange({target:$('ratio')});}selected=null;seek(0);render();say('Projeto antigo importado.');await flushProject(true);}catch(e){say(e.message);}finally{e.target.value='';}};

const transcriptionCache=new Map();
const progress=(step,message)=>{$('recognitionProgress').value=step;$('recognitionStage').textContent=message;say(message);};
$('lyrics').onclick=async()=>{
 let c=chosen();if(!asset(c?.asset)||asset(c.asset)?.kind==='image')c=clips.find(x=>x.lane.startsWith('audio'))||clips.find(x=>asset(x.asset)?.kind==='video');
 let a=asset(c?.asset);if(recording||!a||a.kind==='image')return say('Adicione áudio ou vídeo à timeline.');
 let b=$('lyrics');if(b.disabled)return;b.disabled=true;pause();
 const original={id:c.id,asset:c.asset,start:c.start,in:c.in,duration:c.duration},lang=$('lang').value,mode=$('recognitionMode').value,phrases=$('phraseMode').value;
 const key=JSON.stringify([a.id,c.in,c.duration,lang,mode,phrases]);
 try{
 let j=transcriptionCache.get(key);
 if(j){progress(3,'Usando transcrição em cache…');}
 else{
 progress(1,'Preparando áudio com FFmpeg nativo…');
 let f;
 try{let r=await fetch('/api/local-audio?'+new URLSearchParams({start:String(c.in),duration:String(c.duration)}),{method:'POST',headers:{'X-Verse-Local':'1','Content-Type':'application/octet-stream'},body:a.file});if(!r.ok||!r.headers.get('content-type')?.includes('audio/mpeg'))throw Error('FFmpeg local indisponível');f=new File([await r.blob()],'verse.mp3',{type:'audio/mpeg'});}
 catch(e){progress(1,'FFmpeg nativo indisponível; usando versão do navegador…');const {processAudio}=await import('./web.js');f=await processAudio(a.file,['-ss',String(c.in),'-t',String(c.duration)],{mono:true,bitrate:'64k'});}
 progress(2,'Enviando áudio e aguardando reconhecimento Groq…');
 let r=await webFetch('/api/transcribe',{body:f,onStage:message=>progress(2,message),headers:{'X-Verse-Language':lang,'X-Verse-Mode':mode,'X-Verse-Prepared':'1','X-Verse-Phrases':phrases}});j=await r.json();if(!r.ok)throw Error(j.error);
 if(!j.warning)transcriptionCache.set(key,j);if(transcriptionCache.size>20)transcriptionCache.delete(transcriptionCache.keys().next().value);
 }
 if(recording||!clips.includes(c)||Object.keys(original).some(k=>c[k]!==original[k]))throw Error('O clipe mudou durante o reconhecimento. Tente novamente.');
 progress(3,'Montando letras sincronizadas…');pause();checkpoint();clips=clips.filter(x=>x.lyricSource!==c.id);
 for(let l of j.lines){let start=Math.max(0,l.start),end=Math.min(c.duration,l.end);if(end>start){let t=addText(l.text,c.start+start,end-start);t.lyricSource=c.id;t.words=(l.words||[]).map(w=>({...w,start:w.start-start,end:w.end-start}));}}
 render();progress(4,j.lines.length+' trechos gerados.'+(j.warning?' '+j.warning:''));
 }catch(e){progress(0,e.message);}finally{b.disabled=false;}
};
$('export').onclick=async()=>{
  const duration=length();
  if(recording)return;
  if(!duration)return say('Adicione um clipe à timeline para exportar.');
  const format=$('exportFormat').value;
  if(!canvas.captureStream||!window.MediaRecorder)return say('Exportação não suportada pelo navegador.');
  let stream,rec,timer,failed=false;
  function finish(){
    clearInterval(timer);
    if(stream) for(const track of stream.getVideoTracks()) track.stop();
    recording=false;
    design.setRecording(false);
    $('export').disabled=false;
    $('exportFormat').disabled=false;
    $('ratio').disabled=false;
  }
  try{
    pause();
    recording=true;
    design.setRecording(true);
    $('export').disabled=true;
    $('exportFormat').disabled=true;
    $('ratio').disabled=true;
    const withAudio=hasPlayableMedia();
    if(withAudio)await setupAudio();
    await design.ready();
    seek(0);
    stream=canvas.captureStream(30);
    if(withAudio)for(const track of mix.stream.getAudioTracks())stream.addTrack(track);
    const mimeType=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
    rec=new MediaRecorder(stream,mimeType?{mimeType,videoBitsPerSecond:12000000}:{});
    const chunks=[];
    rec.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    rec.onerror=()=>{
      failed=true;
      pause();finish();
      say('Falha ao gravar o vídeo.');
    };
    rec.onstop=async()=>{
      if(failed)return;
      clearInterval(timer);
      for(const track of stream.getVideoTracks())track.stop();
      const raw=new Blob(chunks,{type:'video/webm'});
      chunks.length=0;
      try{
        if(!raw.size)return say('O navegador não gerou dados para o vídeo.');
        say('Finalizando '+format.toUpperCase()+'…');
        download(await finalizeVideo(raw,duration,format),'verse-video.'+format);
        say('Exportação '+format.toUpperCase()+' concluída.');
      }catch{
        download(raw,'verse-video-recuperacao.webm');
        say('A conversão falhou. Foi salva uma cópia de recuperação em WebM.');
      }finally{
        finish();
      }
    };
    rec.start(500);
    await play();
    say('Gravando 0%. Mantenha esta aba aberta.');
    timer=setInterval(()=>{
      if(rec.state!=='recording')return;
      if(!playing)rec.stop();
      else say('Gravando '+Math.min(99,Math.floor(time/duration*100))+'%. Mantenha esta aba aberta.');
    },250);
  }catch(error){
    failed=true;
    pause();
    if(rec?.state==='recording')rec.stop();
    finish();
    say(error.message);
  }
};
document.addEventListener('keydown',e=>{if(recording||['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(e.target.tagName))return;if(e.code==='Space'){e.preventDefault();$('play').click();}else if(e.key==='Delete')$('delete').click();else if(e.ctrlKey&&e.key==='z'){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click();}else if(e.key.toLowerCase()==='s'&&!e.ctrlKey)$('split').click();});

$('saveKey').onclick=async()=>{let key=$('apiKey').value.trim();if(!key)return say('Informe uma chave Groq.');let r=await webFetch('/api/settings',{body:JSON.stringify({groq:key})});if(r.ok){$('apiKey').value='';say('Chave Groq salva neste navegador.');}else say('Não foi possível salvar a chave.');};
const leftPanels={
  media:['Sua mídia','Importe arquivos e adicione à timeline.'],
  text:['Modelos de letras','Aplique um modelo a todas as letras do projeto.'],
  mark:['Marca-d’água','Aparece sobre qualquer modelo e no vídeo exportado.']
};
function showLeft(name){
  document.querySelectorAll('[data-left]').forEach(e=>e.hidden=e.dataset.left!==name);
  const [title,description]=leftPanels[name];
  $('leftTitle').textContent=title;
  $('leftDescription').textContent=description;
  for(const button of document.querySelectorAll('[data-section]')){
    const active=button.dataset.section===name;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',active);
  }
}
function showRight(name){if(name!=='audio')$('asPlayer')?.pause();document.querySelectorAll('[data-right]').forEach(e=>e.hidden=e.dataset.right!==name);document.querySelectorAll('[data-right-tab]').forEach(b=>b.classList.toggle('active',b.dataset.rightTab===name));}
document.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>{let n=b.dataset.section;if(Object.hasOwn(leftPanels,n))showLeft(n);else showRight(n);});
document.querySelectorAll('[data-right-tab]').forEach(b=>b.onclick=()=>showRight(b.dataset.rightTab));$('openStyles').onclick=()=>showLeft('text');showLeft('media');showRight('ai');
const feedback=new MutationObserver(()=>{$('aiFeedback').textContent=$('status').textContent;});feedback.observe($('status'),{childList:true,characterData:true,subtree:true});
const asDefs=[['speed','Velocidade',.5,2,.01,1,'×'],['pitch','Tonalidade',-12,12,1,0,' st'],['volume','Volume',-24,12,1,0,' dB'],['bass','Graves',-12,12,1,0,' dB'],['treble','Agudos',-12,12,1,0,' dB'],['reverb','Eco ambiente',0,1,.05,0,''],['fadein','Fade in',0,10,.1,0,' s'],['fadeout','Fade out',0,10,.1,0,' s']];
let asCache=null,asURL='',asWorking=false;const asInputs={};
function asSay(s){$('asStatus').textContent=s;say(s)}
function asInvalidate(){asCache=null;if(asURL){$('asPlayer').pause();$('asPlayer').removeAttribute('src');$('asPlayer').load();URL.revokeObjectURL(asURL);asURL='';}}
for(const [k,label,min,max,step,def,unit] of asDefs){let row=document.createElement('label'),head=document.createElement('span'),val=document.createElement('output'),input=document.createElement('input');head.className='as-label';head.append(document.createTextNode(label),val);input.type='range';Object.assign(input,{min,max,step,value:def});asInputs[k]=input;val.textContent=def+unit;input.oninput=()=>{val.textContent=Number(input.value).toFixed(step<.1?2:step<1?1:0)+unit;asInvalidate()};row.append(head,input);$('asControls').append(row)}
function asPreset(name){let p={normal:{},slow:{speed:.8,pitch:-3},sped:{speed:1.25,pitch:3},night:{speed:1.3,pitch:5},deep:{pitch:-5,bass:4},space:{speed:.8,pitch:-3,reverb:.65}}[name]||{};for(const [k,,,,,def] of asDefs){asInputs[k].value=p[k]??def;asInputs[k].oninput()}}
document.querySelectorAll('[data-as]').forEach(b=>b.onclick=()=>asPreset(b.dataset.as));$('asReset').onclick=()=>asPreset('normal');$('asImport').onclick=()=>$('files').click();
async function asTask(action){if(recording||asWorking)return;let c=chosen(),a=asset(c?.asset);if(!a||a.kind!=='audio')return asSay('Selecione um clipe de áudio.');asWorking=true;pause();$('asPlayer').pause();let controls=[...Object.values(asInputs),...document.querySelectorAll('[data-as]'),...['asImport','asPreview','audioApply','asDownload','asReset','asLyricSync'].map($)];controls.forEach(x=>x.disabled=true);try{let params=Object.fromEntries(asDefs.map(([k])=>[k,Number(asInputs[k].value)])),key=JSON.stringify([a.id,c.in,c.duration,params]),original=JSON.stringify([c.asset,c.in,c.duration,c.start]);asSay('Processando áudio com FFmpeg nativo…');let f;if(asCache?.key===key)f=asCache.file;else{f=await audioEffects(a.file,params,c.duration,c.in);asCache={key,file:f};}if(action==='preview'){if(asURL)URL.revokeObjectURL(asURL);asURL=URL.createObjectURL(f);$('asPlayer').src=asURL;$('asPlayer').play().catch(()=>{});asSay('Prévia pronta.');}else if(action==='download'){download(f,f.name);asSay('MP3 pronto.');}else{if(recording||!clips.includes(c)||original!==JSON.stringify([c.asset,c.in,c.duration,c.start]))throw Error('O clipe mudou durante o processamento.');let before=assets.length;await importFiles([f]);if(assets.length===before)throw Error('Falha ao carregar áudio processado.');if(recording||!clips.includes(c)||original!==JSON.stringify([c.asset,c.in,c.duration,c.start]))throw Error('O clipe mudou durante o processamento.');checkpoint();const count=retimeLyrics(clips,c,params.speed,$('asLyricSync').value);c.asset=assets.at(-1).id;c.in=0;c.duration=assets.at(-1).duration;render();asPreset('normal');asSay('Áudio aplicado. '+(count?count+' trechos de letras sincronizados automaticamente.':params.speed===1?'Velocidade mantida; tempos preservados.':'Nenhuma letra ajustada. Confira o modo de sincronização.'));}}catch(e){asSay(e.message)}finally{controls.forEach(x=>x.disabled=false);asWorking=false;}}
$('asPreview').onclick=()=>asTask('preview');$('audioApply').onclick=()=>asTask('apply');$('asDownload').onclick=()=>asTask('download');
function shiftLyrics(list,ms){if(recording||!list.length)return say('Selecione ou gere letras primeiro.');if(!Number.isFinite(ms)||Math.abs(ms)>2000)return say('Informe um ajuste entre -2000 e 2000 ms.');pause();checkpoint();for(const c of list)c.start=Math.max(0,c.start+ms/1000);render();say('Sincronização ajustada sem alterar as frases.');}
$('syncAll').onclick=()=>shiftLyrics(clips.filter(c=>c.lane==='text'),Number($('syncMs').value));$('syncClip').onclick=()=>shiftLyrics([chosen()].filter(c=>c?.lane==='text'),Number($('syncMs').value));
$('syncAuto').onclick=async()=>{if(recording)return;const c=chosen(),source=clips.find(x=>x.id===c?.lyricSource),a=asset(source?.asset);if(!c||c.lane!=='text'||!a)return say('Selecione uma letra gerada a partir do áudio, de preferência vocais separados.');const original=c.start;let decoder;try{pause();decoder=new AudioContext();const audio=await decoder.decodeAudioData(await a.file.arrayBuffer());const data=audio.getChannelData(0),sr=audio.sampleRate,base=source.in+c.start-source.start;const rms=t=>{let start=Math.max(0,Math.round(t*sr)),end=Math.min(data.length,start+Math.round(sr*.02)),sum=0;for(let i=start;i<end;i++)sum+=data[i]*data[i];return Math.sqrt(sum/Math.max(1,end-start));};let values=Array.from({length:21},(_,i)=>rms(base+i*.02)),peak=Math.max(...values),threshold=Math.max(.003,peak*.15);let k=values.findIndex((x,i)=>x>=threshold&&values[i+1]>=threshold);if(k<2||peak<.006)return say('Nenhum início posterior confiável encontrado. Use o ajuste manual.');if(!clips.includes(c)||c.start!==original||recording)return;shiftLyrics([c],k*20);}catch(e){say('Não foi possível analisar o áudio: '+e.message);}finally{decoder?.close();}};

let translating=false;
function translationBusy(active){translating=active;$('translateLyrics').disabled=active;$('restoreLyrics').disabled=active;$('translateLyrics').textContent=active?'Traduzindo…':'Traduzir todas as letras';}
$('translateLyrics').onclick=async()=>{
 if(recording||translating)return;
 let list=clips.filter(c=>c.lane==='text'&&c.text.trim()).sort((a,b)=>a.start-b.start);
 if(!list.length)return say('Gere ou adicione letras na timeline primeiro.');
 pause();translationBusy(true);
 const target=$('translationLanguage').value;
 const source=list.map(c=>({id:c.id,text:c.text,start:c.start,duration:c.duration,original:c.originalLyrics?.text??c.text,words:clone(c.words||[]),originalWords:clone(c.originalLyrics?.words??c.words??[])}));
 try{
 let result=[];
 for(let i=0;i<source.length;i+=40){let batch=source.slice(i,i+40);say('Traduzindo letras '+(i+1)+'–'+(i+batch.length)+' de '+source.length+'…');let r=await webFetch('/api/translate-lyrics',{body:JSON.stringify({lines:batch.map(c=>c.original),target})}),j=await r.json();if(!r.ok)throw Error(j.error);result.push(...j.lines);}
 if(recording||source.some(x=>{let c=clips.find(y=>y.id===x.id);return !c||c.text!==x.text||c.start!==x.start||c.duration!==x.duration;}))throw Error('A timeline mudou durante a tradução. Tente novamente.');
 pause();checkpoint();source.forEach((x,i)=>{let c=clips.find(y=>y.id===x.id);c.originalLyrics={text:x.original,words:x.originalWords};c.text=result[i];c.translationLanguage=target;let words=c.text.split(/\s+/);c.words=words.map((text,k)=>({text,start:k*c.duration/words.length,end:(k+1)*c.duration/words.length}));});
 render();say('Tradução aplicada a '+source.length+' trechos. Áudio e tempos dos clipes preservados.');
 }catch(e){say(e.message);}finally{translationBusy(false);}
};
$('restoreLyrics').onclick=()=>{if(recording||translating)return;let list=clips.filter(c=>c.originalLyrics);if(!list.length)return say('Não há letras traduzidas para restaurar.');pause();checkpoint();for(let c of list){c.text=c.originalLyrics.text;c.words=c.originalLyrics.words;delete c.originalLyrics;delete c.translationLanguage;}render();say('Letras originais restauradas.');};

$('reviseLyrics').onclick=async()=>{
  if(recording||$('reviseLyrics').disabled)return;
  const source=clips.filter(clip=>clip.lane==='text'&&clip.words?.length
    && clip.words.map(word=>word.text).join(' ')===clip.text && !clip.originalLyrics)
    .sort((a,b)=>a.start-b.start)
    .map(clip=>({clip,text:clip.text,words:clip.words}));
  if(!source.length)return say('Gere letras sincronizadas para revisar a ortografia.');
  const button=$('reviseLyrics');
  button.disabled=true;
  pause();
  say('Revisando a ortografia das letras…');
  try{
    const revised=[];
    for(let i=0;i<source.length;i+=35){
      const batch=source.slice(i,i+35);
      const response=await webFetch('/api/generate',{body:JSON.stringify({lines:batch.map(({text,words})=>({text,words}))})});
      const result=await response.json();
      if(!response.ok||result.warning)throw Error(result.error||result.warning);
      revised.push(...result.scenes);
    }
    if(recording||source.some(({clip,text,words})=>!clips.includes(clip)||clip.text!==text||clip.words!==words)){
      throw Error('As letras mudaram durante a revisão. Tente novamente.');
    }
    const changes=source.flatMap(({clip,text},i)=>revised[i].text===text?[]:[[clip,revised[i]]]);
    if(!changes.length)return say('A revisão não encontrou correções ortográficas.');
    pause();checkpoint();
    for(const [clip,line] of changes){
      clip.text=line.text;
      clip.words=line.words;
    }
    render();
    say('Ortografia revisada em '+changes.length+' trecho(s). Tempos preservados.');
  }catch(error){say(error.message);}
  finally{button.disabled=false;}
};

$('referenceApply').onclick=async()=>{
 if(projectBusy||workBusy())return say('Aguarde a operação atual.');
 const ref=$('referenceLyrics').value.trim(),status=$('referenceStatus'),button=$('referenceApply');
 const all=clips.filter(c=>c.lane==='text'&&c.words?.length),pick=chosen();
 const sources=new Set(all.map(c=>c.lyricSource||null));
 const sourceId=pick?.lane==='text'?pick.lyricSource||null:pick?.id;
 const target=sources.has(sourceId)?all.filter(c=>(c.lyricSource||null)===sourceId):sources.size===1?all:[];
 if(!ref||!target.length){status.textContent='Gere letras e selecione a faixa correspondente; cole a referência.';return;}
 if(target.some(c=>c.originalLyrics)){status.textContent='Restaure a letra original antes de corrigir.';return;}
 target.sort((a,b)=>a.start-b.start);
 const before=JSON.stringify(clips),old=target.flatMap(c=>c.words.map(w=>({text:w.text,start:c.start+w.start,end:c.start+w.end}))).sort((a,b)=>a.start-b.start);
 if(old.some(w=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.end<=w.start)){status.textContent='Há palavras com tempos inválidos. Ajuste os tempos primeiro.';return;}
 pause();button.disabled=true;status.textContent='Alinhando palavras e organizando frases com IA…';
 try{
 const r=await webFetch('/api/reference-revise',{body:JSON.stringify({words:old,reference:ref})}),data=await r.json();if(!r.ok)throw Error(data.error);
 if(recording||JSON.stringify(clips)!==before)throw Error('A composição mudou. Tente novamente.');
 if(!confirm('Compatibilidade: '+data.match+'%. '+data.estimated+' palavra(s) com tempo estimado. Substituir '+target.length+' trechos por '+data.lines.length+' trechos? Você pode desfazer.')){status.textContent='Cancelado; nada alterado.';return;}
 const next=data.lines.map(l=>{const mid=(l.start+l.end)/2;const base=target.reduce((best,c)=>Math.abs(c.start+c.duration/2-mid)<Math.abs(best.start+best.duration/2-mid)?c:best,target[0]);return {...clone(base),id:uid(),text:l.text,start:l.start,duration:l.end-l.start,in:0,words:l.words.map(w=>({...w,start:w.start-l.start,end:w.end-l.start}))};});
 pause();checkpoint();clips=clips.filter(c=>!target.includes(c)).concat(next);selected=null;render();status.textContent='Corrigido: '+next.length+' trechos. '+data.estimated+' tempos estimados; confira a prévia.';say(status.textContent);
 }catch(e){status.textContent=e.message;say(e.message);}finally{button.disabled=false;}
};


function compactLrcLines(lines){
 const result=[];
 for(const l of lines){let group=[];const flush=()=>{if(!group.length)return;result.push({text:group.map(w=>w.text).join(' '),start:group[0].start,end:group.at(-1).end,words:group});group=[];};
 for(const w of l.words||[]){const previous=group.at(-1),text=group.map(x=>x.text).join(' ');if(previous&&(w.start-previous.end>.42||/[.!?;]$/.test(previous.text)||((text.length+w.text.length>48||group.length>=9)&&!(/^[A-Z]{2,}$/.test(previous.text)&&/^[A-Z]{2,}$/.test(w.text)))))flush();group.push(w);}flush();}
 return result;
}
let lrcAutomaticBusy=false;
let lrcResults=[];
const lrcStatus=message=>$('lrcStatus').textContent=message;
$('lrcSearch').onclick=async()=>{const q=$('lrcQuery').value.trim();if(!q)return lrcStatus('Informe o nome da música e artista.');const b=$('lrcSearch');b.disabled=true;try{lrcStatus('Buscando no LRCLIB…');const r=await fetch('/.netlify/functions/lyrics-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q}),signal:AbortSignal.timeout(16000)});const data=await r.json();if(!r.ok)throw Error(data.error||'Falha na busca.');lrcResults=data.results||[];$('lrcResults').replaceChildren(new Option('Selecione a versão',''));lrcResults.forEach((x,i)=>$('lrcResults').add(new Option(`${x.title} — ${x.artist} (${Math.round(x.duration||0)}s${x.synced?' · sincronizada':''})`,String(i))));if(lrcResults.length)$('lrcResults').value='0';lrcResetPicker();lrcStatus(lrcResults.length?`${lrcResults.length} resultado(s). Confira a versão.`:'Nenhuma letra encontrada.');}catch(e){lrcStatus(e.message);}finally{b.disabled=false;}};
const selectedLrc=()=>$('lrcResults').value===''?null:lrcResults[Number($('lrcResults').value)];
const lrcPicker=document.createElement('select'),lrcFilter=document.createElement('input'),lrcAnchor=document.createElement('input'),lrcLabel=document.createElement('label'),lrcHint=document.createElement('p');
lrcFilter.placeholder='Buscar frase inicial (ex.: Tell me how you hate me)';lrcFilter.setAttribute('aria-label','Buscar frase inicial');lrcPicker.setAttribute('aria-label','Frase inicial do recorte');lrcAnchor.type='number';lrcAnchor.min='0';lrcAnchor.step='0.01';lrcAnchor.value='0';lrcLabel.textContent='Quando a frase começa no áudio importado (s)';lrcLabel.append(lrcAnchor);lrcHint.className='muted';lrcHint.textContent='Escolha a ocorrência certa da frase. Se ela começa logo no início do áudio, deixe 0. Ajuste a velocidade abaixo.';
const lrcWrap=document.createElement('div');lrcWrap.append(lrcFilter,lrcPicker,lrcLabel,lrcHint);$('lrcOrigin').closest('label').before(lrcWrap);
let lrcRows=[],lrcChosen=null;
const acousticText=document.createElement('textarea'),acousticButton=document.createElement('button'),acousticFill=document.createElement('button'),acousticLabel=document.createElement('p');
acousticLabel.textContent='Alinhamento acústico experimental · use somente a letra exata do recorte. Uma frase por linha. Funciona melhor com vocais isolados.';
acousticLabel.className='muted';acousticText.rows=6;acousticText.placeholder='Cole a letra exata cantada neste áudio';acousticFill.textContent='Preencher pelo trecho LRCLIB';acousticFill.className='wide';acousticButton.textContent='Alinhar trecho exato (sem Whisper)';acousticButton.className='wide primary';lrcWrap.append(acousticLabel,acousticText,acousticFill,acousticButton);
acousticFill.textContent='Visualizar letra de referência';
acousticFill.onclick=()=>{const x=selectedLrc();if(!x)return lrcStatus('Selecione a música encontrada.');acousticText.value=x.lyrics||parseLrc(x.synced||'').filter(r=>r.text).map(r=>r.text).join('\n');lrcStatus(acousticText.value?'Letra copiada para consulta. O sistema identifica o recorte antes de alinhar.':'Letra indisponível.');};
acousticButton.onclick=async()=>{
 if(projectBusy||workBusy()||lrcAutomaticBusy||acousticButton.disabled)return;
 const c=chosen(),a=c&&asset(c.asset),lines=acousticText.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(!c?.lane.startsWith('audio')||!a?.file||!lines.length)return lrcStatus('Selecione o áudio e cole somente a letra cantada no recorte.');
 if(c.duration>90||lines.join(' ').split(/\s+/).length>Math.ceil(c.duration*7+3))return lrcStatus('Letra longa demais para este recorte. Retire as partes não cantadas.');
 if(!confirm('Confirma que esta é exatamente a letra cantada no áudio, do início ao fim?'))return;
 const before=JSON.stringify(c);lrcAutomaticBusy=true;acousticButton.disabled=true;$('lrcApply').disabled=true;pause();
 try{
 lrcStatus('Alinhando a letra diretamente com a voz, sem Whisper...');
 const q=new URLSearchParams({start:String(c.in||0),duration:String(c.duration),lines:JSON.stringify(lines)});
 const response=await fetch('/api/local-align?'+q,{method:'POST',headers:{'X-Verse-Local':'1','Content-Type':'application/octet-stream'},body:a.file,signal:AbortSignal.timeout(1030000)});
 const data=await response.json();if(!response.ok)throw Error('Alinhador local: '+(data.error||response.status));
 const words=data.lines?.flatMap(l=>l.words)||[];
 if(!words.length||words.some((w,i)=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>c.duration+.03||(i&&w.start<words[i-1].start)))throw Error('Tempos acústicos inválidos.');
 let groups=compactLrcLines(data.lines);
 if(!groups.length)throw Error('Nenhuma frase válida.');
 if(projectBusy||recording||!clips.includes(c)||JSON.stringify(c)!==before)throw Error('A faixa mudou durante a análise.');
 pause();checkpoint();clips=clips.filter(t=>t.lyricSource!==c.id);
 for(const l of groups){const t=addText(l.text,c.start+l.start,l.end-l.start);t.lyricSource=c.id;t.words=l.words.map(w=>({...w,start:w.start-l.start,end:w.end-l.start}));}
 render();lrcStatus('Alinhamento local concluído. Confira a prévia; sem validação independente do Whisper.');
 }catch(e){lrcStatus(e.message);}finally{lrcAutomaticBusy=false;acousticButton.disabled=false;$('lrcApply').disabled=false;}
};

const lrcNorm=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function lrcRefreshPicker(){const q=lrcNorm(lrcFilter.value);lrcPicker.replaceChildren(new Option('Escolha a frase inicial (opcional)',''));lrcRows.forEach((row,i)=>{if(!q||lrcNorm(row.text).includes(q))lrcPicker.add(new Option(fmt(row.start)+' · '+row.text,String(i)));});if(lrcChosen!==null&&Array.from(lrcPicker.options).some(o=>o.value===String(lrcChosen)))lrcPicker.value=String(lrcChosen);}
function lrcResetPicker(){lrcRows=parseLrc(selectedLrc()?.synced||'').filter(r=>r.text);lrcChosen=null;lrcFilter.value='';lrcAnchor.value='0';$('lrcOrigin').value='0';lrcRefreshPicker();}
function lrcAdjustOrigin(){if(lrcChosen===null)return;const speed=Number($('lrcSpeed').value),at=Number(lrcAnchor.value);if(!(speed>0)||!(at>=0))return;const origin=lrcRows[lrcChosen].start-at*speed;$('lrcOrigin').value=String(Math.max(0,origin));if(origin<0)lrcStatus('A frase escolhida implicaria início antes da música original. Confira os valores.');}
lrcFilter.oninput=lrcRefreshPicker;lrcPicker.onchange=()=>{lrcChosen=lrcPicker.value===''?null:Number(lrcPicker.value);lrcAdjustOrigin();};lrcAnchor.oninput=lrcAdjustOrigin;$('lrcSpeed').oninput=lrcAdjustOrigin;$('lrcOrigin').oninput=()=>{lrcChosen=null;lrcPicker.value='';};$('lrcResults').onchange=lrcResetPicker;

$('lrcCopy').onclick=()=>{const x=selectedLrc();if(!x)return lrcStatus('Escolha uma música.');$('referenceLyrics').value=x.lyrics||'';lrcStatus('Letra copiada. Recorte apenas o trecho usado antes de corrigir.');};
$('lrcApply').textContent='Identificar recorte e sincronizar automaticamente';
$('lrcApply').onclick=async()=>{
 if(projectBusy||workBusy()||lrcAutomaticBusy||acousticButton.disabled)return;
 const x=selectedLrc(),c=chosen(),a=c&&asset(c.asset);
 if(!x||!c?.lane.startsWith('audio')||!a?.file)return lrcStatus('Selecione a música encontrada e o áudio na timeline.');
 if(c.duration>90)return lrcStatus('Modo automático: use recortes de até 90 segundos.');
 const reference=x.lyrics||parseLrc(x.synced||'').filter(r=>r.text).map(r=>r.text).join(' ');
 if(!reference.trim())return lrcStatus('Letra indisponível.');
 if(clips.some(t=>t.lyricSource===c.id)&&!confirm('Substituir as letras vinculadas somente após validar o novo alinhamento?'))return;
 const before=JSON.stringify(c),check=()=>{if(projectBusy||recording||!clips.includes(c)||JSON.stringify(c)!==before)throw Error('A faixa mudou durante a análise.');};
 lrcAutomaticBusy=true;$('lrcApply').disabled=true;acousticButton.disabled=true;pause();
 try{
 lrcStatus('1/4 · Preparando o áudio real...');
 const q=new URLSearchParams({start:String(c.in||0),duration:String(c.duration)});
 const audio=await fetch('/api/local-audio?'+q,{method:'POST',headers:{'X-Verse-Local':'1','Content-Type':'application/octet-stream'},body:a.file,signal:AbortSignal.timeout(150000)});
 if(!audio.ok)throw Error('FFmpeg local não conseguiu preparar o recorte.');
 const f=new File([await audio.blob()],'verse.mp3',{type:'audio/mpeg'});
 lrcStatus('2/4 · Reconhecendo os vocais com Groq...');
 const response=await webFetch('/api/observe-vocals',{body:f,headers:{'X-Verse-Language':$('lang').value}});
 const obs=await response.json();if(!response.ok)throw Error(obs.error);
 let match,observed=obs.words;
 try{match=findExcerpt(observed,reference);}catch(first){
   lrcStatus('Poucas palavras reconhecidas. Tentando novamente com áudio acelerado para melhorar o reconhecimento...');
   const {processAudio}=await import('./web.js');
   const retry=await processAudio(f,['-af','atempo=1.25'],{mono:true,bitrate:'64k'});
   const rr=await webFetch('/api/observe-vocals',{body:retry,headers:{'X-Verse-Language':$('lang').value}});
   const alt=await rr.json();if(!rr.ok)throw Error(alt.error);
   observed=alt.words.map(w=>({...w,start:w.start*1.25,end:w.end*1.25}));
   try{match=findExcerpt(observed,reference);}catch{throw Error('Não foi possível identificar o recorte automaticamente ('+obs.words.length+' / '+observed.length+' palavras reconhecidas). Cole apenas a letra cantada no campo de referência e use Alinhar trecho exato.');}
 }check();
 acousticText.value=match.text;lrcStatus('3/4 · Trecho identificado. Alinhando cada palavra pela voz...');
 if(match.text.split(/\s+/).length>Math.ceil(c.duration*8+4))throw Error('O trecho identificado contém palavras demais para a duração do áudio. Nenhuma letra alterada.');
 q.set('lines',JSON.stringify([match.text]));
 const ar=await fetch('/api/local-align?'+q,{method:'POST',headers:{'X-Verse-Local':'1','Content-Type':'application/octet-stream'},body:a.file,signal:AbortSignal.timeout(1030000)});
 const data=await ar.json();if(!ar.ok)throw Error('Alinhador local: '+(data.error||'HTTP '+ar.status));
 check();const words=data.lines?.flatMap(l=>l.words)||[];
 if(!words.length||words.some((w,i)=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>c.duration+.03||(i&&w.start<words[i-1].start)))throw Error('Tempos acústicos inválidos.');
 // Independent observations must agree with acoustic timestamps, including both ends.
 const errors=match.anchors.map(([i,j])=>Math.abs(observed[i].start-words[j-match.start]?.start));
 const ordered=errors.slice().sort((a,b)=>a-b);
 if(errors.some(e=>!Number.isFinite(e))||errors[0]>.85||errors.at(-1)>.85||ordered[Math.floor(ordered.length/2)]>.45||ordered[Math.floor((ordered.length-1)*.9)]>1)throw Error('Os dois reconhecedores discordam dos tempos. Timeline anterior preservada.');
 lrcStatus('4/4 · Recuperando os cortes inteligentes...');
 const sr=await webFetch('/api/segment-timed',{body:JSON.stringify({words})}),seg=await sr.json();if(!sr.ok)throw Error(seg.error);
 const lines=seg.lines;if(!lines?.length)throw Error('Segmentação vazia.');
 check();pause();checkpoint();clips=clips.filter(t=>t.lyricSource!==c.id);
 for(const l of lines){const t=addText(l.text,c.start+l.start,l.end-l.start);t.lyricSource=c.id;t.words=l.words.map(w=>({...w,start:w.start-l.start,end:w.end-l.start}));}
 render();lrcStatus('Sincronização concluída com validação cruzada. Confira a prévia.');
 }catch(e){lrcStatus(e.message);}finally{lrcAutomaticBusy=false;$('lrcApply').disabled=false;acousticButton.disabled=false;}
};

design.sync();
render();
listProjects().then(items=>{if(items.length&&!assets.length&&!clips.length&&!projectId&&!$('projectsDialog').open){showProjects().then(()=>{if(!assets.length&&!clips.length&&!projectId&&!$('projectsDialog').open)$('projectsDialog').showModal();}).catch(e=>say(e.message));}}).catch(e=>say('Armazenamento local indisponível: '+e.message));
