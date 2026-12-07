const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const demoCandles = require('./demo-candles.cjs');
const root = __dirname;
const routes = { '/tradingview': 'tradingview.html', '/toolbar.js': 'toolbar.js', '/': 'index.html', '/logo.png': 'logo.png', '/app.js': 'app.js', '/engine.js': 'engine.js', '/style.css': 'style.css', '/chart.js': 'chart.bundle.js', '/chart.bundle.js.LEGAL.txt': 'chart.bundle.js.LEGAL.txt', '/third-party-licenses.txt': 'third-party-licenses.txt', '/candles.csv': 'Data/EURUSD/DAT_MT_EURUSD_M1_202610.csv' };
Object.assign(routes, { '/': 'dashboard.html', '/dashboard':'dashboard.html', '/dashboard.css':'dashboard.css', '/dashboard.js':'dashboard.js', '/replay': 'index.html', '/replay.html': 'index.html', '/menu.css': 'menu.css', '/menu.js': 'menu.js', '/sessions.js':'sessions.js' });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv', '.png':'image/png', '.txt':'text/plain' };
http.createServer((req, res) => {
  const file = routes[new URL(req.url, 'http://localhost').pathname];
  if (!file) { res.writeHead(404); return res.end('Not found'); }
  const filename = path.join(root, file);
  fs.stat(filename, (error, stat) => {
    if (error?.code === 'ENOENT' && file === routes['/candles.csv']) {
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-cache', 'X-MeowPips-Dataset': 'demo' });
      return res.end(demoCandles());
    }
    if (error) { res.writeHead(404); return res.end('Missing asset. Run npm install.'); }
    res.writeHead(200, { 'Content-Type': (mime[path.extname(filename)] || 'application/octet-stream') + '; charset=utf-8', 'Content-Length': stat.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(filename).pipe(res);
  });
}).listen(4173, '127.0.0.1', () => console.log('MeowPips Replay ready at http://127.0.0.1:4173'));
