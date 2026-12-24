export interface AssetDTO {
  id: string;
  itAssetCode: string;
  hostname: string;
  category: string;
  product: string;
  productionLine: string;
  financeAssetCode: string;
  poInvoice: string;
  serialNumber: string;
  macAddressWireless: string;
  macAddressLan: string;
  ipAddress: string;
  computerDescription: string;
  assetStatus: 'In Stock' | 'In Use'| 'Damaged' | 'Không xác định' | 'Write off' | 'Retired' | 'Backup';
  staffCode: string;
  assignedTo?: string;
  mailUser?: string;
  department?: string;
  managedBy?: string;
  managedByGroup?: string;
  purchaseDate?: string;
  note?: string;
  /** Đường dẫn tương đối do server trả về, ví dụ /uploads/xxxx.jpg */
  imageUrl?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type AssetStatusValue = AssetDTO['assetStatus'];

export const ASSET_STATUSES: AssetStatusValue[] = ['In Stock', 'In Use', 'Damaged', 'Không xác định', 'Write off', 'Retired', 'Backup'];

/** Một dòng nhật ký hệ thống (lịch sử tài sản, Cài đặt > Lịch sử hệ thống) */
export interface AuditLogDTO {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string | null;
  summary: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

/** Kết quả import CSV */
export interface ImportResultDTO<T> {
  created: number;
  updated: number;
  skipped: number;
  errors: { line: number; code?: string; message: string }[];
  items: T[];
}

/** @deprecated Bộ lọc chạy trên trình duyệt (utils/assetSearch.ts) */
export interface AssetFilterParams {
  searchField?: string;
  keyword?: string;
  fromDate?: string;
  toDate?: string;
}
