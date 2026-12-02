// GET /scans?repoId=&limit=. Contract: docs/contracts/api.md
import { notImplemented } from '../shared/http.js';

export async function handler(event) {
  // TODO:
  // Query GSI repo-history, ScanIndexForward false, Limit from query string (default 20).
  // Also serve GET /commits/{sha}: Query GSI commit-history.
  return notImplemented('listScans');
}
