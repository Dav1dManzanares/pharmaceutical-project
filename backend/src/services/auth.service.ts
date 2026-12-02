import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { BUSINESS_CONSTANTS, env } from '../config/env.js';
import { AppError } from '../middlewares/error.middleware.js';
import { TokenVerificacion } from '../models/TokenVerificacion.model.js';
import { Usuario, type IUsuario } from '../models/Usuario.model.js';
import { EstadoCuenta, Rol, TipoToken } from '../types/enums.js';
import { signAuthToken } from '../utils/jwt.js';
import { sendEmail } from '../utils/mailer.js';

export interface UserResponseDTO {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: Rol;
  estado: EstadoCuenta;
  sucursalId: string | null;
  codigoEmpleado: string | null;
}

export const toUserDTO = (usuario: IUsuario): UserResponseDTO => ({
  id: usuario._id.toString(),
  nombre: usuario.nombre,
  correo: usuario.correo,
  telefono: usuario.telefono,
  rol: usuario.rol,
  estado: usuario.estado,
  sucursalId: usuario.sucursalId ? usuario.sucursalId.toString() : null,
  codigoEmpleado: usuario.codigoEmpleado,
});

const createAndSendConfirmationToken = async (usuario: IUsuario): Promise<string> => {
  await TokenVerificacion.updateMany(
    { usuarioId: usuario._id, tipo: TipoToken.CONFIRMACION, usado: false },
    { $set: { usado: true } },
  );

  const codigo = crypto.randomBytes(32).toString('hex');
  const expiraEn = new Date(
    Date.now() + BUSINESS_CONSTANTS.CONFIRMATION_TOKEN_HOURS * 60 * 60 * 1000,
  );

  await TokenVerificacion.create({
    usuarioId: usuario._id,
    codigo,
    tipo: TipoToken.CONFIRMACION,
    expiraEn,
    usado: false,
  });

  const verificationLink = `${env.frontendUrl}/verificar-correo/${codigo}`;

  await sendEmail({
    to: usuario.correo,
    subject: 'Confirma tu cuenta — Farmacia La Bendición',
    text: [
      `Hola ${usuario.nombre},`,
      '',
      'Gracias por registrarte en Farmacia La Bendición.',
      'Confirma tu cuenta abriendo el siguiente enlace (válido por 24 horas y de un solo uso):',
      verificationLink,
      '',
      'Si no creaste esta cuenta, puedes ignorar este mensaje.',
    ].join('\n'),
  });

  return verificationLink;
};

export interface RegisterInput {
  nombre: string;
  correo: string;
  telefono: string;
  contrasena: string;
}

export const registerClient = async (input: RegisterInput) => {
  const correoNormalizado = input.correo.trim().toLowerCase();
  const existente = await Usuario.findOne({ correo: correoNormalizado });
  if (existente) {
    throw new AppError('El correo electrónico ya está registrado.', 409);
  }

  const contrasenaHash = await bcrypt.hash(
    input.contrasena,
    BUSINESS_CONSTANTS.BCRYPT_SALT_ROUNDS,
  );

  const usuario = await Usuario.create({
    nombre: input.nombre.trim(),
    correo: correoNormalizado,
    telefono: input.telefono.trim(),
    contrasenaHash,
    rol: Rol.CLIENTE,
    estado: EstadoCuenta.PENDIENTE_CONFIRMACION,
    intentosFallidos: 0,
    bloqueadoHasta: null,
    tokenVersion: 0,
  });

  const verificationLink = await createAndSendConfirmationToken(usuario);

  return {
    message:
      'Cuenta creada correctamente. Revisa tu correo electrónico para confirmar tu cuenta antes de iniciar sesión.',
    user: toUserDTO(usuario),
    ...(env.nodeEnv !== 'production' ? { devVerificationLink: verificationLink } : {}),
  };
};

export const verifyEmailToken = async (token: string) => {
  const registro = await TokenVerificacion.findOne({
    codigo: token,
    tipo: TipoToken.CONFIRMACION,
  });

  if (!registro || registro.usado || registro.expiraEn.getTime() < Date.now()) {
    throw new AppError(
      'El enlace de confirmación es inválido, ya fue utilizado o ha expirado. Puedes solicitar uno nuevo.',
      400,
    );
  }

  const usuario = await Usuario.findById(registro.usuarioId);
  if (!usuario) {
    throw new AppError('Usuario asociado no encontrado.', 404);
  }

  if (usuario.estado !== EstadoCuenta.PENDIENTE_CONFIRMACION) {
    throw new AppError(
      'Esta cuenta no se encuentra pendiente de confirmación y no puede activarse mediante este enlace.',
      400,
    );
  }

  usuario.estado = EstadoCuenta.ACTIVA;
  await usuario.save();

  registro.usado = true;
  await registro.save();

  return {
    message: 'Tu cuenta ha sido confirmada exitosamente. Ya puedes iniciar sesión.',
  };
};

