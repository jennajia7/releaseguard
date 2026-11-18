# Build from the repo root: docker build --platform linux/amd64 -f workers/sast/Dockerfile .
# The layout under /app mirrors the repo so the worker's relative imports of backend/src/shared work unchanged.
FROM node:22-alpine

RUN apk add --no-cache unzip

WORKDIR /app
COPY workers/sast/package.json workers/sast/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/src/shared ./backend/src/shared
COPY workers/sast/src ./workers/sast/src
COPY workers/sast/vendor ./workers/sast/vendor
# The shared modules are ES modules; Node needs a package.json saying so next to them.
RUN echo '{"type":"module"}' > ./backend/package.json && cp package.json ./workers/sast/package.json

USER node
ENTRYPOINT ["node", "workers/sast/src/worker.js"]
