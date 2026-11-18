// DynamoDB writes for job rows. Every status change is conditional so status only moves forward.
import { PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SCAN_FIELD_PREFIX, STATUS, TERMINAL_STATUSES } from './constants.js';
import { allowedPreviousStatuses } from './states.js';

function setClause(fields, names, values) {
  return Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v], i) => {
      names[`#f${i}`] = k;
      values[`:f${i}`] = v;
      return `#f${i} = :f${i}`;
    });
}

// Creates a job row with every requested scan QUEUED. Returns false if the job already exists.
export async function createJob(ddb, table, job) {
  const scanFields = Object.fromEntries(job.scanTypes.map((t) => [`${SCAN_FIELD_PREFIX[t]}Status`, STATUS.QUEUED]));
  try {
    await ddb.send(new PutCommand({
      TableName: table,
      Item: { ...job, ...scanFields, status: STATUS.QUEUED },
      ConditionExpression: 'attribute_not_exists(jobId)',
    }));
    return true;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}

// Moves one scan of a job to `to` and sets extra fields. Returns the updated row, or null when the scan was
// not in an allowed previous status (duplicate or stale event).
export async function transitionScan(ddb, table, { jobId, scanType, to, fields = {} }) {
  const statusField = `${SCAN_FIELD_PREFIX[scanType]}Status`;
  const names = { '#s': statusField };
  const values = { ':to': to };
  const from = allowedPreviousStatuses(to).map((s, i) => {
    values[`:p${i}`] = s;
    return `:p${i}`;
  });
  const sets = ['#s = :to', ...setClause(fields, names, values)];

  try {
    const res = await ddb.send(new UpdateCommand({
      TableName: table,
      Key: { jobId },
      UpdateExpression: `SET ${sets.join(', ')}`,
      ConditionExpression: `#s IN (${from.join(', ')})`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: 'ALL_NEW',
    }));
    return res.Attributes;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return null;
    throw err;
  }
}

// Sets the overall result once. Returns false if another invocation already finalized the job.
export async function finalizeOverall(ddb, table, jobId, { status, verdict, finalizedAt }) {
  const names = { '#st': 'status' };
  const values = {};
  const sets = setClause({ status, verdict: verdict ?? undefined, finalizedAt }, names, values);
  TERMINAL_STATUSES.forEach((s, i) => (values[`:t${i}`] = s));

  try {
    await ddb.send(new UpdateCommand({
      TableName: table,
      Key: { jobId },
      UpdateExpression: `SET ${sets.join(', ')}`,
      ConditionExpression: `NOT (#st IN (${TERMINAL_STATUSES.map((_, i) => `:t${i}`).join(', ')}))`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    }));
    return true;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}
