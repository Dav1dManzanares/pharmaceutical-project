// Pruebas unitarias de reglas de negocio de inventario, alertas y promociones (HU-19, HU-21, HU-24, HU-25)
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  alertaFindOneMock,
  alertaCreateMock,
  alertaUpdateManyMock,
  alertaFindMock,
  categoriaFindByIdMock,
  categoriaFindMock,
  existenciaFindOneMock,
  existenciaFindMock,
  existenciaInsertManyMock,
  movimientoCreateMock,
  movimientoFindByIdMock,
  productoFindOneMock,
  productoFindByIdMock,
  productoCreateMock,
  promocionFindOneMock,
  promocionCreateMock,
  promocionFindByIdMock,
  sucursalFindByIdMock,
  sucursalFindMock,
} = vi.hoisted(() => ({
  alertaFindOneMock: vi.fn(),
  alertaCreateMock: vi.fn(),
  alertaUpdateManyMock: vi.fn(),
  alertaFindMock: vi.fn(),
  categoriaFindByIdMock: vi.fn(),
  categoriaFindMock: vi.fn(),
  existenciaFindOneMock: vi.fn(),
  existenciaFindMock: vi.fn(),
  existenciaInsertManyMock: vi.fn(),
  movimientoCreateMock: vi.fn(),
  movimientoFindByIdMock: vi.fn(),
  productoFindOneMock: vi.fn(),
  productoFindByIdMock: vi.fn(),
  productoCreateMock: vi.fn(),
  promocionFindOneMock: vi.fn(),
  promocionCreateMock: vi.fn(),
  promocionFindByIdMock: vi.fn(),
  sucursalFindByIdMock: vi.fn(),
  sucursalFindMock: vi.fn(),
}));

vi.mock('../src/models/AlertaStock.model.js', () => ({
  AlertaStock: {
    findOne: alertaFindOneMock,
    create: alertaCreateMock,
    updateMany: alertaUpdateManyMock,
    find: alertaFindMock,
  },
}));

vi.mock('../src/models/Categoria.model.js', () => ({
  Categoria: {
    findById: categoriaFindByIdMock,
    find: categoriaFindMock,
  },
}));

vi.mock('../src/models/Existencia.model.js', () => ({
  Existencia: {
    findOne: existenciaFindOneMock,
    find: existenciaFindMock,
    insertMany: existenciaInsertManyMock,
  },
}));

vi.mock('../src/models/MovimientoInventario.model.js', () => ({
  MovimientoInventario: {
    create: movimientoCreateMock,
    findById: movimientoFindByIdMock,
  },
}));

vi.mock('../src/models/Producto.model.js', () => ({
  Producto: {
    findOne: productoFindOneMock,
    findById: productoFindByIdMock,
    create: productoCreateMock,
  },
}));

vi.mock('../src/models/Promocion.model.js', () => ({
  Promocion: {
    findOne: promocionFindOneMock,
    create: promocionCreateMock,
    findById: promocionFindByIdMock,
  },
}));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: {
    findById: sucursalFindByIdMock,
    find: sucursalFindMock,
  },
}));

import { AppError } from '../src/middlewares/error.middleware.js';
import {
  calcularDisponible,
  calcularPorcentajeDescuento,
  createInventoryProduct,
  createInventoryPromotion,
  deactivateInventoryPromotion,
  determinarEstadoStock,
  determinarEstadoVigenciaPromocion,
  evaluateStockAlert,
  haySolapamientoFechas,
  registerStockMovement,
  updateInventoryPromotion,
} from '../src/services/inventory.service.js';
import {
  CondicionVenta,
  EstadoAlerta,
  EstadoProducto,
  TipoMovimiento,
} from '../src/types/enums.js';

const ID_SUCURSAL = '670000000000000000000001';
const ID_PRODUCTO = '670000000000000000000002';
const ID_CATEGORIA = '670000000000000000000003';
const ID_EXISTENCIA = '670000000000000000000004';
const ID_EMPLEADO = '670000000000000000000005';
const ID_PROPIETARIO = '670000000000000000000006';
const ID_PROMOCION = '670000000000000000000007';

const makeSelectChain = <T>(value: T) => ({
  select: vi.fn().mockResolvedValue(value),
});

