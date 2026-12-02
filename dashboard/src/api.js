// Client for the ReleaseGuard API (docs/contracts/api.md).
//
// The API base is read at runtime from /config.json. Deployed, it is "/api": the dashboard site Lambda proxies
// those calls to the REST API and adds the API key, so the browser never holds a key (decision 012).
// With no apiBase the dashboard runs in demo mode on saved sample reports (local development, backup demo).

let configPromise = null;

function loadConfig() {
  configPromise ??= fetch('/config.json', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => ({}))
    .then((cfg) => ({ apiBase: (cfg.apiBase ?? '').replace(/\/$/, '') }));
  return configPromise;
}

export async function isDemoMode() {
  return !(await loadConfig()).apiBase;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  const { apiBase } = await loadConfig();
  const res = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...options.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? body.message ?? `Request failed (${res.status})`, res.status);
  return body;
}

// ---- demo mode: jobs advance on a timer and finish with the saved sample reports ------------------------------

const demoJobs = new Map();
const DEMO_STEPS = [['QUEUED', 0], ['DISPATCHED', 2], ['RUNNING', 6], ['COMPLETED', 9]];

function demoStatus(job) {
  const seconds = (Date.now() - job.started) / 1000;
  return DEMO_STEPS.filter(([, at]) => seconds >= at).pop()[0];
}

async function demoSample(scan) {
  return (await fetch(`/sample-${scan.toLowerCase()}.json`)).json();
}

async function demoRow(job) {
  const status = demoStatus(job);
  const row = { ...job.row, status: status === 'COMPLETED' ? 'COMPLETED' : 'QUEUED' };
  for (const scan of job.row.scanTypes) {
    const prefix = scan.toLowerCase();
    row[`${prefix}Status`] = status;
    if (status === 'COMPLETED') {
      const report = await demoSample(scan);
      row[`${prefix}Verdict`] = report.verdict;
      row[`${prefix}Counts`] = report.counts;
      row[`${prefix}ReportKey`] = `reports/${job.row.jobId}/${prefix}.json`;
    }
  }
  if (status === 'COMPLETED') {
    const order = ['PASS', 'WARNING', 'FAIL'];
    row.verdict = job.row.scanTypes.map((s) => row[`${s.toLowerCase()}Verdict`]).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
    row.finalizedAt = new Date(job.started + 9000).toISOString();
  }
  return row;
}

const demo = {
  getTargets: async () => [{ id: 'team-test-api', name: 'Team test API (controlled)' }],
  uploadSource: async () => `source/web/u_demo-${Date.now()}/source.zip`,
  createScan: async (body) => {
    if (body.targetId && body.targetId !== 'team-test-api') throw new ApiError('targetId is not an approved target', 400);
    const scanTypes = body.scanType === 'BOTH' ? ['SAST', 'PENTEST'] : [body.scanType];
    const jobId = `j_demo${Date.now().toString(16)}`;
    demoJobs.set(jobId, {
      started: Date.now(),
      row: { jobId, repoId: body.repoId, scanTypes, targetId: body.targetId, trigger: 'web', createdAt: new Date().toISOString() },
    });
    return { jobId, status: 'QUEUED' };
  },
  getScan: async (jobId) => {
    const job = demoJobs.get(jobId);
    if (!job) throw new ApiError('job not found', 404);
    return demoRow(job);
  },
  listScans: async (repoId) => {
    const rows = await Promise.all([...demoJobs.values()].filter((j) => j.row.repoId === repoId).map(demoRow));
    return { items: rows.reverse(), nextToken: null };
  },
  getReport: async (jobId, scan) => ({ ...(await demoSample(scan)), jobId }),
};

// ---- public API -----------------------------------------------------------------------------------------------

const live = {
  getTargets: () => request('/targets'),

  // Uploads a zip through a presigned S3 URL and returns its sourceKey for POST /scans.
  uploadSource: async (file) => {
    const { uploadUrl, sourceKey } = await request('/uploads', { method: 'POST', body: '{}' });
    const res = await fetch(uploadUrl, { method: 'PUT', headers: { 'content-type': 'application/zip' }, body: file });
    if (!res.ok) throw new ApiError(`Upload failed (${res.status})`, res.status);
    return sourceKey;
  },

  createScan: (body) => request('/scans', { method: 'POST', body: JSON.stringify(body) }),
  getScan: (jobId) => request(`/scans/${encodeURIComponent(jobId)}`),

  listScans: (repoId, nextToken) => {
    const qs = new URLSearchParams({ repoId, limit: '20' });
    if (nextToken) qs.set('nextToken', nextToken);
    return request(`/scans?${qs}`);
  },

  // The API returns a short-lived presigned S3 URL; the report itself is read from S3 directly.
  getReport: async (jobId, scan) => {
    const { url } = await request(`/scans/${encodeURIComponent(jobId)}/report?scan=${scan}`);
    const res = await fetch(url);
    if (!res.ok) throw new ApiError(`Could not read the report (${res.status})`, res.status);
    return res.json();
  },
};

async function impl() {
  return (await isDemoMode()) ? demo : live;
}

export const getTargets = async () => (await impl()).getTargets();
export const uploadSource = async (file) => (await impl()).uploadSource(file);
export const createScan = async (body) => (await impl()).createScan(body);
export const getScan = async (jobId) => (await impl()).getScan(jobId);
export const listScans = async (repoId, nextToken) => (await impl()).listScans(repoId, nextToken);
export const getReport = async (jobId, scan) => (await impl()).getReport(jobId, scan);
