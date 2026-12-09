import type { RequestHandler } from 'express';
import { dependencyUnavailable, signInRequired } from '../http/api-error.js';
import type { OwnProfile } from './users.js';

export interface AuthDependencies {
  verifyUid: (token: string) => Promise<string | null>;
  findProfile: (uid: string) => Promise<OwnProfile | null>;
}

export function authorize({ verifyUid, findProfile }: AuthDependencies): RequestHandler {
  return async (request, response, next) => {
    const token = /^Bearer +([^\s,]+)$/i.exec(request.get('authorization') ?? '')?.[1];
    if (!token) {
      throw signInRequired();
    }

    let profile: OwnProfile | null;
    try {
      const uid = await verifyUid(token);
      profile = uid ? await findProfile(uid) : null;
    } catch {
      // The Firebase/DB exception may contain credentials, token claims, or query details.
      throw dependencyUnavailable();
    }
    if (!profile) {
      throw signInRequired();
    }

    response.locals.auth = { userId: profile.id, role: profile.role };
    response.locals.ownProfile = profile;
    next();
  };
}
