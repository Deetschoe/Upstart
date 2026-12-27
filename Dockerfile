# GrandFun — one image: the built client, the baked city, and the presence relay.
#
# One service rather than two, because the client and the relay must share an origin. A
# second host would mean CORS on every tile fetch and an explicit ws:// URL that has to be
# configured per deployment; sharing an origin means `DEFAULT_CITY_BASE_URI` ('/bake/') and a
# same-host `/ws` both keep working with no configuration at all.

# ---------------------------------------------------------------------------
# Stage 1 — build
# ---------------------------------------------------------------------------
FROM node:24-slim AS build
WORKDIR /app

RUN corepack enable

# Manifests first so the install layer caches against dependency changes rather than source
# changes. Every workspace package.json is needed or pnpm cannot resolve the workspace graph.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/engine/package.json ./packages/engine/
COPY packages/editor/package.json ./packages/editor/
COPY packages/game/package.json ./packages/game/
COPY packages/net/package.json ./packages/net/
COPY packages/rules/package.json ./packages/rules/
COPY pipeline/package.json ./pipeline/
COPY server/package.json ./server/

RUN pnpm install --frozen-lockfile

COPY . .

# The browser bundle CI measures against the 8 MB budget.
RUN pnpm build

# The Stonemill block rides inside the client as plain static files — the delta documents
# at the exact paths the runtime fetches (`/api/deltas/<tileId>`, extensionless) and the
# content-model folders the delta layer streams. Same origin, no new server routes: the
# client file server already serves any file under CLIENT_DIR with the right MIME type.
# Added after `pnpm build` so the 8 MB budget gate keeps measuring the code bundle alone.
RUN mkdir -p dist/api/deltas dist/content/models \
  && for f in content/deltas/*.json; do cp "$f" "dist/api/deltas/$(basename "$f" .json)"; done \
  && cp -r content/models/block content/models/block-facades content/models/block-facades-b \
    content/models/block-facades-c dist/content/models/ \
  && cp -r content/sounds content/voice dist/content/

# The relay, bundled rather than run from source. `node --experimental-strip-types` cannot
# load this repo: house style puts a `.js` extension on every relative import and Node never
# rewrites those to `.ts`, so it resolves `./http.js` and finds nothing. Vite is already in
# the toolchain, so bundling costs no new dependency.
RUN pnpm exec vite build --ssr server/src/main.ts --outDir dist-server

# ---------------------------------------------------------------------------
# Stage 2 — runtime
# ---------------------------------------------------------------------------
FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

# curl is here for the orchestrator, not for us. Coolify runs its own healthcheck inside the
# container with curl or wget and node:24-slim has neither, so without this it probes a
# perfectly healthy relay, gets "command not found", and rolls the deploy back.
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

# `ws` is the only runtime dependency; Vite externalises it from the SSR bundle. Installed
# directly rather than via pnpm so no lockfile, workspace graph or store reaches this layer.
# The manifest is then marked as ESM: the SSR bundle is ES module syntax in a .js file, and
# without this Node reparses it as CommonJS first and warns on every boot.
RUN npm install --omit=dev --no-package-lock ws@8 \
  && node -e "const f='package.json',p=require('./'+f);p.type='module';require('fs').writeFileSync(f,JSON.stringify(p,null,2))"

COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server

# The city ships inside the image. It is 3.9 MB and it is why `pipeline/out/mission16th/bake`
# is the one exception to the pipeline/out gitignore: a build that re-bakes depends on the
# Overpass API and a USGS endpoint that both fail often enough to break deploys. Mount a
# volume over /app/bake and set BAKE_DIR to it when the city outgrows this.
COPY --from=build /app/pipeline/out/mission16th/bake ./bake

ENV PORT=3000
ENV CLIENT_DIR=/app/dist
ENV BAKE_DIR=/app/bake

EXPOSE 3000

# Coolify health-checks this over HTTP; the relay answers it from the same http.Server that
# serves the client, so a healthy check means the whole process is up, not just a sidecar.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/healthz" || exit 1

USER node
CMD ["node", "dist-server/main.js"]