export const resendVerificationEmail = async (correo: string) => {
  const correoNormalizado = correo.trim().toLowerCase();
  const usuario = await Usuario.findOne({ correo: correoNormalizado });

  if (!usuario) {
    return {
      message:
        'Si el correo existe y está pendiente de confirmación, se ha enviado un nuevo enlace.',
    };
  }

  if (usuario.estado === EstadoCuenta.ACTIVA) {
    throw new AppError('Esta cuenta ya se encuentra confirmada y activa.', 400);
  }

  if (usuario.estado === EstadoCuenta.BLOQUEADA) {
    throw new AppError(
      'Tu cuenta está bloqueada temporalmente por intentos fallidos. Espera a que finalice el bloqueo.',
      423,
    );
  }

  if (usuario.estado !== EstadoCuenta.PENDIENTE_CONFIRMACION) {
    throw new AppError('Esta cuenta ha sido desactivada. Contacta al administrador.', 403);
  }

  const verificationLink = await createAndSendConfirmationToken(usuario);

  return {
    message: 'Se ha enviado un nuevo enlace de confirmación a tu correo electrónico.',
    ...(env.nodeEnv !== 'production' ? { devVerificationLink: verificationLink } : {}),
  };
};

export interface LoginInput {
  correo: string;
  contrasena: string;
  mantenerSesion?: boolean;
}

export const loginUser = async (input: LoginInput) => {
  const correoNormalizado = input.correo.trim().toLowerCase();
  const usuario = await Usuario.findOne({ correo: correoNormalizado });

  if (!usuario) {
    throw new AppError('Correo o contraseña incorrectos.', 401);
  }

  if (usuario.estado === EstadoCuenta.PENDIENTE_CONFIRMACION) {
    throw new AppError(
      'Debes confirmar tu cuenta mediante el enlace enviado a tu correo electrónico antes de iniciar sesión.',
      403,
    );
  }

  if (usuario.estado === EstadoCuenta.DESACTIVADA) {
    throw new AppError(
      'Tu cuenta está desactivada. Comunícate con el administrador del sistema.',
      403,
    );
  }

  const now = new Date();
  if (usuario.estado === EstadoCuenta.BLOQUEADA) {
    if (usuario.bloqueadoHasta && usuario.bloqueadoHasta.getTime() > now.getTime()) {
      const minutosRestantes = Math.ceil(
        (usuario.bloqueadoHasta.getTime() - now.getTime()) / 60000,
      );
      throw new AppError(
        `Tu cuenta está bloqueada temporalmente por intentos fallidos. Intenta de nuevo en ${minutosRestantes} minuto(s).`,
        423,
      );
    }

    usuario.estado = EstadoCuenta.ACTIVA;
    usuario.intentosFallidos = 0;
    usuario.bloqueadoHasta = null;
    await usuario.save();
  }

  const passwordValid = await bcrypt.compare(input.contrasena, usuario.contrasenaHash);
  if (!passwordValid) {
    usuario.intentosFallidos += 1;

    if (usuario.intentosFallidos >= BUSINESS_CONSTANTS.MAX_LOGIN_ATTEMPTS) {
      usuario.estado = EstadoCuenta.BLOQUEADA;
      usuario.bloqueadoHasta = new Date(
        Date.now() + BUSINESS_CONSTANTS.LOCK_DURATION_MINUTES * 60 * 1000,
      );
      await usuario.save();

      await sendEmail({
        to: usuario.correo,
        subject: 'Alerta de seguridad: cuenta bloqueada temporalmente — Farmacia La Bendición',
        text: [
          `Hola ${usuario.nombre},`,
          '',
          `Tu cuenta ha sido bloqueada temporalmente durante ${BUSINESS_CONSTANTS.LOCK_DURATION_MINUTES} minutos tras ${BUSINESS_CONSTANTS.MAX_LOGIN_ATTEMPTS} intentos fallidos consecutivos de inicio de sesión.`,
          'Si no fuiste tú, te recomendamos cambiar tu contraseña.',
        ].join('\n'),
      });

      throw new AppError(
        `Cuenta bloqueada durante ${BUSINESS_CONSTANTS.LOCK_DURATION_MINUTES} minutos tras ${BUSINESS_CONSTANTS.MAX_LOGIN_ATTEMPTS} intentos fallidos. Revisa tu correo.`,
        423,
      );
    }

    await usuario.save();
    const intentosRestantes = BUSINESS_CONSTANTS.MAX_LOGIN_ATTEMPTS - usuario.intentosFallidos;
    throw new AppError(
      `Correo o contraseña incorrectos. Te quedan ${intentosRestantes} intento(s) antes del bloqueo temporal.`,
      401,
    );
  }

  usuario.intentosFallidos = 0;
  usuario.bloqueadoHasta = null;
  await usuario.save();

  const token = signAuthToken(
    {
      sub: usuario._id.toString(),
      rol: usuario.rol,
      tokenVersion: usuario.tokenVersion,
    },
    Boolean(input.mantenerSesion),
  );

  return {
    message: 'Inicio de sesión exitoso.',
    token,
    user: toUserDTO(usuario),
  };
};

