// Servicio de negocio: consultas de catálogo, cercanía, relacionados, favoritos y EventoConsulta (HU-04 a HU-15)
import { AppError } from '../middlewares/error.middleware.js';
import { Categoria } from '../models/Categoria.model.js';
import { EventoConsulta } from '../models/EventoConsulta.model.js';
import { Existencia } from '../models/Existencia.model.js';
import { Favorito } from '../models/Favorito.model.js';
import { Producto } from '../models/Producto.model.js';
import { Promocion } from '../models/Promocion.model.js';
import { Sucursal } from '../models/Sucursal.model.js';
import { EstadoProducto, type CondicionVenta } from '../types/enums.js';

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
    .replace(/[\u0300-\u036f]/g, '');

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

// ---------------------------------------------------------------------------
// HU-15: Sucursal más cercana con existencias (GPS o zona/municipio manual)
// ---------------------------------------------------------------------------

export interface NearestBranchDTO extends BranchDTO {
  distanciaKm: number | null;
  coincideZona: boolean;
  disponible: number | null;
  estadoStock: EstadoStock | null;
}

export interface NearestBranchesQuery {
  lat?: number;
  lng?: number;
  zone?: string;
  productId?: string;
}

export interface NearestBranchesResult {
  criterio: 'ubicacion' | 'zona' | 'alfabetico';
  zonaBuscada: string | null;
  productoId: string | null;
  sucursales: NearestBranchDTO[];
}

const RADIO_TIERRA_KM = 6371;

/** Calcula la distancia en kilómetros entre dos coordenadas usando la fórmula de Haversine. */
export const calcularDistanciaKm = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(RADIO_TIERRA_KM * c * 100) / 100;
};

const puntajeCoincidenciaZona = (
  sucursal: { municipio: string; direccion: string; nombre: string },
  zonaNormalizada: string,
): number => {
  const municipio = normalizarTexto(sucursal.municipio);
  const direccion = normalizarTexto(sucursal.direccion);
  const nombre = normalizarTexto(sucursal.nombre);

  if (municipio === zonaNormalizada) return 4;
  if (municipio.includes(zonaNormalizada)) return 3;
  if (direccion.includes(zonaNormalizada)) return 2;
  if (nombre.includes(zonaNormalizada)) return 1;
  return 0;
};

/**
 * Ordena sucursales activas por disponibilidad del producto (si se envía productId),
 * coincidencia de zona/municipio (si se envía zone) y distancia GPS (si se envían lat y lng).
 */
export const findNearestBranches = async (
  query: NearestBranchesQuery,
  fecha: Date = new Date(),
): Promise<NearestBranchesResult> => {
  const { lat, lng, zone, productId } = query;
  const hasCoords = lat !== undefined && lng !== undefined;
  const zonaLimpia = zone?.trim() || null;
  const zonaNormalizada = zonaLimpia ? normalizarTexto(zonaLimpia) : null;

  if (productId) {
    const producto = await Producto.findOne({
      _id: productId,
      estado: EstadoProducto.PUBLICADO,
    })
      .select('_id')
      .lean();

    if (!producto) {
      throw new AppError('El producto solicitado no existe o no está disponible.', 404);
    }
  }

  const sucursales = await Sucursal.find({ activa: true })
    .select('nombre direccion municipio telefono horario latitud longitud')
    .sort({ nombre: 1 })
    .lean();

  const stockPorSucursal = new Map<string, { disponible: number; estadoStock: EstadoStock }>();
  if (productId && sucursales.length > 0) {
    const existencias = await Existencia.find({
      productoId: productId,
      sucursalId: { $in: sucursales.map((s) => s._id) },
    })
      .select('sucursalId cantidad reservada umbralMinimo')
      .lean();

    for (const ex of existencias) {
      stockPorSucursal.set(
        String(ex.sucursalId),
        calcularEstadoStock(ex.cantidad, ex.reservada ?? 0, ex.umbralMinimo),
      );
    }
  }

  const enriquecidas = sucursales.map((s) => {
    const id = String(s._id);
    const latSucursal = s.latitud ?? null;
    const lngSucursal = s.longitud ?? null;
    const distanciaKm =
      hasCoords && latSucursal !== null && lngSucursal !== null
        ? calcularDistanciaKm(lat, lng, latSucursal, lngSucursal)
        : null;
    const zoneScore = zonaNormalizada ? puntajeCoincidenciaZona(s, zonaNormalizada) : 0;
    const stock = productId
      ? (stockPorSucursal.get(id) ?? { disponible: 0, estadoStock: 'Agotado' as EstadoStock })
      : null;

    const dto: NearestBranchDTO = {
      id,
      nombre: s.nombre,
      direccion: s.direccion,
      municipio: s.municipio,
      telefono: s.telefono,
      horario: s.horario,
      latitud: latSucursal,
      longitud: lngSucursal,
      abierta: isBranchOpen(s.horario, fecha),
      distanciaKm,
      coincideZona: zoneScore > 0,
      disponible: stock ? stock.disponible : null,
      estadoStock: stock ? stock.estadoStock : null,
    };

    return { dto, zoneScore };
  });

  enriquecidas.sort((a, b) => {
    if (productId) {
      const aHasStock = (a.dto.disponible ?? 0) > 0 ? 1 : 0;
      const bHasStock = (b.dto.disponible ?? 0) > 0 ? 1 : 0;
      if (aHasStock !== bHasStock) return bHasStock - aHasStock;
    }

    if (zonaNormalizada && a.zoneScore !== b.zoneScore) {
      return b.zoneScore - a.zoneScore;
    }

    if (hasCoords) {
      const dA = a.dto.distanciaKm ?? Number.POSITIVE_INFINITY;
      const dB = b.dto.distanciaKm ?? Number.POSITIVE_INFINITY;
      if (dA !== dB) return dA - dB;
    }

    const aOpen = a.dto.abierta === true ? 1 : 0;
    const bOpen = b.dto.abierta === true ? 1 : 0;
    if (aOpen !== bOpen) return bOpen - aOpen;

    return a.dto.nombre.localeCompare(b.dto.nombre);
  });

  const criterio: NearestBranchesResult['criterio'] = hasCoords
    ? 'ubicacion'
    : zonaNormalizada
      ? 'zona'
      : 'alfabetico';

  return {
    criterio,
    zonaBuscada: zonaLimpia,
    productoId: productId ?? null,
    sucursales: enriquecidas.map((item) => item.dto),
  };
};

