// Enumeraciones y contratos DTO compartidos en el frontend

export enum Rol {
  CLIENTE = 'CLIENTE',
  EMPLEADO = 'EMPLEADO',
  PROPIETARIO = 'PROPIETARIO',
  ADMIN_SISTEMA = 'ADMIN_SISTEMA',
}

export enum EstadoCuenta {
  PENDIENTE_CONFIRMACION = 'PENDIENTE_CONFIRMACION',
  ACTIVA = 'ACTIVA',
  BLOQUEADA = 'BLOQUEADA',
  DESACTIVADA = 'DESACTIVADA',
}

export enum TipoToken {
  CONFIRMACION = 'CONFIRMACION',
  RECUPERACION = 'RECUPERACION',
}

export enum CondicionVenta {
  VENTA_LIBRE = 'VENTA_LIBRE',
  REQUIERE_RECETA = 'REQUIERE_RECETA',
}

export enum EstadoProducto {
  BORRADOR = 'BORRADOR',
  PUBLICADO = 'PUBLICADO',
  INACTIVO = 'INACTIVO',
}

export enum TipoMovimiento {
  ENTRADA = 'ENTRADA',
  AJUSTE = 'AJUSTE',
}

export enum EstadoAlerta {
  PENDIENTE = 'PENDIENTE',
  ATENDIDA = 'ATENDIDA',
}

export enum EstadoPedido {
  PENDIENTE = 'PENDIENTE',
  EN_PREPARACION = 'EN_PREPARACION',
  LISTO_PARA_RETIRO = 'LISTO_PARA_RETIRO',
  ENTREGADO = 'ENTREGADO',
  CANCELADO = 'CANCELADO',
}

export enum CanalNotificacion {
  CORREO = 'CORREO',
  SISTEMA = 'SISTEMA',
}

export interface UserDTO {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: Rol;
  estado: EstadoCuenta;
  sucursalId: string | null;
  codigoEmpleado: string | null;
}

export interface AuthResponseDTO {
  message: string;
  token: string;
  user: UserDTO;
}

export interface BranchDTO {
  id: string;
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud: number | null;
  longitud: number | null;
  activa: boolean;
  abierta?: boolean | null;
  distanciaKm?: number | null;
}

export interface CategoryDTO {
  id: string;
  nombre: string;
  categoriaPadreId: string | null;
  subcategorias?: CategoryDTO[];
}

export interface ProductCardDTO {
  id: string;
  nombre: string;
  presentacion: string;
  categoriaNombre: string;
  precioRegular: number;
  precioPromocional: number | null;
  porcentajeDescuento: number | null;
  condicionVenta: CondicionVenta;
  disponible: number;
  estadoStock: 'DISPONIBLE' | 'POCAS_UNIDADES' | 'AGOTADO';
  imagenes: string[];
}

export interface ProductDetailDTO extends ProductCardDTO {
  descripcion: string;
  componentesActivos: string;
  modoUso: string;
  contraindicaciones: string;
  estado: EstadoProducto;
}

export interface CartItemDTO {
  productoId: string;
  nombre: string;
  presentacion: string;
  precioUnitario: number;
  cantidad: number;
  subtotal: number;
  disponible: number;
  requiereAjuste?: boolean;
}

export interface CartDTO {
  sucursalId: string;
  sucursalNombre?: string;
  items: CartItemDTO[];
  total: number;
  tieneAjustesPendientes?: boolean;
  fechaActualizacion: string;
}

export interface OrderItemDTO {
  productoId: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface OrderDTO {
  id: string;
  numero: string;
  clienteId: string;
  sucursalId: string;
  sucursalNombre?: string;
  empleadoId: string | null;
  fecha: string;
  estado: EstadoPedido;
  items: OrderItemDTO[];
  total: number;
  fechaLimiteRetiro: string | null;
  motivoCancelacion: string | null;
}

export interface NotificationDTO {
  id: string;
  pedidoId: string;
  fecha: string;
  canal: CanalNotificacion;
  mensaje: string;
  leida: boolean;
}

export interface AlertDTO {
  id: string;
  existenciaId: string;
  productoId: string;
  productoNombre: string;
  sucursalId: string;
  disponible: number;
  umbralMinimo: number;
  fechaCreacion: string;
  estado: EstadoAlerta;
}

export interface PromotionDTO {
  id: string;
  productoId: string;
  productoNombre?: string;
  precioRegular?: number;
  precioPromocional: number;
  fechaInicio: string;
  fechaFin: string;
  activa: boolean;
}

export interface TopReportItemDTO {
  productoId: string;
  productoNombre: string;
  categoriaNombre: string;
  totalConsultas: number;
}
