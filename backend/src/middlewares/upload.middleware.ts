import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { AppError } from './error.middleware.js';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError('Solo se permiten imágenes en formato JPG, PNG, WEBP o GIF.', 400));
      return;
    }
    cb(null, true);
  },
});

const productImageFields = uploader.fields([
  { name: 'imagenFrente', maxCount: 1 },
  { name: 'imagenReverso', maxCount: 1 },
]);

export const uploadProductImages = (req: Request, res: Response, next: NextFunction): void => {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }

  productImageFields(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new AppError('Cada imagen debe pesar como máximo 5 MB.', 400));
        return;
      }
      next(new AppError(`Error al procesar las imágenes: ${err.message}`, 400));
      return;
    }

    next(err);
  });
};