// ---------------------------------------------------------------------------
// HU-05: Catálogo por sucursal
// ---------------------------------------------------------------------------

export type EstadoStock = 'Disponible' | 'Pocas unidades' | 'Agotado';

export interface ProductoSucursalDTO {
  id: string;
  nombre: string;
  presentacion: string;
  precio: number;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  condicionVenta: CondicionVenta;
  categoriaId: string;
  imagen: string | null;
  disponible: number;
  estadoStock: EstadoStock;
}

export interface CatalogoSucursalDTO {
  sucursal: { id: string; nombre: string };
  productos: ProductoSucursalDTO[];
}

export interface OfertaCatalogoDTO {
  id: string;
  promocionId: string;
  nombre: string;
  presentacion: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number;
  porcentajeDescuento: number;
  fechaInicio: string;
  fechaFin: string;
  condicionVenta: CondicionVenta;
  imagen: string | null;
  imagenes: string[];
  disponible: number;
  estadoStock: EstadoStock;
}

export interface OfertasSucursalDTO {
  sucursal: { id: string; nombre: string } | null;
  ofertas: OfertaCatalogoDTO[];
}

interface PromocionActivaResumen {
  promocionId: string;
  precioPromocional: number;
  fechaInicio: Date;
  fechaFin: Date;
}

const calcularPorcentajeAhorro = (precioRegular: number, precioPromocional: number): number =>
  Math.max(1, Math.round(((precioRegular - precioPromocional) / precioRegular) * 100));

const obtenerMejoresPromocionesPorProducto = async (
  productIds: unknown[],
  ahora: Date,
): Promise<Map<string, PromocionActivaResumen>> => {
  const resultado = new Map<string, PromocionActivaResumen>();
  if (productIds.length === 0) return resultado;

  const query = Promocion.find({
    productoId: { $in: productIds },
    activa: true,
    fechaInicio: { $lte: ahora },
    fechaFin: { $gte: ahora },
  });
  if (!query) return resultado;

  const promociones = await query
    .select('productoId precioPromocional fechaInicio fechaFin')
    .lean();

  for (const promo of promociones) {
    const key = String(promo.productoId);
    const actual = resultado.get(key);
    if (!actual || promo.precioPromocional < actual.precioPromocional) {
      resultado.set(key, {
        promocionId: String(promo._id),
        precioPromocional: Math.round(promo.precioPromocional * 100) / 100,
        fechaInicio: promo.fechaInicio,
        fechaFin: promo.fechaFin,
      });
    }
  }

  return resultado;
};

/**
 * RN-08: disponible = cantidad − reservada.
 * «Agotado» cuando disponible = 0; «Pocas unidades» cuando disponible ≤ umbral mínimo.
 * Se evalúa «Agotado» primero porque 0 también es menor o igual que el umbral.
 */
export const calcularEstadoStock = (
  cantidad: number,
  reservada: number,
  umbralMinimo: number,
): { disponible: number; estadoStock: EstadoStock } => {
  const disponible = Math.max(0, cantidad - reservada);
  if (disponible === 0) return { disponible, estadoStock: 'Agotado' };
  if (disponible <= umbralMinimo) return { disponible, estadoStock: 'Pocas unidades' };
  return { disponible, estadoStock: 'Disponible' };
};

// ---------------------------------------------------------------------------
// HU-06: Búsqueda de medicamento por nombre o componente activo
// ---------------------------------------------------------------------------

export const LONGITUD_MINIMA_BUSQUEDA = 3;
export const LONGITUD_MAXIMA_BUSQUEDA = 100;
export const MAX_SUGERENCIAS = 8;

/** Variantes con tilde (minúsculas y mayúsculas) de cada letra base. */
const VARIANTES_LETRA: Record<string, string> = {
  a: 'aáàäâÁÀÄÂ',
  e: 'eéèëêÉÈËÊ',
  i: 'iíìïîÍÌÏÎ',
  o: 'oóòöôÓÒÖÔ',
  u: 'uúùüûÚÙÜÛ',
  n: 'nñÑ',
};

