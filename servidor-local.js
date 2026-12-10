const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORTA = Number(process.env.PORT || 8130);
const RAIZ = __dirname;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json' };
const ROTAS = { '/api/mcp': require('./api/mcp.js'), '/api/consulta': require('./api/consulta.js') };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rota = ROTAS[url.pathname];
  if (rota) {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', () => {
      const r = { method: req.method, query: Object.fromEntries(url.searchParams), body: corpo || undefined };
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (d) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(d)); return res; };
      rota(r, res);
    });
    return;
  }
  const arquivo = path.join(RAIZ, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!arquivo.startsWith(RAIZ) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
    res.statusCode = 404;
    return res.end('Não encontrado');
  }
  res.setHeader('Content-Type', TIPOS[path.extname(arquivo)] || 'application/octet-stream');
  fs.createReadStream(arquivo).pipe(res);
}).listen(PORTA, () => console.log(`Dados do Brasil em http://localhost:${PORTA}`));
