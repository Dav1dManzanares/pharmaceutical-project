// Pruebas funcionales de catálogo: HU-04, HU-05, HU-06, HU-07, HU-08, HU-09 y HU-10 (Vitest)
// npx vitest run tests/catalog.test.ts
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  findMock,
  findOneMock,
  productoFindMock,
  productoFindOneMock,
  existenciaFindMock,
  existenciaFindOneMock,
  categoriaFindMock,
  categoriaFindOneMock,
  categoriaFindByIdMock,
  promocionFindMock,
  eventoConsultaCreateMock,
  favoritoFindMock,
  favoritoFindOneAndUpdateMock,
  favoritoDeleteOneMock,
  usuarioFindByIdMock,
} = vi.hoisted(() => ({
  findMock: vi.fn(),
  findOneMock: vi.fn(),
  productoFindMock: vi.fn(),
  productoFindOneMock: vi.fn(),
  existenciaFindMock: vi.fn(),
  existenciaFindOneMock: vi.fn(),
  categoriaFindMock: vi.fn(),
  categoriaFindOneMock: vi.fn(),
  categoriaFindByIdMock: vi.fn(),
  promocionFindMock: vi.fn(),
  eventoConsultaCreateMock: vi.fn(),
  favoritoFindMock: vi.fn(),
  favoritoFindOneAndUpdateMock: vi.fn(),
  favoritoDeleteOneMock: vi.fn(),
  usuarioFindByIdMock: vi.fn(),
}));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: { find: findMock, findOne: findOneMock },
}));

vi.mock('../src/models/Producto.model.js', () => ({
  Producto: { find: productoFindMock, findOne: productoFindOneMock },
}));

vi.mock('../src/models/Existencia.model.js', () => ({
  Existencia: { find: existenciaFindMock, findOne: existenciaFindOneMock },
}));

vi.mock('../src/models/Categoria.model.js', () => ({
  Categoria: {
    find: categoriaFindMock,
    findOne: categoriaFindOneMock,
    findById: categoriaFindByIdMock,
  },
}));

vi.mock('../src/models/Promocion.model.js', () => ({
  Promocion: { find: promocionFindMock },
}));

vi.mock('../src/models/EventoConsulta.model.js', () => ({
  EventoConsulta: { create: eventoConsultaCreateMock },
}));

vi.mock('../src/models/Favorito.model.js', () => ({
  Favorito: {
    find: favoritoFindMock,
    findOneAndUpdate: favoritoFindOneAndUpdateMock,
    deleteOne: favoritoDeleteOneMock,
  },
}));

vi.mock('../src/models/Usuario.model.js', () => ({
  Usuario: { findById: usuarioFindByIdMock },
}));

import app from '../src/app.js';
import { AppError } from '../src/middlewares/error.middleware.js';
import {
  calcularEstadoStock,
  construirPatronBusqueda,
  isBranchOpen,
  listBranches,
  listCategories,
  listProductsByBranch,
  parseHorario,
  suggestProducts,
} from '../src/services/catalog.service.js';
import { CondicionVenta, EstadoCuenta, EstadoProducto, Rol } from '../src/types/enums.js';
import { signAuthToken } from '../src/utils/jwt.js';

const HORARIO_CENTRO =
  'Lunes a Sábado 7:00 a. m. - 9:00 p. m. | Domingos y festivos 8:00 a. m. - 6:00 p. m.';

const sucursalCentro = {
  _id: '6b0e7441d09e1708b7e8d151',
  nombre: 'Sucursal Centro',
  direccion: '4ta Calle Poniente #120, Centro Histórico',
  municipio: 'San Miguel',
  telefono: '2661-1010',
  horario: HORARIO_CENTRO,
  latitud: 13.4834,
  longitud: -88.1833,
};

/** Simula la cadena Sucursal.find().select().sort().lean() y devuelve los documentos dados. */
const mockSucursales = (documentos: unknown[]) => {
  const query = {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(documentos),
  };
  findMock.mockReturnValueOnce(query);
  return query;
};

// Fechas en hora de El Salvador (UTC-6): 01/12/2026 es martes y 06/12/2026 es domingo.
const enElSalvador = (fechaHora: string) => new Date(`${fechaHora}:00-06:00`);

beforeEach(() => {
  findMock.mockReset();
  findOneMock.mockReset();
  productoFindMock.mockReset();
  productoFindOneMock.mockReset();
  existenciaFindMock.mockReset();
  existenciaFindOneMock.mockReset();
  categoriaFindMock.mockReset();
  categoriaFindOneMock.mockReset();
  categoriaFindByIdMock.mockReset();
  promocionFindMock.mockReset();
  eventoConsultaCreateMock.mockReset();
  favoritoFindMock.mockReset();
  favoritoFindOneAndUpdateMock.mockReset();
  favoritoDeleteOneMock.mockReset();
  usuarioFindByIdMock.mockReset();
});

/** Simula una consulta encadenable de Mongoose (.select().sort().limit().lean()) que resuelve con el resultado dado. */
const consulta = (resultado: unknown) => ({
  select: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(resultado),
});

/** Hace una petición GET a la API levantada en un puerto libre, sin token de sesión. */
const pedir = async (ruta: string) => {
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const respuesta = await fetch(`http://127.0.0.1:${port}${ruta}`);
    return {
      status: respuesta.status,
      cuerpo: (await respuesta.json()) as Record<string, unknown>,
    };
  } finally {
    server.close();
  }
};

describe('HU-04 · Criterio 1: lista sucursales activas con nombre, dirección, municipio, teléfono y horario', () => {
  it('consulta solo las sucursales activas, ordenadas por nombre', async () => {
    const query = mockSucursales([sucursalCentro]);

    await listBranches(enElSalvador('2026-12-01T10:00'));

    expect(findMock).toHaveBeenCalledWith({ activa: true });
    expect(query.select).toHaveBeenCalledWith(
      'nombre direccion municipio telefono horario latitud longitud',
    );
    expect(query.sort).toHaveBeenCalledWith({ nombre: 1 });
  });

  it('devuelve los datos de contacto y horario sin campos internos', async () => {
    mockSucursales([sucursalCentro]);

    const [sucursal] = await listBranches(enElSalvador('2026-12-01T10:00'));

    expect(sucursal).toEqual({
      id: '6b0e7441d09e1708b7e8d151',
      nombre: 'Sucursal Centro',
      direccion: '4ta Calle Poniente #120, Centro Histórico',
      municipio: 'San Miguel',
      telefono: '2661-1010',
      horario: HORARIO_CENTRO,
      latitud: 13.4834,
      longitud: -88.1833,
      abierta: true,
    });
  });
});

describe('HU-04 · Criterio 2: cada sucursal muestra «Abierta» o «Cerrada» según la hora actual', () => {
  it('interpreta los tramos del horario registrado', () => {
    expect(parseHorario(HORARIO_CENTRO)).toEqual([
      { dias: [1, 2, 3, 4, 5, 6], apertura: 7 * 60, cierre: 21 * 60 },
      { dias: [0], apertura: 8 * 60, cierre: 18 * 60 },
    ]);
  });

  it.each([
    ['martes 10:00 (dentro del horario)', '2026-12-01T10:00', true],
    ['martes 06:59 (antes de abrir)', '2026-12-01T06:59', false],
    ['martes 21:00 (hora de cierre)', '2026-12-01T21:00', false],
    ['sábado 20:59 (antes de cerrar)', '2026-12-05T20:59', true],
    ['domingo 07:30 (antes de abrir el domingo)', '2026-12-06T07:30', false],
    ['domingo 08:00 (apertura del domingo)', '2026-12-06T08:00', true],
    ['domingo 18:00 (cierre del domingo)', '2026-12-06T18:00', false],
  ])('%s → abierta = %s', (_caso, fechaHora, esperado) => {
    expect(isBranchOpen(HORARIO_CENTRO, enElSalvador(fechaHora))).toBe(esperado);
  });

  it('devuelve null si el horario no se puede interpretar, en lugar de un estado falso', () => {
    expect(isBranchOpen('Consultar por teléfono', enElSalvador('2026-12-01T10:00'))).toBeNull();
  });
});

