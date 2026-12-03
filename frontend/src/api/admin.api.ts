import { http } from './http';
import type { BranchDTO, EstadoCuenta, Rol, UserDTO } from '../types';

export interface AdminUserDTO extends UserDTO {
  sucursalNombre: string | null;
  createdAt: string;
}

export interface ListUsersFilters {
  rol?: Rol;
  estado?: EstadoCuenta;
}

export interface CreateInternalUserPayload {
  nombre: string;
  correo: string;
  telefono: string;
  contrasena: string;
  rol: Rol.EMPLEADO | Rol.PROPIETARIO;
  sucursalId?: string | null;
  codigoEmpleado?: string | null;
}

export interface CreateBranchPayload {
  nombre: string;
  direccion: string;
  municipio: string;
  telefono: string;
  horario: string;
  latitud?: number | null;
  longitud?: number | null;
  activa?: boolean;
}

export type UpdateBranchPayload = Partial<CreateBranchPayload>;

export const getAdminUsersRequest = async (
  filters?: ListUsersFilters,
): Promise<{ users: AdminUserDTO[] }> => {
  const { data } = await http.get<{ users: AdminUserDTO[] }>('/admin/users', {
    params: filters,
  });
  return data;
};

export const createInternalUserRequest = async (
  payload: CreateInternalUserPayload,
): Promise<{ message: string; user: AdminUserDTO }> => {
  const { data } = await http.post<{ message: string; user: AdminUserDTO }>(
    '/admin/users',
    payload,
  );
  return data;
};

export const updateUserStatusRequest = async (
  userId: string,
  estado: EstadoCuenta.ACTIVA | EstadoCuenta.DESACTIVADA,
): Promise<{ message: string; user: AdminUserDTO }> => {
  const { data } = await http.patch<{ message: string; user: AdminUserDTO }>(
    `/admin/users/${userId}/status`,
    { estado },
  );
  return data;
};

export const getAdminBranchesRequest = async (): Promise<{ branches: BranchDTO[] }> => {
  const { data } = await http.get<{ branches: BranchDTO[] }>('/admin/branches');
  return data;
};

export const createBranchRequest = async (
  payload: CreateBranchPayload,
): Promise<{ message: string; branch: BranchDTO }> => {
  const { data } = await http.post<{ message: string; branch: BranchDTO }>(
    '/admin/branches',
    payload,
  );
  return data;
};

export const updateBranchRequest = async (
  branchId: string,
  payload: UpdateBranchPayload,
): Promise<{ message: string; branch: BranchDTO }> => {
  const { data } = await http.patch<{ message: string; branch: BranchDTO }>(
    `/admin/branches/${branchId}`,
    payload,
  );
  return data;
};
