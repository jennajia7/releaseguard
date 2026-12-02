export function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  };
}

// The parsed JSON body ({} when empty), or undefined when it is not valid JSON.
export function parseBody(event) {
  try {
    return JSON.parse(event.body || '{}');
  } catch {
    return undefined;
  }
}

// Fields on the job row that only the backend uses (ECS task ARNs).
export function publicJob(job) {
  return Object.fromEntries(Object.entries(job).filter(([k]) => !k.endsWith('TaskArn')));
}
