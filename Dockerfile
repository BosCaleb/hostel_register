# syntax=docker/dockerfile:1

# ---- build: install everything and compile the React client into dist/ ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- runtime: production deps + server source + built client ----
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY tsconfig.json ./
COPY runtime ./runtime
COPY endpoints ./endpoints
COPY helpers ./helpers
COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["npx", "tsx", "runtime/server.ts"]
