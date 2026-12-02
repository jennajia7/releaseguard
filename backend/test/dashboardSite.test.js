import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, keyFor } from '../src/handlers/dashboardSite.js';
import { fakeClient } from './fakes.js';

Object.assign(process.env, { SITE_BUCKET: 'site', API_URL: 'https://api.example/v1/', API_KEY: 'secret-key' });

const httpEvent = (method, rawPath, extra = {}) => ({ rawPath, requestContext: { http: { method } }, headers: {}, ...extra });
const object = (text) => ({ Body: { transformToByteArray: async () => new TextEncoder().encode(text) } });
const noSuchKey = () => Object.assign(new Error('missing'), { name: 'NoSuchKey' });

function fakeFetch(status = 200, text = '{"ok":true}') {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return { status, headers: new Map([['content-type', 'application/json']]), text: async () => text };
  };
  return Object.assign(impl, { calls });
}

test('/api/* is proxied to the REST API with the key added server side', async () => {
  const fetch = fakeFetch(202, '{"jobId":"j1"}');
  const res = await handle(httpEvent('POST', '/api/scans', {
    rawQueryString: 'a=1',
    headers: { 'content-type': 'application/json', cookie: 'x=y', 'x-api-key': 'from-browser' },
    body: '{"scanType":"PENTEST"}',
  }), { s3: fakeClient(), fetch });

  assert.equal(res.statusCode, 202);
  assert.equal(res.body, '{"jobId":"j1"}');
  const [{ url, init }] = fetch.calls;
  assert.equal(url, 'https://api.example/v1/scans?a=1');
  assert.equal(init.method, 'POST');
  assert.deepEqual(init.headers, { 'x-api-key': 'secret-key', 'content-type': 'application/json' }, 'cookies and browser keys are dropped');
  assert.equal(init.body, '{"scanType":"PENTEST"}');
});

test('GET requests are proxied without a body', async () => {
  const fetch = fakeFetch();
  await handle(httpEvent('GET', '/api/scans/j1/report', { body: 'ignored' }), { s3: fakeClient(), fetch });
  assert.equal(fetch.calls[0].url, 'https://api.example/v1/scans/j1/report');
  assert.equal(fetch.calls[0].init.body, undefined);
});

test('static files come from the site bucket; unknown paths fall back to index.html', async () => {
  const s3 = fakeClient((_, input) => {
    if (input.Key === 'assets/app-123.js') return object('console.log(1)');
    if (input.Key === 'index.html') return object('<html>');
    throw noSuchKey();
  });

  const asset = await handle(httpEvent('GET', '/assets/app-123.js'), { s3, fetch: fakeFetch() });
  assert.equal(asset.headers['content-type'], 'application/javascript');
  assert.match(asset.headers['cache-control'], /immutable/);
  assert.equal(Buffer.from(asset.body, 'base64').toString(), 'console.log(1)');

  const route = await handle(httpEvent('GET', '/jobs/j1'), { s3, fetch: fakeFetch() });
  assert.equal(route.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(route.headers['cache-control'], 'no-cache');
});

test('path traversal cannot leave the bucket root', () => {
  assert.equal(keyFor('/../secret'), 'index.html');
  assert.equal(keyFor('/assets/%2e%2e/x'), 'index.html');
  assert.equal(keyFor('/'), 'index.html');
  assert.equal(keyFor('/%E0%A4%A'), 'index.html', 'malformed escapes do not throw');
  assert.equal(keyFor('/config.json'), 'config.json');
});
