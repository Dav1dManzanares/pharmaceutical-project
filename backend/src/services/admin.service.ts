import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { BUSINESS_CONSTANTS } from '../config/env.js';
import { AppError } from '../middlewares/error.middleware.js';
import { Sucursal, type ISucursal } from '../models/Sucursal.model.js';
import { Usuario, type IUsuario } from '../models/Usuario.model.js';
import { EstadoCuenta, Rol } from '../types/enums.js';

export interface AdminUserDTO {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: Rol;
  estado: EstadoCuenta;
  sucursalId: string | null;
  sucursalNombre: string | null;
  codigoEmpleado: string | null;
  createdAt: string;
}

export interface AdminBranchDTO {
  id: string;
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud: number | null;
  longitud: number | null;
  activa: boolean;
}

const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

const assertValidObjectId = (id: string, entityLabel: string): void => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(`Identificador de ${entityLabel} inválido.`, 400);
  }
};

const toAdminUserDTO = (usuario: IUsuario): AdminUserDTO => {
  const populatedSucursal = usuario.sucursalId as unknown as
    | { _id: Types.ObjectId; nombre?: string }
    | Types.ObjectId
    | null;

  let sucursalId: string | null = null;
  let sucursalNombre: string | null = null;

  if (populatedSucursal) {
    if (typeof populatedSucursal === 'object' && '_id' in populatedSucursal) {
      sucursalId = populatedSucursal._id.toString();
      sucursalNombre = populatedSucursal.nombre ?? null;
    } else {
      sucursalId = populatedSucursal.toString();
    }
  }

  return {
    id: usuario._id.toString(),
    nombre: usuario.nombre,
    correo: usuario.correo,
    telefono: usuario.telefono,
    rol: usuario.rol,
    estado: usuario.estado,
    sucursalId,
    sucursalNombre,
    codigoEmpleado: usuario.codigoEmpleado,
    createdAt: usuario.createdAt.toISOString(),
  };
};

const toBranchDTO = (sucursal: ISucursal): AdminBranchDTO => ({
  id: sucursal._id.toString(),
  nombre: sucursal.nombre,
  direccion: sucursal.direccion,
  municipio: sucursal.municipio,
  telefono: sucursal.telefono,
  horario: sucursal.horario,
  latitud: sucursal.latitud,
  longitud: sucursal.longitud,
  activa: sucursal.activa,
});

export interface ListUsersFilters {
  rol?: Rol;
  estado?: EstadoCuenta;
}

export const listUsers = async (filters: ListUsersFilters = {}): Promise<AdminUserDTO[]> => {
  const query: Record<string, unknown> = {};
  if (filters.rol) query.rol = filters.rol;
  if (filters.estado) query.estado = filters.estado;

  const usuarios = await Usuario.find(query)
    .populate('sucursalId', 'nombre municipio')
    .sort({ createdAt: -1 });

  return usuarios.map(toAdminUserDTO);
};

export interface CreateInternalUserInput {
  nombre: string;
  correo: string;
  telefono: string;
  contrasena: string;
  rol: Rol.EMPLEADO | Rol.PROPIETARIO;
  sucursalId?: string | null;
  codigoEmpleado?: string | null;
}

export const createInternalUser = async (input: CreateInternalUserInput): Promise<AdminUserDTO> => {
  if (input.rol !== Rol.EMPLEADO && input.rol !== Rol.PROPIETARIO) {
    throw new AppError('Solo se pueden crear cuentas internas con rol EMPLEADO o PROPIETARIO.', 400);
  }

  if (!PASSWORD_REGEX.test(input.contrasena)) {
    throw new AppError(
      'La contraseña debe tener al menos 8 caracteres, una letra y un número.',
      400,
    );
  }

  const correoNormalizado = input.correo.trim().toLowerCase();
  const existente = await Usuario.findOne({ correo: correoNormalizado });
  if (existente) {
    throw new AppError('Ya existe una cuenta registrada con este correo electrónico.', 409);
  }

  let sucursalObjectId: Types.ObjectId | null = null;
  let codigoEmpleadoFinal: string | null = null;

  if (input.rol === Rol.EMPLEADO) {
    if (!input.sucursalId || !Types.ObjectId.isValid(input.sucursalId)) {
      throw new AppError('Un empleado debe estar vinculado obligatoriamente a una sucursal válida.', 400);
    }

    const sucursal = await Sucursal.findById(input.sucursalId);
    if (!sucursal) {
      throw new AppError('La sucursal seleccionada no existe.', 404);
    }

    const codigoLimpio = (input.codigoEmpleado ?? '').trim();
    if (!codigoLimpio) {
      throw new AppError('El código de empleado es obligatorio para cuentas de tipo EMPLEADO.', 400);
    }

    sucursalObjectId = sucursal._id as Types.ObjectId;
    codigoEmpleadoFinal = codigoLimpio;
  }

  const contrasenaHash = await bcrypt.hash(input.contrasena, BUSINESS_CONSTANTS.BCRYPT_SALT_ROUNDS);

  const nuevoUsuario = await Usuario.create({
    nombre: input.nombre.trim(),
    correo: correoNormalizado,
    telefono: input.telefono.trim(),
    contrasenaHash,
    rol: input.rol,
    estado: EstadoCuenta.ACTIVA,
    intentosFallidos: 0,
    bloqueadoHasta: null,
    tokenVersion: 0,
    sucursalId: sucursalObjectId,
    codigoEmpleado: codigoEmpleadoFinal,
  });

  await nuevoUsuario.populate('sucursalId', 'nombre municipio');
  return toAdminUserDTO(nuevoUsuario);
};

