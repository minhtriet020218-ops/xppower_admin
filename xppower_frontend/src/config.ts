/**
 * Cấu hình frontend lấy từ biến môi trường Vite (file .env / .env.local, xem .env.example).
 * Trước đây địa chỉ API bị ghi cứng `${hostname}:8080` nên chạy qua HTTPS/cloudflared (cổng 443) bị gọi sai cổng.
 */
const trimSlash = (s: string) => s.replace(/\/+$/, '');

const idle = Number(import.meta.env.VITE_IDLE_TIMEOUT_MINUTES ?? 10);

export const APP_CONFIG = {
  /** '' = cùng địa chỉ với trang web (dev: qua proxy của Vite; build: backend phục vụ cùng cổng) */
  apiBaseUrl: trimSlash(import.meta.env.VITE_API_BASE_URL?.trim() || ''),
  idleTimeoutMs: Number.isFinite(idle) && idle > 0 ? idle * 60 * 1000 : 0,
  appName: import.meta.env.VITE_APP_NAME?.trim() || 'XP Power Asset Management',
} as const;
