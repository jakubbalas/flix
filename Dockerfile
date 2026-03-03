# syntax=docker/dockerfile:1.7

FROM node:25-trixie-slim AS base
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json ./
RUN npm install

FROM deps AS dev
COPY . .
EXPOSE 4321
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "4321"]

ARG FLIX_CHECK_ORIGIN=true
ARG FLIX_ALLOWED_DOMAINS=

FROM deps AS build
ARG FLIX_CHECK_ORIGIN
ARG FLIX_ALLOWED_DOMAINS
ENV FLIX_CHECK_ORIGIN=$FLIX_CHECK_ORIGIN
ENV FLIX_ALLOWED_DOMAINS=$FLIX_ALLOWED_DOMAINS
COPY . .
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev
COPY --from=build /app/dist ./dist
RUN mkdir -p /app/storage
EXPOSE 4321
CMD ["node", "dist/server/entry.mjs"]
