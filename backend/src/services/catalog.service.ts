// Servicio de negocio: consultas de catálogo, cercanía, relacionados, favoritos y EventoConsulta (HU-04 a HU-15)
import { Sucursal } from '../models/Sucursal.model.js';

// ---------------------------------------------------------------------------
// HU-04: Ubicación y horarios de sucursales
// ---------------------------------------------------------------------------

/** Zona horaria de las sucursales; se usa para decidir si están abiertas. */
export const ZONA_HORARIA_SUCURSALES = 'America/El_Salvador';

export interface BranchDTO {
  id: string;
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud: number | null;
  longitud: number | null;
  /** true = abierta, false = cerrada, null = el horario no se pudo interpretar. */
  abierta: boolean | null;
}

/** Tramo de atención: días de la semana (0 = domingo … 6 = sábado) y minutos desde las 00:00. */
export interface TramoHorario {
  dias: number[];
  apertura: number;
  cierre: number;
}

const DIAS_SEMANA: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

const normalizarTexto = (texto: string): string =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const PATRON_HORA = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?/g;

const aMinutos = (hora: string, minutos: string | undefined, meridiano: string): number => {
  let h = Number(hora) % 12;
  if (meridiano === 'p') h += 12;
  return h * 60 + Number(minutos ?? 0);
};

const extraerDia = (palabra: string): number | undefined => {
  const limpia = palabra.trim();
  return DIAS_SEMANA[limpia] ?? DIAS_SEMANA[limpia.replace(/s$/, '')];
};

/**
 * Interpreta la parte de días de un tramo: rangos («lunes a sábado») y listas
 * («domingos y festivos», «sábado, domingo»). Los festivos se ignoran porque el
 * sistema no tiene un calendario de días festivos.
 */
const interpretarDias = (texto: string): number[] => {
  const dias = new Set<number>();
  for (const parte of texto.split(/,|\sy\s/)) {
    const rango = parte.split(/\sa\s/);
    if (rango.length === 2) {
      const inicio = extraerDia(rango[0]);
      const fin = extraerDia(rango[1]);
      if (inicio === undefined || fin === undefined) continue;
      for (let d = inicio; ; d = (d + 1) % 7) {
        dias.add(d);
        if (d === fin) break;
      }
    } else {
      const dia = extraerDia(parte);
      if (dia !== undefined) dias.add(dia);
    }
  }
  return [...dias].sort((a, b) => a - b);
};

/**
 * Convierte el texto de horario de una sucursal en tramos.
 * Formato esperado: «Lunes a Sábado 7:00 a. m. - 9:00 p. m. | Domingos y festivos 8:00 a. m. - 6:00 p. m.».
 * Los tramos que no se pueden interpretar se descartan.
 */
export const parseHorario = (horario: string): TramoHorario[] => {
  const tramos: TramoHorario[] = [];
  for (const segmento of normalizarTexto(horario).split('|')) {
    const horas = [...segmento.matchAll(PATRON_HORA)];
    if (horas.length < 2 || horas[0].index === undefined) continue;

    const dias = interpretarDias(segmento.slice(0, horas[0].index));
    const apertura = aMinutos(horas[0][1], horas[0][2], horas[0][3]);
    const cierre = aMinutos(horas[1][1], horas[1][2], horas[1][3]);
    if (dias.length === 0 || cierre <= apertura) continue;

    tramos.push({ dias, apertura, cierre });
  }
  return tramos;
};

/** Día de la semana y minutos transcurridos del día en la zona horaria de las sucursales. */
const momentoLocal = (fecha: Date): { dia: number; minutos: number } => {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_HORARIA_SUCURSALES,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(valor('weekday'));
  return { dia, minutos: Number(valor('hour')) * 60 + Number(valor('minute')) };
};

/**
 * Indica si la sucursal está abierta en el momento dado según su horario registrado.
 * Devuelve null si el horario no se puede interpretar, para no informar un estado falso.
 */
export const isBranchOpen = (horario: string, fecha: Date = new Date()): boolean | null => {
  const tramos = parseHorario(horario);
  if (tramos.length === 0) return null;
  const { dia, minutos } = momentoLocal(fecha);
  return tramos.some((t) => t.dias.includes(dia) && minutos >= t.apertura && minutos < t.cierre);
};

/**
 * Lista las sucursales activas con sus datos de contacto, horario y estado Abierta/Cerrada.
 * Se consulta la base de datos en cada llamada para reflejar los cambios del Administrador (HU-26).
 */
export const listBranches = async (fecha: Date = new Date()): Promise<BranchDTO[]> => {
  const sucursales = await Sucursal.find({ activa: true })
    .select('nombre direccion municipio telefono horario latitud longitud')
    .sort({ nombre: 1 })
    .lean();

  return sucursales.map((s) => ({
    id: String(s._id),
    nombre: s.nombre,
    direccion: s.direccion,
    municipio: s.municipio,
    telefono: s.telefono,
    horario: s.horario,
    latitud: s.latitud ?? null,
    longitud: s.longitud ?? null,
    abierta: isBranchOpen(s.horario, fecha),
  }));
};
