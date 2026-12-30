FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN node --test tests/recovery.test.mjs tests/service.test.mjs tests/brief.test.mjs && npm run build

FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build /app/dist ./dist
COPY core ./core
COPY server.mjs ./
ENV HOST=0.0.0.0 PORT=8080 DB_PATH=/data/aegis.sqlite
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
