import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { EstadoCuenta, Rol } from '../types/enums.js';

export interface IUsuario extends Document {
  nombre: string;
  correo: string;
  contrasenaHash: string;
  telefono: string;
  rol: Rol;
  estado: EstadoCuenta;
  intentosFallidos: number;
  bloqueadoHasta: Date | null;
  tokenVersion: number;
  codigoEmpleado: string | null;
  sucursalId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const usuarioSchema = new Schema<IUsuario>(
  {
    nombre: { type: String, required: true, trim: true },
    correo: { type: String, required: true, unique: true, lowercase: true, trim: true },
    contrasenaHash: { type: String, required: true },
    telefono: { type: String, required: true, trim: true },
    rol: { type: String, enum: Object.values(Rol), default: Rol.CLIENTE, required: true },
    estado: {
      type: String,
      enum: Object.values(EstadoCuenta),
      default: EstadoCuenta.PENDIENTE_CONFIRMACION,
      required: true,
    },
    intentosFallidos: { type: Number, default: 0, min: 0 },
    bloqueadoHasta: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0, min: 0 },
    codigoEmpleado: { type: String, default: null, trim: true },
    sucursalId: {
      type: Schema.Types.ObjectId,
      ref: 'Sucursal',
      default: null,
      validate: {
        validator(this: IUsuario, value: Types.ObjectId | null) {
          if (this.rol === Rol.EMPLEADO) {
            return value !== null && value !== undefined;
          }
          return true;
        },
        message: 'Un usuario con rol EMPLEADO debe tener una sucursal asignada.',
      },
    },
  },
  { timestamps: true },
);

export const Usuario = mongoose.model<IUsuario>('Usuario', usuarioSchema);
