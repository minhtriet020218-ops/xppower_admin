import { type LoginRequestDTO } from '../dtos/AuthDTO';
import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';
import { SessionStore, type Session } from './SessionStore';
import type { TabPermission } from './UserService';

export interface LoginResponse {
  token: string;
  expiresAt?: string;
  remember?: boolean;
  username: string;
  fullName: string;
  role: 'ADMIN' | 'USER';
  permissions: TabPermission[];
}

interface MeResponse {
  username: string;
  fullName: string;
  role: 'ADMIN' | 'USER';
  permissions: TabPermission[];
}

export class AuthService {
  static async login(loginDto: LoginRequestDTO): Promise<LoginResponse> {
    const response = await AxiosClient.post<LoginResponse>(API_ENDPOINTS.AUTH.LOGIN, {
      username: loginDto.username,
      password: loginDto.passwordHash,
      rememberMe: loginDto.rememberMe,
    });
    if (!response?.token) throw new Error('Máy chủ không trả về phiên đăng nhập.');

    // Không tick "Ghi nhớ": lưu sessionStorage => TẮT TRÌNH DUYỆT LÀ TỰ ĐĂNG XUẤT (như bản cũ)
    SessionStore.set({
      token: response.token,
      username: response.username,
      fullName: response.fullName || response.username,
      role: response.role,
      permissions: response.permissions ?? [],
      remember: loginDto.rememberMe,
      expiresAt: response.expiresAt,
    });
    return response;
  }

  /** Đọc lại quyền / họ tên từ server (admin vừa đổi quyền thì không cần đăng nhập lại) */
  static async refreshSession(): Promise<Session | null> {
    const me = await AxiosClient.get<MeResponse>(API_ENDPOINTS.AUTH.ME);
    SessionStore.patch({ username: me.username, fullName: me.fullName, role: me.role, permissions: me.permissions ?? [] });
    return SessionStore.get();
  }

  static async changePassword(currentPassword: string, newPassword: string): Promise<string> {
    const s = SessionStore.get();
    const res = await AxiosClient.post<LoginResponse & { message: string }>(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, {
      currentPassword, newPassword, rememberMe: s?.remember ?? false,
    });
    // Server cấp token mới (token cũ đã bị vô hiệu)
    if (s && res.token) SessionStore.set({ ...s, token: res.token, expiresAt: res.expiresAt });
    return res.message;
  }

  static logout(): void {
    const token = SessionStore.getToken();
    if (token) AxiosClient.post(API_ENDPOINTS.AUTH.LOGOUT).catch(() => { /* không quan trọng */ });
    SessionStore.clear();
  }

  static isAuthenticated(): boolean {
    return !!SessionStore.getToken();
  }

  static getSession(): Session | null {
    return SessionStore.get();
  }
}
