// Talks to the ReleaseGuard scan API. The API address is read at runtime from
// /config.json, so the same build works locally and on S3 + CloudFront.
//
// If config.json has no apiBase, the dashboard runs in demo mode with a saved
// sample report, which is handy for local development or a backup demo.

let config = null;

async function loadConfig() {
  if (config) {
    return config;
  }

  try {
    const response = await fetch('/config.json', { cache: 'no-store' });

    config = await response.json();
  } catch {
    config = { apiBase: '' };
  }

  return config;
}

export async function isDemoMode() {
  const { apiBase } = await loadConfig();

  return !apiBase;
}

async function request(path, options = {}) {
  const { apiBase } = await loadConfig();
  const response = await fetch(`${apiBase.replace(/\/$/, '')}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });

  const body = await response.json().catch(() => {
    return {};
  });

  if (!response.ok) {
    const error = new Error(body.error || `Request failed (${response.status})`);

    error.status = response.status;
    throw error;
  }

  return body;
}

// ---- demo mode ---------------------------------------------------------------

const demoJobs = {};

async function demoReport(jobId, targetId) {
  const response = await fetch('/sample-report.json');
  const report = await response.json();

  return { ...report, jobId, targetId };
}

function demoStatus(job) {
  const seconds = (Date.now() - job.started) / 1000;

  if (seconds < 4) {
    return 'PENDING';
  }

  if (seconds < 8) {
    return 'RUNNING';
  }

  return 'COMPLETED';
}

// ---- public API --------------------------------------------------------------

export async function getTargets() {
  if (await isDemoMode()) {
    return ['demo-api', 'demo-api-user'];
  }

  const body = await request('/targets');

  return body.targets;
}

export async function startScan(targetId) {
  if (await isDemoMode()) {
    if (!['demo-api', 'demo-api-user'].includes(targetId)) {
      const error = new Error(`Target "${targetId}" is not on the approved list`);

      error.status = 403;
      throw error;
    }

    const jobId = `job-demo-${Date.now()}`;

    demoJobs[jobId] = { targetId, started: Date.now() };

    return { jobId, targetId, status: 'PENDING' };
  }

  return request('/scans', { method: 'POST', body: JSON.stringify({ targetId }) });
}

export async function getScan(jobId) {
  if (await isDemoMode()) {
    const job = demoJobs[jobId];

    if (!job) {
      return { jobId, status: 'COMPLETED', report: await demoReport(jobId, 'demo-api') };
    }

    const status = demoStatus(job);

    if (status !== 'COMPLETED') {
      return { jobId, status };
    }

    return { jobId, status, report: await demoReport(jobId, job.targetId) };
  }

  return request(`/scans/${encodeURIComponent(jobId)}`);
}

export async function listScans() {
  if (await isDemoMode()) {
    const report = await demoReport('local-001', 'demo-api');

    return [
      {
        jobId: report.jobId,
        targetId: report.targetId,
        status: 'COMPLETED',
        summary: report.summary,
        finishedAt: report.finishedAt,
      },
    ];
  }

  const body = await request('/scans');

  return body.scans;
}