const escaparRegex = (caracter: string): string => caracter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Convierte el texto buscado en una expresión regular que acepta coincidencias parciales
 * y no distingue mayúsculas ni tildes: «acetaminofen» encuentra «Acetaminofén».
 * Los caracteres especiales se escapan para que el texto del usuario se busque literalmente.
 */
export const construirPatronBusqueda = (texto: string): RegExp => {
  const patron = [...normalizarTexto(texto.trim())]
    .map((c) => (VARIANTES_LETRA[c] ? `[${VARIANTES_LETRA[c]}]` : escaparRegex(c)))
    .join('');
  return new RegExp(patron, 'i');
};

/** Filtro de productos publicados; con búsqueda, coincide por nombre o componente activo. */
const filtroProductosPublicados = (search?: string) => {
  if (!search) return { estado: EstadoProducto.PUBLICADO };
  const patron = construirPatronBusqueda(search);
  return {
    estado: EstadoProducto.PUBLICADO,
    $or: [{ nombre: patron }, { componentesActivos: patron }],
  };
};

export interface SugerenciaProductoDTO {
  id: string;
  nombre: string;
  presentacion: string;
  condicionVenta: CondicionVenta;
}

/** Sugerencias de autocompletado: hasta 8 productos publicados que coinciden con el texto. */
export const suggestProducts = async (search: string): Promise<SugerenciaProductoDTO[]> => {
  const productos = await Producto.find(filtroProductosPublicados(search))
    .select('nombre presentacion condicionVenta')
    .sort({ nombre: 1 })
    .limit(MAX_SUGERENCIAS)
    .lean();

  return productos.map((p) => ({
    id: String(p._id),
    nombre: p.nombre,
    presentacion: p.presentacion,
    condicionVenta: p.condicionVenta,
  }));
};

// ---------------------------------------------------------------------------
// HU-07: Categorías y subcategorías del catálogo
// ---------------------------------------------------------------------------

export interface CategoryDTO {
  id: string;
  nombre: string;
  categoriaPadreId: string | null;
  subcategorias?: CategoryDTO[];
}

/**
 * Devuelve las categorías activas organizadas como árbol (categorías raíz con sus subcategorías),
 * ordenadas alfabéticamente por nombre.
 */
export const listCategories = async (): Promise<CategoryDTO[]> => {
  const categorias = await Categoria.find({ activa: true })
    .select('nombre categoriaPadreId')
    .sort({ nombre: 1 })
    .lean();

  const subcategoriasPorPadre = new Map<string, CategoryDTO[]>();
  const raices: CategoryDTO[] = [];

  for (const cat of categorias) {
    const id = String(cat._id);
    const padreId = cat.categoriaPadreId ? String(cat.categoriaPadreId) : null;

    if (padreId === null) {
      raices.push({
        id,
        nombre: cat.nombre,
        categoriaPadreId: null,
        subcategorias: [],
      });
    } else {
      const lista = subcategoriasPorPadre.get(padreId) ?? [];
      lista.push({
        id,
        nombre: cat.nombre,
        categoriaPadreId: padreId,
      });
      subcategoriasPorPadre.set(padreId, lista);
    }
  }

  return raices.map((raiz) => ({
    ...raiz,
    subcategorias: subcategoriasPorPadre.get(raiz.id) ?? [],
  }));
};

// ---------------------------------------------------------------------------
// HU-10: Filtros de precio y ordenamiento
// ---------------------------------------------------------------------------

export type OrdenCatalogo = 'price_asc' | 'price_desc';

export interface FiltrosCatalogo {
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: OrdenCatalogo;
}

const construirOrdenCatalogo = (sort?: OrdenCatalogo): Record<string, 1 | -1> => {
  if (sort === 'price_asc') return { precio: 1, nombre: 1 };
  if (sort === 'price_desc') return { precio: -1, nombre: 1 };
  return { nombre: 1 };
};

/**
 * Lista los productos publicados con su disponibilidad en la sucursal indicada.
 * La disponibilidad se calcula en cada consulta con las existencias vigentes.
 * Un producto sin existencia registrada en la sucursal se muestra como «Agotado».
 * Con onlyAvailable = true se ocultan los productos agotados.
 * Con search (HU-06) se filtran por nombre comercial o componente activo.
 * Con filtros opcionales se soportan categoría/subcategoría (HU-07), rango de precios y ordenamiento (HU-10).
 */
