import {duoSettings} from './duo.js';
import {retroSettings} from './retro.js';
import {DEFAULT_STYLE,FONTS,STYLES,normalizeStyle} from './typography.js';
import {DEFAULT_WATERMARK,WATERMARK_POSITIONS,watermarkSettings,loadWatermarkImage,paintWatermark} from './watermark.js';

export function addFontOptions(select) {
  for (const [id,[label]] of Object.entries(FONTS)) select.add(new Option(label,id));
}

export function setupDesign({checkpoint,render,draw,pause,clips,chosen,recording,say}) {
  const $=id=>document.getElementById(id);
  let settings={style:DEFAULT_STYLE,font:'auto',layout:'single',duo:duoSettings(),retro:retroSettings(),watermark:{...DEFAULT_WATERMARK}};
  let source='', image=null, pending=null, importId=0;

  function updateImage() {
    if(source===settings.watermark.imageData)return;
    source=settings.watermark.imageData;
    image=null;
    if(!source){pending=null;return;}
    const savedSource=source;
    const task=loadWatermarkImage(savedSource).then(loaded=>{
      if(task!==pending)return;
      image=loaded;
      draw();
    }).catch(()=>{
      if(task===pending)say('A imagem da marca-d’água não pôde ser exibida.');
    }).finally(()=>{
      if(task===pending)pending=null;
    });
    pending=task;
  }

  function sync() {
    for(const button of $('styles').children){
      const active=button.dataset.style===settings.style;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',active);
    }
    $('duoControls').hidden=settings.style!=='duo';
    $('retroControls').hidden=settings.style!=='retro';
    for(const k of Object.keys(settings.duo))$('duo-'+k).value=settings.duo[k];
    for(const k of Object.keys(settings.retro))$('retro-'+k).value=settings.retro[k];
    const mark=settings.watermark;
    $('globalFont').value=settings.font;
    $('globalLayout').value=settings.layout;
    $('markType').value=mark.type;
    $('markTextOptions').hidden=mark.type!=='text';
    $('markImageOptions').hidden=mark.type!=='image';
    $('markAppearance').hidden=mark.type==='none';
    $('markText').value=mark.text;
    $('markColor').value=mark.color;
    $('markPosition').value=mark.position;
    $('markSize').value=mark.size;
    $('markSizeValue').value=mark.size+'%';
    $('markOpacity').value=Math.round(mark.opacity*100);
    $('markOpacityValue').value=$('markOpacity').value+'%';
    $('markImageName').textContent=mark.imageData ? mark.imageName||'Imagem do projeto' : 'PNG, JPEG ou WebP até 3 MB.';
    $('removeMarkImage').hidden=!mark.imageData;
    updateImage();
  }

  function restore(saved) {
    importId++;
    settings={
      style:normalizeStyle(saved?.style),
      font:Object.hasOwn(FONTS,saved?.font)?saved.font:'auto',
      layout:saved?.layout==='wrap'?'wrap':'single',
      duo:duoSettings(saved?.duo),
      retro:retroSettings(saved?.retro),
      watermark:watermarkSettings(saved?.watermark)
    };
    sync();
  }

  function applyTheme(id,onlySelected=false){
    if(recording())return;
    const targets=onlySelected?[chosen()].filter(c=>c?.lane==='text'):clips().filter(c=>c.lane==='text');
    if(onlySelected&&!targets.length)return;
    pause(); checkpoint();
    if(!onlySelected){settings={...settings,style:id};sync();}
    for(const clip of targets)clip.style=id;
    render();
    say(targets.length ? STYLES[id].name+' aplicado a '+targets.length+' trecho(s).' : 'Modelo '+STYLES[id].name+' selecionado.');
  }

  for(const [id,preset] of Object.entries(STYLES)){
    const button=document.createElement('button');
    button.dataset.style=id;
    button.title='Aplicar '+preset.name+' às letras';
    const sample=document.createElement('span');
    sample.className='themeSample';
    sample.textContent=({karaoke:'sing along',editorial:'Élan',terminal:'type▌',cascade:'DROP',spotlight:'FOCUS',nightfall:'In the night',retro:'THINK'})[id]||'Aa';
    sample.setAttribute('aria-hidden','true');
    sample.style.fontFamily=FONTS[preset.font][1];
    sample.style.fontWeight=preset.weight.replace('italic ','');
    if(preset.weight.startsWith('italic')) sample.style.fontStyle='italic';
    const name=document.createElement('span');
    name.className='templateName';
    name.textContent=preset.name;
    button.append(sample,name);
    button.onclick=()=>applyTheme(id);
    $('styles').append(button);
  }

  for(const k of Object.keys(settings.duo))$('duo-'+k).onchange=()=>{if(recording())return;pause();checkpoint();settings={...settings,duo:duoSettings({...settings.duo,[k]:$('duo-'+k).value})};sync();draw();};
  for(const k of Object.keys(settings.retro))$('retro-'+k).onchange=()=>{if(recording())return;pause();checkpoint();settings={...settings,retro:retroSettings({...settings.retro,[k]:$('retro-'+k).value})};sync();draw();};
  addFontOptions($('globalFont'));
  $('globalFont').onchange=()=>{
    if(recording())return;
    pause();checkpoint();
    settings={...settings,font:$('globalFont').value};
    for(const clip of clips().filter(c=>c.lane==='text'))clip.font=settings.font;
    render();
    say('Fonte aplicada às letras do projeto.');
  };

  $('globalLayout').onchange=()=>{
    if(recording())return;
    pause();checkpoint();settings={...settings,layout:$('globalLayout').value};
    for(const clip of clips().filter(c=>c.lane==='text'))clip.layout=settings.layout;
    render();say('Formato aplicado a todas as letras.');
  };
  function setWatermark(changes){
    if(recording())return;
    checkpoint();
    settings={...settings,watermark:{...settings.watermark,...changes}};
    sync();
    draw();
  }

  for(const [value,label] of Object.entries(WATERMARK_POSITIONS)) $('markPosition').add(new Option(label,value));

  for(const [id,key,value] of [
    ['markType','type',input=>input.value],
    ['markText','text',input=>input.value],
    ['markColor','color',input=>input.value],
    ['markPosition','position',input=>input.value],
    ['markSize','size',input=>input.valueAsNumber],
    ['markOpacity','opacity',input=>input.valueAsNumber/100]
  ]) $(id).onchange=event=>setWatermark({[key]:value(event.target)});

  $('markSize').oninput=()=>{$('markSizeValue').value=$('markSize').value+'%';};
  $('markOpacity').oninput=()=>{$('markOpacityValue').value=$('markOpacity').value+'%';};
  $('removeMarkImage').onclick=()=>{
    importId++;
    setWatermark({imageData:'',imageName:''});
  };
  $('markFile').onchange=async event=>{
    const file=event.target.files[0];
    event.target.value='';
    if(!file||recording())return;
    const request=++importId;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>3*1024*1024){
      say('Escolha uma imagem PNG, JPEG ou WebP de até 3 MB.');
      return;
    }
    try{
      const data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(file);
      });
      const loaded=await loadWatermarkImage(data);
      if(recording()||request!==importId)return;
      pending=null;
      source=data;
      image=loaded;
      setWatermark({imageData:data,imageName:file.name});
      say('Marca-d’água adicionada à composição.');
    }catch{
      if(request===importId)say('Não foi possível abrir a imagem da marca-d’água.');
    }
  };

  return {
    get settings(){return settings;},
    restore,sync,applyTheme,
    setRecording(active){
      $('duoControls').disabled=active;
      $('markControls').disabled=active;
      $('globalFont').disabled=active;
      $('globalLayout').disabled=active;
    },
    async ready(){while(pending)await pending;},
    paint(ctx,w,h){paintWatermark(ctx,settings.watermark,image,w,h);}
  };
}