export const updateUserStatus = async (
  targetUserId: string,
  nuevoEstado: EstadoCuenta.ACTIVA | EstadoCuenta.DESACTIVADA,
  currentAdminId: string,
): Promise<AdminUserDTO> => {
  assertValidObjectId(targetUserId, 'usuario');

  if (nuevoEstado !== EstadoCuenta.ACTIVA && nuevoEstado !== EstadoCuenta.DESACTIVADA) {
    throw new AppError('El estado solo puede cambiarse a ACTIVA o DESACTIVADA.', 400);
  }

  if (targetUserId === currentAdminId && nuevoEstado === EstadoCuenta.DESACTIVADA) {
    throw new AppError('No puedes desactivar tu propia cuenta de administrador.', 400);
  }

  const usuario = await Usuario.findById(targetUserId);
  if (!usuario) {
    throw new AppError('Usuario no encontrado.', 404);
  }

  usuario.estado = nuevoEstado;
  if (nuevoEstado === EstadoCuenta.DESACTIVADA) {
    usuario.tokenVersion += 1;
  } else {
    usuario.intentosFallidos = 0;
    usuario.bloqueadoHasta = null;
  }

  await usuario.save();
  await usuario.populate('sucursalId', 'nombre municipio');
  return toAdminUserDTO(usuario);
};

export const listBranches = async (): Promise<AdminBranchDTO[]> => {
  const sucursales = await Sucursal.find().sort({ nombre: 1 });
  return sucursales.map(toBranchDTO);
};

export interface CreateBranchInput {
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud?: number | null;
  longitud?: number | null;
  activa?: boolean;
}

export const createBranch = async (input: CreateBranchInput): Promise<AdminBranchDTO> => {
  const nombreLimpio = input.nombre.trim();
  const duplicada = await Sucursal.findOne({
    nombre: { $regex: `^${nombreLimpio.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
  });
  if (duplicada) {
    throw new AppError('Ya existe una sucursal registrada con ese nombre.', 409);
  }

  const nueva = await Sucursal.create({
    nombre: nombreLimpio,
    direccion: input.direccion.trim(),
    municipio: input.municipio.trim(),
    telefono: input.telefono.trim(),
    horario: input.horario.trim(),
    latitud: input.latitud ?? null,
    longitud: input.longitud ?? null,
    activa: input.activa ?? true,
  });

  return toBranchDTO(nueva);
};

export type UpdateBranchInput = Partial<CreateBranchInput>;

export const updateBranch = async (
  branchId: string,
  input: UpdateBranchInput,
): Promise<AdminBranchDTO> => {
  assertValidObjectId(branchId, 'sucursal');

  const sucursal = await Sucursal.findById(branchId);
  if (!sucursal) {
    throw new AppError('Sucursal no encontrada.', 404);
  }

  if (input.nombre !== undefined) {
    const nombreLimpio = input.nombre.trim();
    const duplicada = await Sucursal.findOne({
      _id: { $ne: sucursal._id },
      nombre: { $regex: `^${nombreLimpio.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (duplicada) {
      throw new AppError('Ya existe otra sucursal registrada con ese nombre.', 409);
    }
    sucursal.nombre = nombreLimpio;
  }

  if (input.direccion !== undefined) sucursal.direccion = input.direccion.trim();
  if (input.municipio !== undefined) sucursal.municipio = input.municipio.trim();
  if (input.telefono !== undefined) sucursal.telefono = input.telefono.trim();
  if (input.horario !== undefined) sucursal.horario = input.horario.trim();
  if (input.latitud !== undefined) sucursal.latitud = input.latitud;
  if (input.longitud !== undefined) sucursal.longitud = input.longitud;
  if (input.activa !== undefined) sucursal.activa = input.activa;

  await sucursal.save();
  return toBranchDTO(sucursal);
};
