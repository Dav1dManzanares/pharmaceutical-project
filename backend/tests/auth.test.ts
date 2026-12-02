// Pruebas funcionales de recuperación de contraseña: HU-03 (Vitest)
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  usuarioFindOneMock,
  tokenUpdateManyMock,
  tokenCreateMock,
  tokenFindOneMock,
  sendEmailMock,
} = vi.hoisted(() => ({
  usuarioFindOneMock: vi.fn(),
  tokenUpdateManyMock: vi.fn(),
  tokenCreateMock: vi.fn(),
  tokenFindOneMock: vi.fn(),
  sendEmailMock: vi.fn(),
}));

vi.mock('../src/models/Usuario.model.js', () => ({
  Usuario: { findOne: usuarioFindOneMock },
}));

vi.mock('../src/models/TokenVerificacion.model.js', () => ({
  TokenVerificacion: {
    updateMany: tokenUpdateManyMock,
    create: tokenCreateMock,
    findOne: tokenFindOneMock,
  },
}));

vi.mock('../src/utils/mailer.js', () => ({
  sendEmail: sendEmailMock,
}));

import app from '../src/app.js';
import { NEUTRAL_RECOVERY_MESSAGE } from '../src/services/auth.service.js';
import { EstadoCuenta, Rol, TipoToken } from '../src/types/enums.js';

const ID_USUARIO = '6b0e7441d09e1708b7e8a101';

const postJson = async (path: string, body: unknown) => {
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      body: (await res.json()) as Record<string, unknown>,
    };
  } finally {
    server.close();
  }
};

beforeEach(() => {
  usuarioFindOneMock.mockReset();
  tokenUpdateManyMock.mockReset();
  tokenCreateMock.mockReset();
  tokenFindOneMock.mockReset();
  sendEmailMock.mockReset();
});

