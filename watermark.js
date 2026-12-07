export const WATERMARK_POSITIONS = {
  'top-left':'Superior esquerdo',
  'top-right':'Superior direito',
  center:'Centro',
  'bottom-left':'Inferior esquerdo',
  'bottom-right':'Inferior direito'
};

export const DEFAULT_WATERMARK = {
  type:'none', text:'', imageData:'', imageName:'',
  position:'bottom-right', opacity:.8, size:6, color:'#ffffff'
};

const imagePattern = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;

export function watermarkSettings(settings) {
  if (!settings || typeof settings !== 'object') return {...DEFAULT_WATERMARK};
  return {
    type: ['none','text','image'].includes(settings.type) ? settings.type : 'none',
    text: typeof settings.text === 'string' ? settings.text.slice(0,80) : '',
    imageData: typeof settings.imageData === 'string' && settings.imageData.length <= 4_200_040
      && imagePattern.test(settings.imageData) ? settings.imageData : '',
    imageName: typeof settings.imageName === 'string' ? settings.imageName.slice(0,255) : '',
    position: Object.hasOwn(WATERMARK_POSITIONS, settings.position) ? settings.position : DEFAULT_WATERMARK.position,
    opacity: Number.isFinite(settings.opacity) ? Math.min(1,Math.max(0,settings.opacity)) : DEFAULT_WATERMARK.opacity,
    size: Number.isFinite(settings.size) ? Math.min(30,Math.max(2,settings.size)) : DEFAULT_WATERMARK.size,
    color: /^#[a-f0-9]{6}$/i.test(settings.color) ? settings.color : DEFAULT_WATERMARK.color
  };
}

export function loadWatermarkImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

export function paintWatermark(ctx, mark, image, width, height) {
  const text = mark.type === 'text' && mark.text.trim();
  const logo = mark.type === 'image' && image;
  if ((!text && !logo) || mark.opacity === 0) return;

  const shortSide = Math.min(width, height);
  const margin = shortSide * .045;
  const target = shortSide * mark.size / 100;
  ctx.save();
  ctx.globalAlpha = mark.opacity;
  ctx.font = '700 ' + (target * .60) + 'px "Segoe UI", sans-serif';
  const markWidth = logo ? Math.min(target * 2.8, target * logo.naturalWidth / logo.naturalHeight)
    : Math.min(width - margin * 2, ctx.measureText(text).width);
  const markHeight = logo ? markWidth * logo.naturalHeight / logo.naturalWidth : target * .65;
  const x = mark.position === 'center' ? (width - markWidth) / 2
    : mark.position.endsWith('left') ? margin : width - margin - markWidth;
  const y = mark.position === 'center' ? (height - markHeight) / 2
    : mark.position.startsWith('top') ? margin : height - margin - markHeight;

  if (logo) ctx.drawImage(logo, x, y, markWidth, markHeight);
  else {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, target * .07);
    ctx.strokeStyle = '#090b14dd';
    ctx.fillStyle = mark.color;
    ctx.strokeText(text, x, y + markHeight / 2, markWidth);
    ctx.fillText(text, x, y + markHeight / 2, markWidth);
  }
  ctx.restore();
}

