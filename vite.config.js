import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import lyricsSearch from './netlify/functions/lyrics-search.mjs';
function localLyrics(){
  return {name:'verse-local-lyrics',configureServer(server){
    let busy=false;
    server.middlewares.use('/api/local-audio',async(req,res)=>{
      const fail=(status,error)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error}));};
      if(req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:5173'||req.headers['x-verse-local']!=='1')return fail(403,'Solicitacao local invalida.');
      if(busy)return fail(429,'Processamento em andamento.');
      busy=true;let dir;
      try{
        const params=new URL(req.url,'http://127.0.0.1').searchParams;
        const start=Number(params.get('start')),duration=Number(params.get('duration'));
        if(!Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<=0||duration>36000)return fail(400,'Recorte invalido.');
        let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>200*1024*1024)return fail(413,'Arquivo muito grande.');chunks.push(chunk);}
        dir=await mkdtemp(join(tmpdir(),'verse-'));const input=join(dir,'input'),output=join(dir,'audio.mp3');await writeFile(input,Buffer.concat(chunks));
        await new Promise((resolve,reject)=>{let p=spawn(process.env.VERSE_FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-ss',String(start),'-i',input,'-t',String(duration),'-vn','-map','0:a:0','-ac','1','-ar','16000','-c:a','libmp3lame','-b:a','64k','-y',output],{windowsHide:true,stdio:['ignore','ignore','pipe']});let err='';p.stderr.on('data',b=>{err=(err+b).slice(-1500)});let timer=setTimeout(()=>p.kill(),120000);p.on('error',e=>{clearTimeout(timer);reject(e)});p.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error(err||'FFmpeg falhou'))});});
        res.setHeader('Content-Type','audio/mpeg');res.end(await readFile(output));
      }catch(e){fail(e.code==='ENOENT'?503:500,e.code==='ENOENT'?'FFmpeg nativo nao instalado.':e.message);}finally{busy=false;if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});}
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
export default defineConfig({plugins:[localLyrics()],server:{host:'127.0.0.1',port:5173,strictPort:true},build:{rollupOptions:{input:{main:resolve(process.cwd(),'index.html'),legacy:resolve(process.cwd(),'lyrics.html'),video:resolve(process.cwd(),'video.html')}}}});
