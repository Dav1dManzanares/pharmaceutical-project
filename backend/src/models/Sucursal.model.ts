import mongoose, { Schema, type Document } from 'mongoose';

export interface ISucursal extends Document {
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud: number | null;
  longitud: number | null;
  activa: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const sucursalSchema = new Schema<ISucursal>(
  {
    nombre: { type: String, required: true, trim: true },
    direccion: { type: String, required: true, trim: true },
    municipio: { type: String, required: true, trim: true },
    telefono: { type: String, required: true, trim: true },
    horario: { type: String, required: true, trim: true },
    latitud: { type: Number, default: null },
    longitud: { type: Number, default: null },
    activa: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Sucursal = mongoose.model<ISucursal>('Sucursal', sucursalSchema);
