import {cashierQuery} from './cashier-mysql.mjs';
import http from 'node:http';

import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join, extname } from 'node:path';

const defaultRoot = fileURLToPath(new URL('./dist/', import.meta.url));
export const VERSION = '0.0.7';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

export function createServer({ root = defaultRoot } = {}) {
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch { res.writeHead(400); res.end(); return; }
    const { pathname } = url;
    if (pathname === '/api/cashier') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      try {
        const result=await cashierQuery(url.searchParams,res);
        res.end(JSON.stringify(result));
      } catch(error) {
        const messages={MYSQL_NOT_CONFIGURED:'请在服务端配置 MYSQL_PASSWORD 后重新启动',BAD_REQUEST:'查询范围或参数无效',
          ER_ACCESS_DENIED_ERROR:'MySQL 账号或密码验证失败',ER_BAD_FIELD_ERROR:'数据表字段与报表配置不匹配',ER_NO_SUCH_TABLE:'当前库中没有找到收银台数据表'};
        res.statusCode=error.code==='BAD_REQUEST'?400:503;
        res.end(JSON.stringify({error:messages[error.code]||'MySQL 读取失败，请检查服务端连接和只读权限'}));
      }
      return;
    }
    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ status: 'ok', version: VERSION }));
      return;
    }
    const home = pathname === '/' || pathname === '/index.html';
    const asset = /^\/assets\/[A-Za-z0-9_-]+\.(?:js|css|woff2|svg)$/.test(pathname);
    if (!home && !asset && pathname !== '/cashier.html') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'Not Found');
      return;
    }
    try {
      const file = join(root, home ? 'cashier.html' : pathname.slice(1));
      const content = await readFile(file);
      if (asset) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.writeHead(200, { 'Content-Type': types[extname(file)], 'Content-Length': content.length });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      const status = error.code === 'ENOENT' ? (home ? 503 : 404) : 500;
      if (status !== 404) console.error('Unable to read built frontend:', error.message);
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : home ? 'Frontend unavailable. Run npm ci and npm run build.' : 'Not Found');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await access(join(defaultRoot, 'cashier.html')).catch(() => { throw new Error('Frontend not built. Run npm ci and npm run build before starting.'); });
  const host = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT || 18082);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  const server = createServer();
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, host, () => console.log(`adver-data v${VERSION} listening on http://${host}:${port}`));
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => { server.close(); server.closeIdleConnections(); });
  }
}


