# ─── Production Dockerfile for Blind Typing Competition Platform ───
FROM node:20-alpine AS builder

WORKDIR /app

# Required by Prisma on Alpine Linux
RUN apk add --no-cache openssl

# Copy root and package manifests
COPY package*.json ./
COPY client/package*.json ./client/
COPY server/package*.json ./server/

# Install dependencies (including dev deps needed for TypeScript, Vite, and Prisma CLI)
RUN npm run install:all

# Copy source code
COPY . .

# Generate Prisma Client & build both server and client
RUN npm --prefix server run prisma:generate
RUN npm run build

# ─── Runner Stage ───
FROM node:20-alpine AS runner

WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV PORT=5000
ENV NO_TUNNEL=true
ENV DATABASE_URL=file:./dev.db

# Copy manifests, runtime node_modules, Prisma schema, and compiled artifacts
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/server/package*.json ./server/
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/prisma ./server/prisma
COPY --from=builder /app/client/dist ./client/dist

EXPOSE 5000

CMD ["sh", "-c", "./server/node_modules/.bin/prisma db push --schema=server/prisma/schema.prisma --skip-generate && node server/dist/index.js"]
