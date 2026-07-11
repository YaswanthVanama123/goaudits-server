import cors from 'cors';
import express, { type Express } from 'express';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import type { Container } from './container';
import { errorHandler, notFoundHandler } from './interface/http/error-handler';
import { authMiddleware, requireAdmin } from './interface/http/auth-middleware';
import { authRouter } from './interface/http/routes/auth';
import { biginRouter } from './interface/http/routes/bigin';
import { companiesRouter } from './interface/http/routes/companies';
import { customersRouter } from './interface/http/routes/customers';
import { automationRouter } from './interface/http/routes/automation';
import { dataQualityRouter } from './interface/http/routes/data-quality';
import { healthRouter } from './interface/http/routes/health';
import { historyRouter } from './interface/http/routes/history';
import { ingestRouter } from './interface/http/routes/ingest';
import { locationsRouter } from './interface/http/routes/locations';
import { reportsRouter } from './interface/http/routes/reports';
import { settingsRouter } from './interface/http/routes/settings';
import { sitesRouter } from './interface/http/routes/sites';
import { syncRouter } from './interface/http/routes/sync';
import { usersRouter } from './interface/http/routes/users';
import { logger } from './lib/logger';

export function createServer(c: Container): Express {
  const app = express();

  app.use(cors({ origin: env.WEB_ORIGIN }));
  app.use(express.json({ limit: '4mb' }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  app.use('/api/health', healthRouter());
  app.use('/api/auth', authRouter(c));

  const auth = authMiddleware(c);
  app.use('/api/users', auth, requireAdmin, usersRouter(c));
  app.use('/api/reports', auth, reportsRouter(c));
  app.use('/api/ingest', auth, ingestRouter(c));
  app.use('/api/sync', auth, syncRouter(c));
  app.use('/api/sites', auth, sitesRouter(c));
  app.use('/api/data-quality', auth, dataQualityRouter(c));
  app.use('/api/automation', auth, automationRouter(c));
  app.use('/api/history', auth, historyRouter(c));
  app.use('/api/locations', auth, locationsRouter(c));
  app.use('/api/customers', auth, customersRouter(c));
  app.use('/api/companies', auth, companiesRouter(c));
  app.use('/api/settings', auth, settingsRouter(c));
  app.use('/api/bigin', auth, biginRouter(c));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