export const listProductsByBranch = async (
  branchId: string,
  onlyAvailable = false,
  search?: string,
  filtros?: FiltrosCatalogo,
): Promise<CatalogoSucursalDTO> => {
  const sucursal = await Sucursal.findOne({ _id: branchId, activa: true }).select('nombre').lean();
  if (!sucursal) {
    throw new AppError('Sucursal no encontrada.', 404);
  }

  if (
    filtros?.minPrice !== undefined &&
    filtros?.maxPrice !== undefined &&
    filtros.minPrice > filtros.maxPrice
  ) {
    throw new AppError('El precio mínimo no puede ser mayor que el precio máximo.', 400);
  }

  const queryProductos: Record<string, unknown> = { ...filtroProductosPublicados(search) };

  if (filtros?.categoryId) {
    const categoria = await Categoria.findOne({ _id: filtros.categoryId, activa: true })
      .select('_id')
      .lean();
    if (!categoria) {
      throw new AppError('Categoría no encontrada.', 404);
    }

    const subcategorias = await Categoria.find({
      categoriaPadreId: filtros.categoryId,
      activa: true,
    })
      .select('_id')
      .lean();

    const categoriasIds = [filtros.categoryId, ...subcategorias.map((sub) => String(sub._id))];
    queryProductos.categoriaId = { $in: categoriasIds };
  }

  const productos = await Producto.find(queryProductos)
    .select('nombre presentacion precio condicionVenta categoriaId imagenes')
    .sort(construirOrdenCatalogo(filtros?.sort))
    .lean();

  const productIds = productos.map((p) => p._id);
  const ahora = new Date();
  const [existencias, promocionesPorProducto] = await Promise.all([
    Existencia.find({
      sucursalId: branchId,
      productoId: { $in: productIds },
    })
      .select('productoId cantidad reservada umbralMinimo')
      .lean(),
    obtenerMejoresPromocionesPorProducto(productIds, ahora),
  ]);

  const existenciaPorProducto = new Map(existencias.map((e) => [String(e.productoId), e]));

  let catalogo = productos.map((p): ProductoSucursalDTO => {
    const existencia = existenciaPorProducto.get(String(p._id));
    const { disponible, estadoStock } = existencia
      ? calcularEstadoStock(existencia.cantidad, existencia.reservada ?? 0, existencia.umbralMinimo)
      : { disponible: 0, estadoStock: 'Agotado' as const };

    const promo = promocionesPorProducto.get(String(p._id));
    const tienePromoValida = Boolean(promo && promo.precioPromocional < p.precio);
    const precioPromocional = tienePromoValida ? promo!.precioPromocional : null;
    const porcentajeDescuento =
      precioPromocional !== null ? calcularPorcentajeAhorro(p.precio, precioPromocional) : null;
    const precioEfectivo = precioPromocional ?? p.precio;

    return {
      id: String(p._id),
      nombre: p.nombre,
      presentacion: p.presentacion,
      precio: precioEfectivo,
      precioRegular: p.precio,
      precioPromocional,
      porcentajeDescuento,
      condicionVenta: p.condicionVenta,
      categoriaId: String(p.categoriaId),
      imagen: p.imagenes?.[0] ?? null,
      disponible,
      estadoStock,
    };
  });

  if (filtros?.minPrice !== undefined) {
    catalogo = catalogo.filter((p) => p.precio >= filtros.minPrice!);
  }
  if (filtros?.maxPrice !== undefined) {
    catalogo = catalogo.filter((p) => p.precio <= filtros.maxPrice!);
  }

  if (filtros?.sort === 'price_asc') {
    catalogo.sort((a, b) => a.precio - b.precio || a.nombre.localeCompare(b.nombre, 'es'));
  } else if (filtros?.sort === 'price_desc') {
    catalogo.sort((a, b) => b.precio - a.precio || a.nombre.localeCompare(b.nombre, 'es'));
  }

  return {
    sucursal: { id: String(sucursal._id), nombre: sucursal.nombre },
    productos: onlyAvailable ? catalogo.filter((p) => p.estadoStock !== 'Agotado') : catalogo,
  };
};

// ---------------------------------------------------------------------------
// HU-11: Ofertas vigentes por sucursal
// ---------------------------------------------------------------------------

/**
 * Devuelve únicamente productos publicados con promociones activas y vigentes
 * a la fecha actual, incluyendo precio regular, precio promocional, porcentaje
 * de ahorro y disponibilidad en la sucursal seleccionada.
 */
