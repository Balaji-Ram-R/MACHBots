import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import zlib from 'node:zlib';
const root=path.resolve('dist');
const types={
  '.html':'text/html; charset=utf-8',
  '.css':'text/css',
  '.js':'text/javascript',
  '.mjs':'text/javascript',
  '.json':'application/json',
  '.svg':'image/svg+xml',
  '.webp':'image/webp',
  '.png':'image/png',
  '.txt':'text/plain',
  '.gltf':'model/gltf+json',
  '.splinecode':'application/octet-stream',
  '.bin':'application/octet-stream',
  '.wasm':'application/wasm',
  '.jpg':'image/jpeg',
  '.woff2':'font/woff2'
};
// Mirrors dist/_headers, but keeps assets for minutes rather than days while editing.
const cacheControl=pathname=>pathname.startsWith('/chunks/')?'public, max-age=31536000, immutable'
  :pathname.startsWith('/assets/')?'public, max-age=300':'no-cache';
const brotli=promisify(zlib.brotliCompress);
const compressible=new Set(['.html','.css','.js','.mjs','.json','.svg','.txt','.wasm','.gltf']);
const compressed=new Map();
// Compress once per file version, then serve from memory.
async function encode(file,info,data){
  const key=`${file}:${info.mtimeMs}:${info.size}`;
  if(!compressed.has(key))compressed.set(key,await brotli(data,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:5}}));
  return compressed.get(key);
}
// Send the same security headers as the live host, so CSP problems show up locally.
const siteHeaders=Object.fromEntries((await readFile(path.join(root,'_headers'),'utf8').catch(()=>''))
  .split(/\n(?=\/)/)[0].split('\n').slice(1).filter(line=>line.includes(':'))
  .map(line=>[line.slice(0,line.indexOf(':')).trim(),line.slice(line.indexOf(':')+1).trim()]));
http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    let file=path.resolve(root,'.'+pathname);
    if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);return res.end();}
    let info=await stat(file);
    if(info.isDirectory()){file=path.join(file,'index.html');info=await stat(file);}
    const ext=path.extname(file);
    const etag=`"${info.size.toString(16)}-${Math.round(info.mtimeMs).toString(16)}"`;
    const headers={
      ...siteHeaders,
      'Content-Type':types[ext]||'application/octet-stream',
      'Cache-Control':cacheControl(pathname),
      'ETag':etag,
      'Vary':'Accept-Encoding'
    };
    if(req.headers['if-none-match']===etag){res.writeHead(304,headers);return res.end();}
    let data=await readFile(file);
    if(compressible.has(ext)&&/\bbr\b/.test(req.headers['accept-encoding']||'')){
      data=await encode(file,info,data);
      headers['Content-Encoding']='br';
    }
    headers['Content-Length']=data.length;
    res.writeHead(200,headers);
    res.end(data);
  }catch{
    try {
      res.writeHead(404,{'Content-Type':'text/html'});
      res.end(await readFile(path.join(root,'404.html')));
    } catch {
      res.writeHead(404);
      res.end('Not Found');
    }
  }
}).listen(4173,'0.0.0.0',()=>console.log('M.A.C.H Robotic server running at http://localhost:4173 and http://127.0.0.1:4173'));
