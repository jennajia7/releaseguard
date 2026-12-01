import { useEffect, useRef, useState } from 'react';

import { getScan, getTargets, isDemoMode, listScans, startScan } from './api.js';

const POLL_MS = 3000;
const FINAL_STATUSES = ['COMPLETED', 'REJECTED', 'ERROR'];
const STEPS = ['PENDING', 'RUNNING', 'COMPLETED'];
const STEP_LABELS = { PENDING: 'Starting container', RUNNING: 'Running tests', COMPLETED: 'Report ready' };

function formatTime(value) {
  if (!value) {
    return '';
  }

  return new Date(value).toLocaleString();
}

function StatusBadge({ status }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{status}</span>;
}

function StartScan({ targets, onStart, busy, error }) {
  const [targetId, setTargetId] = useState('');

  useEffect(() => {
    if (!targetId && targets.length > 0) {
      setTargetId(targets[0]);
    }
  }, [targets, targetId]);

  return (
    <section className="card">
      <h2>Start a scan</h2>
      <p className="muted">Only targets on the approved list can be scanned.</p>

      <div className="row">
        <select value={targetId} onChange={(event) => setTargetId(event.target.value)} disabled={busy}>
          {targets.map((target) => {
            return (
              <option key={target} value={target}>
                {target}
              </option>
            );
          })}
        </select>

        <button className="primary" onClick={() => onStart(targetId)} disabled={busy || !targetId}>
          {busy ? 'Scanning…' : 'Start scan'}
        </button>
      </div>

      <button className="link" onClick={() => onStart('evil-site')} disabled={busy}>
        Test: request an unapproved target (evil-site)
      </button>

      {error && <p className="error">{error}</p>}
    </section>
  );
}

function Progress({ job }) {
  const index = STEPS.indexOf(job.status);
  const seconds = Math.round((Date.now() - job.startedAt) / 1000);

  return (
    <section className="card">
      <div className="row space">
        <h2>Current scan</h2>
        <StatusBadge status={job.status} />
      </div>

      <p className="muted">
        {job.jobId} · target <strong>{job.targetId}</strong> · {seconds}s
      </p>

      {!FINAL_STATUSES.includes(job.status) || job.status === 'COMPLETED' ? (
        <ol className="steps">
          {STEPS.map((step, stepIndex) => {
            let state = 'todo';

            if (stepIndex < index || job.status === 'COMPLETED') {
              state = 'done';
            } else if (stepIndex === index) {
              state = 'active';
            }

            return (
              <li key={step} className={`step step-${state}`}>
                {STEP_LABELS[step]}
              </li>
            );
          })}
        </ol>
      ) : null}

      {job.status === 'ERROR' && <p className="error">The scan failed: {job.error}</p>}
    </section>
  );
}

function Finding({ finding }) {
  return (
    <li>
      {finding.issue}
      {finding.payload && (
        <>
          {' '}
          — payload <code>{finding.payload}</code>
        </>
      )}
      {finding.evidence && <span className="muted"> ({finding.evidence})</span>}
    </li>
  );
}

