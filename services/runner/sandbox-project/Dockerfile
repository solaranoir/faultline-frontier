# Project sandbox image for Frontier Expeditions (ADR 0005 §5). Build from services/runner:
#   docker build -f sandbox-project/Dockerfile -t faultline-runner-sandbox-project:py3.12 .
#
# The challenge image (sandbox/Dockerfile) plus FastAPI, Starlette, Pydantic, anyio and
# httpx2, installed from a hash-pinned lock without resolving anything. Same base, user,
# harness and entrypoint. Isolation flags come from the supervisor (sandbox_docker.py).

# Same digest as sandbox/Dockerfile; bump both together.
FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016

# Debian security fixes not yet in the pinned base (CI's Trivy scan, #176). Exact
# versions, so rebuilds stay reproducible; drop this layer once the base has them.
RUN apt-get update \
    && apt-get install -y --no-install-recommends --only-upgrade \
        openssl=3.5.10-1~deb13u1 libssl3t64=3.5.10-1~deb13u1 \
        openssl-provider-legacy=3.5.10-1~deb13u1 libzstd1=1.5.7+dfsg-1+deb13u1 \
        libc6=2.41-12+deb13u6 libc-bin=2.41-12+deb13u6 \
        passwd=1:4.17.5-0+deb13u1 login.defs=1:4.17.5-0+deb13u1 \
    && rm -rf /var/lib/apt/lists/*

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