describe('HU-04 · Criterio 3: los datos provienen de Sucursal y un cambio se ve en la siguiente consulta', () => {
  it('consulta la base de datos en cada llamada y refleja el cambio', async () => {
    mockSucursales([sucursalCentro]);
    mockSucursales([{ ...sucursalCentro, telefono: '2661-2020' }]);

    const primera = await listBranches(enElSalvador('2026-12-01T10:00'));
    const segunda = await listBranches(enElSalvador('2026-12-01T10:00'));

    expect(findMock).toHaveBeenCalledTimes(2);
    expect(primera[0].telefono).toBe('2661-1010');
    expect(segunda[0].telefono).toBe('2661-2020');
  });
});

describe('HU-04 · Criterio 4: la consulta no requiere iniciar sesión', () => {
  it('GET /api/catalog/branches responde 200 sin token de sesión', async () => {
    mockSucursales([sucursalCentro]);
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const respuesta = await fetch(`http://127.0.0.1:${port}/api/catalog/branches`);
      const cuerpo = (await respuesta.json()) as { sucursales: Array<{ nombre: string }> };

      expect(respuesta.status).toBe(200);
      expect(cuerpo.sucursales).toHaveLength(1);
      expect(cuerpo.sucursales[0].nombre).toBe('Sucursal Centro');
    } finally {
      server.close();
    }
  });
});

// ---------------------------------------------------------------------------
// HU-05: Catálogo por sucursal
// ---------------------------------------------------------------------------

const ID_CENTRO = '6b0e7441d09e1708b7e8d151';
const ID_CATEGORIA = '6b0e7441d09e1708b7e8d200';

const producto = (id: string, nombre: string) => ({
  _id: id,
  nombre,
  presentacion: 'Caja x 10',
  precio: 2.5,
  condicionVenta: CondicionVenta.VENTA_LIBRE,
  categoriaId: ID_CATEGORIA,
  imagenes: [`/img/${id}.png`],
});

const productosPublicados = [
  producto('6b0e7441d09e1708b7e8d301', 'Acetaminofén'),
  producto('6b0e7441d09e1708b7e8d302', 'Ibuprofeno'),
  producto('6b0e7441d09e1708b7e8d303', 'Jarabe Pediátrico'),
  producto('6b0e7441d09e1708b7e8d304', 'Vitamina C'),
];

const existenciasCentro = [
  { productoId: '6b0e7441d09e1708b7e8d301', cantidad: 45, reservada: 0, umbralMinimo: 10 },
  { productoId: '6b0e7441d09e1708b7e8d302', cantidad: 8, reservada: 0, umbralMinimo: 10 },
  { productoId: '6b0e7441d09e1708b7e8d303', cantidad: 0, reservada: 0, umbralMinimo: 5 },
  // Vitamina C no tiene existencia registrada en esta sucursal.
];

/** Prepara las respuestas de Sucursal, Producto y Existencia para una consulta del catálogo. */
const mockCatalogo = (existencias: unknown[] = existenciasCentro) => {
  const consultaSucursal = consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' });
  const consultaProductos = consulta(productosPublicados);
  const consultaExistencias = consulta(existencias);
  findOneMock.mockReturnValueOnce(consultaSucursal);
  productoFindMock.mockReturnValueOnce(consultaProductos);
  existenciaFindMock.mockReturnValueOnce(consultaExistencias);
  return { consultaSucursal, consultaProductos, consultaExistencias };
};

describe('HU-05 · RN-08: cálculo de disponible y estado de stock', () => {
  it.each([
    ['por encima del umbral', 45, 0, 10, 45, 'Disponible'],
    ['por debajo del umbral', 8, 0, 10, 8, 'Pocas unidades'],
    ['igual al umbral', 10, 0, 10, 10, 'Pocas unidades'],
    ['sin unidades', 0, 0, 5, 0, 'Agotado'],
    ['todo reservado', 12, 12, 5, 0, 'Agotado'],
    ['con reservas, por encima del umbral', 20, 5, 10, 15, 'Disponible'],
    ['con reservas, en el umbral', 20, 10, 10, 10, 'Pocas unidades'],
    ['reservada mayor que cantidad (no da negativo)', 3, 5, 2, 0, 'Agotado'],
  ])('%s → disponible %i, %s', (_caso, cantidad, reservada, umbral, disponible, estado) => {
    expect(calcularEstadoStock(cantidad, reservada, umbral)).toEqual({
      disponible,
      estadoStock: estado,
    });
  });
});

describe('HU-05 · Criterio 1: se elige una sucursal para consultar el catálogo', () => {
  it('consulta la sucursal activa indicada y solo productos publicados', async () => {
    const { consultaProductos } = mockCatalogo();

    const resultado = await listProductsByBranch(ID_CENTRO);

    expect(findOneMock).toHaveBeenCalledWith({ _id: ID_CENTRO, activa: true });
    expect(productoFindMock).toHaveBeenCalledWith({ estado: EstadoProducto.PUBLICADO });
    expect(consultaProductos.sort).toHaveBeenCalledWith({ nombre: 1 });
    expect(existenciaFindMock).toHaveBeenCalledWith({
      sucursalId: ID_CENTRO,
      productoId: { $in: productosPublicados.map((p) => p._id) },
    });
    expect(resultado.sucursal).toEqual({ id: ID_CENTRO, nombre: 'Sucursal Centro' });
  });

  it('responde «Sucursal no encontrada.» (404) si la sucursal no existe o está inactiva', async () => {
    findOneMock.mockReturnValueOnce(consulta(null));

    const error = await listProductsByBranch(ID_CENTRO).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ message: 'Sucursal no encontrada.', statusCode: 404 });
    expect(productoFindMock).not.toHaveBeenCalled();
  });
});

describe('HU-05 · Criterio 2: cada producto muestra su estado en la sucursal', () => {
  it('devuelve disponible y estado «Disponible», «Pocas unidades» o «Agotado»', async () => {
    mockCatalogo();

    const { productos } = await listProductsByBranch(ID_CENTRO);

    expect(productos.map((p) => [p.nombre, p.disponible, p.estadoStock])).toEqual([
      ['Acetaminofén', 45, 'Disponible'],
      ['Ibuprofeno', 8, 'Pocas unidades'],
      ['Jarabe Pediátrico', 0, 'Agotado'],
      ['Vitamina C', 0, 'Agotado'],
    ]);
  });

  it('un producto sin existencia registrada en la sucursal aparece como «Agotado»', async () => {
    mockCatalogo();

    const { productos } = await listProductsByBranch(ID_CENTRO);
    const vitamina = productos.find((p) => p.nombre === 'Vitamina C');

    expect(vitamina).toMatchObject({ disponible: 0, estadoStock: 'Agotado' });
  });

  it('devuelve los datos del producto sin exponer reservada ni umbral mínimo', async () => {
    mockCatalogo();

    const { productos } = await listProductsByBranch(ID_CENTRO);

    expect(productos[0]).toEqual({
      id: '6b0e7441d09e1708b7e8d301',
      nombre: 'Acetaminofén',
      presentacion: 'Caja x 10',
      precio: 2.5,
      precioRegular: 2.5,
      precioPromocional: null,
      porcentajeDescuento: null,
      condicionVenta: CondicionVenta.VENTA_LIBRE,
      categoriaId: ID_CATEGORIA,
      imagen: '/img/6b0e7441d09e1708b7e8d301.png',
      disponible: 45,
      estadoStock: 'Disponible',
    });
  });
});

describe('HU-05 · Criterio 3: el filtro «Solo disponibles» oculta los productos agotados', () => {
  it('con onlyAvailable = true quita los agotados y conserva «Pocas unidades»', async () => {
    mockCatalogo();

    const { productos } = await listProductsByBranch(ID_CENTRO, true);

    expect(productos.map((p) => p.nombre)).toEqual(['Acetaminofén', 'Ibuprofeno']);
  });
});

