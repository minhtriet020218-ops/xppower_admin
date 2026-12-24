import { APP_CONFIG } from '../../config';
import { SessionStore } from '../SessionStore';

export interface HttpResponse<T> {
  data: T;
  status: number;
  message?: string;
}

/** Lỗi API kèm mã HTTP và thông báo tiếng Việt do server trả về */
export class ApiError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/** Phát ra khi server trả 401 (token hết hạn, bị khoá, đổi mật khẩu ở thiết bị khác) */
export const SESSION_EXPIRED_EVENT = 'xp:session-expired';

type Query = Record<string, string | number | boolean | null | undefined>;

const FALLBACK_MESSAGES: Record<number, string> = {
  0: 'Không kết nối được máy chủ. Kiểm tra mạng hoặc backend đã chạy chưa.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu.',
  413: 'Dữ liệu gửi lên quá lớn.',
  429: 'Thao tác quá nhiều lần, vui lòng thử lại sau.',
  500: 'Lỗi hệ thống, vui lòng thử lại sau.',
  502: 'Không kết nối được backend (proxy báo lỗi).',
  503: 'Máy chủ đang tạm ngưng dịch vụ.',
};

/**
 * Client gọi API dùng fetch (tên lớp giữ nguyên như bản cũ để không phải sửa nơi gọi).
 * - Địa chỉ API lấy từ VITE_API_BASE_URL, mặc định cùng địa chỉ với trang web.
 * - Lỗi luôn ném ApiError với thông báo của server (vd: "Mã tài sản đã tồn tại").
 */
export class AxiosClient {
  private static baseUrl = APP_CONFIG.apiBaseUrl;

  private static buildUrl(endpoint: string, params?: Query): string {
    const query = params
      ? new URLSearchParams(
          Object.entries(params)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => [k, String(v)]),
        ).toString()
      : '';
    return `${this.baseUrl}${endpoint}${query ? `?${query}` : ''}`;
  }

  private static async request<T>(
    method: string,
    endpoint: string,
    options: { params?: Query; body?: unknown; form?: FormData; signal?: AbortSignal } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = SessionStore.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await fetch(this.buildUrl(endpoint, options.params), {
        method,
        headers,
        // multipart: không tự set Content-Type để trình duyệt thêm boundary
        body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
        signal: options.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new ApiError(0, FALLBACK_MESSAGES[0]);
    }

    const text = await response.text();
    let data: unknown = undefined;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }

    if (!response.ok) {
      const serverMessage = data && typeof data === 'object' && 'message' in data ? String((data as { message: unknown }).message) : '';
      if (response.status === 401 && token && !endpoint.endsWith('/auth/login')) {
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: serverMessage }));
      }
      throw new ApiError(
        response.status,
        serverMessage || FALLBACK_MESSAGES[response.status] || `Lỗi máy chủ (${response.status}).`,
        data,
      );
    }
    return (data ?? ({} as T)) as T;
  }

  static get<T>(endpoint: string, params?: Query, signal?: AbortSignal): Promise<T> {
    return this.request<T>('GET', endpoint, { params, signal });
  }

  static post<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', endpoint, { body: body ?? {} });
  }

  static put<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>('PUT', endpoint, { body });
  }

  static patch<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', endpoint, { body });
  }

  static delete<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>('DELETE', endpoint, { body });
  }

  /** Gửi multipart/form-data (kèm file ảnh) */
  static postForm<T>(endpoint: string, form: FormData): Promise<T> {
    return this.request<T>('POST', endpoint, { form });
  }

  static putForm<T>(endpoint: string, form: FormData): Promise<T> {
    return this.request<T>('PUT', endpoint, { form });
  }

  /** Ghép đường dẫn tương đối của server (vd /uploads/a.jpg) thành URL đầy đủ để hiển thị trong <img>. */
  static resolveUrl(path?: string | null): string {
    if (!path) return '';
    return /^https?:\/\//i.test(path) ? path : `${this.baseUrl}${path}`;
  }
}

/** Lấy thông báo lỗi để hiển thị cho người dùng */
export const errorMessage = (err: unknown, fallback = 'Đã có lỗi xảy ra, vui lòng thử lại.'): string =>
  err instanceof Error && err.message ? err.message : fallback;
