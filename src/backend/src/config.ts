export function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Set ${name} before running this command.`);
  }
  return value;
}

export function readServerConfig() {
  const port = Number(process.env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const webOrigin = process.env.WEB_ORIGIN?.trim();
  if (webOrigin) {
    const parsed = URL.parse(webOrigin);
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== webOrigin) {
      throw new Error('WEB_ORIGIN must be an HTTP(S) origin without a trailing slash.');
    }
  }

  // The Admin SDK accepts unsigned tokens when this environment variable is set.
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Use the Firebase test project and unset FIREBASE_AUTH_EMULATOR_HOST.');
  }

  return {
    port,
    host: process.env.HOST ?? '127.0.0.1',
    databaseUrl: requiredEnv('DATABASE_URL'),
    firebaseProjectId: requiredEnv('FIREBASE_PROJECT_ID'),
    webOrigin,
  };
}
