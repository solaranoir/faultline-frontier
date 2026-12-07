# syntax=docker/dockerfile:1
# The runner API and the sandbox broker (#141; ADR 0001, "Deployment: the sandbox broker").
# Build from services/runner:
#   docker build -f deploy/Dockerfile --target api    -t faultline-runner-api .
#   docker build -f deploy/Dockerfile --target broker -t faultline-sandbox-broker .
# The API image has no Docker CLI and is never given the Docker socket. Only the broker is,
# and it can only run the fixed sandbox command for a known challenge.

FROM ghcr.io/astral-sh/uv:0.13.7 AS uv

FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS build
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS runtime
COPY --from=build /app/.venv /app/.venv
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
WORKDIR /app

FROM runtime AS api
RUN useradd --uid 10010 --no-create-home --shell /usr/sbin/nologin runner
USER 10010:10010
ENV RUNNER_HOST=0.0.0.0 \
    RUNNER_SANDBOX=broker
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=2)"]
CMD ["faultline-runner"]

FROM runtime AS broker
COPY --from=docker:29-cli /usr/local/bin/docker /usr/local/bin/docker
RUN useradd --uid 10020 --no-create-home --shell /usr/sbin/nologin broker
# Socket access comes from the socket's group, added at run time (compose: group_add).
USER 10020:10020
ENV BROKER_HOST=0.0.0.0 \
    DOCKER_CONFIG=/tmp/.docker
EXPOSE 8100
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8100/healthz', timeout=2)"]
CMD ["faultline-sandbox-broker"]
