import app from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';

const startServer = async (): Promise<void> => {
  await connectDatabase();
  app.listen(env.port, () => {
    console.log(`[API] Farmacia La Bendición escuchando en http://localhost:${env.port}`);
  });
};

startServer().catch((error) => {
  console.error('[API] Fallo crítico al iniciar el servidor:', error);
  process.exit(1);
});