export const listOffersByBranch = async (branchId?: string): Promise<OfertasSucursalDTO> => {
  let sucursal: { _id: unknown; nombre: string } | null = null;

  if (branchId) {
    sucursal = await Sucursal.findOne({ _id: branchId, activa: true }).select('nombre').lean();
    if (!sucursal) {
      throw new AppError('Sucursal no encontrada.', 404);
    }
  } else {
    sucursal = await Sucursal.findOne({ activa: true }).sort({ nombre: 1 }).select('nombre').lean();
  }

  const ahora = new Date();
  const promocionesVigentes = await Promocion.find({
    activa: true,
    fechaInicio: { $lte: ahora },
    fechaFin: { $gte: ahora },
  })
    .select('productoId precioPromocional fechaInicio fechaFin')
    .lean();

  if (promocionesVigentes.length === 0) {
    return {
      sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
      ofertas: [],
    };
  }

  const mejorPromoPorProducto = new Map<string, PromocionActivaResumen>();
  for (const promo of promocionesVigentes) {
    const key = String(promo.productoId);
    const actual = mejorPromoPorProducto.get(key);
    if (!actual || promo.precioPromocional < actual.precioPromocional) {
      mejorPromoPorProducto.set(key, {
        promocionId: String(promo._id),
        precioPromocional: Math.round(promo.precioPromocional * 100) / 100,
        fechaInicio: promo.fechaInicio,
        fechaFin: promo.fechaFin,
      });
    }
  }

  const productIds = Array.from(mejorPromoPorProducto.keys());
  const productos = await Producto.find({
    _id: { $in: productIds },
    estado: EstadoProducto.PUBLICADO,
  })
    .select('nombre presentacion precio condicionVenta categoriaId imagenes')
    .lean();

  if (productos.length === 0) {
    return {
      sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
      ofertas: [],
    };
  }

  const categoriaIds = Array.from(new Set(productos.map((p) => String(p.categoriaId))));
  const [categorias, existencias] = await Promise.all([
    Categoria.find({ _id: { $in: categoriaIds } })
      .select('nombre')
      .lean(),
    sucursal
      ? Existencia.find({
          sucursalId: sucursal._id,
          productoId: { $in: productos.map((p) => p._id) },
        })
          .select('productoId cantidad reservada umbralMinimo')
          .lean()
      : Promise.resolve([]),
  ]);

  const categoriaNombrePorId = new Map(categorias.map((c) => [String(c._id), c.nombre]));
  const existenciaPorProducto = new Map(existencias.map((e) => [String(e.productoId), e]));

  const ofertas: OfertaCatalogoDTO[] = [];
  for (const p of productos) {
    const promo = mejorPromoPorProducto.get(String(p._id));
    if (!promo || promo.precioPromocional >= p.precio) continue;

    const existencia = existenciaPorProducto.get(String(p._id));
    const { disponible, estadoStock } = existencia
      ? calcularEstadoStock(existencia.cantidad, existencia.reservada ?? 0, existencia.umbralMinimo)
      : { disponible: 0, estadoStock: 'Agotado' as const };

    const imagenes = p.imagenes ?? [];
    ofertas.push({
      id: String(p._id),
      promocionId: promo.promocionId,
      nombre: p.nombre,
      presentacion: p.presentacion,
      categoriaId: String(p.categoriaId),
      categoriaNombre: categoriaNombrePorId.get(String(p.categoriaId)) ?? 'Medicamento',
      precioRegular: p.precio,
      precioPromocional: promo.precioPromocional,
      porcentajeDescuento: calcularPorcentajeAhorro(p.precio, promo.precioPromocional),
      fechaInicio: promo.fechaInicio.toISOString(),
      fechaFin: promo.fechaFin.toISOString(),
      condicionVenta: p.condicionVenta,
      imagen: imagenes[0] ?? null,
      imagenes,
      disponible,
      estadoStock,
    });
  }

  ofertas.sort(
    (a, b) =>
      b.porcentajeDescuento - a.porcentajeDescuento || a.nombre.localeCompare(b.nombre, 'es'),
  );

  return {
    sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
    ofertas,
  };
};

// ---------------------------------------------------------------------------
// HU-08 y HU-09: Detalle completo del producto + EventoConsulta
// ---------------------------------------------------------------------------

export const MAX_PRODUCTOS_RELACIONADOS = 5;

export type CriterioRelacion = 'COMPONENTE_ACTIVO' | 'CATEGORIA';

export interface ProductoRelacionadoDTO {
  id: string;
  nombre: string;
  presentacion: string;
  componentesActivos: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  condicionVenta: CondicionVenta;
  imagen: string | null;
  imagenes: string[];
  disponible: number;
  estadoStock: EstadoStock;
  criterioRelacion: CriterioRelacion;
}

export interface ProductosRelacionadosDTO {
  sucursal: { id: string; nombre: string };
  productoPrincipalAgotado: boolean;
  relacionados: ProductoRelacionadoDTO[];
}

const STOPWORDS_COMPONENTE = new Set([
  'para',
  'con',
  'sin',
  'cada',
  'tableta',
  'tabletas',
  'capsula',
  'capsulas',
  'jarabe',
  'frasco',
  'crema',
  'solucion',
  'oral',
  'acido',
  'oxido',
  'clorhidrato',
  'trihidrato',
  'dihidrato',
  'monohidrato',
  'etilico',
]);

export const extraerTokensComponenteActivo = (texto: string): string[] => {
  const limpio = normalizarTexto(texto)
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|ml|mcg|gr|g|ui|%)?\b/g, ' ')
    .replace(/[^a-z\s]/g, ' ');

  const tokens = limpio
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !STOPWORDS_COMPONENTE.has(t));

  return Array.from(new Set(tokens));
};

export interface ProductoDetalleDTO {
  id: string;
  nombre: string;
  descripcion: string;
  presentacion: string;
  componentesActivos: string;
  modoUso: string;
  contraindicaciones: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  precioVigente: number;
  condicionVenta: CondicionVenta;
  estado: EstadoProducto;
  imagenes: string[];
  disponible: number;
  estadoStock: EstadoStock;
}

/**
 * Devuelve la ficha técnica completa de un producto publicado junto con su precio vigente,
 * condición de venta (HU-09) y disponibilidad en la sucursal indicada, registrando
 * automáticamente un EventoConsulta (HU-08) para alimentar el reporte Top 10 (HU-20).
 */
