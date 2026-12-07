export const EXTRA_STYLES={
 karaoke:{name:'Karaoke Focus',font:'modern',weight:'700'},
 editorial:{name:'Editorial',font:'book',weight:'italic 400'},
 terminal:{name:'Typewriter',font:'mono',weight:'400'},
 cascade:{name:'Cascade',font:'strong',weight:'800'},
 spotlight:{name:'Spotlight',font:'clean',weight:'800'},
 nightfall:{name:'Nightfall',font:'clean',weight:'italic 400'}
};
export function paintExtra(ctx,clip,w,h,elapsed,words,current,wordStart,family){
 const style=clip.style,color=clip.color||'#fff',scale=Math.max(.05,clip.scale||1),W=w*.8/scale,H=h*.64/scale;
 let s=Math.max(4,(clip.size||80)*Math.min(w,h)/1080*1.2),weight=EXTRA_STYLES[style].weight;
 const font=(size=s,wt=weight)=>ctx.font=`${wt} ${size}px ${family}`;
 const age=Math.max(0,elapsed-wordStart(current)),ease=1-Math.pow(1-Math.min(1,age/.22),3);
 ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle=color;
 function fit(text,size,wt=weight,width=W){font(size,wt);return Math.min(size,size*width/Math.max(1,ctx.measureText(text).width));}
 function line(text,x,y,size,alpha=1,wt=weight){ctx.save();font(size,wt);ctx.globalAlpha*=alpha;ctx.fillText(text,x,y);ctx.restore();}
 if(clip.captionTiming==='cue'&&['spotlight','cascade','terminal'].includes(style)){const phrase=words.join(' '),size=fit(phrase,Math.min(s*1.1,H*.3));if(style==='spotlight'){ctx.shadowColor=color;ctx.shadowBlur=size*.16;}line(phrase,0,0,size);return;}
 if(style==='nightfall'){
   // Keep the full phrase at a stable size, revealing each word at its own timestamp.
   const full=words.join(' '),compression=.68;
   let size=Math.min(s*.56,H*.12);
   size=fit(full,size,weight,W/compression);
   const previous=words.slice(0,current).join(' '),word=words[current];
   ctx.save();ctx.scale(compression,1);font(size);ctx.textAlign='left';
   const prefix=previous?previous+' ':'';
   const visible=prefix+word, left=-ctx.measureText(visible).width/2;
   ctx.shadowColor='#6b8cff';ctx.shadowBlur=size*.22;
   if(previous)line(previous,left,0,size);
   line(word,left+ctx.measureText(prefix).width,0,size,.55+.45*ease);
   ctx.restore();return;
 }
 if(style==='spotlight'){
   const word=words[current],size=fit(word,Math.min(H*.5,s*1.85));
   ctx.save();ctx.scale(.82+.18*ease,.82+.18*ease);ctx.shadowColor=color;ctx.shadowBlur=size*.3*(1-ease);line(word,0,0,size);ctx.restore();
   if(current>0)line(words[current-1],0,-size*.85,fit(words[current-1],size*.28),.28);
   if(!clip.lyricSource&&current+1<words.length)line(words[current+1],0,size*.85,fit(words[current+1],size*.28),.28);return;
 }
 if(style==='editorial'){
   const hero=words.reduce((a,b)=>b.length>a.length?b:a,''),idx=words.indexOf(hero),top=words.slice(0,idx).join(' '),bottom=words.slice(idx+1,current+1).join(' ');
   const size=fit(hero,Math.min(H*.4,s*1.75));
   if(top)line(words.slice(0,Math.min(idx,current+1)).join(' '),0,-size*.85,fit(top,size*.34,'400'),.85,'400');
   if(current>=idx){line(hero,0,0,size);ctx.save();ctx.globalAlpha*=.6;ctx.fillRect(-W*.16,size*.58,W*.32,Math.max(1,size*.018));ctx.restore();}
   if(bottom)line(bottom,0,size*.95,fit(bottom,size*.32,'400'),.85,'400');return;
 }
 if(style==='cascade'){
   const rows=words.slice(Math.max(0,current-3),current+1);const size=Math.min(s,H/5);ctx.textAlign='left';
   rows.forEach((word,i)=>{const active=i===rows.length-1,sz=fit(word,size*(active?1.3:.8),'800',W*.75);line(word,-W*.43+(i%2)*W*.15+(active?(1-ease)*W*.12:0),(i-(rows.length-1)/2)*size*1.25,sz,active?1:.34+i*.13,'800');});return;
 }
 if(style==='terminal'){
   const prev=words.slice(0,current).join(' '),next=words[current],span=Math.max(.06,Math.min(.45,(current+1<words.length?wordStart(current+1):clip.duration)-wordStart(current))),letters=Array.from(next),part=letters.slice(0,Math.max(1,Math.ceil(letters.length*Math.min(1,age/span)))).join('');
   const full=words.join(' '),size=fit(full,s),text=(prev?prev+' ':'')+part+(Math.floor(elapsed*5)%2===0?'▌':' ');line(text,0,0,size);return;
 }
 // Karaoke: stable line wrapping, upcoming words dimmed, current word highlighted.
 const rows=[];function wrap(){rows.length=0;font();let row=[],width=0,space=ctx.measureText(' ').width;words.forEach((word,i)=>{const widthWord=ctx.measureText(word).width;if(row.length&&width+space+widthWord>W){rows.push(row);row=[];width=0;}row.push({word,i,x:width+(row.length?space:0),width:widthWord});width=row.at(-1).x+widthWord;});if(row.length)rows.push(row);}
 s=Math.min(s,...words.map(word=>fit(word,s)));wrap();while(rows.length*s*1.45>H&&s>4){s=Math.max(4,s*.85);wrap();}font();ctx.textAlign='left';rows.forEach((row,j)=>{const total=row.at(-1).x+row.at(-1).width,y=(j-(rows.length-1)/2)*s*1.45;for(const t of row){if(clip.lyricSource&&t.i>current)continue;const x=t.x-total/2;if(t.i===current){ctx.save();ctx.globalAlpha*=.2;ctx.fillRect(x-s*.09,y-s*.6,t.width+s*.18,s*1.2);ctx.restore();ctx.fillRect(x,y+s*.48,t.width*Math.max(.08,ease),Math.max(2,s*.035));}line(t.word,x,y,s,t.i===current?1:t.i<current?.65:.23);}});
}
