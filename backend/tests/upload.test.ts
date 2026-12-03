import { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/middlewares/error.middleware.js';
import { CondicionVenta, EstadoProducto } from '../src/types/enums.js';

const {
  uploadImageBufferMock,
  categoriaFindByIdMock,
  productoFindOneMock,
  productoCreateMock,
  existenciaFindMock,
  sucursalFindMock,
} = vi.hoisted(() => ({
  uploadImageBufferMock: vi.fn(),
  categoriaFindByIdMock: vi.fn(),
  productoFindOneMock: vi.fn(),
  productoCreateMock: vi.fn(),
  existenciaFindMock: vi.fn(),
  sucursalFindMock: vi.fn(),
}));

vi.mock('../src/config/cloudinary.js', () => ({
  uploadImageBuffer: uploadImageBufferMock,
}));

vi.mock('../src/models/Categoria.model.js', () => ({
  Categoria: { findById: categoriaFindByIdMock },
}));

vi.mock('../src/models/Producto.model.js', () => ({
  Producto: {
    findOne: productoFindOneMock,
    create: productoCreateMock,
  },
}));

vi.mock('../src/models/Existencia.model.js', () => ({
  Existencia: {
    find: existenciaFindMock,
    insertMany: vi.fn(),
  },
}));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: { find: sucursalFindMock },
}));

import { uploadProductImages } from '../src/middlewares/upload.middleware.js';
import { createInventoryProduct } from '../src/services/inventory.service.js';

const createMockResponse = () => ({}) as Response;

