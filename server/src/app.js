import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { Session } from './models/Session.js';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import adminWorkflowRoutes from './routes/adminWorkflowRoutes.js';
import publicBookingRoutes from './routes/publicBookingRoutes.js';
import phase5Routes from './routes/phase5Routes.js';
import publicCommunicationRoutes from './routes/publicCommunicationRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminCommunicationRoutes from './routes/adminCommunicationRoutes.js';
import integrationRoutes from './routes/integrationRoutes.js';

export const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.frontendOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true
}));
app.use(express.json({ limit: '20kb', strict: true }));
app.use(cookieParser());

app.get('/api/v1/health', async (_req, res, next) => {
  try {
    await Session.db.db.admin().ping();
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    next(error);
  }
});
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/integrations', integrationRoutes);
app.use('/api/v1/public', publicBookingRoutes);
app.use('/api/v1', publicCommunicationRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1', bookingRoutes);
app.use('/api/v1', phase5Routes);
app.use('/api/v1/admin', adminCommunicationRoutes);
app.use('/api/v1/admin', adminWorkflowRoutes);
app.use(notFoundHandler);
app.use(errorHandler);
