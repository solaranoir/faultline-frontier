# Sandbox image for grading learner code. Build from services/runner:
#   docker build -f sandbox/Dockerfile -t faultline-runner-sandbox:py3.12 .
#
# Contents: Python, pytest, and the harness. Nothing else: no application code,
# no secrets, no network tools. Isolation flags are applied by the supervisor
# (sandbox_docker.py), not here.

# Pin by digest so rebuilds are reproducible; bump deliberately.
FROM python:3.12-slim@sha256:b18b261e1b4974b4f321451ad5251ded85abb22c2b8b262da527dda1d031ab30

# Keep in sync with the pytest version in uv.lock.
RUN pip install --no-cache-dir pytest==9.2.0 \
    && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin sandbox

# Owned by root; the sandbox user can read but not modify it.
COPY src/faultline_runner/harness/run.py /harness/run.py

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONHASHSEED=0 \
    HOME=/tmp \
    TMPDIR=/tmp

USER 10001:10001
WORKDIR /tmp
ENTRYPOINT ["python", "/harness/run.py", "--stdio"]
