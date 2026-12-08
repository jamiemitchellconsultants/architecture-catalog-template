# The catalog toolkit in a container (C15). Dependencies are installed at the image's root, so the
# mounted clone's own node_modules (built for the host) is never used; Node.js finds /node_modules
# when /workspace/node_modules is empty. gh, from GitHub's own apt repository, lets the search
# fetch the latest index with the GH_TOKEN given at run time. gitleaks, at the version the pull
# request's secret scan installs, lets validate run that scan too (B27). Rebuild with
# "docker compose build catalog" after the lockfile changes.
FROM node:24-bookworm-slim

# SHA-256 of the GitHub CLI apt repository's signing keyring. If GitHub replaces the key, the build
# stops here: check the new keyring's source at https://cli.github.com/packages before changing it.
ARG GH_KEYRING_SHA256=6084d5d7bd8e288441e0e94fc6275570895da18e6751f70f057485dc2d1a811b

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl \
 && mkdir -p -m 755 /etc/apt/keyrings \
 && curl -fsSL -o /etc/apt/keyrings/githubcli-archive-keyring.gpg https://cli.github.com/packages/githubcli-archive-keyring.gpg \
 && echo "${GH_KEYRING_SHA256}  /etc/apt/keyrings/githubcli-archive-keyring.gpg" | sha256sum -c - \
 && chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/* \
 && git config --system --add safe.directory /workspace

# gitleaks, pinned to the version .github/actions/install-gitleaks installs, with the SHA-256 of
# its release archive for each architecture Docker Desktop runs on Windows and Mac laptops.
ARG GITLEAKS_VERSION=8.21.2
ARG GITLEAKS_SHA256_AMD64=5bc41815076e6ed6ef8fbecc9d9b75bcae31f39029ceb55da08086315316e3ba
ARG GITLEAKS_SHA256_ARM64=654c935542c89f565aabe7bf7c6c500830f116c114f0aeb509d2460c1ac2e6da

RUN case "$(dpkg --print-architecture)" in \
      amd64) asset=x64; sum="${GITLEAKS_SHA256_AMD64}" ;; \
      arm64) asset=arm64; sum="${GITLEAKS_SHA256_ARM64}" ;; \
      *) echo "no pinned gitleaks for $(dpkg --print-architecture)" >&2; exit 1 ;; \
    esac \
 && curl -fsSL -o /tmp/gitleaks.tar.gz "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_${asset}.tar.gz" \
 && echo "${sum}  /tmp/gitleaks.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/gitleaks.tar.gz -C /usr/local/bin gitleaks \
 && rm /tmp/gitleaks.tar.gz \
 && gitleaks version

COPY package.json package-lock.json /
RUN cd / && npm ci --omit=dev --no-audit --no-fund

COPY docker/entrypoint.sh /usr/local/bin/catalog-entrypoint
RUN chmod 0755 /usr/local/bin/catalog-entrypoint

WORKDIR /workspace
ENV CATALOG_CACHE_DIR=/cache
# npx keeps the CatalogContract's check in npm's cache; on the cache volume it survives between
# runs, so each check commit is downloaded once (C15, B9).
ENV npm_config_cache=/cache/npm
ENTRYPOINT ["/usr/local/bin/catalog-entrypoint"]
CMD ["help"]
