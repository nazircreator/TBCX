FROM node:18-alpine AS build
WORKDIR /app

ENV NPM_CONFIG_REGISTRY=https://registry.npmjs.org \
    npm_config_fetch_retries=5 \
    npm_config_fetch_retry_factor=2 \
    npm_config_fetch_retry_maxtimeout=60000 \
    npm_config_audit=false \
    npm_config_fund=false

COPY package*.json ./

RUN npm config delete '//registry.npmjs.org/:_authToken' || true

RUN --mount=type=cache,id=npm-cache,target=/root/.npm npm ci

COPY . .
RUN npm run build

FROM nginx:alpine AS runtime
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
ENTRYPOINT ["nginx","-g","daemon off;"]
