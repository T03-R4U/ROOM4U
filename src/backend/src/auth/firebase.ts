import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const invalidTokenCodes = new Set([
  'auth/argument-error',
  'auth/invalid-argument',
  'auth/invalid-id-token',
  'auth/id-token-expired',
]);

export function createVerifyUid(projectId: string) {
  const auth = getAuth(initializeApp({ projectId, credential: applicationDefault() }));
  return async (token: string): Promise<string | null> => {
    try {
      const decoded = await auth.verifyIdToken(token);
      return decoded.uid;
    } catch (error) {
      const code = (error as { code?: string }).code;
      // Firebase Admin 14 flattens signing-key fetch errors into auth/argument-error.
      // Treat those errors as an unavailable dependency instead of asking users to sign in again.
      if (code === 'auth/argument-error' && error instanceof Error &&
          /^Error (fetching public keys|while making request)/i.test(error.message)) {
        throw error;
      }
      if (code && invalidTokenCodes.has(code)) {
        return null;
      }
      throw error;
    }
  };
}
