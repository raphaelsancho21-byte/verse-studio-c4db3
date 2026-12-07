import {paintRetro} from './retro.js';
import {EXTRA_STYLES,paintExtra} from './extra-templates.js';
import {paintDuo} from './duo.js';
export const FONTS = {
  auto: ['Fonte do modelo', ''],
  modern: ['Moderna · Segoe UI', '"Segoe UI", system-ui, sans-serif'],
  clean: ['Clássica · Arial', 'Arial, sans-serif'],
  strong: ['Impacto · Impact', 'Impact, "Arial Black", sans-serif'],
  book: ['Editorial · Georgia', 'Georgia, serif'],
  classic: ['Romana · Times', '"Times New Roman", serif'],
  mono: ['Mono · Consolas', 'Consolas, "Courier New", monospace'],
  soft: ['Suave · Trebuchet', '"Trebuchet MS", sans-serif'],
  wide: ['Ampla · Verdana', 'Verdana, sans-serif']
};

export const STYLES = {
  signature: {name:'Signature', font:'book', weight:'italic 600'},
  duo: {name:'Duo Color', font:'clean', weight:'400'},
  invert: {name:'Invert', font:'book', weight:'800'},
  cinematic: {name:'Cinematic', font:'book', weight:'italic 400'},
  stacked: {name:'Stacked', font:'strong', weight:'700'},
  outline: {name:'Outline', font:'clean', weight:'800'},
  kinetic: {name:'Kinetic', font:'strong', weight:'800'},
  '3d': {name:'3D', font:'modern', weight:'800'},
  retro: {name:'Retro Contrast', font:'strong', weight:'900'},
  ...EXTRA_STYLES
};

export const DEFAULT_STYLE = 'signature';
export function normalizeStyle(style) {
  return Object.hasOwn(STYLES, style) ? style : DEFAULT_STYLE;
}
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('pt-BR', {granularity:'grapheme'}) : null;

function layoutRows(ctx, words, maxWidth) {
  const rows = [];
  let row = [];
  let width = 0;
  const space = ctx.measureText(' ').width;
  function flush() {
    if (row.length) rows.push({tokens:row, width});
    row = [];
    width = 0;
  }
  words.forEach((word, index) => {
    if (word === '\n') { flush(); return; }
    let measured = ctx.measureText(word).width;
    if (row.length && (width + space + measured > maxWidth)) flush();
    if (measured > maxWidth) {
      const letters = segmenter ? Array.from(segmenter.segment(word), item => item.segment) : Array.from(word);
      let part = '';
      for (const letter of letters) {
        if (part && ctx.measureText(part + letter).width > maxWidth) {
          rows.push({tokens:[{text:part, index, x:0}], width:ctx.measureText(part).width});
          part = '';
        }
        part += letter;
      }
      word = part;
      measured = ctx.measureText(word).width;
    }
    const offset = row.length ? width + space : 0;
    row.push({text:word, index, x:offset});
    width = offset + measured;
  });
  flush();
  return rows;
}

