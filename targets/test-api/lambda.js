// Runs the provided vulnerable test API on AWS Lambda behind API Gateway (HTTPS).
// This is the team's own controlled target: the only API ReleaseGuard is approved to scan.

import serverless from 'serverless-http';

import app from './app.js';

export const handler = serverless(app);
