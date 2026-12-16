'use strict';
// Real original asset builders, with an Android bridge emulator. No substitute geometry.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),cp=require('node:child_process');
const [seq,scene,out]=process.argv.slice(2);
const assets=path.resolve(__dirname,'../android/app/src/main/assets');
const world=JSON.parse(fs.readFileSync(seq,'utf8')).frames.at(-1);
const chest=JSON.parse(fs.readFileSync(scene,'utf8')).chest;
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'legacy-live.json'),JSON.stringify(world));
const chrome=process.env.CHROME||['google-chrome','chromium','chromium-browser'].find(c=>cp.spawnSync('which',[c]).status===0);
if(!chrome)throw Error('Chromium or Chrome required');
let proc,timer,finished=false;
function finish(code,msg){if(finished)return;finished=true;clearTimeout(timer);console.log(msg);if(proc)proc.kill('SIGKILL');server.close();process.exitCode=code;}
const injected=`<script>
window.__CHEST__=${JSON.stringify(chest)};
let blocks=[],size=8;
window.Android={
 terrainRequest(){return false},
 villageBegin(){blocks=[new Uint8Array([71,84,80,86,73,76,49,0])];size=8;return true},
 villageBlock(b64){let bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));size+=bytes.length;if(size>128*1024*1024)return false;blocks.push(bytes);return true},
 villageEnd(report){let blob=new Blob(blocks);fetch('/mesh',{method:'POST',body:blob,headers:{'X-Report':encodeURIComponent(report)}});return true},
 villageAbort(msg){fetch('/fail',{method:'POST',body:msg})},
 error(msg){console.error(msg)},
 ready(){setTimeout(()=>{try{PetApp.push(JSON.stringify(${JSON.stringify(world)}));setTimeout(()=>PetApp.exportVillage(),1200)}catch(e){Android.villageAbort(String(e.stack||e))}},100)}
};
</script>`;
const server=http.createServer((req,res)=>{
  if(req.url==='/mesh'&&req.method==='POST'){
    let file=fs.createWriteStream(path.join(out,'legacy-village.bin'));req.pipe(file);
    file.on('finish',()=>{try{let report=JSON.parse(decodeURIComponent(req.headers['x-report']));if(report.robots!==33||report.triangles<100000)throw Error('Incomplete original geometry: '+JSON.stringify(report));res.end('ok');finish(0,'Original scene exported: '+JSON.stringify(report));}catch(e){res.end('failed');finish(1,String(e));}});return;
  }
  if(req.url==='/fail'){let data='';req.on('data',c=>data+=c);req.on('end',()=>{res.end('failed');finish(1,data)});return;}
  let name=req.url==='/'?'pet3d.html':req.url.slice(1);
  if(!/^[a-zA-Z0-9._-]+$/.test(name)){res.writeHead(404).end();return}
  let file=path.join(assets,name);if(!fs.existsSync(file)){res.writeHead(404).end();return}
  res.setHeader('Content-Type',name.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8');
  if(name==='pet3d.html'){res.end(fs.readFileSync(file,'utf8').replace('<script src="three.min.js">',injected+'<script src="three.min.js">'));}else fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1',()=>{
 const port=server.address().port;
 proc=cp.spawn(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=800,600','http://127.0.0.1:'+port+'/'],{stdio:['ignore','ignore','ignore']});
 proc.on('error',e=>finish(1,String(e)));proc.on('exit',code=>{if(!finished)finish(1,'Chrome exited '+code)});
 timer=setTimeout(()=>finish(1,'Original scene conversion timed out'),120000);
});
