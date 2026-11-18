// Structured JSON logs; every line about a job carries jobId so CloudWatch can filter by it.
export function log(level, msg, fields = {}) {
  console.log(JSON.stringify({ level, msg, ...fields }));
}

// CloudWatch Embedded Metric Format: a log line that CloudWatch turns into a metric, no API call needed.
export function metric(name, value, unit, dimensions = {}) {
  console.log(JSON.stringify({
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [{ Namespace: 'ReleaseGuard', Dimensions: [Object.keys(dimensions)], Metrics: [{ Name: name, Unit: unit }] }],
    },
    ...dimensions,
    [name]: value,
  }));
}