export const getProductDetailByBranch = async (
  productId: string,
  branchId: string,
): Promise<ProductoDetalleDTO> => {
  const sucursal = await Sucursal.findOne({ _id: branchId, activa: true }).select('nombre').lean();
  if (!sucursal) {
    throw new AppError('Sucursal no encontrada.', 404);
  }

  const producto = await Producto.findOne({
    _id: productId,
    estado: EstadoProducto.PUBLICADO,
  })
    .select(
      'nombre descripcion presentacion componentesActivos modoUso contraindicaciones precio condicionVenta estado categoriaId imagenes',
    )
    .lean();

  if (!producto) {
    throw new AppError('Producto no encontrado.', 404);
  }

  const ahora = new Date();
  const [categoria, existencia, promociones] = await Promise.all([
    Categoria.findById(producto.categoriaId).select('nombre').lean(),
    Existencia.findOne({ productoId: producto._id, sucursalId: branchId })
      .select('cantidad reservada umbralMinimo')
      .lean(),
    Promocion.find({
      productoId: producto._id,
      activa: true,
      fechaInicio: { $lte: ahora },
      fechaFin: { $gte: ahora },
    })
      .select('precioPromocional')
      .lean(),
  ]);

  const { disponible, estadoStock } = existencia
    ? calcularEstadoStock(existencia.cantidad, existencia.reservada ?? 0, existencia.umbralMinimo)
    : { disponible: 0, estadoStock: 'Agotado' as const };

  let mejorPromo: number | null = null;
  for (const promo of promociones) {
    if (promo.precioPromocional < producto.precio) {
      if (mejorPromo === null || promo.precioPromocional < mejorPromo) {
        mejorPromo = promo.precioPromocional;
      }
    }
  }

  const precioPromocional = mejorPromo !== null ? Math.round(mejorPromo * 100) / 100 : null;
  const porcentajeDescuento =
    precioPromocional !== null
      ? Math.round(((producto.precio - precioPromocional) / producto.precio) * 100)
      : null;

  await EventoConsulta.create({
    productoId: producto._id,
    sucursalId: sucursal._id,
    fechaHora: ahora,
  });

  return {
    id: String(producto._id),
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    presentacion: producto.presentacion,
    componentesActivos: producto.componentesActivos,
    modoUso: producto.modoUso,
    contraindicaciones: producto.contraindicaciones,
    categoriaId: String(producto.categoriaId),
    categoriaNombre: categoria?.nombre ?? 'Sin categoría',
    precioRegular: producto.precio,
    precioPromocional,
    porcentajeDescuento,
    precioVigente: precioPromocional ?? producto.precio,
    condicionVenta: producto.condicionVenta,
    estado: producto.estado,
    imagenes: producto.imagenes ?? [],
    disponible,
    estadoStock,
  };
};

// ---------------------------------------------------------------------------
// HU-12: Productos relacionados (mismo componente activo o categoría)
// ---------------------------------------------------------------------------

/**
 * Devuelve hasta 5 productos publicados alternativos al producto indicado,
 * excluyendo el producto actual, basados en mismo componente activo o misma
 * categoría y priorizando aquellos con existencias disponibles en la sucursal.
 */
