# Build from the repo root: docker build -f workers/sast/Dockerfile .
FROM python:3.12-slim

# TODO: pin exact versions once the team settles on them.
RUN pip install --no-cache-dir semgrep boto3

WORKDIR /app
COPY workers/common ./common
COPY workers/sast/rules ./rules
COPY workers/sast/run.py .

RUN useradd --create-home scanner
USER scanner

ENTRYPOINT ["python", "run.py"]
