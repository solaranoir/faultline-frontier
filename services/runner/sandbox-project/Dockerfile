# Project sandbox image for Frontier Expeditions (ADR 0005 §5). Build from services/runner:
#   docker build -f sandbox-project/Dockerfile -t faultline-runner-sandbox-project:py3.12 .
#
# The challenge image (sandbox/Dockerfile) plus FastAPI, Starlette, Pydantic, anyio and
# httpx2, installed from a hash-pinned lock without resolving anything. Same base, user,
# harness and entrypoint. Isolation flags come from the supervisor (sandbox_docker.py).

# Same digest as sandbox/Dockerfile; bump both together.
FROM python:3.12-slim@sha256:b18b261e1b4974b4f321451ad5251ded85abb22c2b8b262da527dda1d031ab30

COPY sandbox-project/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --require-hashes --no-deps --only-binary=:all: -r /tmp/requirements.txt \
    && pip check \
    && rm /tmp/requirements.txt \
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
