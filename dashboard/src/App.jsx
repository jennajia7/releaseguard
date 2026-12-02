import { useCallback, useEffect, useRef, useState } from 'react';

import { createScan, getReport, getScan, getTargets, isDemoMode, listScans, uploadSource } from './api.js';

const POLL_MS = 3000;
const TERMINAL = ['COMPLETED', 'ERROR', 'TIMED_OUT'];
const STEPS = ['QUEUED', 'DISPATCHED', 'RUNNING', 'COMPLETED'];
const STEP_LABELS = { QUEUED: 'Queued', DISPATCHED: 'Starting container', RUNNING: 'Scanning', COMPLETED: 'Report ready' };
const SEVERITIES = ['HIGH', 'MEDIUM', 'LOW', 'INFO'];
// Dashboard scans belong to no repository; the contract's repoId for them is "web" (docs/contracts/job-schema.md).
const WEB_REPO = 'web';
const SCAN_LABELS = { SAST: 'Code scan (SAST)', PENTEST: 'API pentest' };
const ERROR_TEXT = {
  RUNTASK_FAILED: 'the scan container could not be started',
  WORKER_CRASHED: 'the scan container stopped unexpectedly',
  TARGET_NOT_APPROVED: 'the target is not on the approved list; no request was sent to it',
  SCANNER_ERROR: 'the scanner could not finish',
  SOURCE_MISSING: 'the uploaded source zip was not found',
};

function formatTime(value) {
  return value ? new Date(value).toLocaleString() : '';
}

function seconds(from, to) {
  if (!from || !to) return null;
  return Math.max(0, Math.round((new Date(to) - new Date(from)) / 1000));
}

function jobFromUrl() {
  return new URLSearchParams(window.location.search).get('job');
}

function setJobInUrl(jobId) {
  const url = new URL(window.location.href);
  if (jobId) url.searchParams.set('job', jobId);
  else url.searchParams.delete('job');
  window.history.replaceState(null, '', url);
}

// What the job-level badge shows. The overall status only changes when the finalizer closes the job, so while
// it is open: RUNNING once any scan has left the queue, QUEUED before that.
function overallBadge(job) {
  if (job.status === 'COMPLETED') return job.verdict;
  if (TERMINAL.includes(job.status)) return job.status;
  const started = (job.scanTypes ?? []).some((scan) => {
    const status = job[`${scan.toLowerCase()}Status`];
    return status && status !== 'QUEUED';
  });
  return started ? 'RUNNING' : 'QUEUED';
}

function Badge({ value }) {
  if (!value) return null;
  return <span className={`badge badge-${value.toLowerCase()}`}>{value.replace('_', ' ')}</span>;
}

// ---- new scan -------------------------------------------------------------------------------------------------