export function paintLyrics(ctx, clip, w, h, elapsed) {
  // Keep automatically generated lyrics inside the safe area without changing manual text.
  if(clip.lyricSource){
    const requested=Number(clip.size)||80;
    const scale=Math.max(.05,Number(clip.scale)||1);
    clip={...clip,size:Math.min(requested,90/Math.max(1,scale))};
  }
  const style = normalizeStyle(clip.style);
  const preset = STYLES[style];
  const invert = style === 'invert';
  const tokens = String(clip.text||'').match(/[^\s]+|\r?\n/g)?.map(word => word.trim() || '\n') ?? [];
  const words = tokens.filter(token => token !== '\n');
  if (!words.length) return;
  const timed = Array.isArray(clip.words) && clip.words.length === words.length
    && clip.words.every((word, i) => Number.isFinite(word.start) && (!i || word.start >= clip.words[i-1].start));
  // Preserve the selected subtitle display mode. SRT provides exact cue boundaries;
  // individual word times are estimates unless explicitly adjusted in the inspector.
  if (clip.subtitleFile && clip.captionTiming !== 'estimated') clip = {...clip, captionTiming:'cue'};
  const wordStart = i => clip.captionTiming==='cue'?0:timed ? Math.max(0, clip.words[i].start) : i * clip.duration / words.length;
  const current = words.findLastIndex((_, i) => wordStart(i) <= elapsed);
  if (current < 0 && !['duo','retro'].includes(style)) return;

  const family = (Object.hasOwn(FONTS, clip.font) && FONTS[clip.font][1]) || FONTS[preset.font][1];
  if(style==='retro'){if(clip.captionTiming==='cue'){paintRetro(ctx,clip,w,h,elapsed,[words.join(' ')],0,()=>0);return;}paintRetro(ctx,clip,w,h,elapsed,words,current,wordStart);return;}
  if(Object.hasOwn(EXTRA_STYLES,style)){paintExtra(ctx,clip,w,h,elapsed,words,current,wordStart,family);return;}
  if(style==='duo'){paintDuo(ctx,clip,w,h,elapsed,words,current,wordStart,family);return;}
  const scale = Math.max(.05, clip.scale);
  const maxWidth = w * .82 / scale;
  const maxHeight = h * .68 / scale;
  const minSize = 4;
  let size = Math.max(minSize, clip.size * Math.min(w,h) / 1080 * 1.18);
  let rows;
  const kinetic=style==='kinetic'&&clip.captionTiming!=='cue';
  const single=clip.layout==='single';
  const displayTokens=kinetic?[words[current]]:single?words:style==='stacked'?words.flatMap((word,i)=>i>0&&i%2===0?['\n',word]:[word]):tokens;
  function fit() {
    ctx.font = preset.weight + ' ' + size + 'px ' + family;
    if(single && !kinetic){
      const width=ctx.measureText(words.join(' ')).width;
      if(width>maxWidth){size*=maxWidth/width;ctx.font=preset.weight+' '+size+'px '+family;}
      rows=layoutRows(ctx, displayTokens, Infinity);
    }else rows = layoutRows(ctx, displayTokens, maxWidth);
  }
  fit();
  while (rows.length * size * 1.18 > maxHeight && size > minSize) {
    size = Math.max(minSize, size * .85);
    fit();
  }

  const lineHeight = size * 1.18;
  const color = clip.color || '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (invert) {
    const light = ((clip.wordOffset||0)+current) % 2 === 1;
    ctx.save();
    ctx.resetTransform();
    ctx.globalAlpha = 1;
    ctx.fillStyle = light ? '#fff' : '#050505';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.fillStyle = light ? '#080808' : '#fafafa';
  } else {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#080813e8';
    ctx.lineWidth = Math.max(1, size * .06);
  }

  const age=Math.max(0,elapsed-wordStart(current));
  const ease=1-Math.pow(1-Math.min(1,age/.16),3);
  if(kinetic)ctx.scale(.88+.12*ease,.88+.12*ease);
  if(style==='cinematic'){ctx.translate(0,(1-ease)*size*.15);ctx.globalAlpha*=.65+.35*ease;}
  let newlineCount = 0;
  const indexMap = displayTokens.map((token, i) => token === '\n' ? (newlineCount++, -1) : i - newlineCount);
  rows.forEach((row, i) => {
    const y = (i - (rows.length - 1) / 2) * lineHeight;
    const left = -row.width / 2;
    for (const token of row.tokens) {
      if (!kinetic && indexMap[token.index] > current) continue;
      const x = left + token.x;
      if(style==='outline'){ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,size*.035);ctx.strokeText(token.text,x,y);continue;}
      if(style==='3d'){ctx.save();ctx.fillStyle='#555';for(let d=Math.ceil(size*.075);d>0;d--)ctx.fillText(token.text,x+d,y+d);ctx.restore();}
      if (!invert) ctx.strokeText(token.text, x, y);
      ctx.fillText(token.text, x, y);
    }
  });
}
