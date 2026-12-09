import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { authorize, type AuthDependencies } from './auth/authorize.js';
import { ApiError } from './http/api-error.js';

export function createApp(auth: AuthDependencies, webOrigin?: string) {
  const app = express();
  app.disable('x-powered-by');

  if (webOrigin) {
    app.use('/api/v1/me', cors({
      origin: webOrigin,
      methods: ['GET', 'HEAD'],
      allowedHeaders: ['Authorization'],
    }));
  }

  app.use('/api/v1', (_request, response, next) => {
    response.locals.requestId = randomUUID();
    response.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/v1/me', authorize(auth), (_request, response) => {
    response.json(response.locals.ownProfile);
  });

  app.use((_request, _response, next) => {
    next(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên.'));
  });

  const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const failure = error instanceof ApiError
      ? error
      : new ApiError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi. Vui lòng thử lại.');
    const requestId: string = response.locals.requestId ?? randomUUID();
    if (failure.status >= 500) {
      console.error(`Request ${requestId}: ${failure.code}`);
    }
    if (failure.status === 401) {
      response.set('WWW-Authenticate', 'Bearer');
    }
    response.status(failure.status).json({
      error: { code: failure.code, message: failure.message, requestId },
    });
  };
  app.use(handleError);
  return app;
}
