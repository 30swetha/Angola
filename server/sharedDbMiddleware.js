import { checkAiProvidersHealth } from './chatEngine.js';

const FASTAPI_BASE = 'http://127.0.0.1:8000';

async function proxyToFastApi(req, res, targetPath, bodyBuffer) {
  const targetUrl = `${FASTAPI_BASE}${targetPath}`;
  try {
    const forwardHeaders = {
      'Content-Type': req.headers['content-type'] || 'application/json',
    };
    if (req.headers?.authorization) {
      forwardHeaders['Authorization'] = req.headers.authorization;
    }
    const fetchOpts = {
      method: req.method,
      headers: forwardHeaders,
    };
    if (req.method !== 'GET' && req.method !== 'HEAD' && bodyBuffer) {
      fetchOpts.body = bodyBuffer;
    }

    const upstream = await fetch(targetUrl, fetchOpts);
    const contentType = upstream.headers.get('content-type') || 'application/json';
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', contentType);

    if (contentType.includes('text/event-stream') && upstream.body) {
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      const reader = upstream.body.getReader();
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
      return res.end();
    }

    const text = await upstream.text();
    return res.end(text);
  } catch (err) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(
      JSON.stringify({
        error: 'FastAPI backend offline',
        fallback: true,
        message: err?.message || 'FastAPI service unreachable',
      })
    );
  }
}

export function createSharedDbMiddleware(env = {}) {
  return async function sharedDbMiddleware(req, res, next) {
    const fullUrl = req.url || '';
    const urlPath = fullUrl.split('?')[0];

    const isHandledPrefix =
      urlPath.startsWith('/api/db/') ||
      urlPath === '/api/chat' ||
      urlPath.startsWith('/api/chat/') ||
      urlPath.startsWith('/api/ai/') ||
      urlPath.startsWith('/api/ml/');

    if (!isHandledPrefix) {
      return next();
    }

    if (req.method === 'GET' && urlPath === '/api/ai/health') {
      const healthResult = await checkAiProvidersHealth(env);
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(healthResult));
    }

    // Rewrite legacy dev paths cleanly onto FastAPI Postgres endpoints
    let targetPath = fullUrl;
    if (fullUrl.startsWith('/api/ml/')) {
      targetPath = fullUrl.replace(/^\/api\/ml/, '');
    } else if (fullUrl === '/api/db/decision') {
      targetPath = '/decisions';
    } else if (fullUrl.startsWith('/api/db/')) {
      targetPath = fullUrl.replace(/^\/api\/db/, '');
      if (targetPath.startsWith('/all') || targetPath.startsWith('/events')) {
        targetPath = `/db${targetPath}`;
      }
    } else if (fullUrl.startsWith('/api/')) {
      targetPath = fullUrl.replace(/^\/api/, '');
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return proxyToFastApi(req, res, targetPath, null);
    }

    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', async () => {
      const bodyBuffer = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      return proxyToFastApi(req, res, targetPath, bodyBuffer);
    });
  };
}
