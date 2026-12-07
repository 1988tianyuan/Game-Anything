FROM node:24-bookworm
WORKDIR /harness
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright HOME=/tmp
COPY package.json npm-shrinkwrap.json ./
RUN npm ci --ignore-scripts && npx --no-install playwright install --with-deps chromium
COPY harness/cli/ ./harness/cli/
COPY integrations/hosts.json ./integrations/hosts.json
COPY harness/agent-api/ ./harness/agent-api/
COPY harness/kits/genre-templates/ ./harness/kits/genre-templates/
COPY harness/kits/engine-templates/ ./harness/kits/engine-templates/
COPY harness/kits/schemas/ ./harness/kits/schemas/
COPY harness/skills/ ./harness/skills/
COPY harness/kits/style-packs/ ./harness/kits/style-packs/
COPY .github/verify-games.mjs ./.github/verify-games.mjs
RUN node harness/cli/ga.mjs help
