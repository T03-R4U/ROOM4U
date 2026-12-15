import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import type { Pool } from 'pg';
import { authorize, type AuthDependencies } from './auth/authorize.js';
import { bookingRoutes } from './booking/routes.js';
import { postgresFailure } from './db/booking-store.js';
import { Decision } from './db/decision.js';
import { ApiError } from './http/api-error.js';

export function createApp(auth: AuthDependencies, pool: Pool, options: {
  webOrigin?: string; decision?: Decision; photoRefs?: ReadonlySet<string>;
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  if (options.webOrigin) {
    app.use('/api/v1', cors({
      origin: options.webOrigin,
      methods: ['GET', 'HEAD', 'POST', 'PATCH'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    }));
  }

  app.use('/api/v1', (_request, response, next) => {
    response.locals.requestId = randomUUID();
    response.set('Cache-Control', 'no-store');
    next();
  });

  app.use('/api/v1', authorize(auth), express.json({ limit: '16kb' }));
  app.get('/api/v1/me', (_request, response) => {
    response.json(response.locals.ownProfile);
  });
  app.use('/api/v1', bookingRoutes(pool, options.decision ?? new Decision(), options.photoRefs ?? new Set()));

  app.use((_request, _response, next) => {
    next(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên.'));
  });

  const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const normalized = postgresFailure(error);
    const type = (error as { type?: string } | null)?.type;
    const failure = normalized instanceof ApiError ? normalized
      : type === 'entity.parse.failed' ? new ApiError(422, 'VALIDATION_ERROR', 'JSON không hợp lệ.')
      : type === 'entity.too.large' ? new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Dữ liệu gửi quá lớn.')
      : new ApiError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi. Vui lòng thử lại.');
    const requestId: string = response.locals.requestId ?? randomUUID();
    if (failure.status >= 500) {
      console.error(`Request ${requestId}: ${failure.code}`);
    }
    if (failure.status === 401) {
      response.set('WWW-Authenticate', 'Bearer');
    }
    response.status(failure.status).json({
      error: { code: failure.code, message: failure.message, ...failure.details, requestId },
    });
  };
  app.use(handleError);
  return app;
}
