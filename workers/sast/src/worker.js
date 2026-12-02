// SAST worker: download a source zip, run the provided scanner, write the report, update the job.
//
// Local:   node src/worker.js --local <dir>       (prints the report, no AWS)
// Fargate: env JOB_ID, SOURCE_KEY (dispatcher overrides) + JOBS_TABLE, ARTIFACTS_BUCKET, FAIL_ON (task definition)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { ERROR_REASON, SCAN_TYPES, STATUS } from '../../../backend/src/shared/constants.js';
import { transitionScan } from '../../../backend/src/shared/jobStore.js';
import { log, metric } from '../../../backend/src/shared/log.js';
import { buildReport } from '../../../backend/src/shared/report.js';
import { scanDirectory } from '../vendor/scanner.js';
import { parseIgnoreFile, toFindings } from './findings.js';

const TOOL = 'releaseguard-sast';
const TOOL_VERSION = '1.0.0';
const MAX_SOURCE_BYTES = 50 * 1024 * 1024;

class ScanError extends Error {
  constructor(reason, message) {
    super(message);
    this.reason = reason;
  }
}

export function scan(dir, { jobId, failOn = 'HIGH', repoId, commitSha }) {
  const ignoreFile = path.join(dir, '.releaseguardignore');
  const ignore = fs.existsSync(ignoreFile) ? parseIgnoreFile(fs.readFileSync(ignoreFile, 'utf-8')) : [];

  const startedAt = new Date();
  const raw = scanDirectory(dir);
  const finishedAt = new Date();

  const { findings, suppressed } = toFindings(raw, dir, ignore);
  const report = buildReport({
    jobId, scanType: SCAN_TYPES.SAST, tool: TOOL, toolVersion: TOOL_VERSION,
    findings, startedAt, finishedAt, failOn, repoId, commitSha,
  });
  report.suppressed = suppressed;
  return { report, raw };
}

async function downloadAndUnzip(s3, bucket, key, workDir) {
  let obj;
  try {
    obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    if (err.name === 'NoSuchKey') throw new ScanError(ERROR_REASON.SOURCE_MISSING, `source not found: ${key}`);
    throw err;
  }
  if (obj.ContentLength > MAX_SOURCE_BYTES) {
    throw new ScanError(ERROR_REASON.SCANNER_ERROR, `source zip is ${obj.ContentLength} bytes, limit ${MAX_SOURCE_BYTES}`);
  }

  const zipPath = path.join(workDir, 'source.zip');
  const srcDir = path.join(workDir, 'src');
  await pipeline(obj.Body, fs.createWriteStream(zipPath));
  fs.mkdirSync(srcDir);
  try {
    // Info-ZIP unzip refuses entries that escape the target directory, which prevents zip-slip.
    execFileSync('unzip', ['-qq', zipPath, '-d', srcDir], { stdio: 'pipe' });
  } catch (err) {
    throw new ScanError(ERROR_REASON.SCANNER_ERROR, `could not unzip source: ${err.stderr?.toString().trim() || err.message}`);
  }
  return srcDir;
}

async function runJob() {
  const { JOB_ID: jobId, SOURCE_KEY: sourceKey, JOBS_TABLE: table, ARTIFACTS_BUCKET: bucket, FAIL_ON: failOn = 'HIGH' } = process.env;
  const s3 = new S3Client({});
  const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

  const job = await transitionScan(ddb, table, {
    jobId, scanType: SCAN_TYPES.SAST, to: STATUS.RUNNING, fields: { sastStartedAt: new Date().toISOString() },
  });
  if (!job) {
    log('warn', 'scan is not DISPATCHED; duplicate or stale task, exiting', { jobId });
    return;
  }
  log('info', 'scan started', { jobId, sourceKey });

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sast-'));
  try {
    const srcDir = await downloadAndUnzip(s3, bucket, sourceKey, workDir);
    const { report, raw } = scan(srcDir, { jobId, failOn, repoId: job.repoId, commitSha: job.commitSha });

    const reportKey = `reports/${jobId}/sast.json`;
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: reportKey, Body: JSON.stringify(report, null, 2), ContentType: 'application/json' }));
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: `reports/${jobId}/sast-raw.json`, Body: JSON.stringify(raw), ContentType: 'application/json' }));

    await transitionScan(ddb, table, {
      jobId, scanType: SCAN_TYPES.SAST, to: STATUS.COMPLETED,
      fields: { sastVerdict: report.verdict, sastCounts: report.counts, sastReportKey: reportKey, sastFinishedAt: report.finishedAt },
    });
    log('info', 'scan completed', { jobId, verdict: report.verdict, counts: report.counts, durationMs: report.durationMs });
    metric('SastScanDuration', report.durationMs, 'Milliseconds', { Service: 'sast-worker' });
  } catch (err) {
    const reason = err instanceof ScanError ? err.reason : ERROR_REASON.SCANNER_ERROR;
    log('error', 'scan failed', { jobId, reason, error: err.message });
    await transitionScan(ddb, table, {
      jobId, scanType: SCAN_TYPES.SAST, to: STATUS.ERROR,
      fields: { errorReason: reason, errorMessage: err.message.slice(0, 500), sastFinishedAt: new Date().toISOString() },
    });
    process.exitCode = 1;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

const localIndex = process.argv.indexOf('--local');
if (localIndex !== -1) {
  const { report } = scan(path.resolve(process.argv[localIndex + 1]), { jobId: 'local', failOn: process.env.FAIL_ON });
  console.log(JSON.stringify(report, null, 2));
} else if (process.argv[1] === new URL(import.meta.url).pathname) {
  await runJob();
}