export const listRelatedProductsByBranch = async (
  productId: string,
  branchId: string,
): Promise<ProductosRelacionadosDTO> => {
  const sucursal = await Sucursal.findOne({ _id: branchId, activa: true }).select('nombre').lean();
  if (!sucursal) {
    throw new AppError('Sucursal no encontrada.', 404);
  }

  const productoPrincipal = await Producto.findOne({
    _id: productId,
    estado: EstadoProducto.PUBLICADO,
  })
    .select('nombre componentesActivos categoriaId')
    .lean();

  if (!productoPrincipal) {
    throw new AppError('Producto no encontrado.', 404);
  }

  const [existenciaPrincipal, categoriaPrincipal] = await Promise.all([
    Existencia.findOne({ productoId: productoPrincipal._id, sucursalId: branchId })
      .select('cantidad reservada umbralMinimo')
      .lean(),
    Categoria.findById(productoPrincipal.categoriaId)
      .select('nombre categoriaPadreId')
      .lean(),
  ]);

  const stockPrincipal = existenciaPrincipal
    ? calcularEstadoStock(
        existenciaPrincipal.cantidad,
        existenciaPrincipal.reservada ?? 0,
        existenciaPrincipal.umbralMinimo,
      )
    : { disponible: 0, estadoStock: 'Agotado' as const };

  // Categorías relacionadas: la propia categoría + familia (padre e hijas/hermanas activas)
  const categoriaPrincipalId = String(productoPrincipal.categoriaId);
  const familyCategoryIds = new Set<string>([categoriaPrincipalId]);

  const rootCategoryId = categoriaPrincipal?.categoriaPadreId
    ? String(categoriaPrincipal.categoriaPadreId)
    : categoriaPrincipalId;

  if (rootCategoryId !== categoriaPrincipalId) {
    familyCategoryIds.add(rootCategoryId);
  }

  const subcategoriasQuery = Categoria.find({
    categoriaPadreId: rootCategoryId,
    activa: true,
  });
  const subcategorias = subcategoriasQuery
    ? await subcategoriasQuery.select('_id').lean()
    : [];
  for (const sub of subcategorias) {
    familyCategoryIds.add(String(sub._id));
  }

  const tokensComponente = extraerTokensComponenteActivo(productoPrincipal.componentesActivos);
  const orConditions: Record<string, unknown>[] = [
    { categoriaId: { $in: Array.from(familyCategoryIds) } },
  ];

  for (const token of tokensComponente) {
    orConditions.push({
      componentesActivos: construirPatronBusqueda(token),
    });
  }

  const candidatos = await Producto.find({
    _id: { $ne: productoPrincipal._id },
    estado: EstadoProducto.PUBLICADO,
    $or: orConditions,
  })
    .select('nombre presentacion componentesActivos precio condicionVenta categoriaId imagenes')
    .lean();

  if (candidatos.length === 0) {
    return {
      sucursal: { id: String(sucursal._id), nombre: sucursal.nombre },
      productoPrincipalAgotado: stockPrincipal.estadoStock === 'Agotado',
      relacionados: [],
    };
  }

  const candidateIds = candidatos.map((c) => c._id);
  const candidateCatIds = Array.from(new Set(candidatos.map((c) => String(c.categoriaId))));
  const ahora = new Date();

  const [existencias, categorias, promocionesPorProducto] = await Promise.all([
    Existencia.find({
      sucursalId: branchId,
      productoId: { $in: candidateIds },
    })
      .select('productoId cantidad reservada umbralMinimo')
      .lean(),
    Categoria.find({ _id: { $in: candidateCatIds } })
      .select('nombre')
      .lean(),
    obtenerMejoresPromocionesPorProducto(candidateIds, ahora),
  ]);

  const existenciaPorProducto = new Map(existencias.map((e) => [String(e.productoId), e]));
  const categoriaNombrePorId = new Map(categorias.map((c) => [String(c._id), c.nombre]));
  const tokensPrincipalSet = new Set(tokensComponente);

  const puntuados = candidatos.map((candidato) => {
    const tokensCandidato = extraerTokensComponenteActivo(candidato.componentesActivos);
    const coincideComponente =
      tokensPrincipalSet.size > 0 && tokensCandidato.some((t) => tokensPrincipalSet.has(t));
    const mismaCategoriaExacta = String(candidato.categoriaId) === categoriaPrincipalId;

    const existencia = existenciaPorProducto.get(String(candidato._id));
    const { disponible, estadoStock } = existencia
      ? calcularEstadoStock(existencia.cantidad, existencia.reservada ?? 0, existencia.umbralMinimo)
      : { disponible: 0, estadoStock: 'Agotado' as const };

    const promo = promocionesPorProducto.get(String(candidato._id));
    const tienePromoValida = Boolean(promo && promo.precioPromocional < candidato.precio);
    const precioPromocional = tienePromoValida ? promo!.precioPromocional : null;
    const porcentajeDescuento =
      precioPromocional !== null
        ? calcularPorcentajeAhorro(candidato.precio, precioPromocional)
        : null;

    const imagenes = candidato.imagenes ?? [];

    const dto: ProductoRelacionadoDTO = {
      id: String(candidato._id),
      nombre: candidato.nombre,
      presentacion: candidato.presentacion,
      componentesActivos: candidato.componentesActivos,
      categoriaId: String(candidato.categoriaId),
      categoriaNombre: categoriaNombrePorId.get(String(candidato.categoriaId)) ?? 'Medicamento',
      precioRegular: candidato.precio,
      precioPromocional,
      porcentajeDescuento,
      condicionVenta: candidato.condicionVenta,
      imagen: imagenes[0] ?? null,
      imagenes,
      disponible,
      estadoStock,
      criterioRelacion: coincideComponente ? 'COMPONENTE_ACTIVO' : 'CATEGORIA',
    };

    return {
      dto,
      tieneStock: disponible > 0 ? 1 : 0,
      coincideComponente: coincideComponente ? 1 : 0,
      mismaCategoriaExacta: mismaCategoriaExacta ? 1 : 0,
    };
  });

  puntuados.sort(
    (a, b) =>
      b.tieneStock - a.tieneStock ||
      b.coincideComponente - a.coincideComponente ||
      b.mismaCategoriaExacta - a.mismaCategoriaExacta ||
      b.dto.disponible - a.dto.disponible ||
      a.dto.nombre.localeCompare(b.dto.nombre, 'es'),
  );

  return {
    sucursal: { id: String(sucursal._id), nombre: sucursal.nombre },
    productoPrincipalAgotado: stockPrincipal.estadoStock === 'Agotado',
    relacionados: puntuados.slice(0, MAX_PRODUCTOS_RELACIONADOS).map((item) => item.dto),
  };
};

// ---------------------------------------------------------------------------
// HU-13: Favoritos del cliente autenticado (persistentes en MongoDB)
// ---------------------------------------------------------------------------

export interface FavoritoProductoDTO {
  id: string;
  nombre: string;
  presentacion: string;
  categoriaId: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  condicionVenta: CondicionVenta;
  imagen: string | null;
  imagenes: string[];
  disponible: number;
  estadoStock: EstadoStock;
  fechaAgregado: string;
}

