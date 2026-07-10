# ── GoAudits backend (Node + Express + Mongoose) ──
FROM node:20-slim

WORKDIR /app

# Install deps (dev deps included so tsx is available at runtime)
COPY package*.json ./
RUN npm install

# App source
COPY . .

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

# Mongoose creates collections + indexes on first connect — just start.
CMD ["npx", "tsx", "src/index.ts"]
