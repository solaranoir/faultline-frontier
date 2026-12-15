# syntax=docker/dockerfile:1
# The web app: a static Vite build served by unprivileged nginx (#141).
# Build from the repository root: docker build -f deploy/web/Dockerfile .
# The runner URL is set when the container starts (FAULTLINE_RUNNER, FAULTLINE_RUNNER_URL),
# not baked into the build; see 40-runtime-config.sh.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json tsconfig.e2e.json ./
COPY public ./public
COPY src ./src
# Lesson artwork and its manifest, bundled by src/content/artwork-manifest.ts (#76).
COPY docs/design/phase2/assets ./docs/design/phase2/assets
# The atlas's cartography manifest and art, read by src/content/atlas and src/atlas (7.5).
COPY docs/design/phase5/assets ./docs/design/phase5/assets
# Type-checking and tests run in CI; the image only needs the bundle.
RUN npx vite build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY deploy/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=0755 deploy/web/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
COPY --from=build /app/dist /usr/share/nginx/html
ENV FAULTLINE_RUNNER=disabled
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