export interface FavoritosClienteDTO {
  sucursal: { id: string; nombre: string } | null;
  favoritos: FavoritoProductoDTO[];
}

export const listClientFavorites = async (
  clienteId: string,
  branchId?: string,
): Promise<FavoritosClienteDTO> => {
  let sucursal: { _id: unknown; nombre: string } | null = null;

  if (branchId) {
    sucursal = await Sucursal.findOne({ _id: branchId, activa: true }).select('nombre').lean();
    if (!sucursal) {
      throw new AppError('Sucursal no encontrada.', 404);
    }
  } else {
    sucursal = await Sucursal.findOne({ activa: true }).sort({ nombre: 1 }).select('nombre').lean();
  }

  const registros = await Favorito.find({ clienteId })
    .sort({ fechaAgregado: -1 })
    .select('productoId fechaAgregado')
    .lean();

  if (registros.length === 0) {
    return {
      sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
      favoritos: [],
    };
  }

  const productIds = registros.map((r) => r.productoId);
  const productos = await Producto.find({
    _id: { $in: productIds },
    estado: EstadoProducto.PUBLICADO,
  })
    .select('nombre presentacion precio condicionVenta categoriaId imagenes')
    .lean();

  if (productos.length === 0) {
    return {
      sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
      favoritos: [],
    };
  }

  const productoPorId = new Map(productos.map((p) => [String(p._id), p]));
  const categoriaIds = Array.from(new Set(productos.map((p) => String(p.categoriaId))));
  const ahora = new Date();

  const [categorias, existencias, promocionesPorProducto] = await Promise.all([
    Categoria.find({ _id: { $in: categoriaIds } })
      .select('nombre')
      .lean(),
    sucursal
      ? Existencia.find({
          sucursalId: sucursal._id,
          productoId: { $in: productos.map((p) => p._id) },
        })
          .select('productoId cantidad reservada umbralMinimo')
          .lean()
      : Promise.resolve([]),
    obtenerMejoresPromocionesPorProducto(
      productos.map((p) => p._id),
      ahora,
    ),
  ]);

  const categoriaNombrePorId = new Map(categorias.map((c) => [String(c._id), c.nombre]));
  const existenciaPorProducto = new Map(existencias.map((e) => [String(e.productoId), e]));

  const favoritos: FavoritoProductoDTO[] = [];
  for (const reg of registros) {
    const p = productoPorId.get(String(reg.productoId));
    if (!p) continue;

    const existencia = existenciaPorProducto.get(String(p._id));
    const { disponible, estadoStock } = existencia
      ? calcularEstadoStock(existencia.cantidad, existencia.reservada ?? 0, existencia.umbralMinimo)
      : { disponible: 0, estadoStock: 'Agotado' as const };

    const promo = promocionesPorProducto.get(String(p._id));
    const tienePromoValida = Boolean(promo && promo.precioPromocional < p.precio);
    const precioPromocional = tienePromoValida ? promo!.precioPromocional : null;
    const porcentajeDescuento =
      precioPromocional !== null ? calcularPorcentajeAhorro(p.precio, precioPromocional) : null;

    const imagenes = p.imagenes ?? [];
    favoritos.push({
      id: String(p._id),
      nombre: p.nombre,
      presentacion: p.presentacion,
      categoriaId: String(p.categoriaId),
      categoriaNombre: categoriaNombrePorId.get(String(p.categoriaId)) ?? 'Medicamento',
      precioRegular: p.precio,
      precioPromocional,
      porcentajeDescuento,
      condicionVenta: p.condicionVenta,
      imagen: imagenes[0] ?? null,
      imagenes,
      disponible,
      estadoStock,
      fechaAgregado: new Date(reg.fechaAgregado).toISOString(),
    });
  }

  return {
    sucursal: sucursal ? { id: String(sucursal._id), nombre: sucursal.nombre } : null,
    favoritos,
  };
};

export const addClientFavorite = async (
  clienteId: string,
  productId: string,
): Promise<{ message: string; productoId: string; esFavorito: boolean }> => {
  const producto = await Producto.findOne({
    _id: productId,
    estado: EstadoProducto.PUBLICADO,
  })
    .select('_id')
    .lean();

  if (!producto) {
    throw new AppError('Producto no encontrado.', 404);
  }

  try {
    await Favorito.findOneAndUpdate(
      { clienteId, productoId: producto._id },
      {
        $setOnInsert: {
          clienteId,
          productoId: producto._id,
          fechaAgregado: new Date(),
        },
      },
      { upsert: true, new: true },
    );
  } catch (err) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code !== 11000) {
      throw err;
    }
  }

  return {
    message: 'Producto agregado a tus favoritos.',
    productoId: String(producto._id),
    esFavorito: true,
  };
};

export const removeClientFavorite = async (
  clienteId: string,
  productId: string,
): Promise<{ message: string; productoId: string; esFavorito: boolean }> => {
  await Favorito.deleteOne({ clienteId, productoId: productId });

  return {
    message: 'Producto eliminado de tus favoritos.',
    productoId: productId,
    esFavorito: false,
  };
};
