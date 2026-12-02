// Serves the dashboard (HTTP API -> this Lambda), decision 012:
//   /api/*  proxied to the REST API with the dashboard's API key added here, so the key never reaches the browser
//           and the browser only talks to its own origin (no CORS for API calls)
//   other   static files from the private site bucket; unknown paths fall back to index.html (single-page app)
// Learner Lab cannot create CloudFront distributions, which is what this replaces.
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { s3 } from '../shared/clients.js';

const CONTENT_TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  ico: 'image/x-icon',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
  'x-frame-options': 'DENY',
};

// Request headers worth forwarding to the API; everything else (cookies, host, ...) is dropped.
const FORWARDED_HEADERS = ['content-type', 'accept'];

export function keyFor(path) {
  let clean;
  try {
    clean = decodeURIComponent(path).replace(/^\/+/, '');
  } catch {
    return 'index.html';
  }
  if (clean === '' || clean.split('/').includes('..')) return 'index.html';
  return clean;
}

async function getObject(deps, key) {
  try {
    return await deps.s3.send(new GetObjectCommand({ Bucket: process.env.SITE_BUCKET, Key: key }));
  } catch (err) {
    if (err.name === 'NoSuchKey' || err.name === 'AccessDenied') return null;
    throw err;
  }
}

async function serveStatic(deps, path) {
  let key = keyFor(path);
  let object = await getObject(deps, key);
  if (!object) {
    key = 'index.html';
    object = await getObject(deps, key);
    if (!object) return { statusCode: 404, headers: SECURITY_HEADERS, body: 'dashboard not deployed yet' };
  }
  const bytes = await object.Body.transformToByteArray();
  return {
    statusCode: 200,
    headers: {
      ...SECURITY_HEADERS,
      'content-type': CONTENT_TYPES[key.split('.').pop()] ?? 'application/octet-stream',
      // Hashed build assets never change; the shell and config.json must always be fresh.
      'cache-control': key.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    },
    body: Buffer.from(bytes).toString('base64'),
    isBase64Encoded: true,
  };
}

async function proxyApi(deps, event) {
  const path = event.rawPath.slice('/api'.length) || '/';
  const url = `${process.env.API_URL.replace(/\/$/, '')}${path}${event.rawQueryString ? `?${event.rawQueryString}` : ''}`;
  const method = event.requestContext.http.method;

  const headers = { 'x-api-key': process.env.API_KEY };
  for (const name of FORWARDED_HEADERS) {
    if (event.headers?.[name]) headers[name] = event.headers[name];
  }
  let body;
  if (event.body !== undefined && method !== 'GET' && method !== 'HEAD') {
    body = event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body;
  }

  const res = await deps.fetch(url, { method, headers, body, redirect: 'manual' });
  return {
    statusCode: res.status,
    headers: { ...SECURITY_HEADERS, 'content-type': res.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' },
    body: await res.text(),
  };
}

export async function handle(event, deps) {
  const path = event.rawPath || '/';
  if (path === '/api' || path.startsWith('/api/')) return proxyApi(deps, event);
  return serveStatic(deps, path);
}

export const handler = (event) => handle(event, { s3, fetch });