const makeSelectLeanChain = <T>(value: T) => ({
  select: vi.fn().mockReturnValue({
    lean: vi.fn().mockResolvedValue(value),
  }),
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Cálculo de disponible y estado de stock', () => {
  it('calcula disponible = cantidad - reservada sin permitir valores negativos', () => {
    expect(calcularDisponible(40, 12)).toBe(28);
    expect(calcularDisponible(10, 10)).toBe(0);
    expect(calcularDisponible(3, 8)).toBe(0);
  });

  it('clasifica el estado de stock según disponible y umbral mínimo', () => {
    expect(determinarEstadoStock(0, 5)).toBe('AGOTADO');
    expect(determinarEstadoStock(5, 5)).toBe('POCAS_UNIDADES');
    expect(determinarEstadoStock(3, 5)).toBe('POCAS_UNIDADES');
    expect(determinarEstadoStock(6, 5)).toBe('DISPONIBLE');
  });
});

describe('HU-19 · Evaluación automática de alertas de stock bajo', () => {
  it('crea una alerta PENDIENTE cuando disponible <= umbralMinimo y no existe alerta previa', async () => {
    alertaFindOneMock.mockReturnValueOnce(makeSelectChain(null));
    alertaCreateMock.mockResolvedValueOnce({ _id: new mongoose.Types.ObjectId() });

    const result = await evaluateStockAlert({
      _id: ID_EXISTENCIA,
      productoId: ID_PRODUCTO,
      sucursalId: ID_SUCURSAL,
      cantidad: 10,
      reservada: 4, // disponible = 6 <= 8
      umbralMinimo: 8,
    });

    expect(result).toEqual({ action: 'CREATED', disponible: 6, umbralMinimo: 8 });
    expect(alertaCreateMock).toHaveBeenCalledTimes(1);
    expect(alertaCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        existenciaId: ID_EXISTENCIA,
        productoId: ID_PRODUCTO,
        sucursalId: ID_SUCURSAL,
        estado: EstadoAlerta.PENDIENTE,
      }),
    );
  });

  it('mantiene una única alerta PENDIENTE sin duplicar si ya existe una abierta', async () => {
    alertaFindOneMock.mockReturnValueOnce(
      makeSelectChain({ _id: new mongoose.Types.ObjectId() }),
    );

    const result = await evaluateStockAlert({
      _id: ID_EXISTENCIA,
      productoId: ID_PRODUCTO,
      sucursalId: ID_SUCURSAL,
      cantidad: 5,
      reservada: 0,
      umbralMinimo: 5,
    });

    expect(result).toEqual({ action: 'KEPT', disponible: 5, umbralMinimo: 5 });
    expect(alertaCreateMock).not.toHaveBeenCalled();
  });

  it('cambia automáticamente la alerta a ATENDIDA cuando una reposición supera el umbral', async () => {
    alertaUpdateManyMock.mockResolvedValueOnce({ modifiedCount: 1 });

    const result = await evaluateStockAlert({
      _id: ID_EXISTENCIA,
      productoId: ID_PRODUCTO,
      sucursalId: ID_SUCURSAL,
      cantidad: 20,
      reservada: 2, // disponible = 18 > 10
      umbralMinimo: 10,
    });

    expect(result).toEqual({ action: 'RESOLVED', disponible: 18, umbralMinimo: 10 });
    expect(alertaUpdateManyMock).toHaveBeenCalledWith(
      {
        productoId: ID_PRODUCTO,
        sucursalId: ID_SUCURSAL,
        estado: EstadoAlerta.PENDIENTE,
      },
      { $set: { estado: EstadoAlerta.ATENDIDA } },
    );
  });
});