const createMultipartRequest = (
  fields: Array<{ fieldName: string; filename: string; mimeType: string; content: Buffer }>,
): Request => {
  const boundary = '----VitestProductUploadBoundary';
  const parts: Buffer[] = [];
  for (const item of fields) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="${item.fieldName}"; filename="${item.filename}"\r\n` +
          `Content-Type: ${item.mimeType}\r\n\r\n`,
      ),
      item.content,
      Buffer.from('\r\n'),
    );
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(parts);

  const stream = Readable.from([body]) as unknown as Request;
  stream.headers = {
    'content-type': `multipart/form-data; boundary=${boundary}`,
    'content-length': String(body.length),
  };
  return stream;
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Subida de imágenes · Middleware uploadProductImages (Multer)', () => {
  it('deja pasar peticiones application/json sin interferir', async () => {
    const req = {
      headers: { 'content-type': 'application/json' },
    } as Request;
    const res = createMockResponse();

    await new Promise<void>((resolve, reject) => {
      uploadProductImages(req, res, (err?: unknown) => {
        if (err) reject(err);
        else resolve();
      });
    });

    expect(req.files).toBeUndefined();
  });

  it('acepta imagenFrente e imagenReverso válidas dentro del límite de 5 MB', async () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const req = createMultipartRequest([
      { fieldName: 'imagenFrente', filename: 'frente.png', mimeType: 'image/png', content: pngHeader },
      { fieldName: 'imagenReverso', filename: 'reverso.jpg', mimeType: 'image/jpeg', content: Buffer.from([0xff, 0xd8]) },
    ]);
    const res = createMockResponse();

    await new Promise<void>((resolve, reject) => {
      uploadProductImages(req, res, (err?: unknown) => {
        if (err) reject(err);
        else resolve();
      });
    });

    const files = req.files as Record<string, Express.Multer.File[]>;
    expect(files.imagenFrente?.[0]?.originalname).toBe('frente.png');
    expect(files.imagenReverso?.[0]?.originalname).toBe('reverso.jpg');
  });

  it('rechaza archivos con tipo MIME no permitido (ej. application/pdf)', async () => {
    const req = createMultipartRequest([
      { fieldName: 'imagenFrente', filename: 'doc.pdf', mimeType: 'application/pdf', content: Buffer.from('%PDF') },
    ]);
    const res = createMockResponse();

    const err = await new Promise<unknown>((resolve) => {
      uploadProductImages(req, res, (e?: unknown) => resolve(e));
    });

    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).statusCode).toBe(400);
    expect((err as AppError).message).toMatch(/Solo se permiten imágenes/);
  });

  it('rechaza imágenes mayores a 5 MB con AppError 400', async () => {
    const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024, 1);
    const req = createMultipartRequest([
      { fieldName: 'imagenFrente', filename: 'grande.jpg', mimeType: 'image/jpeg', content: bigBuffer },
    ]);
    const res = createMockResponse();

    const err = await new Promise<unknown>((resolve) => {
      uploadProductImages(req, res, (e?: unknown) => resolve(e));
    });

    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).statusCode).toBe(400);
    expect((err as AppError).message).toMatch(/5 MB/);
  });
});

describe('Subida de imágenes · Flujo integrado en createInventoryProduct', () => {
  const catId = new mongoose.Types.ObjectId().toString();
  const ownerId = new mongoose.Types.ObjectId().toString();
  const prodId = new mongoose.Types.ObjectId();

  it('sube las imágenes a Cloudinary y crea el producto en la misma operación', async () => {
    const categoryDoc = { _id: catId, nombre: 'Analgésicos', activa: true, categoriaPadreId: null };
    categoriaFindByIdMock.mockReturnValue({
      select: vi.fn().mockReturnValue(
        Object.assign(Promise.resolve(categoryDoc), {
          lean: vi.fn().mockResolvedValue(categoryDoc),
        }),
      ),
    });
    productoFindOneMock.mockReturnValue({
      select: vi.fn().mockReturnValue(
        Object.assign(Promise.resolve(null), {
          lean: vi.fn().mockResolvedValue(null),
        }),
      ),
    });
    uploadImageBufferMock.mockResolvedValueOnce({
      url: 'https://res.cloudinary.com/nj9fcb0f/image/upload/v1/farmacia/productos/frente.png',
      publicId: 'farmacia/productos/frente',
      width: 200,
      height: 200,
      format: 'png',
      bytes: 1000,
    });
    productoCreateMock.mockResolvedValueOnce({
      _id: prodId,
      nombre: 'Vitamina C',
      descripcion: 'Suplemento de vitamina C',
      presentacion: '500 mg x 30 tabletas',
      componentesActivos: 'Ácido ascórbico 500 mg',
      modoUso: '1 tableta al día',
      contraindicaciones: 'Hipersensibilidad al componente',
      precio: 6.5,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      estado: EstadoProducto.BORRADOR,
      categoriaId: new mongoose.Types.ObjectId(catId),
      imagenes: ['https://res.cloudinary.com/nj9fcb0f/image/upload/v1/farmacia/productos/frente.png'],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    existenciaFindMock.mockReturnValue({
      populate: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    });

    const frenteBuffer = Buffer.from('fake-png');
    const result = await createInventoryProduct(
      {
        nombre: 'Vitamina C',
        descripcion: 'Suplemento de vitamina C',
        presentacion: '500 mg x 30 tabletas',
        componentesActivos: 'Ácido ascórbico 500 mg',
        modoUso: '1 tableta al día',
        contraindicaciones: 'Hipersensibilidad al componente',
        precio: 6.5,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.BORRADOR,
        categoriaId: catId,
        imageUpload: { frenteBuffer },
      },
      ownerId,
    );

    expect(uploadImageBufferMock).toHaveBeenCalledTimes(1);
    expect(uploadImageBufferMock).toHaveBeenCalledWith(frenteBuffer, 'farmacia/productos');
    expect(productoCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        imagenes: [
          'https://res.cloudinary.com/nj9fcb0f/image/upload/v1/farmacia/productos/frente.png',
        ],
      }),
    );
    expect(result.product.imagenes).toEqual([
      'https://res.cloudinary.com/nj9fcb0f/image/upload/v1/farmacia/productos/frente.png',
    ]);
  });

  it('NO sube imágenes a Cloudinary si falla una validación de negocio (producto duplicado)', async () => {
    const categoryDoc = { _id: catId, nombre: 'Analgésicos', activa: true };
    categoriaFindByIdMock.mockReturnValue({
      select: vi.fn().mockReturnValue(
        Object.assign(Promise.resolve(categoryDoc), {
          lean: vi.fn().mockResolvedValue(categoryDoc),
        }),
      ),
    });
    productoFindOneMock.mockReturnValue({
      select: vi.fn().mockReturnValue(
        Object.assign(Promise.resolve({ _id: prodId }), {
          lean: vi.fn().mockResolvedValue({ _id: prodId }),
        }),
      ),
    });

    await expect(
      createInventoryProduct(
        {
          nombre: 'Paracetamol',
          descripcion: 'Analgésico común',
          presentacion: '500 mg',
          componentesActivos: 'Paracetamol 500 mg',
          modoUso: '1 cada 8 horas',
          contraindicaciones: 'Insuficiencia hepática',
          precio: 3.0,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          categoriaId: catId,
          imageUpload: { frenteBuffer: Buffer.from('fake-png') },
        },
        ownerId,
      ),
    ).rejects.toThrow(/Ya existe un producto/);

    expect(uploadImageBufferMock).not.toHaveBeenCalled();
    expect(productoCreateMock).not.toHaveBeenCalled();
  });
});
