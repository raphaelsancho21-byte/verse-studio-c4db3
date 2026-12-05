import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import lyricsSearch from './netlify/functions/lyrics-search.mjs';
function localLyrics(){
  return {name:'verse-local-lyrics',configureServer(server){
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
