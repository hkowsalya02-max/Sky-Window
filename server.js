import http from 'node:http';
import {readFile} from 'node:fs/promises';
import handler from './api/sky.js';
const config=JSON.parse(await readFile(new URL('./vercel.json',import.meta.url),'utf8'));
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/styles.css':['styles.css','text/css']};
const server=http.createServer(async(req,res)=>{
  for(const {key,value} of config.headers[0].headers)res.setHeader(key,value);
  let path;try{path=new URL(req.url,'http://localhost').pathname;}catch{res.writeHead(400);return res.end('Bad request');}
  if(path==='/api/sky'){res.status=code=>{res.statusCode=code;return res;};res.json=body=>res.end(JSON.stringify(body));return handler(req,res);}
  if(!Object.hasOwn(files,path)){res.writeHead(404);return res.end('Not found');}
  try{const [file,mime]=files[path];const data=await readFile(new URL('./public/'+file,import.meta.url));res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});res.end(data);}
  catch{res.writeHead(500);res.end('Unable to load page');}
});
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Sky Window running locally'));
