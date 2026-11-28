FROM node:24-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN npm i -g pnpm@12.4.2

WORKDIR /app

COPY . .

RUN pnpm install --frozen-lockfile

EXPOSE 4000

CMD ["sh", "-c", "pnpm --filter @halfbuilt/db migrate && exec pnpm --filter @halfbuilt/api start"]
