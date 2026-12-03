// Pruebas unitarias del reporte Top 10 y exportación PDF/Excel (HU-20)
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  categoriaFindMock,
  eventoAggregateMock,
  productoFindMock,
  sucursalFindMock,
  sucursalFindByIdMock,
} = vi.hoisted(() => ({
  categoriaFindMock: vi.fn(),
  eventoAggregateMock: vi.fn(),
  productoFindMock: vi.fn(),
  sucursalFindMock: vi.fn(),
  sucursalFindByIdMock: vi.fn(),
}));

vi.mock('../src/models/Categoria.model.js', () => ({
  Categoria: { find: categoriaFindMock },
}));

vi.mock('../src/models/EventoConsulta.model.js', () => ({
  EventoConsulta: { aggregate: eventoAggregateMock },
}));

vi.mock('../src/models/Producto.model.js', () => ({
  Producto: { find: productoFindMock },
}));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: {
    find: sucursalFindMock,
    findById: sucursalFindByIdMock,
  },
}));

import {
  exportTopConsultedProductsReport,
  generateTopProductsExcelBuffer,
  generateTopProductsPdfBuffer,
  getTopConsultedProductsReport,
  validateReportPeriod,
} from '../src/services/reports.service.js';

const ID_SUCURSAL = '670000000000000000000011';
const ID_PROD_1 = '670000000000000000000021';
const ID_PROD_2 = '670000000000000000000022';
const ID_CAT_1 = '670000000000000000000031';
const ID_CAT_2 = '670000000000000000000032';

const REF_NOW = new Date('2026-12-02T18:00:00.000Z'); // 12:00 en America/El_Salvador

beforeEach(() => {
  vi.clearAllMocks();
});

describe('HU-20 · Validación de período del reporte', () => {
  it('acepta un rango válido con inicio <= fin y fin <= hoy', () => {
    const period = validateReportPeriod('2026-11-01', '2026-12-02', REF_NOW);
    expect(period.fromLabel).toBe('2026-11-01');
    expect(period.toLabel).toBe('2026-12-02');
    expect(period.startDate.getTime()).toBeLessThanOrEqual(period.endDate.getTime());
  });

  it('rechaza con "Período inválido" cuando inicio > fin', () => {
    expect(() => validateReportPeriod('2026-12-02', '2026-11-20', REF_NOW)).toThrow(
      /Período inválido/,
    );
  });

  it('rechaza con "Período inválido" cuando fin > hoy', () => {
    expect(() => validateReportPeriod('2026-12-01', '2026-12-05', REF_NOW)).toThrow(
      /Período inválido/,
    );
  });

  it('rechaza con "Período inválido" cuando faltan fechas o formato es inválido', () => {
    expect(() => validateReportPeriod('', '2026-12-02', REF_NOW)).toThrow(/Período inválido/);
    expect(() => validateReportPeriod('2026-02-31', '2026-12-02', REF_NOW)).toThrow(
      /Período inválido/,
    );
  });
});

describe('HU-20 · Consulta Top 10 y exportación PDF/Excel', () => {
  const mockBranches = () => {
    sucursalFindMock.mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            {
              _id: new mongoose.Types.ObjectId(ID_SUCURSAL),
              nombre: 'Sucursal Centro',
              municipio: 'San Miguel',
            },
          ]),
        }),
      }),
    });
  };

  it('devuelve "No hay consultas en ese período." cuando no existen eventos registrados', async () => {
    mockBranches();
    eventoAggregateMock.mockResolvedValueOnce([]);

    const report = await getTopConsultedProductsReport({
      from: '2026-11-01',
      to: '2026-12-02',
      now: REF_NOW,
    });

    expect(report.items).toEqual([]);
    expect(report.totalConsultasTop10).toBe(0);
    expect(report.message).toBe('No hay consultas en ese período.');
    expect(report.filters.branchName).toBe('Todas las sucursales');
  });

  it('agrupa EventoConsulta por sucursal específica, calcula porcentajes y genera PDF y Excel válidos', async () => {
    mockBranches();
    sucursalFindByIdMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: new mongoose.Types.ObjectId(ID_SUCURSAL),
          nombre: 'Sucursal Centro',
        }),
      }),
    });
    eventoAggregateMock.mockResolvedValueOnce([
      { _id: new mongoose.Types.ObjectId(ID_PROD_1), totalConsultas: 15 },
      { _id: new mongoose.Types.ObjectId(ID_PROD_2), totalConsultas: 5 },
    ]);
    productoFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: new mongoose.Types.ObjectId(ID_PROD_1),
            nombre: 'Acetaminofén',
            presentacion: '500 mg x 20 tabletas',
            categoriaId: new mongoose.Types.ObjectId(ID_CAT_2),
          },
          {
            _id: new mongoose.Types.ObjectId(ID_PROD_2),
            nombre: 'Ibuprofeno',
            presentacion: '400 mg x 10 cápsulas',
            categoriaId: new mongoose.Types.ObjectId(ID_CAT_2),
          },
        ]),
      }),
    });
    categoriaFindMock.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: new mongoose.Types.ObjectId(ID_CAT_1),
            nombre: 'Analgésicos',
            categoriaPadreId: null,
          },
          {
            _id: new mongoose.Types.ObjectId(ID_CAT_2),
            nombre: 'Adultos',
            categoriaPadreId: new mongoose.Types.ObjectId(ID_CAT_1),
          },
        ]),
      }),
    });

    const report = await getTopConsultedProductsReport({
      branchId: ID_SUCURSAL,
      from: '2026-11-01',
      to: '2026-12-02',
      now: REF_NOW,
    });

    expect(report.message).toBeNull();
    expect(report.filters.branchName).toBe('Sucursal Centro');
    expect(report.totalConsultasTop10).toBe(20);
    expect(report.items).toHaveLength(2);
    expect(report.items[0]).toMatchObject({
      posicion: 1,
      productoNombre: 'Acetaminofén',
      categoriaNombre: 'Analgésicos / Adultos',
      totalConsultas: 15,
      porcentaje: 75,
    });

    // Verificar PDF real (%PDF-)
    const pdfBuffer = await generateTopProductsPdfBuffer(report);
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuffer.length).toBeGreaterThan(500);

    // Verificar Excel real (.xlsx es un archivo ZIP que inicia con PK)
    const xlsxBuffer = await generateTopProductsExcelBuffer(report);
    expect(xlsxBuffer.subarray(0, 2).toString('ascii')).toBe('PK');
    expect(xlsxBuffer.length).toBeGreaterThan(500);
  });

  it('rechaza exportación si no hay consultas en el período', async () => {
    mockBranches();
    eventoAggregateMock.mockResolvedValueOnce([]);

    await expect(
      exportTopConsultedProductsReport({
        from: '2026-11-01',
        to: '2026-11-05',
        format: 'pdf',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: 'No hay consultas en ese período.',
    });
  });
});
