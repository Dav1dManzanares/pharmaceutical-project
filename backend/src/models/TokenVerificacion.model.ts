import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { TipoToken } from '../types/enums.js';

export interface ITokenVerificacion extends Document {
  usuarioId: Types.ObjectId;
  codigo: string;
  tipo: TipoToken;
  expiraEn: Date;
  usado: boolean;
  createdAt: Date;
}

const tokenVerificacionSchema = new Schema<ITokenVerificacion>(
  {
    usuarioId: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    codigo: { type: String, required: true, index: true },
    tipo: { type: String, enum: Object.values(TipoToken), required: true },
    expiraEn: { type: Date, required: true },
    usado: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const TokenVerificacion = mongoose.model<ITokenVerificacion>(
  'TokenVerificacion',
  tokenVerificacionSchema,
);
