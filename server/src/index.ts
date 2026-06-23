// .env yüklemesi config/env.ts içinde (repo köküne göre) yapılır.
import { buildApp } from './app.js';
import { env } from './config/env.js';
import { connectMongo } from './db/mongo.js';

async function main(): Promise<void> {
  const app = buildApp();
  await connectMongo(app.log);

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void main();
