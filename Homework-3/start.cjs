// Small example server for the supplied contract's flat JSON examples only.
const http = require('node:http');
const fs = require('node:fs');
const spec = fs.readFileSync(__dirname+'/http-monitor.yaml','utf8');
const routes = new Map();
let path, method;
for (const part of spec.split(/(?=^  \/|^    (?:get|post|patch):|^        '2\d\d':)/m)) {
  if (part.startsWith('  /')) path = part.split(':')[0].trim();
  if (/^    (get|post|patch):/.test(part)) method = part.split(':')[0].trim().toUpperCase();
  if (!/^        '2/.test(part)) continue;
  const lines = part.split(/\r?\n              example:\r?\n/)[1].split(/\r?\n/);
  const array = lines[0].trim().startsWith('- ');
  const obj = {};
  for (const line of lines) {
    const pair = line.match(/^              (?:- |  )(\w+): (.+)$/);
    if (!pair) break;
    const value = pair[2];
    obj[pair[1]] = value==='null'?null:/^\d+$/.test(value)?Number(value):value.replace(/^'|'$/g,'');
  }
  routes.set(method+' '+path,[Number(part.slice(9,12)),array?[obj]:obj]);
}
if (routes.size!==7) throw Error('Unexpected OpenAPI structure');
http.createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,OPTIONS');
  if (req.method==='OPTIONS') return res.writeHead(204).end();
  const route = req.url.split('?')[0].replace(/^\/urls\/\d+/, '/urls/{id}');
  const [status,data] = routes.get(req.method+' '+route) || [404,{}];
  req.resume();
  res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data));
}).listen(4010,'localhost');
http.createServer((req,res)=>{
  const file = req.url==='/'?'index.html':req.url.slice(1);
  const types = new Map([['index.html','text/html'],['app.js','text/javascript'],['style.css','text/css']]);
  if (!types.has(file)) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':types.get(file)+'; charset=utf-8'}).end(fs.readFileSync(__dirname+'/'+file));
}).listen(5173,'localhost',()=>console.log('Open http://localhost:5173'));
