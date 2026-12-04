FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV MONGOMS_DISABLE_POSTINSTALL=true
COPY package*.json ./
RUN npm ci
COPY client ./client
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates tini && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/client/dist ./client/dist
COPY --chown=node:node server ./server
COPY package*.json ./
RUN mkdir /app/storage && chown node:node /app/storage
USER node
EXPOSE 4000
ENTRYPOINT ["tini","--"]
CMD ["node","server/index.js"]

