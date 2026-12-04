import express from 'express';
import app from '../src/app.js';
import { connectDatabase } from '../src/config/db.js';

const vercelApp = express();

vercelApp.use(async (req, _res, next) => {
  if (req.path === '/api/health') {
    next();
    return;
  }

  try {
    await connectDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

vercelApp.use(app);

export default vercelApp;