describe('HU-21 · Rechazo de productos duplicados', () => {
  it('rechaza con 409 cuando ya existe un producto con el mismo nombre y presentación', async () => {
    categoriaFindByIdMock.mockReturnValueOnce(
      makeSelectChain({ _id: new mongoose.Types.ObjectId(ID_CATEGORIA), activa: true }),
    );
    productoFindOneMock.mockReturnValueOnce(
      makeSelectChain({ _id: new mongoose.Types.ObjectId(ID_PRODUCTO) }),
    );

    await expect(
      createInventoryProduct(
        {
          nombre: 'Acetaminofén',
          presentacion: '500 mg x 20 tabletas',
          descripcion: 'Analgésico general para dolor y fiebre.',
          componentesActivos: 'Paracetamol 500 mg',
          modoUso: '1 tableta cada 8 horas.',
          contraindicaciones: 'Insuficiencia hepática grave.',
          precio: 3.5,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          estado: EstadoProducto.PUBLICADO,
          categoriaId: ID_CATEGORIA,
        },
        ID_PROPIETARIO,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(productoCreateMock).not.toHaveBeenCalled();
  });
});

describe('HU-24 · Movimientos de inventario y protección de stock reservado', () => {
  it('impide un ajuste que deje la existencia por debajo de la cantidad reservada', async () => {
    sucursalFindByIdMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({
        _id: new mongoose.Types.ObjectId(ID_SUCURSAL),
        nombre: 'Sucursal Centro',
        direccion: '4ta Calle Poniente',
        municipio: 'San Miguel',
        activa: true,
      }),
    });
    productoFindByIdMock.mockReturnValueOnce(
      makeSelectLeanChain({
        _id: new mongoose.Types.ObjectId(ID_PRODUCTO),
        nombre: 'Ibuprofeno',
        presentacion: '400 mg x 10 cápsulas',
        categoriaId: new mongoose.Types.ObjectId(ID_CATEGORIA),
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.PUBLICADO,
      }),
    );

    const saveMock = vi.fn();
    existenciaFindOneMock.mockResolvedValueOnce({
      _id: new mongoose.Types.ObjectId(ID_EXISTENCIA),
      productoId: new mongoose.Types.ObjectId(ID_PRODUCTO),
      sucursalId: new mongoose.Types.ObjectId(ID_SUCURSAL),
      cantidad: 10,
      reservada: 6,
      umbralMinimo: 5,
      save: saveMock,
    });

    await expect(
      registerStockMovement(
        {
          productoId: ID_PRODUCTO,
          tipo: TipoMovimiento.AJUSTE,
          cantidad: -5, // dejaría cantidad = 5 < reservada 6
          motivo: 'Conteo físico con merma',
        },
        ID_EMPLEADO,
        ID_SUCURSAL,
      ),
    ).rejects.toBeInstanceOf(AppError);

    expect(saveMock).not.toHaveBeenCalled();
    expect(movimientoCreateMock).not.toHaveBeenCalled();
  });

  it('registra una entrada válida, actualiza la existencia y evalúa alertas de stock', async () => {
    sucursalFindByIdMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({
        _id: new mongoose.Types.ObjectId(ID_SUCURSAL),
        nombre: 'Sucursal Centro',
        direccion: '4ta Calle Poniente',
        municipio: 'San Miguel',
        activa: true,
      }),
    });
    productoFindByIdMock.mockReturnValueOnce(
      makeSelectLeanChain({
        _id: new mongoose.Types.ObjectId(ID_PRODUCTO),
        nombre: 'Ibuprofeno',
        presentacion: '400 mg x 10 cápsulas',
        categoriaId: new mongoose.Types.ObjectId(ID_CATEGORIA),
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        estado: EstadoProducto.PUBLICADO,
      }),
    );

    const now = new Date();
    const existenciaDoc = {
      _id: new mongoose.Types.ObjectId(ID_EXISTENCIA),
      productoId: new mongoose.Types.ObjectId(ID_PRODUCTO),
      sucursalId: new mongoose.Types.ObjectId(ID_SUCURSAL),
      cantidad: 8,
      reservada: 2,
      umbralMinimo: 10,
      updatedAt: now,
      save: vi.fn().mockResolvedValue(undefined),
    };
    existenciaFindOneMock.mockResolvedValueOnce(existenciaDoc);
    alertaUpdateManyMock.mockResolvedValueOnce({ modifiedCount: 1 });

    const movId = new mongoose.Types.ObjectId();
    movimientoCreateMock.mockResolvedValueOnce({
      _id: movId,
      fecha: now,
      tipo: TipoMovimiento.ENTRADA,
      cantidad: 15,
      motivo: 'Reposición de proveedor lote 12',
    });
    movimientoFindByIdMock.mockReturnValueOnce({
      populate: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          empleadoId: {
            _id: new mongoose.Types.ObjectId(ID_EMPLEADO),
            nombre: 'Empleado Centro',
            codigoEmpleado: 'EMP-001',
          },
        }),
      }),
    });
    categoriaFindMock.mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: new mongoose.Types.ObjectId(ID_CATEGORIA),
            nombre: 'Analgésicos',
            categoriaPadreId: null,
          },
        ]),
      }),
    });

    const result = await registerStockMovement(
      {
        productoId: ID_PRODUCTO,
        tipo: TipoMovimiento.ENTRADA,
        cantidad: 15,
        motivo: 'Reposición de proveedor lote 12',
      },
      ID_EMPLEADO,
      ID_SUCURSAL,
    );

    expect(existenciaDoc.cantidad).toBe(23);
    expect(result.stock.disponible).toBe(21);
    expect(result.stock.estadoStock).toBe('DISPONIBLE');
    expect(alertaUpdateManyMock).toHaveBeenCalledTimes(1);
    expect(movimientoCreateMock).toHaveBeenCalledTimes(1);
  });
});

