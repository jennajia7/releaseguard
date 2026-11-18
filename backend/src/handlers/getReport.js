// GET /scans/{jobId}/report?scan=SAST. Contract: docs/contracts/api.md
import { notImplemented } from '../shared/http.js';

export async function handler(event) {
  // TODO:
  // Read <scan>ReportKey from the job row; 404 if absent; return a presigned GET URL (900 s).
  return notImplemented('getReport');
}