describe('HU-03 · POST /api/auth/forgot-password', () => {
  it('devuelve respuesta neutra (200) sin crear token ni enviar correo cuando el correo no existe', async () => {
    usuarioFindOneMock.mockResolvedValueOnce(null);

    const { status, body } = await postJson('/api/auth/forgot-password', {
      correo: 'noexiste@farmacia.local',
    });

    expect(status).toBe(200);
    expect(body.message).toBe(NEUTRAL_RECOVERY_MESSAGE);
    expect(tokenCreateMock).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('devuelve respuesta neutra sin enviar código para cuentas DESACTIVADA o PENDIENTE_CONFIRMACION', async () => {
    usuarioFindOneMock.mockResolvedValueOnce({
      _id: ID_USUARIO,
      correo: 'desactivada@farmacia.local',
      estado: EstadoCuenta.DESACTIVADA,
    });

    const { status, body } = await postJson('/api/auth/forgot-password', {
      correo: 'desactivada@farmacia.local',
    });

    expect(status).toBe(200);
    expect(body.message).toBe(NEUTRAL_RECOVERY_MESSAGE);
    expect(tokenCreateMock).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('genera código de 6 dígitos válido por 30 minutos, invalida códigos previos y envía correo para cuenta BLOQUEADA', async () => {
    usuarioFindOneMock.mockResolvedValueOnce({
      _id: ID_USUARIO,
      nombre: 'Cliente Bloqueado',
      correo: 'cliente@farmacia.local',
      estado: EstadoCuenta.BLOQUEADA,
    });
    tokenUpdateManyMock.mockResolvedValueOnce({ modifiedCount: 1 });
    tokenCreateMock.mockResolvedValueOnce({});
    sendEmailMock.mockResolvedValueOnce(undefined);

    const antes = Date.now();
    const { status, body } = await postJson('/api/auth/forgot-password', {
      correo: 'CLIENTE@farmacia.local',
    });

    expect(status).toBe(200);
    expect(body).toEqual({ message: NEUTRAL_RECOVERY_MESSAGE });
    expect(tokenUpdateManyMock).toHaveBeenCalledWith(
      { usuarioId: ID_USUARIO, tipo: TipoToken.RECUPERACION, usado: false },
      { $set: { usado: true } },
    );
    expect(tokenCreateMock).toHaveBeenCalledTimes(1);

    const createdArg = tokenCreateMock.mock.calls[0][0] as {
      codigo: string;
      tipo: TipoToken;
      expiraEn: Date;
      usado: boolean;
    };
    expect(createdArg.codigo).toMatch(/^\d{6}$/);
    expect(createdArg.tipo).toBe(TipoToken.RECUPERACION);
    expect(createdArg.usado).toBe(false);
    const diffMin = (createdArg.expiraEn.getTime() - antes) / 60000;
    expect(diffMin).toBeGreaterThanOrEqual(29.9);
    expect(diffMin).toBeLessThanOrEqual(30.5);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const mailArg = sendEmailMock.mock.calls[0][0] as { to: string; text: string };
    expect(mailArg.to).toBe('cliente@farmacia.local');
    expect(mailArg.text).toContain(createdArg.codigo);
  });
});

describe('HU-03 · POST /api/auth/reset-password', () => {
  it('rechaza contraseña que no cumple política (mín. 8 caracteres, letra y número) con 400', async () => {
    const { status } = await postJson('/api/auth/reset-password', {
      correo: 'cliente@farmacia.local',
      codigo: '123456',
      nuevaContrasena: 'sololetters',
    });

    expect(status).toBe(400);
    expect(usuarioFindOneMock).not.toHaveBeenCalled();
  });

  it('rechaza código expirado con 400 sin actualizar contraseña', async () => {
    const userSaveMock = vi.fn();
    usuarioFindOneMock.mockResolvedValueOnce({
      _id: ID_USUARIO,
      correo: 'cliente@farmacia.local',
      estado: EstadoCuenta.ACTIVA,
      save: userSaveMock,
    });
    tokenFindOneMock.mockResolvedValueOnce({
      codigo: '654321',
      expiraEn: new Date(Date.now() - 60_000),
      usado: false,
      save: vi.fn(),
    });

    const { status, body } = await postJson('/api/auth/reset-password', {
      correo: 'cliente@farmacia.local',
      codigo: '654321',
      nuevaContrasena: 'NuevaClave1',
    });

    expect(status).toBe(400);
    expect(String(body.message)).toContain('inválido');
    expect(userSaveMock).not.toHaveBeenCalled();
  });

  it('restablece contraseña cifrada, marca código usado, desbloquea cuenta BLOQUEADA e incrementa tokenVersion', async () => {
    const userSaveMock = vi.fn().mockResolvedValue(undefined);
    const tokenSaveMock = vi.fn().mockResolvedValue(undefined);

    const usuarioDoc = {
      _id: ID_USUARIO,
      correo: 'cliente@farmacia.local',
      rol: Rol.CLIENTE,
      estado: EstadoCuenta.BLOQUEADA,
      intentosFallidos: 5,
      bloqueadoHasta: new Date(Date.now() + 20 * 60_000),
      tokenVersion: 2,
      contrasenaHash: 'hash_anterior',
      save: userSaveMock,
    };

    const tokenDoc = {
      codigo: '482910',
      expiraEn: new Date(Date.now() + 25 * 60_000),
      usado: false,
      save: tokenSaveMock,
    };

    usuarioFindOneMock.mockResolvedValueOnce(usuarioDoc);
    tokenFindOneMock.mockResolvedValueOnce(tokenDoc);

    const { status } = await postJson('/api/auth/reset-password', {
      correo: 'cliente@farmacia.local',
      codigo: '482910',
      nuevaContrasena: 'NuevaPassword9',
    });

    expect(status).toBe(200);
    expect(tokenDoc.usado).toBe(true);
    expect(tokenSaveMock).toHaveBeenCalledTimes(1);
    expect(usuarioDoc.estado).toBe(EstadoCuenta.ACTIVA);
    expect(usuarioDoc.intentosFallidos).toBe(0);
    expect(usuarioDoc.bloqueadoHasta).toBeNull();
    expect(usuarioDoc.tokenVersion).toBe(3);
    expect(await bcrypt.compare('NuevaPassword9', usuarioDoc.contrasenaHash)).toBe(true);
    expect(userSaveMock).toHaveBeenCalledTimes(1);
  });
});