function NewScan({ targets, onCreated }) {
  const [scanType, setScanType] = useState('PENTEST');
  const [targetId, setTargetId] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!targetId && targets.length > 0) setTargetId(targets[0].id);
  }, [targets, targetId]);

  const needsSource = scanType !== 'PENTEST';
  const needsTarget = scanType !== 'SAST';

  async function submit(overrideTarget) {
    setError('');
    try {
      let sourceKey;
      if (needsSource && !overrideTarget) {
        if (!file) throw new Error('Choose a .zip of the code to scan');
        setBusy('Uploading…');
        sourceKey = await uploadSource(file);
      }
      setBusy('Starting…');
      const body = overrideTarget
        ? { scanType: 'PENTEST', repoId: WEB_REPO, targetId: overrideTarget }
        : { scanType, repoId: WEB_REPO, sourceKey, targetId: needsTarget ? targetId : undefined };
      const { jobId } = await createScan(body);
      onCreated(jobId);
    } catch (err) {
      setError(err.status === 400 ? `Refused by the API: ${err.message}` : err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="card">
      <h2>New scan</h2>

      <div className="segmented" role="radiogroup" aria-label="Scan type">
        {['SAST', 'PENTEST', 'BOTH'].map((type) => (
          <button
            key={type}
            role="radio"
            aria-checked={scanType === type}
            className={scanType === type ? 'selected' : ''}
            onClick={() => setScanType(type)}
            disabled={Boolean(busy)}
          >
            {type === 'BOTH' ? 'Both' : SCAN_LABELS[type]}
          </button>
        ))}
      </div>

      {needsSource && (
        <label className="field">
          <span>Source code (.zip, up to 50 MB)</span>
          <input type="file" accept=".zip,application/zip" onChange={(e) => setFile(e.target.files[0] ?? null)} disabled={Boolean(busy)} />
        </label>
      )}

      {needsTarget && (
        <label className="field">
          <span>Pentest target</span>
          <select value={targetId} onChange={(e) => setTargetId(e.target.value)} disabled={Boolean(busy)}>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <small className="muted">Only approved targets can be scanned.</small>
        </label>
      )}

      <button className="primary" onClick={() => submit()} disabled={Boolean(busy) || (needsTarget && !targetId)}>
        {busy || 'Start scan'}
      </button>

      <button className="link" onClick={() => submit('https://evil.example')} disabled={Boolean(busy)}>
        Safety check: try an unapproved target
      </button>

      {error && <p className="error">{error}</p>}
    </section>
  );
}

// ---- history --------------------------------------------------------------------------------------------------

// Scans started from the dashboard, newest first. GitHub-triggered scans are filed under their repository and
// are opened by link (?job=<jobId>) instead.
function History({ refreshKey, activeJobId, onOpen }) {
  const [items, setItems] = useState([]);
  const [nextToken, setNextToken] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async (token) => {
    setError('');
    try {
      const page = await listScans(WEB_REPO, token);
      setItems((prev) => (token ? [...prev, ...page.items] : page.items));
      setNextToken(page.nextToken);
    } catch (err) {
      setError(`Could not load history: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    load(null);
  }, [load, refreshKey]);

  return (
    <section className="card">
      <h2>History</h2>

      {error && <p className="error">{error}</p>}
      {!error && items.length === 0 && <p className="muted">No scans yet.</p>}

      <ul className="history">
        {items.map((job) => (
          <li key={job.jobId}>
            <button className={`history-item ${job.jobId === activeJobId ? 'active' : ''}`} onClick={() => onOpen(job.jobId)}>
              <Badge value={overallBadge(job)} />
              <span className="history-target">{job.scanTypes.join(' + ')}{job.targetId ? ` · ${job.targetId}` : ''}</span>
              <span className="muted history-time">{formatTime(job.createdAt)}</span>
            </button>
          </li>
        ))}
      </ul>

      {nextToken && <button className="link" onClick={() => load(nextToken)}>Load more</button>}
    </section>
  );
}

// ---- job and reports ------------------------------------------------------------------------------------------

function ScanProgress({ job, scan }) {
  const prefix = scan.toLowerCase();
  const status = job[`${prefix}Status`];
  const index = STEPS.indexOf(status);
  const failed = status === 'ERROR' || status === 'TIMED_OUT';

  return (
    <div className="scan-progress">
      <div className="row space">
        <strong>{SCAN_LABELS[scan]}</strong>
        <Badge value={status === 'COMPLETED' ? job[`${prefix}Verdict`] : status} />
      </div>
      {!failed && (
        <ol className="steps">
          {STEPS.map((step, i) => (
            <li key={step} className={`step step-${i < index || status === 'COMPLETED' ? 'done' : i === index ? 'active' : 'todo'}`}>
              {STEP_LABELS[step]}
            </li>
          ))}
        </ol>
      )}
      {failed && (
        <p className="error">
          {status === 'TIMED_OUT' ? 'The scan took too long and was stopped.' : `The scan failed: ${ERROR_TEXT[job.errorReason] ?? job.errorReason ?? 'unknown error'}.`}
          {job.errorMessage && <span className="muted"> ({job.errorMessage})</span>}
        </p>
      )}
    </div>
  );
}

function FindingRow({ finding }) {
  const [open, setOpen] = useState(false);
  const evidence = finding.evidence ?? [];

  return (
    <>
      <tr className={evidence.length ? 'result-row' : ''} onClick={() => setOpen(!open)}>
        <td className={`severity severity-${finding.severity.toLowerCase()}`}>{finding.severity}</td>
        <td><code>{finding.ruleId}</code></td>
        <td>{finding.title}</td>
        <td className="muted">{finding.location}</td>
        <td className="muted">{evidence.length > 0 ? (open ? '▲' : `${evidence.length} ▼`) : ''}</td>
      </tr>
      {open && evidence.length > 0 && (
        <tr>
          <td colSpan="5">
            <ul className="findings">
              {evidence.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

function Report({ report }) {
  const findings = [...report.findings].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  const suppressed = Object.values(report.suppressed ?? {}).reduce((a, b) => a + b, 0);

  return (
    <section className="card">
      <div className="row space">
        <h2>{SCAN_LABELS[report.scanType]} report</h2>
        <Badge value={report.verdict} />
      </div>
      <p className="muted">
        {report.targetId ? `target ${report.targetId}` : report.repoId}
        {' · '}{formatTime(report.finishedAt)} · {(report.durationMs / 1000).toFixed(1)}s · {report.tool} {report.toolVersion}
      </p>

      <div className="tiles">
        {SEVERITIES.map((s) => (
          <div key={s} className={`tile tile-${s.toLowerCase()}`}>
            <span>{report.counts[s]}</span>{s}
          </div>
        ))}
      </div>

      {findings.length === 0 ? (
        <p className="muted">No findings.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th>Severity</th><th>Rule</th><th>Finding</th><th>Location</th><th /></tr>
            </thead>
            <tbody>
              {findings.map((f, i) => <FindingRow key={`${f.ruleId}-${i}`} finding={f} />)}
            </tbody>
          </table>
        </div>
      )}
      {suppressed > 0 && <p className="muted">{suppressed} likely false positives were filtered out (decision 008).</p>}
    </section>
  );
}

// Polls the job until it is closed. onChange runs whenever the job-level badge changes (QUEUED -> RUNNING -> verdict),
// so the history list can show the same state.
function Job({ jobId, onChange }) {
  const [job, setJob] = useState(null);
  const [reports, setReports] = useState({});
  const [error, setError] = useState('');
  const timer = useRef(null);
  const loaded = useRef(new Set());

  useEffect(() => {
    let cancelled = false;
    setJob(null);
    setReports({});
    setError('');
    loaded.current = new Set();
    let lastBadge = null;

    async function poll() {
      try {
        const row = await getScan(jobId);
        if (cancelled) return;
        setJob(row);
        const badge = overallBadge(row);
        if (lastBadge !== null && badge !== lastBadge) onChange?.();
        lastBadge = badge;

        for (const scan of row.scanTypes) {
          const prefix = scan.toLowerCase();
          if (row[`${prefix}Status`] === 'COMPLETED' && !loaded.current.has(scan)) {
            loaded.current.add(scan);
            getReport(jobId, scan)
              .then((report) => !cancelled && setReports((prev) => ({ ...prev, [scan]: report })))
              .catch((err) => !cancelled && setError(`Could not load the ${scan} report: ${err.message}`));
          }
        }
        if (TERMINAL.includes(row.status)) return;
      } catch (err) {
        if (cancelled) return;
        setError(err.message);
        if (err.status === 404) return;
      }
      timer.current = setTimeout(poll, POLL_MS);
    }

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [jobId, onChange]);

  if (!job) {
    return (
      <section className="card">
        <p className="muted">{error || `Loading ${jobId}…`}</p>
      </section>
    );
  }

  const total = seconds(job.createdAt, job.finalizedAt);

  return (
    <>
      <section className="card">
        <div className="row space">
          <h2>Scan {job.jobId}</h2>
          <Badge value={overallBadge(job)} />
        </div>
        <p className="muted">
          {job.repoId}
          {job.commitSha && <> · <code>{job.commitSha.slice(0, 7)}</code></>}
          {' · '}{job.trigger === 'github' ? 'from GitHub' : 'from the dashboard'} · {formatTime(job.createdAt)}
          {total !== null && ` · finished in ${total}s`}
        </p>
        {job.scanTypes.map((scan) => <ScanProgress key={scan} job={job} scan={scan} />)}
        {error && <p className="error">{error}</p>}
      </section>
      {job.scanTypes.filter((s) => reports[s]).map((s) => <Report key={s} report={reports[s]} />)}
    </>
  );
}

// ---- page -----------------------------------------------------------------------------------------------------

export default function App() {
  const [demo, setDemo] = useState(false);
  const [targets, setTargets] = useState([]);
  const [error, setError] = useState('');
  const [jobId, setJobId] = useState(jobFromUrl);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    isDemoMode().then(setDemo);
    getTargets().then(setTargets).catch((err) => setError(`Could not load targets: ${err.message}`));
  }, []);

  function open(id) {
    setJobId(id);
    setJobInUrl(id);
  }

  const refreshHistory = useCallback(() => setRefreshKey((k) => k + 1), []);

  return (
    <div className="page">
      <header>
        <div>
          <h1>ReleaseGuard</h1>
          <p className="muted">Is this update ready to launch?</p>
        </div>
        {demo && <span className="badge badge-queued">Demo mode (sample data)</span>}
      </header>

      {error && <p className="error">{error}</p>}

      <main>
        <div className="column">
          <NewScan
            targets={targets}
            onCreated={(id) => {
              open(id);
              refreshHistory();
            }}
          />
          <History refreshKey={refreshKey} activeJobId={jobId} onOpen={open} />
        </div>

        <div className="column wide">
          {jobId ? (
            <Job jobId={jobId} onChange={refreshHistory} />
          ) : (
            <section className="card empty">
              <p className="muted">Start a scan or open one from the history to see its progress and report.</p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
