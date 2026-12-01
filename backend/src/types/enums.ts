// Enumeraciones exactas del dominio (Figuras 1, 2 y 3 del Laboratorio 3 corregido)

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
