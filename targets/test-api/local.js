// Runs the test API on your own machine: node local.js

import app from './app.js';

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log(`Vulnerable test API running on http://localhost:${port} (DO NOT USE IN PRODUCTION)`);
});