describe('HU-25 · Reglas de negocio de promociones', () => {
  it('calcula porcentaje de descuento, solapamiento y vigencia correctamente', () => {
    expect(calcularPorcentajeDescuento(10, 7.5)).toBe(25);
    expect(calcularPorcentajeDescuento(10, 10)).toBe(0);

    expect(
      haySolapamientoFechas(
        new Date('2026-12-01T00:00:00Z'),
        new Date('2026-12-10T23:59:59Z'),
        new Date('2026-12-10T00:00:00Z'),
        new Date('2026-12-20T23:59:59Z'),
      ),
    ).toBe(true);

    expect(
      haySolapamientoFechas(
        new Date('2026-12-01T00:00:00Z'),
        new Date('2026-12-05T23:59:59Z'),
        new Date('2026-12-06T00:00:00Z'),
        new Date('2026-12-15T23:59:59Z'),
      ),
    ).toBe(false);

    const refNow = new Date('2026-12-10T12:00:00Z');
    expect(
      determinarEstadoVigenciaPromocion(
        false,
        new Date('2026-12-01T00:00:00Z'),
        new Date('2026-12-20T00:00:00Z'),
        refNow,
      ),
    ).toBe('FINALIZADA');
    expect(
      determinarEstadoVigenciaPromocion(
        true,
        new Date('2026-12-01T00:00:00Z'),
        new Date('2026-12-20T00:00:00Z'),
        refNow,
      ),
    ).toBe('VIGENTE');
    expect(
      determinarEstadoVigenciaPromocion(
        true,
        new Date('2026-12-15T00:00:00Z'),
        new Date('2026-12-20T00:00:00Z'),
        refNow,
      ),
    ).toBe('PROGRAMADA');
    expect(
      determinarEstadoVigenciaPromocion(
        true,
        new Date('2026-12-01T00:00:00Z'),
        new Date('2026-12-05T00:00:00Z'),
        refNow,
      ),
    ).toBe('EXPIRADA');
  });

  it('rechaza promociones cuyo precio promocional sea igual o mayor al precio regular', async () => {
    productoFindByIdMock.mockReturnValueOnce(
      makeSelectLeanChain({
        _id: new mongoose.Types.ObjectId(ID_PRODUCTO),
        nombre: 'Vitamina C + Zinc',
        presentacion: '1000 mg x 10 tabletas',
        precio: 6.9,
      }),
    );

    await expect(
      createInventoryPromotion({
        productoId: ID_PRODUCTO,
        precioPromocional: 6.9,
        fechaInicio: '2026-12-02',
        fechaFin: '2026-12-15',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(promocionCreateMock).not.toHaveBeenCalled();
  });

  it('rechaza promociones con fechaInicio posterior a fechaFin', async () => {
    productoFindByIdMock.mockReturnValueOnce(
      makeSelectLeanChain({
        _id: new mongoose.Types.ObjectId(ID_PRODUCTO),
        nombre: 'Vitamina C + Zinc',
        presentacion: '1000 mg x 10 tabletas',
        precio: 6.9,
      }),
    );

    await expect(
      createInventoryPromotion({
        productoId: ID_PRODUCTO,
        precioPromocional: 5.5,
        fechaInicio: '2026-12-20',
        fechaFin: '2026-12-10',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(promocionCreateMock).not.toHaveBeenCalled();
  });

  it('rechaza con 409 si el producto ya tiene otra promoción activa con fechas solapadas', async () => {
    productoFindByIdMock.mockReturnValueOnce(
      makeSelectLeanChain({
        _id: new mongoose.Types.ObjectId(ID_PRODUCTO),
        nombre: 'Vitamina C + Zinc',
        presentacion: '1000 mg x 10 tabletas',
        precio: 6.9,
      }),
    );
    promocionFindOneMock.mockReturnValueOnce(
      makeSelectLeanChain({
        _id: new mongoose.Types.ObjectId(ID_PROMOCION),
        fechaInicio: new Date('2026-12-01T06:00:00.000Z'),
        fechaFin: new Date('2026-12-15T05:59:59.999Z'),
      }),
    );

    await expect(
      createInventoryPromotion({
        productoId: ID_PRODUCTO,
        precioPromocional: 5.2,
        fechaInicio: '2026-12-10',
        fechaFin: '2026-12-25',
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(promocionCreateMock).not.toHaveBeenCalled();
  });

  it('crea, edita sin auto-conflicto y finaliza una promoción válida', async () => {
    const prod = {
      _id: new mongoose.Types.ObjectId(ID_PRODUCTO),
      nombre: 'Vitamina C + Zinc',
      presentacion: '1000 mg x 10 tabletas',
      precio: 10,
    };
    const now = new Date();

    // Crear
    productoFindByIdMock.mockReturnValueOnce(makeSelectLeanChain(prod));
    promocionFindOneMock.mockReturnValueOnce(makeSelectLeanChain(null));
    promocionCreateMock.mockResolvedValueOnce({
      _id: new mongoose.Types.ObjectId(ID_PROMOCION),
      productoId: prod._id,
      precioPromocional: 8,
      fechaInicio: new Date('2026-12-01T06:00:00.000Z'),
      fechaFin: new Date('2026-12-20T05:59:59.999Z'),
      activa: true,
      createdAt: now,
      updatedAt: now,
    });

    const created = await createInventoryPromotion({
      productoId: ID_PRODUCTO,
      precioPromocional: 8,
      fechaInicio: '2026-12-01',
      fechaFin: '2026-12-20',
    });

    expect(created.promotion.porcentajeDescuento).toBe(20);
    expect(created.promotion.activa).toBe(true);

    // Editar excluyendo su propio ID
    const promoDoc = {
      _id: new mongoose.Types.ObjectId(ID_PROMOCION),
      productoId: prod._id,
      precioPromocional: 8,
      fechaInicio: new Date('2026-12-01T06:00:00.000Z'),
      fechaFin: new Date('2026-12-20T05:59:59.999Z'),
      activa: true,
      createdAt: now,
      updatedAt: now,
      save: vi.fn().mockResolvedValue(undefined),
    };
    promocionFindByIdMock.mockResolvedValueOnce(promoDoc);
    productoFindByIdMock.mockReturnValueOnce(makeSelectLeanChain(prod));
    promocionFindOneMock.mockReturnValueOnce(makeSelectLeanChain(null));

    const updated = await updateInventoryPromotion(ID_PROMOCION, {
      productoId: ID_PRODUCTO,
      precioPromocional: 7.5,
      fechaInicio: '2026-12-02',
      fechaFin: '2026-12-22',
    });

    expect(updated.promotion.precioPromocional).toBe(7.5);
    expect(updated.promotion.porcentajeDescuento).toBe(25);

    // Finalizar (desactivar)
    promocionFindByIdMock.mockResolvedValueOnce(promoDoc);
    productoFindByIdMock.mockReturnValueOnce(makeSelectLeanChain(prod));

    const deactivated = await deactivateInventoryPromotion(ID_PROMOCION);
    expect(deactivated.promotion.activa).toBe(false);
    expect(deactivated.promotion.estadoVigencia).toBe('FINALIZADA');
  });
});
