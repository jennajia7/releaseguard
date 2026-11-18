// GET /targets
import { json } from '../shared/http.js';
import { parseApprovedTargets } from '../shared/targets.js';

export async function handler() {
  return json(200, parseApprovedTargets().map(({ id, name }) => ({ id, name })));
}
