import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IEventoConsulta extends Document {
  productoId: Types.ObjectId;
  sucursalId: Types.ObjectId;
  fechaHora: Date;
}

const eventoConsultaSchema = new Schema<IEventoConsulta>(
  {
    productoId: { type: Schema.Types.ObjectId, ref: 'Producto', required: true },
    sucursalId: { type: Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    fechaHora: { type: Date, default: Date.now, required: true },
  },
  { timestamps: false },
);

eventoConsultaSchema.index({ sucursalId: 1, fechaHora: -1 });

export const EventoConsulta = mongoose.model<IEventoConsulta>(
  'EventoConsulta',
  eventoConsultaSchema,
);
