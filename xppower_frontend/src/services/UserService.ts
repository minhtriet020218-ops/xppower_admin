import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';
import type { AuditLogDTO } from '../dtos/AssetDTO';

export interface TabPermission {
  tabName: string;
  permission: 'View + Edit' | 'View only' | 'Không được phép';
}

export interface UserDTO {
  id: string;
  username: string;
  fullName: string;
  email: string;
  department: string;
  role: 'ADMIN' | 'USER';
  status: 'Hoạt động' | 'Đã khóa';
  permissions: TabPermission[];
  password?: string;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

export interface AuditQuery {
  entity?: string;
  action?: string;
  actor?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export class UserService {
  static getUsers(): Promise<UserDTO[]> {
    return AxiosClient.get<UserDTO[]>(API_ENDPOINTS.USERS.LIST);
  }

  static createUser(data: Omit<UserDTO, 'id'>): Promise<UserDTO> {
    return AxiosClient.post<UserDTO>(API_ENDPOINTS.USERS.LIST, data);
  }

  static updateUser(id: string, data: Partial<UserDTO>): Promise<UserDTO> {
    return AxiosClient.put<UserDTO>(API_ENDPOINTS.USERS.BY_ID(id), data);
  }

  static async deleteUser(id: string): Promise<void> {
    await AxiosClient.delete(API_ENDPOINTS.USERS.BY_ID(id));
  }

  /** Xoá toàn bộ vân tay đã đăng ký của 1 user (đổi / mất điện thoại) */
  static resetPasskeys(username: string): Promise<{ message: string; removed: number }> {
    return AxiosClient.delete(API_ENDPOINTS.ATTENDANCE.RESET_USER(username));
  }

  static getAuditLogs(query: AuditQuery): Promise<{ total: number; items: AuditLogDTO[] }> {
    return AxiosClient.get(API_ENDPOINTS.AUDIT, { ...query });
  }
}