export const logoutUser = async (userId: string) => {
  await Usuario.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
  return {
    message: 'Sesión cerrada correctamente.',
  };
};

export const getCurrentUser = async (userId: string) => {
  const usuario = await Usuario.findById(userId);
  if (!usuario) {
    throw new AppError('Usuario no encontrado.', 404);
  }
  return toUserDTO(usuario);
};

// ---------------------------------------------------------------------------
// HU-03: Recuperación y restablecimiento de contraseña
// ---------------------------------------------------------------------------

export const NEUTRAL_RECOVERY_MESSAGE =
  'Si el correo está registrado, recibirás un código y un enlace de restablecimiento en los próximos minutos.';

const PASSWORD_COMPLEXITY_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const requestPasswordReset = async (correo: string) => {
  const correoNormalizado = correo.trim().toLowerCase();
  const usuario = await Usuario.findOne({ correo: correoNormalizado });

  if (
    !usuario ||
    (usuario.estado !== EstadoCuenta.ACTIVA && usuario.estado !== EstadoCuenta.BLOQUEADA)
  ) {
    return { message: NEUTRAL_RECOVERY_MESSAGE };
  }

  await TokenVerificacion.updateMany(
    { usuarioId: usuario._id, tipo: TipoToken.RECUPERACION, usado: false },
    { $set: { usado: true } },
  );

  const codigo = crypto.randomInt(100000, 1000000).toString();
  const expiraEn = new Date(Date.now() + BUSINESS_CONSTANTS.RECOVERY_CODE_MINUTES * 60 * 1000);

  await TokenVerificacion.create({
    usuarioId: usuario._id,
    codigo,
    tipo: TipoToken.RECUPERACION,
    expiraEn,
    usado: false,
  });

  const recoveryLink = `${env.frontendUrl}/recuperar-contrasena?correo=${encodeURIComponent(usuario.correo)}&codigo=${codigo}`;

  await sendEmail({
    to: usuario.correo,
    subject: 'Código de recuperación de contraseña — Farmacia La Bendición',
    text: [
      `Hola ${usuario.nombre},`,
      '',
      'Recibimos una solicitud para restablecer tu contraseña en Farmacia La Bendición.',
      `Tu código de 6 dígitos es: ${codigo}`,
      '',
      `También puedes abrir directamente este enlace: ${recoveryLink}`,
      '',
      `Este código tiene una vigencia de ${BUSINESS_CONSTANTS.RECOVERY_CODE_MINUTES} minutos y es de un solo uso.`,
      'Si no solicitaste este cambio, puedes ignorar este mensaje.',
    ].join('\n'),
  });

  return {
    message: NEUTRAL_RECOVERY_MESSAGE,
  };
};

export interface ResetPasswordInput {
  correo: string;
  codigo: string;
  nuevaContrasena: string;
}

export const resetPassword = async (input: ResetPasswordInput) => {
  if (!PASSWORD_COMPLEXITY_REGEX.test(input.nuevaContrasena)) {
    throw new AppError(
      `La contraseña debe tener al menos ${BUSINESS_CONSTANTS.PASSWORD_MIN_LENGTH} caracteres, una letra y un número.`,
      400,
    );
  }

  const correoNormalizado = input.correo.trim().toLowerCase();
  const codigoLimpio = input.codigo.trim();

  const usuario = await Usuario.findOne({ correo: correoNormalizado });
  if (
    !usuario ||
    (usuario.estado !== EstadoCuenta.ACTIVA && usuario.estado !== EstadoCuenta.BLOQUEADA)
  ) {
    throw new AppError('El código de recuperación es inválido, ya fue utilizado o expiró.', 400);
  }

  const tokenDoc = await TokenVerificacion.findOne({
    usuarioId: usuario._id,
    codigo: codigoLimpio,
    tipo: TipoToken.RECUPERACION,
    usado: false,
  });

  if (!tokenDoc || tokenDoc.expiraEn.getTime() < Date.now()) {
    throw new AppError('El código de recuperación es inválido, ya fue utilizado o expiró.', 400);
  }

  tokenDoc.usado = true;
  await tokenDoc.save();

  usuario.contrasenaHash = await bcrypt.hash(
    input.nuevaContrasena,
    BUSINESS_CONSTANTS.BCRYPT_SALT_ROUNDS,
  );
  usuario.estado = EstadoCuenta.ACTIVA;
  usuario.intentosFallidos = 0;
  usuario.bloqueadoHasta = null;
  usuario.tokenVersion += 1;
  await usuario.save();

  return {
    message:
      'Contraseña restablecida correctamente. Ya puedes iniciar sesión con tu nueva contraseña.',
  };
};
