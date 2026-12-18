import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      const msg = err?.message ?? '';
      const code = err?.code ?? '';
      // Cloud SQL Developer edition scales to zero and closes idle backend sockets;
      // pg.Pool automatically evicts dead idle clients and reconnects on next query.
      if (
        msg.includes('Connection terminated unexpectedly') ||
        code === 'ECONNRESET' ||
        code === 'EPIPE' ||
        code === '57P01'
      ) {
        console.warn(`[DB Pool] Idle SQL client closed (${code || msg}); pool will reconnect on next query.`);
        return;
      }
      console.error('Unexpected SQL pool error:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
