// Pruebas funcionales de HU-04: Ubicación y horarios de sucursales (Vitest)
// npx vitest run tests/catalog.test.ts
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findMock } = vi.hoisted(() => ({ findMock: vi.fn() }));

vi.mock('../src/models/Sucursal.model.js', () => ({
  Sucursal: { find: findMock },
}));

import app from '../src/app.js';
import { isBranchOpen, listBranches, parseHorario } from '../src/services/catalog.service.js';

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
});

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
