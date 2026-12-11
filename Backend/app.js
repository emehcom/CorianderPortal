import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { environment } from './config/environment.js';
import authRoutes from './routes/authRoutes.js';
import admissionRoutes from './routes/admissionRoutes.js';
import academicRoutes from './routes/academicRoutes.js';
import parentRoutes from './routes/parentRoutes.js';
import feeRoutes from './routes/feeRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import announcementRoutes from './routes/announcementRoutes.js';
import pushNotificationRoutes from './routes/pushNotificationRoutes.js';
import { paystackWebhook } from './controllers/feeController.js';
import School from './models/School.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sendSuccess } from './utils/response.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: environment.clientUrl, credentials: true }));
app.post('/api/payments/paystack/webhook', express.raw({ type: 'application/json', limit: '1mb' }), paystackWebhook);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => sendSuccess(res, 200, 'API is healthy', { status: 'ok' }));
app.get('/api/schools/:slug', async (req, res, next) => {
  try {
    const school = await School.findOne({ slug: req.params.slug, status: 'active' })
      .select('name slug logo contact address');
    if (!school) return res.status(404).json({ success: false, message: 'School not found', errors: [] });
    return sendSuccess(res, 200, 'School information loaded', { school });
  } catch (error) {
    return next(error);
  }
});
app.use('/api/auth', authRoutes);
app.use('/api', admissionRoutes);
app.use('/api', academicRoutes);
app.use('/api', parentRoutes);
app.use('/api', feeRoutes);
app.use('/api', staffRoutes);
app.use('/api', attendanceRoutes);
app.use('/api', announcementRoutes);
app.use('/api', pushNotificationRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
