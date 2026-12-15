import pg from 'pg';

export function createPool(connectionString: string) {
  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 5_000,
  });
}
