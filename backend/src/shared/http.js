export function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  };
}

export function notImplemented(name) {
  return json(501, { error: `${name} is not implemented yet` });
}
