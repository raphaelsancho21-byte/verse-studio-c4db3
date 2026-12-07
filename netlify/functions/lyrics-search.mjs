export default async function(req){
  const respond=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
  if(req.method!=='POST')return respond({error:'Método não permitido'},405);
  try{
    const {query}=await req.json();
    if(typeof query!=='string'||!query.trim()||query.length>250)return respond({error:'Informe título ou artista.'},400);
    const url=new URL('https://lrclib.net/api/search');url.searchParams.set('q',query.trim());
    const r=await fetch(url,{headers:{'User-Agent':'VERSE Studio/16 (https://github.com/raphaelsancho21-byte/verse-studio)'},signal:AbortSignal.timeout(12000)});
    if(!r.ok)return respond({error:'LRCLIB indisponível: '+r.status},502);
    const data=await r.json();
    return respond({results:data.filter(x=>x.plainLyrics).slice(0,20).map(x=>({title:x.trackName,artist:x.artistName,duration:x.duration,lyrics:x.plainLyrics,synced:x.syncedLyrics}))});
  }catch(e){return respond({error:'Não foi possível consultar a LRCLIB.'},502);}
}
