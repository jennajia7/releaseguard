// Serves the built React dashboard from a PRIVATE S3 bucket over HTTPS
// (API Gateway HTTP API -> this Lambda -> S3 GetObject).
//
// The design calls for S3 + CloudFront, but the AWS Academy Learner Lab account
// cannot create CloudFront distributions or origin access controls. This keeps the
// bucket private (public access fully blocked) and still gives an HTTPS URL.
// In a normal account, replace this with CloudFront + Origin Access Control.

import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';

const s3 = new S3Client({});
const BUCKET = process.env.SITE_BUCKET;

const CONTENT_TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  ico: 'image/x-icon',
};

function keyFor(path) {
  const clean = path.replace(/^\/+/, '');

  if (clean === '' || clean.includes('..')) {
    return 'index.html';
  }

  return clean;
}

async function fetchObject(key) {
  try {
    return await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  } catch (error) {
    if (error.name === 'NoSuchKey') {
      return null;
    }

    throw error;
  }
}

export async function handler(event) {
  let key = keyFor(event.rawPath || '/');
  let object = await fetchObject(key);

  // Unknown paths fall back to the app shell.
  if (!object) {
    key = 'index.html';
    object = await fetchObject(key);
  }

  const extension = key.split('.').pop();
  const bytes = await object.Body.transformToByteArray();

  // Hashed build assets never change; the shell and config must always be fresh.
  const cacheControl = key.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';

  return {
    statusCode: 200,
    headers: {
      'content-type': CONTENT_TYPES[extension] || 'application/octet-stream',
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'strict-transport-security': 'max-age=31536000',
    },
    body: Buffer.from(bytes).toString('base64'),
    isBase64Encoded: true,
  };
}
