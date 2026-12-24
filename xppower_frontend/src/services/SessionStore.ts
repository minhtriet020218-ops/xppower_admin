import type { TabPermission } from './UserService';

export interface Session {
  token: string;
  username: string;
  fullName: string;
  role: 'ADMIN' | 'USER';
  permissions: TabPermission[];
  /** true = lưu ở localStorage (giữ đăng nhập khi đóng trình duyệt) */
  remember: boolean;
  expiresAt?: string;
}

const KEY = 'xp.session';
// Khoá của bản cũ — xoá khi đăng xuất để không còn rác
const LEGACY_KEYS = ['accessToken', 'username', 'token', 'user', 'csrfToken'];

const safe = <T>(fn: () => T, fallback: T): T => {
  try { return fn(); } catch { return fallback; }
};

const read = (storage: Storage): Session | null => safe(() => {
  const raw = storage.getItem(KEY);
  if (!raw) return null;
  const s = JSON.parse(raw) as Session;
  if (!s?.token || !s.username) return null;
  if (s.expiresAt && Date.parse(s.expiresAt) <= Date.now()) {
    storage.removeItem(KEY);
    return null;
  }
  return s;
}, null);

let cache: Session | null | undefined;

/** Lưu phiên đăng nhập: sessionStorage (tắt trình duyệt là đăng xuất) hoặc localStorage khi "Ghi nhớ đăng nhập" */
export const SessionStore = {
  get(): Session | null {
    if (cache === undefined) cache = read(sessionStorage) ?? read(localStorage);
    if (cache?.expiresAt && Date.parse(cache.expiresAt) <= Date.now()) this.clear();
    return cache ?? null;
  },

  getToken(): string | null {
    return this.get()?.token ?? null;
  },

  set(session: Session): void {
    cache = session;
    safe(() => {
      (session.remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session));
      (session.remember ? sessionStorage : localStorage).removeItem(KEY);
    }, undefined);
  },

  /** Cập nhật một phần (vd quyền đọc lại từ server) */
  patch(changes: Partial<Session>): void {
    const s = this.get();
    if (s) this.set({ ...s, ...changes });
  },

  clear(): void {
    cache = null;
    safe(() => {
      sessionStorage.removeItem(KEY);
      localStorage.removeItem(KEY);
      LEGACY_KEYS.forEach((k) => { sessionStorage.removeItem(k); localStorage.removeItem(k); });
    }, undefined);
  },
};
