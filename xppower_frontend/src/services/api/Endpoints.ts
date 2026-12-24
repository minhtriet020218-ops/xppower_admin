export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/api/v1/auth/login',
    LOGOUT: '/api/v1/auth/logout',
    ME: '/api/v1/auth/me',
    CHANGE_PASSWORD: '/api/v1/auth/change-password',
  },
  DASHBOARD: {
    GET_STATS: '/api/v1/dashboard/stats',
  },
  ASSETS: {
    GET_LIST: '/api/v1/assets',
    GET_BY_ID: (id: string) => `/api/v1/assets/${id}`,
    HISTORY: (id: string) => `/api/v1/assets/${id}/history`,
    IMPORT: '/api/v1/assets/import',
    HANDOVER: '/api/v1/assets/handover',
    RECALL: '/api/v1/assets/recall',
  },
  STAFF: {
    LIST: '/api/v1/staff',
    BY_ID: (id: string) => `/api/v1/staff/${id}`,
    IMPORT: '/api/v1/staff/import',
  },
  USERS: {
    LIST: '/api/v1/users',
    BY_ID: (id: string) => `/api/v1/users/${id}`,
  },
  AUDIT: '/api/v1/audit-logs',
  PERSONAL: {
    ME: '/api/v1/personal/me',
    ASSETS: '/api/v1/personal/assets',
    ATTENDANCE: '/api/v1/personal/attendance', // GET ?month=YYYY-MM
    LEAVE: '/api/v1/personal/leave-requests', // GET, POST, DELETE /:id
    SHIFT_CHANGE: '/api/v1/personal/shift-changes', // GET, POST
    MEAL_ORDERS: '/api/v1/personal/meal-orders', // GET, POST, DELETE /:date
  },
  ATTENDANCE: {
    STATUS: '/api/v1/attendance/status',
    REGISTER_OPTIONS: '/api/v1/attendance/passkey/register/options',
    REGISTER_VERIFY: '/api/v1/attendance/passkey/register/verify',
    PUNCH_OPTIONS: '/api/v1/attendance/punch/options',
    PUNCH_VERIFY: '/api/v1/attendance/punch/verify',
    MY_PASSKEY: (id: string) => `/api/v1/attendance/my-passkeys/${id}`,
    RESET_USER: (username: string) => `/api/v1/attendance/passkeys/${encodeURIComponent(username)}`,
  },
  HRM: {
    STATS: '/api/v1/hrm/stats',
    PENDING: '/api/v1/hrm/pending-counts',
    LEAVE: '/api/v1/hrm/leave-requests',
    SHIFT: '/api/v1/hrm/shift-changes',
    ATTENDANCE: '/api/v1/hrm/attendance',
    ATTENDANCE_LOGS: '/api/v1/hrm/attendance/logs',
    MANUAL_PUNCH: '/api/v1/hrm/attendance/manual',
    REPORT: '/api/v1/hrm/reports/attendance',
  },
  CANTEEN: {
    CONFIG: '/api/v1/canteen/config',
    DEADLINE: (shift: string) => `/api/v1/canteen/deadlines/${encodeURIComponent(shift)}`,
    DISHES: '/api/v1/canteen/dishes',
    MENUS: '/api/v1/canteen/menus',
    GUESTS: '/api/v1/canteen/guests',
    REPORT: '/api/v1/canteen/report',
    LOOKUP: '/api/v1/canteen/orders/lookup',
    SERVE: '/api/v1/canteen/orders/serve',
  },
  PRODUCTIONS: {
    STATS: '/api/v1/productions/stats',
    MAP: '/api/v1/productions/map',
    LINES: '/api/v1/productions/lines',
    ASSETS: '/api/v1/productions/assets',
  },
} as const;
