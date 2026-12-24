/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Địa chỉ API; để trống = cùng địa chỉ với trang web */
  readonly VITE_API_BASE_URL?: string
  /** Tự đăng xuất sau N phút không thao tác (0 = tắt) */
  readonly VITE_IDLE_TIMEOUT_MINUTES?: string
  readonly VITE_APP_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
