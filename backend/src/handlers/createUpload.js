// POST /uploads. Contract: docs/contracts/api.md
import { notImplemented } from '../shared/http.js';

export async function handler(event) {
  // TODO:
  // sourceKey = source/u_<uuid>/source.zip; return a presigned PUT URL (900 s) for ARTIFACTS_BUCKET.
  return notImplemented('createUpload');
}