function ResultRow({ result }) {
  const [open, setOpen] = useState(false);
  const findings = result.findings || [];

  return (
    <>
      <tr className="result-row" onClick={() => setOpen(!open)}>
        <td>
          <StatusBadge status={result.status} />
        </td>
        <td>{result.name}</td>
        <td className={`severity severity-${result.severity.toLowerCase()}`}>{result.severity}</td>
        <td>{result.details}</td>
        <td className="muted">{findings.length > 0 ? (open ? '▲' : `${findings.length} ▼`) : ''}</td>
      </tr>

      {open && findings.length > 0 && (
        <tr>
          <td colSpan="5">
            <ul className="findings">
              {findings.map((finding, findingIndex) => {
                return <Finding key={findingIndex} finding={finding} />;
              })}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

function Report({ report }) {
  if (report.status === 'REJECTED') {
    return (
      <section className="card rejected">
        <div className="row space">
          <h2>Report · {report.jobId}</h2>
          <StatusBadge status="REJECTED" />
        </div>
        <p>
          Target <strong>{report.targetId}</strong> was refused: {report.reason}. No request was sent to it.
        </p>
      </section>
    );
  }

  const { summary } = report;

  return (
    <section className="card">
      <div className="row space">
        <h2>Report · {report.jobId}</h2>
        <span className="muted">
          {report.targetId} · {formatTime(report.finishedAt)} · {(report.durationMs / 1000).toFixed(1)}s
        </span>
      </div>

      <div className="tiles">
        <div className="tile tile-fail">
          <span>{summary.failed}</span>Failed
        </div>
        <div className="tile tile-warning">
          <span>{summary.warnings}</span>Warnings
        </div>
        <div className="tile tile-pass">
          <span>{summary.passed}</span>Passed
        </div>
        <div className="tile">
          <span>{summary.errors}</span>Errors
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Result</th>
            <th>Test</th>
            <th>Severity</th>
            <th>Details</th>
            <th>Findings</th>
          </tr>
        </thead>
        <tbody>
          {report.results.map((result) => {
            return <ResultRow key={result.id} result={result} />;
          })}
        </tbody>
      </table>
    </section>
  );
}

function History({ scans, onOpen, activeJobId }) {
  return (
    <section className="card">
      <h2>Recent scans</h2>

      {scans.length === 0 && <p className="muted">No scans yet.</p>}

      <ul className="history">
        {scans.map((scan) => {
          const counts = scan.summary ? `${scan.summary.failed} fail · ${scan.summary.warnings} warn` : '';

          return (
            <li key={scan.jobId}>
              <button
                className={`history-item ${scan.jobId === activeJobId ? 'active' : ''}`}
                onClick={() => onOpen(scan.jobId)}
              >
                <StatusBadge status={scan.status} />
                <span className="history-target">{scan.targetId}</span>
                <span className="muted">{counts}</span>
                <span className="muted history-time">{formatTime(scan.finishedAt)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function App() {
  const [demo, setDemo] = useState(false);
  const [targets, setTargets] = useState([]);
  const [scans, setScans] = useState([]);
  const [job, setJob] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [, setTick] = useState(0);
  const timer = useRef(null);

  async function refreshHistory() {
    try {
      setScans(await listScans());
    } catch (historyError) {
      setError(`Could not load recent scans: ${historyError.message}`);
    }
  }

  useEffect(() => {
    isDemoMode().then(setDemo);

    getTargets()
      .then(setTargets)
      .catch((targetError) => setError(`Could not load targets: ${targetError.message}`));

    refreshHistory();

    return () => clearTimeout(timer.current);
  }, []);

  async function poll(current) {
    try {
      const result = await getScan(current.jobId);
      const next = { ...current, status: result.status, error: result.error };

      setJob(next);

      if (result.report) {
        setReport(result.report);
      }

      if (FINAL_STATUSES.includes(result.status)) {
        refreshHistory();

        return;
      }
    } catch (pollError) {
      // A brand-new task can take a moment to appear in ECS; keep polling.
      if (pollError.status !== 404) {
        setError(pollError.message);
      }
    }

    setTick((value) => value + 1);
    timer.current = setTimeout(() => poll(current), POLL_MS);
  }

  async function handleStart(targetId) {
    setError('');
    setReport(null);
    clearTimeout(timer.current);

    try {
      const started = await startScan(targetId);
      const current = { jobId: started.jobId, targetId, status: started.status, startedAt: Date.now() };

      setJob(current);
      timer.current = setTimeout(() => poll(current), POLL_MS);
    } catch (startError) {
      setJob(null);
      setError(startError.status === 403 ? `Blocked by the backend: ${startError.message}` : startError.message);
    }
  }

  async function handleOpen(jobId) {
    setError('');
    clearTimeout(timer.current);
    setJob(null);

    try {
      const result = await getScan(jobId);

      setReport(result.report || null);
    } catch (openError) {
      setError(openError.message);
    }
  }

  const busy = Boolean(job) && !FINAL_STATUSES.includes(job.status);

  return (
    <div className="page">
      <header>
        <div>
          <h1>ReleaseGuard</h1>
          <p className="muted">API penetration testing</p>
        </div>
        {demo && <span className="badge badge-pending">Demo mode (sample data)</span>}
      </header>

      <main>
        <div className="column">
          <StartScan targets={targets} onStart={handleStart} busy={busy} error={error} />
          <History scans={scans} onOpen={handleOpen} activeJobId={report?.jobId} />
        </div>

        <div className="column wide">
          {job && <Progress job={job} />}
          {report && <Report report={report} />}
          {!job && !report && (
            <section className="card empty">
              <p className="muted">Start a scan or open a recent one to see its report.</p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
