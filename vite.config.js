import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audioPlan } from './audio-effects.js';
import lyricsSearch from './netlify/functions/lyrics-search.mjs';
function localLyrics(){
  return {name:'verse-local-lyrics',configureServer(server){
    let busy=false, aligning=false;
    server.middlewares.use('/api/local-align-status',async(req,res)=>{
      res.setHeader('Content-Type','application/json');
      if(req.method!=='GET'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')){res.statusCode=403;res.end(JSON.stringify({ready:false,error:'Solicitação local inválida.'}));return;}
      const python=resolve(process.cwd(),'.verse-align',process.platform==='win32'?'Scripts/python.exe':'bin/python');
      const probe=(exe,args)=>new Promise((ok,no)=>{const p=spawn(exe,args,{windowsHide:true,stdio:'ignore'});let timer=setTimeout(()=>{p.kill();no(Error('Tempo limite'));},25000);p.on('error',e=>{clearTimeout(timer);no(e);});p.on('close',code=>{clearTimeout(timer);code===0?ok():no(Error('Processo falhou'));});});
      try{await probe(process.env.VERSE_FFMPEG||'ffmpeg',['-version']);}catch{res.end(JSON.stringify({ready:false,error:'FFmpeg não encontrado. Coloque ffmpeg.exe ao lado do BAT ou instale no PATH.'}));return;}
      try{await access(python);await access(resolve(process.cwd(),'.verse-align','model-ready'));}catch{res.end(JSON.stringify({ready:false,error:'Modelo ainda não confirmado. Execute INSTALAR-ALINHADOR.bat até a mensagem MODELO OK.'}));return;}
      res.end(JSON.stringify({ready:true}));
    });

    server.middlewares.use('/api/local-align',async(req,res)=>{
      const fail=(status,error)=>{if(res.destroyed)return;res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error}));};
      if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')||req.headers.origin!=='http://'+req.headers.host||req.headers['x-verse-local']!=='1')return fail(403,'Solicitação local inválida.');
      if(aligning)return fail(429,'Sincronização vocal já em andamento.');
      aligning=true;let dir;
      try{
        const q=new URL(req.url,'http://127.0.0.1').searchParams,start=Number(q.get('start')),duration=Number(q.get('duration'));
        const emissions=q.get('mode')==='emissions',lines=JSON.parse(q.get('lines')||'[]');
        if(!Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<=0||duration>90||(!emissions&&(!Array.isArray(lines)||!lines.length||lines.some(x=>typeof x!=='string')||lines.join(' ').length>3000)))throw Error('Use um recorte de até 90 segundos com letra correspondente.');
        dir=await mkdtemp(join(tmpdir(),'verse-align-'));const input=join(dir,'input'),wav=join(dir,'audio.wav'),txt=join(dir,'lines.json');
        const handle=await import('node:fs/promises').then(fs=>fs.open(input,'w'));let size=0;
        try{for await(const chunk of req){size+=chunk.length;if(size>200*1024*1024)throw Error('Arquivo maior que 200 MB.');await handle.write(chunk);}}finally{await handle.close();}
        await writeFile(txt,JSON.stringify(lines));
        const run=(exe,args,timeout)=>new Promise((ok,no)=>{if(res.destroyed)return no(Error('Sincronização cancelada.'));const p=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let out='',err='',reason='';const stop=()=>{reason='Sincronização cancelada.';p.kill();};res.once('close',stop);const cleanup=()=>{clearTimeout(timer);res.removeListener('close',stop);};p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>err=(err+b).slice(-2500));const timer=setTimeout(()=>{reason='Tempo limite do alinhador. Tente um recorte menor.';p.kill();},timeout);p.on('error',e=>{cleanup();no(e)});p.on('close',code=>{cleanup();code===0&&!reason?ok(out):no(Error(reason||err||'Falha no alinhador.'));});});
        await run(process.env.VERSE_FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-ss',String(start),'-i',input,'-t',String(duration),'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le','-y',wav],120000);
        const python=resolve(process.cwd(),'.verse-align',process.platform==='win32'?'Scripts/python.exe':'bin/python');
        await access(resolve(process.cwd(),'.verse-align','model-ready')).catch(()=>{throw Error('Execute INSTALAR-ALINHADOR.bat para preparar o modelo antes de sincronizar.');});
        const output=await run(python,[resolve(process.cwd(),'acoustic-align.py'),wav,txt,...(emissions?['emissions']:[])],Math.min(300000,60000+duration*4000));
        const result=JSON.parse(output);if(res.destroyed)return;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(emissions?result:{lines:result}));
      }catch(e){fail(500,e.code==='ENOENT'?'Instale o alinhador com INSTALAR-ALINHADOR.bat e confira o FFmpeg.':e.message);}finally{aligning=false;if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});}
    });
    server.middlewares.use('/api/local-audio',async(req,res)=>{
      const fail=(status,error)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error}));};
      if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')||req.headers.origin!=='http://'+req.headers.host||req.headers['x-verse-local']!=='1')return fail(403,'Solicitacao local invalida.');
      if(busy)return fail(429,'Processamento em andamento.');
      busy=true;let dir;
      try{
        const params=new URL(req.url,'http://127.0.0.1').searchParams;
        const start=Number(params.get('start')),duration=Number(params.get('duration'));
        const channel=params.get('channel')||'mono';if(!['mono','stereo','left','right'].includes(channel))return fail(400,'Canal inválido.');
        const vocal=params.get('filter')==='voice'&&channel==='mono'?['-af','highpass=f=170,lowpass=f=5500,acompressor=threshold=0.125:ratio=2:attack=12:release=100']:[];
        const channelArgs=channel==='stereo'?['-ac','2']:channel==='left'||channel==='right'?['-af','pan=mono|c0=c'+(channel==='left'?0:1),'-ac','1']:['-ac','1'];
        if(!Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<=0||duration>36000)return fail(400,'Recorte invalido.');
        let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>200*1024*1024)return fail(413,'Arquivo muito grande.');chunks.push(chunk);}
        dir=await mkdtemp(join(tmpdir(),'verse-'));const input=join(dir,'input'),output=join(dir,'audio.mp3');await writeFile(input,Buffer.concat(chunks));
        await new Promise((resolve,reject)=>{let p=spawn(process.env.VERSE_FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-ss',String(start),'-i',input,'-t',String(duration),'-vn','-map','0:a:0',...channelArgs,...vocal,'-ar','16000','-c:a','libmp3lame','-b:a',channel==='stereo'?'128k':'64k','-y',output],{windowsHide:true,stdio:['ignore','ignore','pipe']});let err='';p.stderr.on('data',b=>{err=(err+b).slice(-1500)});let timer=setTimeout(()=>p.kill(),120000);p.on('error',e=>{clearTimeout(timer);reject(e)});p.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error(err||'FFmpeg falhou'))});});
        res.setHeader('Content-Type','audio/mpeg');res.end(await readFile(output));
      }catch(e){fail(e.code==='ENOENT'?503:500,e.code==='ENOENT'?'FFmpeg nativo nao instalado.':e.message);}finally{busy=false;if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});}
    });
    server.middlewares.use('/api/local-effects',async(req,res)=>{
      const fail=(status,error)=>{if(res.destroyed)return;res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error}));};
      if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')||req.headers.origin!=='http://'+req.headers.host||req.headers['x-verse-local']!=='1')return fail(403,'Solicitação local inválida.');
      if(busy)return fail(429,'Outro processamento está em andamento.');
      const q=new URL(req.url,'http://127.0.0.1').searchParams,start=Number(q.get('start')),duration=Number(q.get('duration'));
      if(!Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<=0||duration>36000)return fail(400,'Recorte inválido.');
      const params={};for(const key of ['speed','pitch','volume','bass','treble','reverb','fadein','fadeout'])if(q.has(key)){const n=Number(q.get(key));if(!Number.isFinite(n))return fail(400,'Efeito inválido.');params[key]=n;}
      const {filters,length}=audioPlan(params,duration);
      busy=true;let dir;
      try{
        dir=await mkdtemp(join(tmpdir(),'verse-effects-'));const input=join(dir,'input'),output=join(dir,'audio.mp3');
        const handle=await import('node:fs/promises').then(fs=>fs.open(input,'w'));let size=0;
        try{for await(const chunk of req){size+=chunk.length;if(size>200*1024*1024)throw Error('Arquivo maior que 200 MB.');await handle.write(chunk);}}finally{await handle.close();}
        await new Promise((resolve,reject)=>{const p=spawn(process.env.VERSE_FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-ss',String(start),'-i',input,'-vn','-map','0:a:0','-af',['atrim=duration='+duration,'asetpts=PTS-STARTPTS',...filters].join(','),'-t',String(length),'-c:a','libmp3lame','-b:a','192k','-y',output],{windowsHide:true,stdio:['ignore','ignore','pipe']});let err='',timedOut=false;const stop=()=>p.kill();res.once('close',stop);p.stderr.on('data',b=>err=(err+b).slice(-1500));const timer=setTimeout(()=>{timedOut=true;p.kill()},120000);const cleanup=()=>{clearTimeout(timer);res.removeListener('close',stop)};p.on('error',e=>{cleanup();reject(e)});p.on('close',code=>{cleanup();code===0?resolve():reject(Error(timedOut?'Tempo limite do FFmpeg.':err||'FFmpeg falhou'));});});
        if(!res.destroyed){res.setHeader('Content-Type','audio/mpeg');res.end(await readFile(output));}
      }catch(e){fail(e.code==='ENOENT'?503:500,e.code==='ENOENT'?'FFmpeg nativo não encontrado. Instale no PATH ou coloque ffmpeg.exe ao lado do BAT.':e.message);}finally{busy=false;if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});}
    });
    server.middlewares.use('/api/local-export',async(req,res)=>{
      const fail=(status,error)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error}));};
      if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')||req.headers.origin!=='http://'+req.headers.host||req.headers['x-verse-local']!=='1')return fail(403,'Solicitacao local invalida.');
      if(busy)return fail(429,'Processamento em andamento.');
      const q=new URL(req.url,'http://127.0.0.1').searchParams,format=q.get('format'),duration=Number(q.get('duration'));
      if(!['mp4','webm'].includes(format)||!Number.isFinite(duration)||duration<=0||duration>36000)return fail(400,'Formato ou duracao invalida.');
      busy=true;let dir;
      try{
        dir=await mkdtemp(join(tmpdir(),'verse-export-'));const input=join(dir,'capture.webm'),output=join(dir,'video.'+format);
        const handle=await import('node:fs/promises').then(fs=>fs.open(input,'w'));let size=0;
        try{for await(const chunk of req){size+=chunk.length;if(size>1024*1024*1024)throw Error('Captura maior que 1 GB.');await handle.write(chunk);}}finally{await handle.close();}
        const encoding=format==='mp4'?['-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart']:['-c','copy'];
        await new Promise((resolve,reject)=>{const p=spawn(process.env.VERSE_FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-i',input,'-map','0:v:0','-map','0:a:0?',...encoding,'-t',String(duration),'-y',output],{windowsHide:true,stdio:['ignore','ignore','pipe']});let err='';p.stderr.on('data',b=>err=(err+b).slice(-1500));const timer=setTimeout(()=>p.kill(),1800000);p.on('error',e=>{clearTimeout(timer);reject(e)});p.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error(err||'FFmpeg falhou'));});});
        res.setHeader('Content-Type',format==='mp4'?'video/mp4':'video/webm');res.end(await readFile(output));
      }catch(e){fail(e.code==='ENOENT'?503:500,e.message);}finally{busy=false;if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});}
    });
    // Local-only forwarding to fixed, allowlisted providers. Never log keys or payloads.
    server.middlewares.use('/api/cloud-music',async(req,res)=>{
      const fail=(status,error)=>{if(res.destroyed)return;res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error}));};
      if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')||req.headers.origin!=='http://'+req.headers.host||req.headers['x-verse-local']!=='1')return fail(403,'Solicitação local inválida.');
      const type=new URL(req.url,'http://127.0.0.1').searchParams.get('type');
      const urls={identify:'https://api.audd.io/',scribe:'https://api.elevenlabs.io/v1/speech-to-text',align:'https://api.elevenlabs.io/v1/forced-alignment'};
      if(!Object.hasOwn(urls,type))return fail(400,'Serviço inválido.');
      const contentType=req.headers['content-type']||'',key=req.headers['x-verse-provider-key'];
      if(!contentType.startsWith('multipart/form-data;')||typeof key!=='string'||!key.trim()||key.length>512)return fail(400,'Configure a chave do serviço.');
      const controller=new AbortController(),stop=()=>controller.abort();res.once('close',stop);
      try{
        let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>25*1024*1024)return fail(413,'Arquivo maior que 25 MB.');chunks.push(chunk);}
        const headers={'Content-Type':contentType};if(type!=='identify')headers['xi-api-key']=key;
        const upstream=await fetch(urls[type],{method:'POST',headers,body:Buffer.concat(chunks),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(120000)]),redirect:'error'});
        const data=await upstream.json();if(!upstream.ok)return fail(upstream.status,'Serviço externo: HTTP '+upstream.status+'. Confira a chave, créditos e permissões.');
        if(!res.destroyed){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));}
      }catch(e){fail(502,'Serviço externo indisponível ou tempo limite.');}finally{res.removeListener('close',stop);}
    });
    server.middlewares.use('/.netlify/functions/lyrics-search',async(req,res)=>{
      try{
        if(req.method!=='POST'){res.statusCode=405;res.end('Method not allowed');return;}
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>16384){res.statusCode=413;res.end('Request too large');return;}chunks.push(chunk);}
        const response=await lyricsSearch(new Request('http://localhost/lyrics-search',{method:'POST',headers:{'Content-Type':'application/json'},body:Buffer.concat(chunks).toString('utf8')}));
        res.statusCode=response.status;response.headers.forEach((v,k)=>res.setHeader(k,v));res.end(await response.text());
      }catch(e){res.statusCode=502;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'Falha na busca de letras.'}));}
    });
  }};
}
export default defineConfig({plugins:[localLyrics()],server:{host:'127.0.0.1',port:5173},build:{rollupOptions:{input:{main:resolve(process.cwd(),'index.html'),legacy:resolve(process.cwd(),'lyrics.html'),video:resolve(process.cwd(),'video.html')}}}});
