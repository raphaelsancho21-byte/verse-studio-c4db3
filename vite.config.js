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
    let busy=false;
    server.middlewares.use('/api/native-lyrics',async(req,res)=>{
      const reply=(code,data)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
      if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')||req.headers.origin!=='http://'+req.headers.host||req.headers['x-verse-local']!=='1')return reply(403,{error:'Solicitação local inválida.'});
      try{
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)return reply(413,{error:'Consulta muito grande.'});}
        const input=JSON.parse(raw),query=String(input.query||'').trim(),client=String(input.client||'');
        if(!query||query.length>250||!/^[a-zA-Z0-9-]{12,80}$/.test(client))return reply(400,{error:'Informe título e artista ou link válido.'});
        const url=new URL('https://api.liriqo-alfarrizi.my.id/v1/lyrics');
        if(/^https:\/\/(open\.spotify\.com|www\.youtube\.com|youtu\.be)\//i.test(query))url.searchParams.set('url',query);else url.searchParams.set('Q',query);
        const result=await fetch(url,{headers:{'User-Agent':'VERSE-Studio/2.0','X-Client-ID':client},signal:AbortSignal.timeout(45000)});
        if(!result.ok)return reply(result.status,{error:'LiriQo HTTP '+result.status});
        const data=await result.json();return reply(200,data);
      }catch(e){return reply(502,{error:'Falha na consulta: '+e.message});}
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
export default defineConfig({plugins:[localLyrics()],optimizeDeps:{noDiscovery:true,include:[]},server:{host:'127.0.0.1',port:5173,watch:{ignored:['**/.verse-backup-*/**','**/.verse-installed','**/node_modules/**']}},build:{rollupOptions:{input:{main:resolve(process.cwd(),'index.html'),legacy:resolve(process.cwd(),'lyrics.html'),video:resolve(process.cwd(),'video.html')}}}});