describe('HU-05 · Criterio 4: la disponibilidad se calcula en cada consulta', () => {
  it('un cambio en reservada o cantidad se refleja en la siguiente consulta', async () => {
    mockCatalogo();
    mockCatalogo([
      { productoId: '6b0e7441d09e1708b7e8d301', cantidad: 45, reservada: 40, umbralMinimo: 10 },
      { productoId: '6b0e7441d09e1708b7e8d302', cantidad: 8, reservada: 8, umbralMinimo: 10 },
      { productoId: '6b0e7441d09e1708b7e8d303', cantidad: 20, reservada: 0, umbralMinimo: 5 },
    ]);

    const antes = await listProductsByBranch(ID_CENTRO);
    const despues = await listProductsByBranch(ID_CENTRO);

    expect(existenciaFindMock).toHaveBeenCalledTimes(2);
    expect(antes.productos.slice(0, 3).map((p) => p.estadoStock)).toEqual([
      'Disponible',
      'Pocas unidades',
      'Agotado',
    ]);
    expect(despues.productos.slice(0, 3).map((p) => p.estadoStock)).toEqual([
      'Pocas unidades',
      'Agotado',
      'Disponible',
    ]);
  });
});

describe('HU-05 · Endpoint GET /api/catalog/products', () => {
  it('responde 200 sin token de sesión con la sucursal y sus productos', async () => {
    mockCatalogo();

    const { status, cuerpo } = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}`);

    expect(status).toBe(200);
    expect(cuerpo.sucursal).toEqual({ id: ID_CENTRO, nombre: 'Sucursal Centro' });
    expect(cuerpo.productos).toHaveLength(4);
  });

  it('aplica onlyAvailable=true desde la URL', async () => {
    mockCatalogo();

    const { status, cuerpo } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&onlyAvailable=true`,
    );

    expect(status).toBe(200);
    expect(cuerpo.productos).toHaveLength(2);
  });

  it.each([
    ['sin branchId', '/api/catalog/products'],
    ['con branchId inválido', '/api/catalog/products?branchId=abc'],
    ['con onlyAvailable inválido', `/api/catalog/products?branchId=${ID_CENTRO}&onlyAvailable=si`],
  ])('responde 400 %s y no consulta la base de datos', async (_caso, ruta) => {
    const { status, cuerpo } = await pedir(ruta);

    expect(status).toBe(400);
    expect(cuerpo.message).toBe('Datos de entrada inválidos.');
    expect(findOneMock).not.toHaveBeenCalled();
  });

  it('responde 404 «Sucursal no encontrada.» si la sucursal no existe', async () => {
    findOneMock.mockReturnValueOnce(consulta(null));

    const { status, cuerpo } = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}`);

    expect(status).toBe(404);
    expect(cuerpo.message).toBe('Sucursal no encontrada.');
  });
});

// ---------------------------------------------------------------------------
// HU-06: Búsqueda de medicamento por nombre o componente activo
// ---------------------------------------------------------------------------

/** Filtro que el servicio envía a Producto.find en la llamada indicada. */
const filtroProductos = (llamada = 0) =>
  productoFindMock.mock.calls[llamada][0] as {
    estado: string;
    $or?: Array<{ nombre?: RegExp; componentesActivos?: RegExp }>;
  };

describe('HU-06 · Criterio 1: búsqueda desde 3 caracteres por nombre comercial o componente activo', () => {
  it('filtra los productos publicados por nombre o componente activo', async () => {
    mockCatalogo();

    await listProductsByBranch(ID_CENTRO, false, 'paracetamol');

    const filtro = filtroProductos();
    expect(filtro.estado).toBe(EstadoProducto.PUBLICADO);
    expect(filtro.$or).toEqual([
      { nombre: expect.any(RegExp) },
      { componentesActivos: expect.any(RegExp) },
    ]);
  });

  it('encuentra un producto por su componente activo («paracetamol» → Acetaminofén)', async () => {
    mockCatalogo();

    await listProductsByBranch(ID_CENTRO, false, 'paracetamol');

    const patron = filtroProductos().$or?.[1].componentesActivos as RegExp;
    expect(patron.test('Paracetamol 500 mg')).toBe(true);
    expect(patron.test('Ibuprofeno 400 mg')).toBe(false);
  });

  it('sin search conserva el catálogo completo de la HU-05', async () => {
    mockCatalogo();

    await listProductsByBranch(ID_CENTRO);

    expect(filtroProductos()).toEqual({ estado: EstadoProducto.PUBLICADO });
  });

  it.each([
    ['con 2 caracteres', 'ib'],
    ['con 3 espacios', '%20%20%20'],
    ['vacía', ''],
  ])(
    'responde 400 si la búsqueda llega %s y no consulta la base de datos',
    async (_caso, texto) => {
      const { status, cuerpo } = await pedir(
        `/api/catalog/products?branchId=${ID_CENTRO}&search=${texto}`,
      );

      expect(status).toBe(400);
      expect(cuerpo.errors).toEqual({ search: ['La búsqueda requiere al menos 3 caracteres.'] });
      expect(findOneMock).not.toHaveBeenCalled();
    },
  );

  it('responde 400 si la búsqueda supera 100 caracteres', async () => {
    const { status } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&search=${'a'.repeat(101)}`,
    );

    expect(status).toBe(400);
  });

  it('GET /api/catalog/products con search responde 200 sin token de sesión', async () => {
    mockCatalogo();

    const { status } = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}&search=ibu`);

    expect(status).toBe(200);
    expect(filtroProductos().$or).toBeDefined();
  });
});

describe('HU-06 · Criterio 2: mientras se escribe se muestran hasta 8 sugerencias', () => {
  it('limita las sugerencias a 8 productos publicados que coinciden, ordenados por nombre', async () => {
    const consultaSugerencias = consulta([]);
    productoFindMock.mockReturnValueOnce(consultaSugerencias);

    await suggestProducts('ibu');

    expect(filtroProductos().estado).toBe(EstadoProducto.PUBLICADO);
    expect(filtroProductos().$or).toBeDefined();
    expect(consultaSugerencias.sort).toHaveBeenCalledWith({ nombre: 1 });
    expect(consultaSugerencias.limit).toHaveBeenCalledWith(8);
  });

  it('cada sugerencia trae id, nombre, presentación y condición de venta', async () => {
    productoFindMock.mockReturnValueOnce(consulta([productosPublicados[1]]));

    const sugerencias = await suggestProducts('ibu');

    expect(sugerencias).toEqual([
      {
        id: '6b0e7441d09e1708b7e8d302',
        nombre: 'Ibuprofeno',
        presentacion: 'Caja x 10',
        condicionVenta: CondicionVenta.VENTA_LIBRE,
      },
    ]);
  });

  it('GET /api/catalog/products/suggestions responde 200 sin token de sesión', async () => {
    productoFindMock.mockReturnValueOnce(consulta([productosPublicados[1]]));

    const { status, cuerpo } = await pedir('/api/catalog/products/suggestions?search=ibu');

    expect(status).toBe(200);
    expect(cuerpo.sugerencias).toHaveLength(1);
  });

  it.each([
    ['sin search', '/api/catalog/products/suggestions'],
    ['con menos de 3 caracteres', '/api/catalog/products/suggestions?search=ib'],
  ])('responde 400 %s y no consulta la base de datos', async (_caso, ruta) => {
    const { status } = await pedir(ruta);

    expect(status).toBe(400);
    expect(productoFindMock).not.toHaveBeenCalled();
  });
});

describe('HU-06 · Criterio 3: cada resultado trae nombre, imagen, precio, disponibilidad y condición de venta', () => {
  it('los resultados de la búsqueda incluyen disponibilidad en la sucursal y condición de venta', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          ...producto('6b0e7441d09e1708b7e8d305', 'Amoxicilina'),
          condicionVenta: CondicionVenta.REQUIERE_RECETA,
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      consulta([
        { productoId: '6b0e7441d09e1708b7e8d305', cantidad: 20, reservada: 0, umbralMinimo: 8 },
      ]),
    );

    const { productos } = await listProductsByBranch(ID_CENTRO, false, 'amoxi');

    expect(productos).toEqual([
      {
        id: '6b0e7441d09e1708b7e8d305',
        nombre: 'Amoxicilina',
        presentacion: 'Caja x 10',
        precio: 2.5,
        precioRegular: 2.5,
        precioPromocional: null,
        porcentajeDescuento: null,
        condicionVenta: CondicionVenta.REQUIERE_RECETA,
        categoriaId: ID_CATEGORIA,
        imagen: '/img/6b0e7441d09e1708b7e8d305.png',
        disponible: 20,
        estadoStock: 'Disponible',
      },
    ]);
  });

  it('la búsqueda se combina con «Solo disponibles»', async () => {
    mockCatalogo();

    const { productos } = await listProductsByBranch(ID_CENTRO, true, 'a');

    expect(productos.every((p) => p.estadoStock !== 'Agotado')).toBe(true);
  });
});

describe('HU-06 · Criterio 4: coincidencias parciales, sin distinguir mayúsculas ni tildes', () => {
  it.each([
    ['parcial al inicio', 'ibu', 'Ibuprofeno', true],
    ['parcial en medio', 'profen', 'Ibuprofeno', true],
    ['sin tilde encuentra con tilde', 'acetaminofen', 'Acetaminofén', true],
    ['mayúsculas encuentra minúsculas', 'ACETAMINOFEN', 'Acetaminofén', true],
    ['tilde en la búsqueda encuentra sin tilde', 'ibuprofén', 'Ibuprofeno', true],
    ['inicial con tilde en mayúscula', 'acido', 'Ácido ascórbico 1000 mg', true],
    ['ñ se trata como n', 'nino', 'Jarabe para niño', true],
    ['texto distinto no coincide', 'amoxi', 'Ibuprofeno', false],
  ])('%s: «%s» en «%s» → %s', (_caso, busqueda, texto, esperado) => {
    expect(construirPatronBusqueda(busqueda).test(texto)).toBe(esperado);
  });

  it('busca los caracteres especiales literalmente', () => {
    const patron = construirPatronBusqueda('70%.*(');

    expect(patron.test('Alcohol etílico 70%.*(')).toBe(true);
    expect(patron.test('Alcohol etílico 70% gel')).toBe(false);
  });
});

describe('HU-06 · Criterio 5: sin coincidencias se devuelve una lista vacía', () => {
  it('GET /api/catalog/products con search sin coincidencias responde 200 y productos = []', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(consulta([]));
    existenciaFindMock.mockReturnValueOnce(consulta([]));

    const { status, cuerpo } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&search=xyzxyz`,
    );

    expect(status).toBe(200);
    expect(cuerpo.productos).toEqual([]);
  });

  it('GET /api/catalog/products/suggestions sin coincidencias responde 200 y sugerencias = []', async () => {
    productoFindMock.mockReturnValueOnce(consulta([]));

    const { status, cuerpo } = await pedir('/api/catalog/products/suggestions?search=xyzxyz');

    expect(status).toBe(200);
    expect(cuerpo.sugerencias).toEqual([]);
  });
});

