# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY . .

ARG VITE_DATA_SOURCE=api
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_WS_URL=""
ARG VITE_ENABLE_DEMO_SWITCHER=false
ARG VITE_BASE_PATH=/

ENV VITE_DATA_SOURCE=$VITE_DATA_SOURCE
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_WS_URL=$VITE_WS_URL
ENV VITE_ENABLE_DEMO_SWITCHER=$VITE_ENABLE_DEMO_SWITCHER
ENV VITE_BASE_PATH=$VITE_BASE_PATH

RUN test "$VITE_DATA_SOURCE" = "api" \
    && test "$VITE_ENABLE_DEMO_SWITCHER" = "false" \
    && npm run build

FROM scratch AS export

COPY --from=build /app/dist/ /
