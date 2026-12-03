import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { AppError } from '../middlewares/error.middleware.js';
import { env } from './env.js';

export const isCloudinaryConfigured = (): boolean =>
  Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

export interface UploadedImageResult {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

export const uploadImageBuffer = (
  buffer: Buffer,
  folder = 'farmacia/productos',
): Promise<UploadedImageResult> => {
  if (!isCloudinaryConfigured()) {
    return Promise.reject(
      new AppError(
        'El servicio de almacenamiento de imágenes (Cloudinary) no está configurado en el servidor.',
        503,
      ),
    );
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result?: UploadApiResponse) => {
        if (error || !result) {
          reject(
            new AppError(
              error?.message || 'No se pudo subir la imagen al servidor de almacenamiento.',
              502,
            ),
          );
          return;
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        });
      },
    );

    stream.end(buffer);
  });
};

export default cloudinary;