// ===========================================================================
// HU-07: Categorías y subcategorías
// ===========================================================================

const ID_CAT_ANALGESICOS = '6b0e7441d09e1708b7e8c001';
const ID_SUB_ADULTOS = '6b0e7441d09e1708b7e8c002';
const ID_SUB_INFANTIL = '6b0e7441d09e1708b7e8c003';
const ID_CAT_PERSONAL = '6b0e7441d09e1708b7e8c004';

describe('HU-07 · Árbol de categorías y filtro categoryId', () => {
  it('GET /api/catalog/categories devuelve categorías activas con sus subcategorías anidadas', async () => {
    categoriaFindMock.mockReturnValueOnce(
      consulta([
        { _id: ID_SUB_ADULTOS, nombre: 'Adultos', categoriaPadreId: ID_CAT_ANALGESICOS },
        { _id: ID_CAT_ANALGESICOS, nombre: 'Analgésicos', categoriaPadreId: null },
        { _id: ID_CAT_PERSONAL, nombre: 'Cuidado Personal', categoriaPadreId: null },
        { _id: ID_SUB_INFANTIL, nombre: 'Infantil', categoriaPadreId: ID_CAT_ANALGESICOS },
      ]),
    );

    const { status, cuerpo } = await pedir('/api/catalog/categories');

    expect(status).toBe(200);
    expect(categoriaFindMock).toHaveBeenCalledWith({ activa: true });
    expect(cuerpo.categorias).toEqual([
      {
        id: ID_CAT_ANALGESICOS,
        nombre: 'Analgésicos',
        categoriaPadreId: null,
        subcategorias: [
          { id: ID_SUB_ADULTOS, nombre: 'Adultos', categoriaPadreId: ID_CAT_ANALGESICOS },
          { id: ID_SUB_INFANTIL, nombre: 'Infantil', categoriaPadreId: ID_CAT_ANALGESICOS },
        ],
      },
      {
        id: ID_CAT_PERSONAL,
        nombre: 'Cuidado Personal',
        categoriaPadreId: null,
        subcategorias: [],
      },
    ]);
  });

  it('listCategories omite subcategorías huérfanas cuyo padre esté inactivo', async () => {
    categoriaFindMock.mockReturnValueOnce(
      consulta([
        { _id: ID_SUB_ADULTOS, nombre: 'Adultos', categoriaPadreId: ID_CAT_ANALGESICOS },
        { _id: ID_CAT_PERSONAL, nombre: 'Cuidado Personal', categoriaPadreId: null },
      ]),
    );

    const resultado = await listCategories();

    expect(resultado).toEqual([
      {
        id: ID_CAT_PERSONAL,
        nombre: 'Cuidado Personal',
        categoriaPadreId: null,
        subcategorias: [],
      },
    ]);
  });

  it('GET /api/catalog/products con categoryId padre incluye sus subcategorías activas', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    categoriaFindOneMock.mockReturnValueOnce(consulta({ _id: ID_CAT_ANALGESICOS }));
    categoriaFindMock.mockReturnValueOnce(
      consulta([{ _id: ID_SUB_ADULTOS }, { _id: ID_SUB_INFANTIL }]),
    );
    productoFindMock.mockReturnValueOnce(consulta([]));
    existenciaFindMock.mockReturnValueOnce(consulta([]));

    const { status } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&categoryId=${ID_CAT_ANALGESICOS}`,
    );

    expect(status).toBe(200);
    expect(productoFindMock).toHaveBeenCalledWith({
      estado: EstadoProducto.PUBLICADO,
      categoriaId: { $in: [ID_CAT_ANALGESICOS, ID_SUB_ADULTOS, ID_SUB_INFANTIL] },
    });
  });

  it('GET /api/catalog/products rechaza categoryId con formato inválido (400)', async () => {
    const { status } = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}&categoryId=no-valido`);
    expect(status).toBe(400);
  });

  it('GET /api/catalog/products responde 404 si la categoría no existe o está inactiva', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    categoriaFindOneMock.mockReturnValueOnce(consulta(null));

    const { status, cuerpo } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&categoryId=${ID_CAT_ANALGESICOS}`,
    );

    expect(status).toBe(404);
    expect(cuerpo.message).toBe('Categoría no encontrada.');
  });
});

// ===========================================================================
// HU-10: Filtro por rango de precios y ordenamiento
// ===========================================================================

describe('HU-10 · Rango de precios y ordenamiento en catálogo', () => {
  it('filtra por minPrice y maxPrice y ordena ascendente con sort=price_asc considerando precio promocional vigente', async () => {
    const prodQuery = consulta([
      {
        _id: '6b0e7441d09e1708b7e8d401',
        nombre: 'Producto Caro en Oferta',
        presentacion: 'Caja x 10',
        precio: 12,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CATEGORIA,
        imagenes: [],
      },
      {
        _id: '6b0e7441d09e1708b7e8d402',
        nombre: 'Producto Regular Medio',
        presentacion: 'Caja x 10',
        precio: 6,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CATEGORIA,
        imagenes: [],
      },
      {
        _id: '6b0e7441d09e1708b7e8d403',
        nombre: 'Producto Fuera de Rango',
        presentacion: 'Caja x 10',
        precio: 15,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CATEGORIA,
        imagenes: [],
      },
    ]);
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(prodQuery);
    existenciaFindMock.mockReturnValueOnce(consulta([]));
    promocionFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: '6b0e7449d09e1708b7e8d499',
          productoId: '6b0e7441d09e1708b7e8d401',
          precioPromocional: 5.5,
          fechaInicio: new Date('2026-12-01T00:00:00.000Z'),
          fechaFin: new Date('2026-12-31T23:59:59.000Z'),
        },
      ]),
    );

    const { status, cuerpo } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&minPrice=3&maxPrice=8.5&sort=price_asc`,
    );

    expect(status).toBe(200);
    expect(prodQuery.sort).toHaveBeenCalledWith({ precio: 1, nombre: 1 });
    const productos = cuerpo.productos as Array<{ id: string; precio: number }>;
    // Producto 401 ($12 regular -> $5.50 promo) entra en <= 8.5 y va antes que 402 ($6)
    expect(productos.map((p) => p.id)).toEqual([
      '6b0e7441d09e1708b7e8d401',
      '6b0e7441d09e1708b7e8d402',
    ]);
    expect(productos[0].precio).toBe(5.5);
  });

  it('ordena descendente con sort=price_desc y soporta solo minPrice', async () => {
    const prodQuery = consulta([
      {
        _id: '6b0e7441d09e1708b7e8d411',
        nombre: 'Producto Bajo',
        presentacion: 'Caja x 10',
        precio: 3,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CATEGORIA,
        imagenes: [],
      },
      {
        _id: '6b0e7441d09e1708b7e8d412',
        nombre: 'Producto Medio',
        presentacion: 'Caja x 10',
        precio: 6,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CATEGORIA,
        imagenes: [],
      },
      {
        _id: '6b0e7441d09e1708b7e8d413',
        nombre: 'Producto Alto',
        presentacion: 'Caja x 10',
        precio: 9,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CATEGORIA,
        imagenes: [],
      },
    ]);
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(prodQuery);
    existenciaFindMock.mockReturnValueOnce(consulta([]));

    const { status, cuerpo } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&minPrice=5&sort=price_desc`,
    );

    expect(status).toBe(200);
    expect(prodQuery.sort).toHaveBeenCalledWith({ precio: -1, nombre: 1 });
    const productos = cuerpo.productos as Array<{ id: string; precio: number }>;
    expect(productos.map((p) => p.id)).toEqual([
      '6b0e7441d09e1708b7e8d413',
      '6b0e7441d09e1708b7e8d412',
    ]);
  });

  it('rechaza con 400 cuando minPrice > maxPrice', async () => {
    const { status, cuerpo } = await pedir(
      `/api/catalog/products?branchId=${ID_CENTRO}&minPrice=10&maxPrice=5`,
    );

    expect(status).toBe(400);
    expect(cuerpo.message).toBe('Datos de entrada inválidos.');
    expect(productoFindMock).not.toHaveBeenCalled();
  });

  it('rechaza con 400 precios negativos, texto no numérico o sort inválido', async () => {
    const neg = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}&minPrice=-1`);
    const nan = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}&maxPrice=caro`);
    const badSort = await pedir(`/api/catalog/products?branchId=${ID_CENTRO}&sort=random`);

    expect(neg.status).toBe(400);
    expect(nan.status).toBe(400);
    expect(badSort.status).toBe(400);
  });

  it('listProductsByBranch también rechaza minPrice > maxPrice con AppError(400)', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));

    await expect(
      listProductsByBranch(ID_CENTRO, false, undefined, { minPrice: 20, maxPrice: 10 }),
    ).rejects.toThrow(AppError);
  });
});

// ===========================================================================
// HU-08 y HU-09: Detalle completo de producto + EventoConsulta + condición de receta
// ===========================================================================

const ID_PRODUCTO_DETALLE = '6b0e7441d09e1708b7e8d501';

describe('HU-08 y HU-09 · Detalle de producto y registro de EventoConsulta', () => {
  it('GET /api/catalog/products/:id?branchId= devuelve ficha técnica completa, promoción, stock y guarda EventoConsulta', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_PRODUCTO_DETALLE,
        nombre: 'Amoxicilina',
        descripcion: 'Antibiótico de amplio espectro.',
        presentacion: '500 mg x 21 cápsulas',
        componentesActivos: 'Amoxicilina 500 mg',
        modoUso: 'Tomar según indicación médica cada 8 horas.',
        contraindicaciones: 'Alergia a penicilinas.',
        precio: 10,
        condicionVenta: CondicionVenta.REQUIERE_RECETA,
        estado: EstadoProducto.PUBLICADO,
        categoriaId: ID_CAT_ANALGESICOS,
        imagenes: ['https://img.local/frente.jpg', 'https://img.local/reverso.jpg'],
      }),
    );
    categoriaFindByIdMock.mockReturnValueOnce(consulta({ _id: ID_CAT_ANALGESICOS, nombre: 'Antibióticos' }));
    existenciaFindOneMock.mockReturnValueOnce(
      consulta({ cantidad: 12, reservada: 2, umbralMinimo: 5 }),
    );
    promocionFindMock.mockReturnValueOnce(consulta([{ precioPromocional: 8 }]));
    eventoConsultaCreateMock.mockResolvedValueOnce({ _id: 'evt-1' });

    const { status, cuerpo } = await pedir(
      `/api/catalog/products/${ID_PRODUCTO_DETALLE}?branchId=${ID_CENTRO}`,
    );

    expect(status).toBe(200);
    expect(eventoConsultaCreateMock).toHaveBeenCalledTimes(1);
    expect(eventoConsultaCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        productoId: ID_PRODUCTO_DETALLE,
        sucursalId: ID_CENTRO,
      }),
    );

    const producto = cuerpo.producto as Record<string, unknown>;
    expect(producto).toMatchObject({
      id: ID_PRODUCTO_DETALLE,
      nombre: 'Amoxicilina',
      descripcion: 'Antibiótico de amplio espectro.',
      presentacion: '500 mg x 21 cápsulas',
      componentesActivos: 'Amoxicilina 500 mg',
      modoUso: 'Tomar según indicación médica cada 8 horas.',
      contraindicaciones: 'Alergia a penicilinas.',
      categoriaNombre: 'Antibióticos',
      precioRegular: 10,
      precioPromocional: 8,
      porcentajeDescuento: 20,
      precioVigente: 8,
      condicionVenta: CondicionVenta.REQUIERE_RECETA,
      disponible: 10,
      estadoStock: 'Disponible',
      imagenes: ['https://img.local/frente.jpg', 'https://img.local/reverso.jpg'],
    });
  });

  it('responde 404 si el producto no existe o no está PUBLICADO y no registra EventoConsulta', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_CENTRO, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(consulta(null));

    const { status, cuerpo } = await pedir(
      `/api/catalog/products/${ID_PRODUCTO_DETALLE}?branchId=${ID_CENTRO}`,
    );

    expect(status).toBe(404);
    expect(cuerpo.message).toBe('Producto no encontrado.');
    expect(eventoConsultaCreateMock).not.toHaveBeenCalled();
  });

  it('responde 400 si falta branchId o si :id tiene formato inválido', async () => {
    const sinBranch = await pedir(`/api/catalog/products/${ID_PRODUCTO_DETALLE}`);
    const badId = await pedir(`/api/catalog/products/id-invalido?branchId=${ID_CENTRO}`);

    expect(sinBranch.status).toBe(400);
    expect(badId.status).toBe(400);
    expect(eventoConsultaCreateMock).not.toHaveBeenCalled();
  });
});

describe('HU-15 · GET /api/catalog/branches/nearest (sucursal más cercana con existencias)', () => {
  const ID_NORTE = '507f1f77bcf86cd799439012';
  const ID_PROD = '507f1f77bcf86cd799439099';

  const sucursalesMock = [
    {
      _id: ID_CENTRO,
      nombre: 'Sucursal Centro',
      direccion: '4ta Calle Poniente #120, Centro Histórico',
      municipio: 'San Miguel',
      telefono: '2661-1010',
      horario: 'Lunes a Sábado 7:00 a. m. - 9:00 p. m.',
      latitud: 13.4834,
      longitud: -88.1833,
    },
    {
      _id: ID_NORTE,
      nombre: 'Sucursal Norte',
      direccion: 'Avenida Roosevelt Norte #45, Plaza La Bendición',
      municipio: 'San Miguel',
      telefono: '2661-2020',
      horario: 'Lunes a Sábado 7:30 a. m. - 8:30 p. m.',
      latitud: 13.4972,
      longitud: -88.1761,
    },
  ];

  it('ordena sucursales por distancia real (Haversine) cuando llegan lat y lng', async () => {
    findMock.mockReturnValueOnce(consulta(sucursalesMock));

    // Coordenada muy cercana a Sucursal Norte (13.4972, -88.1761)
    const { status, cuerpo } = await pedir(
      '/api/catalog/branches/nearest?lat=13.4980&lng=-88.1760',
    );

    expect(status).toBe(200);
    expect(cuerpo.criterio).toBe('ubicacion');
    const lista = cuerpo.sucursales as Array<{ id: string; distanciaKm: number }>;
    expect(lista).toHaveLength(2);
    expect(lista[0].id).toBe(ID_NORTE);
    expect(lista[1].id).toBe(ID_CENTRO);
    expect(lista[0].distanciaKm).toBeLessThan(lista[1].distanciaKm);
  });

  it('prioriza coincidencias por zona o municipio ignorando tildes y mayúsculas', async () => {
    findMock.mockReturnValueOnce(consulta(sucursalesMock));

    const { status, cuerpo } = await pedir('/api/catalog/branches/nearest?zone=roosevelt');

    expect(status).toBe(200);
    expect(cuerpo.criterio).toBe('zona');
    const lista = cuerpo.sucursales as Array<{ id: string; coincideZona: boolean }>;
    expect(lista[0].id).toBe(ID_NORTE);
    expect(lista[0].coincideZona).toBe(true);
    expect(lista[1].coincideZona).toBe(false);
  });

  it('prioriza sucursales con existencias disponibles cuando se envía productId', async () => {
    productoFindOneMock.mockReturnValueOnce(consulta({ _id: ID_PROD }));
    findMock.mockReturnValueOnce(consulta(sucursalesMock));
    existenciaFindMock.mockReturnValueOnce(
      consulta([
        { sucursalId: ID_CENTRO, cantidad: 2, reservada: 2, umbralMinimo: 5 }, // Agotado (0)
        { sucursalId: ID_NORTE, cantidad: 15, reservada: 3, umbralMinimo: 5 }, // Disponible (12)
      ]),
    );

    // Aunque el usuario esté parado justo en Sucursal Centro, Sucursal Norte va primero porque sí tiene stock
    const { status, cuerpo } = await pedir(
      `/api/catalog/branches/nearest?lat=13.4834&lng=-88.1833&productId=${ID_PROD}`,
    );

    expect(status).toBe(200);
    const lista = cuerpo.sucursales as Array<{
      id: string;
      disponible: number;
      estadoStock: string;
    }>;
    expect(lista[0].id).toBe(ID_NORTE);
    expect(lista[0].disponible).toBe(12);
    expect(lista[0].estadoStock).toBe('Disponible');
    expect(lista[1].id).toBe(ID_CENTRO);
    expect(lista[1].disponible).toBe(0);
    expect(lista[1].estadoStock).toBe('Agotado');
  });

  it('responde 400 si lat/lng vienen incompletos o fuera de rango, o productId inválido', async () => {
    const soloLat = await pedir('/api/catalog/branches/nearest?lat=13.48');
    const latFuera = await pedir('/api/catalog/branches/nearest?lat=120&lng=-88');
    const badProd = await pedir('/api/catalog/branches/nearest?productId=no-valido');

    expect(soloLat.status).toBe(400);
    expect(latFuera.status).toBe(400);
    expect(badProd.status).toBe(400);
  });

  it('responde 404 cuando el productId solicitado no existe o no está publicado', async () => {
    productoFindOneMock.mockReturnValueOnce(consulta(null));

    const { status } = await pedir(`/api/catalog/branches/nearest?productId=${ID_PROD}`);

    expect(status).toBe(404);
  });
});

describe('HU-11 · GET /api/catalog/offers y precios promocionales en catálogo', () => {
  const ID_BRANCH = '6b0e7441d09e1708b7e8d151';
  const ID_CAT = '6b0e7442d09e1708b7e8d157';
  const ID_PROD_A = '6b0e7445d09e1708b7e8d170';
  const ID_PROD_B = '6b0e7445d09e1708b7e8d171';

  it('devuelve únicamente ofertas vigentes ordenadas por mayor ahorro con precio regular, promocional, % y stock', async () => {
    const inicio = new Date('2026-12-01T00:00:00.000Z');
    const fin = new Date('2026-12-31T23:59:59.000Z');

    findOneMock.mockReturnValueOnce(consulta({ _id: ID_BRANCH, nombre: 'Sucursal Centro' }));
    promocionFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: '6b0e7449d09e1708b7e8d190',
          productoId: ID_PROD_A,
          precioPromocional: 8.0,
          fechaInicio: inicio,
          fechaFin: fin,
        },
        {
          _id: '6b0e7449d09e1708b7e8d191',
          productoId: ID_PROD_B,
          precioPromocional: 3.0,
          fechaInicio: inicio,
          fechaFin: fin,
        },
      ]),
    );
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: ID_PROD_A,
          nombre: 'Ibuprofeno 400 mg',
          presentacion: 'Caja x 20 tabletas',
          precio: 10.0,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          categoriaId: ID_CAT,
          imagenes: ['https://res.cloudinary.com/demo/ibu.png'],
        },
        {
          _id: ID_PROD_B,
          nombre: 'Acetaminofén 500 mg',
          presentacion: 'Caja x 10 tabletas',
          precio: 5.0,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          categoriaId: ID_CAT,
          imagenes: [],
        },
      ]),
    );
    categoriaFindMock.mockReturnValueOnce(consulta([{ _id: ID_CAT, nombre: 'Analgésicos' }]));
    existenciaFindMock.mockReturnValueOnce(
      consulta([
        { productoId: ID_PROD_A, cantidad: 12, reservada: 2, umbralMinimo: 5 },
        { productoId: ID_PROD_B, cantidad: 4, reservada: 4, umbralMinimo: 5 },
      ]),
    );

    const { status, cuerpo } = await pedir(`/api/catalog/offers?branchId=${ID_BRANCH}`);

    expect(status).toBe(200);
    expect(cuerpo.sucursal).toEqual({ id: ID_BRANCH, nombre: 'Sucursal Centro' });
    const ofertas = cuerpo.ofertas as Array<{
      id: string;
      precioRegular: number;
      precioPromocional: number;
      porcentajeDescuento: number;
      disponible: number;
      estadoStock: string;
      categoriaNombre: string;
    }>;
    expect(ofertas).toHaveLength(2);
    // Primero -40% ($5 -> $3), luego -20% ($10 -> $8)
    expect(ofertas[0]).toMatchObject({
      id: ID_PROD_B,
      precioRegular: 5,
      precioPromocional: 3,
      porcentajeDescuento: 40,
      disponible: 0,
      estadoStock: 'Agotado',
      categoriaNombre: 'Analgésicos',
    });
    expect(ofertas[1]).toMatchObject({
      id: ID_PROD_A,
      precioRegular: 10,
      precioPromocional: 8,
      porcentajeDescuento: 20,
      disponible: 10,
      estadoStock: 'Disponible',
    });
    expect(promocionFindMock).toHaveBeenCalledWith(
      expect.objectContaining({
        activa: true,
        fechaInicio: { $lte: expect.any(Date) },
        fechaFin: { $gte: expect.any(Date) },
      }),
    );
  });

  it('devuelve lista vacía si no hay promociones vigentes', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_BRANCH, nombre: 'Sucursal Centro' }));
    promocionFindMock.mockReturnValueOnce(consulta([]));

    const { status, cuerpo } = await pedir('/api/catalog/offers');

    expect(status).toBe(200);
    expect(cuerpo.ofertas).toEqual([]);
  });

  it('responde 400 si branchId tiene formato inválido y 404 si la sucursal no existe', async () => {
    const invalido = await pedir('/api/catalog/offers?branchId=invalido');
    expect(invalido.status).toBe(400);

    findOneMock.mockReturnValueOnce(consulta(null));
    const noExiste = await pedir(`/api/catalog/offers?branchId=${ID_BRANCH}`);
    expect(noExiste.status).toBe(404);
  });

  it('enriquece GET /api/catalog/products con precioPromocional y porcentajeDescuento cuando hay oferta vigente', async () => {
    const inicio = new Date('2026-12-01T00:00:00.000Z');
    const fin = new Date('2026-12-31T23:59:59.000Z');

    findOneMock.mockReturnValueOnce(consulta({ _id: ID_BRANCH, nombre: 'Sucursal Centro' }));
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: ID_PROD_A,
          nombre: 'Ibuprofeno 400 mg',
          presentacion: 'Caja x 20',
          precio: 10,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          categoriaId: ID_CAT,
          imagenes: [],
        },
        {
          _id: ID_PROD_B,
          nombre: 'Loratadina 10 mg',
          presentacion: 'Caja x 10',
          precio: 6,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          categoriaId: ID_CAT,
          imagenes: [],
        },
      ]),
    );
    existenciaFindMock.mockReturnValueOnce(
      consulta([
        { productoId: ID_PROD_A, cantidad: 10, reservada: 0, umbralMinimo: 5 },
        { productoId: ID_PROD_B, cantidad: 8, reservada: 0, umbralMinimo: 5 },
      ]),
    );
    promocionFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: '6b0e7449d09e1708b7e8d199',
          productoId: ID_PROD_A,
          precioPromocional: 7.5,
          fechaInicio: inicio,
          fechaFin: fin,
        },
      ]),
    );

    const { status, cuerpo } = await pedir(`/api/catalog/products?branchId=${ID_BRANCH}`);

    expect(status).toBe(200);
    const productos = cuerpo.productos as Array<{
      id: string;
      precioRegular: number;
      precioPromocional: number | null;
      porcentajeDescuento: number | null;
    }>;
    expect(productos[0]).toMatchObject({
      id: ID_PROD_A,
      precioRegular: 10,
      precioPromocional: 7.5,
      porcentajeDescuento: 25,
    });
    expect(productos[1]).toMatchObject({
      id: ID_PROD_B,
      precioRegular: 6,
      precioPromocional: null,
      porcentajeDescuento: null,
    });
  });
});

describe('HU-12 · GET /api/catalog/products/:id/related (productos relacionados)', () => {
  const ID_BRANCH = '6b0e7441d09e1708b7e8d151';
  const ID_CAT_PADRE = '6b0e7442d09e1708b7e8d157';
  const ID_CAT_ADULTOS = '6b0e7442d09e1708b7e8d158';
  const ID_CAT_INFANTIL = '6b0e7442d09e1708b7e8d159';
  const ID_MAIN = '6b0e7445d09e1708b7e8d180';

  it('devuelve hasta 5 relacionados excluyendo el actual, priorizando stock disponible y mismo componente activo', async () => {
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_BRANCH, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(
      consulta({
        _id: ID_MAIN,
        nombre: 'Acetaminofén',
        componentesActivos: 'Paracetamol 500 mg',
        categoriaId: ID_CAT_ADULTOS,
      }),
    );
    existenciaFindOneMock.mockReturnValueOnce(
      consulta({ cantidad: 0, reservada: 0, umbralMinimo: 5 }), // Principal agotado
    );
    categoriaFindByIdMock.mockReturnValueOnce(
      consulta({ _id: ID_CAT_ADULTOS, nombre: 'Adultos', categoriaPadreId: ID_CAT_PADRE }),
    );
    // Subcategorías de la categoría padre
    categoriaFindMock.mockReturnValueOnce(
      consulta([{ _id: ID_CAT_ADULTOS }, { _id: ID_CAT_INFANTIL }]),
    );

    const candidatos = [
      {
        _id: '6b0e7445d09e1708b7e8d181',
        nombre: 'Ibuprofeno Agotado',
        presentacion: '400 mg',
        componentesActivos: 'Ibuprofeno 400 mg',
        precio: 4.5,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CAT_ADULTOS,
        imagenes: [],
      },
      {
        _id: '6b0e7445d09e1708b7e8d182',
        nombre: 'Acetaminofén Jarabe',
        presentacion: '120 mg/5 ml',
        componentesActivos: 'Paracetamol 120 mg / 5 ml',
        precio: 5.75,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CAT_INFANTIL,
        imagenes: ['https://res.cloudinary.com/demo/jarabe.png'],
      },
      {
        _id: '6b0e7445d09e1708b7e8d183',
        nombre: 'Ibuprofeno 400 mg',
        presentacion: 'Caja x 10',
        componentesActivos: 'Ibuprofeno 400 mg',
        precio: 4.0,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CAT_ADULTOS,
        imagenes: [],
      },
      {
        _id: '6b0e7445d09e1708b7e8d184',
        nombre: 'Naproxeno 500 mg',
        presentacion: 'Caja x 10',
        componentesActivos: 'Naproxeno sódico 500 mg',
        precio: 6.0,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CAT_ADULTOS,
        imagenes: [],
      },
      {
        _id: '6b0e7445d09e1708b7e8d185',
        nombre: 'Diclofenaco 50 mg',
        presentacion: 'Caja x 10',
        componentesActivos: 'Diclofenaco potásico 50 mg',
        precio: 5.0,
        condicionVenta: CondicionVenta.VENTA_LIBRE,
        categoriaId: ID_CAT_ADULTOS,
        imagenes: [],
      },
      {
        _id: '6b0e7445d09e1708b7e8d186',
        nombre: 'Ketorolaco 10 mg',
        presentacion: 'Caja x 10',
        componentesActivos: 'Ketorolaco trometamina 10 mg',
        precio: 7.0,
        condicionVenta: CondicionVenta.REQUIERE_RECETA,
        categoriaId: ID_CAT_ADULTOS,
        imagenes: [],
      },
    ];
    productoFindMock.mockReturnValueOnce(consulta(candidatos));
    existenciaFindMock.mockReturnValueOnce(
      consulta([
        { productoId: '6b0e7445d09e1708b7e8d181', cantidad: 0, reservada: 0, umbralMinimo: 5 },
        { productoId: '6b0e7445d09e1708b7e8d182', cantidad: 14, reservada: 0, umbralMinimo: 5 },
        { productoId: '6b0e7445d09e1708b7e8d183', cantidad: 25, reservada: 0, umbralMinimo: 5 },
        { productoId: '6b0e7445d09e1708b7e8d184', cantidad: 10, reservada: 0, umbralMinimo: 5 },
        { productoId: '6b0e7445d09e1708b7e8d185', cantidad: 8, reservada: 0, umbralMinimo: 5 },
        { productoId: '6b0e7445d09e1708b7e8d186', cantidad: 5, reservada: 0, umbralMinimo: 5 },
      ]),
    );
    categoriaFindMock.mockReturnValueOnce(
      consulta([
        { _id: ID_CAT_ADULTOS, nombre: 'Adultos' },
        { _id: ID_CAT_INFANTIL, nombre: 'Infantil' },
      ]),
    );
    promocionFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: '6b0e7449d09e1708b7e8d199',
          productoId: '6b0e7445d09e1708b7e8d183',
          precioPromocional: 3.2,
          fechaInicio: new Date('2026-12-01T00:00:00.000Z'),
          fechaFin: new Date('2026-12-31T23:59:59.000Z'),
        },
      ]),
    );

    const { status, cuerpo } = await pedir(
      `/api/catalog/products/${ID_MAIN}/related?branchId=${ID_BRANCH}`,
    );

    expect(status).toBe(200);
    expect(cuerpo.productoPrincipalAgotado).toBe(true);
    const relacionados = cuerpo.relacionados as Array<{
      id: string;
      criterioRelacion: string;
      disponible: number;
      precioPromocional: number | null;
      porcentajeDescuento: number | null;
    }>;
    // Máximo 5 (el 6to candidato, que además estaba agotado, queda fuera)
    expect(relacionados).toHaveLength(5);
    expect(relacionados.every((r) => r.id !== ID_MAIN)).toBe(true);
    // Primero: Acetaminofén Jarabe (tiene stock + mismo componente activo "Paracetamol")
    expect(relacionados[0]).toMatchObject({
      id: '6b0e7445d09e1708b7e8d182',
      criterioRelacion: 'COMPONENTE_ACTIVO',
      disponible: 14,
    });
    // Segundo: Ibuprofeno 400 mg (tiene mayor stock en misma categoría + incluye promo -20%)
    expect(relacionados[1]).toMatchObject({
      id: '6b0e7445d09e1708b7e8d183',
      criterioRelacion: 'CATEGORIA',
      precioPromocional: 3.2,
      porcentajeDescuento: 20,
    });
    // El producto agotado (d181) no debe colarse antes que los 5 disponibles
    expect(relacionados.some((r) => r.id === '6b0e7445d09e1708b7e8d181')).toBe(false);
  });

  it('responde 400 con id o branchId inválidos y 404 si no existe producto o sucursal', async () => {
    const badId = await pedir(`/api/catalog/products/invalido/related?branchId=${ID_BRANCH}`);
    const badBranch = await pedir(`/api/catalog/products/${ID_MAIN}/related?branchId=invalido`);
    expect(badId.status).toBe(400);
    expect(badBranch.status).toBe(400);

    findOneMock.mockReturnValueOnce(consulta(null));
    const noBranch = await pedir(`/api/catalog/products/${ID_MAIN}/related?branchId=${ID_BRANCH}`);
    expect(noBranch.status).toBe(404);

    findOneMock.mockReturnValueOnce(consulta({ _id: ID_BRANCH, nombre: 'Sucursal Centro' }));
    productoFindOneMock.mockReturnValueOnce(consulta(null));
    const noProd = await pedir(`/api/catalog/products/${ID_MAIN}/related?branchId=${ID_BRANCH}`);
    expect(noProd.status).toBe(404);
  });
});

describe('HU-13 · Favoritos del cliente autenticado (/api/catalog/favorites)', () => {
  const ID_CLIENT = '6b0e7441d09e1708b7e8d901';
  const ID_OWNER = '6b0e7441d09e1708b7e8d902';
  const ID_BRANCH = '6b0e7441d09e1708b7e8d151';
  const ID_CAT = '6b0e7442d09e1708b7e8d157';
  const ID_PROD = '6b0e7445d09e1708b7e8d180';

  const pedirAuth = async (
    ruta: string,
    method: 'GET' | 'POST' | 'DELETE' = 'GET',
    token?: string,
  ) => {
    const servidor = app.listen(0);
    try {
      const { port } = servidor.address() as AddressInfo;
      const respuesta = await fetch(`http://127.0.0.1:${port}${ruta}`, {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const cuerpo = (await respuesta.json()) as Record<string, unknown>;
      return { status: respuesta.status, cuerpo };
    } finally {
      await new Promise<void>((resolve) => servidor.close(() => resolve()));
    }
  };

  const mockUserToken = (userId: string, rol: Rol) => {
    const token = signAuthToken({ sub: userId, rol, tokenVersion: 0 }, false);
    usuarioFindByIdMock.mockResolvedValueOnce({
      _id: userId,
      nombre: 'Usuario Prueba',
      correo: 'cliente@farmacia.local',
      rol,
      estado: EstadoCuenta.ACTIVA,
      tokenVersion: 0,
      sucursalId: null,
    });
    return token;
  };

  it('rechaza peticiones sin token (401) y a roles distintos de CLIENTE (403)', async () => {
    const sinToken = await pedirAuth('/api/catalog/favorites', 'GET');
    expect(sinToken.status).toBe(401);

    const ownerToken = mockUserToken(ID_OWNER, Rol.PROPIETARIO);
    const conOtroRol = await pedirAuth('/api/catalog/favorites', 'GET', ownerToken);
    expect(conOtroRol.status).toBe(403);
  });

  it('agrega un producto publicado a favoritos (201) y rechaza ID inválido (400) o inexistente (404)', async () => {
    const tokenBad = mockUserToken(ID_CLIENT, Rol.CLIENTE);
    const invalido = await pedirAuth('/api/catalog/favorites/no-valido', 'POST', tokenBad);
    expect(invalido.status).toBe(400);

    const token404 = mockUserToken(ID_CLIENT, Rol.CLIENTE);
    productoFindOneMock.mockReturnValueOnce(consulta(null));
    const noExiste = await pedirAuth(`/api/catalog/favorites/${ID_PROD}`, 'POST', token404);
    expect(noExiste.status).toBe(404);

    const tokenOk = mockUserToken(ID_CLIENT, Rol.CLIENTE);
    productoFindOneMock.mockReturnValueOnce(consulta({ _id: ID_PROD }));
    favoritoFindOneAndUpdateMock.mockResolvedValueOnce({
      clienteId: ID_CLIENT,
      productoId: ID_PROD,
      fechaAgregado: new Date(),
    });
    const creado = await pedirAuth(`/api/catalog/favorites/${ID_PROD}`, 'POST', tokenOk);
    expect(creado.status).toBe(201);
    expect(creado.cuerpo).toMatchObject({ productoId: ID_PROD, esFavorito: true });
    expect(favoritoFindOneAndUpdateMock).toHaveBeenCalledTimes(1);
  });

  it('lista los favoritos del cliente con stock en la sucursal y promoción vigente', async () => {
    const token = mockUserToken(ID_CLIENT, Rol.CLIENTE);
    findOneMock.mockReturnValueOnce(consulta({ _id: ID_BRANCH, nombre: 'Sucursal Centro' }));
    favoritoFindMock.mockReturnValueOnce(
      consulta([
        {
          productoId: ID_PROD,
          fechaAgregado: new Date('2026-12-03T12:00:00.000Z'),
        },
      ]),
    );
    productoFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: ID_PROD,
          nombre: 'Acetaminofén',
          presentacion: '500 mg x 20 tabletas',
          precio: 5.0,
          condicionVenta: CondicionVenta.VENTA_LIBRE,
          categoriaId: ID_CAT,
          imagenes: ['https://res.cloudinary.com/demo/aceta.png'],
        },
      ]),
    );
    categoriaFindMock.mockReturnValueOnce(consulta([{ _id: ID_CAT, nombre: 'Analgésicos' }]));
    existenciaFindMock.mockReturnValueOnce(
      consulta([{ productoId: ID_PROD, cantidad: 15, reservada: 2, umbralMinimo: 5 }]),
    );
    promocionFindMock.mockReturnValueOnce(
      consulta([
        {
          _id: '6b0e7449d09e1708b7e8d199',
          productoId: ID_PROD,
          precioPromocional: 4.0,
          fechaInicio: new Date('2026-12-01T00:00:00.000Z'),
          fechaFin: new Date('2026-12-31T23:59:59.000Z'),
        },
      ]),
    );

    const { status, cuerpo } = await pedirAuth(
      `/api/catalog/favorites?branchId=${ID_BRANCH}`,
      'GET',
      token,
    );

    expect(status).toBe(200);
    expect(cuerpo.sucursal).toEqual({ id: ID_BRANCH, nombre: 'Sucursal Centro' });
    const favoritos = cuerpo.favoritos as Array<{
      id: string;
      precioRegular: number;
      precioPromocional: number | null;
      porcentajeDescuento: number | null;
      disponible: number;
      estadoStock: string;
    }>;
    expect(favoritos).toHaveLength(1);
    expect(favoritos[0]).toMatchObject({
      id: ID_PROD,
      precioRegular: 5,
      precioPromocional: 4,
      porcentajeDescuento: 20,
      disponible: 13,
      estadoStock: 'Disponible',
    });
  });

  it('elimina un producto de los favoritos del cliente (DELETE 200)', async () => {
    const token = mockUserToken(ID_CLIENT, Rol.CLIENTE);
    favoritoDeleteOneMock.mockResolvedValueOnce({ deletedCount: 1 });

    const { status, cuerpo } = await pedirAuth(
      `/api/catalog/favorites/${ID_PROD}`,
      'DELETE',
      token,
    );

    expect(status).toBe(200);
    expect(cuerpo).toMatchObject({ productoId: ID_PROD, esFavorito: false });
    expect(favoritoDeleteOneMock).toHaveBeenCalledWith({
      clienteId: ID_CLIENT,
      productoId: ID_PROD,
    });
  });
});
