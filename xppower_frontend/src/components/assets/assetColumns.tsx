import type { AssetDTO } from '../../dtos/AssetDTO';
import { displayDate } from '../../utils/personalDate';

export interface AssetColumn {
  key: keyof AssetDTO;
  label: string;
  /** Nhãn cột khi xuất / nhập CSV (giữ đúng như bản cũ để file cũ import lại được) */
  csv: string;
  wide?: number;
}

/** Thứ tự cột = thứ tự CSV xuất ra (khớp file xuất của bản cũ) */
export const ASSET_COLUMNS: AssetColumn[] = [
  { key: 'itAssetCode', label: 'IT ASSET-CODE', csv: 'IT ASSET-CODE' },
  { key: 'hostname', label: 'Hostname', csv: 'Hostname' },
  { key: 'category', label: 'Category', csv: 'Category' },
  { key: 'product', label: 'Product', csv: 'Product' },
  { key: 'productionLine', label: 'Production Line', csv: 'Production Line' },
  { key: 'financeAssetCode', label: 'Finance Asset Code', csv: 'Finance Asset Code' },
  { key: 'poInvoice', label: 'PO/Invoice', csv: 'PO/Invoice' },
  { key: 'serialNumber', label: 'Serial Number', csv: 'Serial Number' },
  { key: 'macAddressWireless', label: 'MAC Address (Wireless)', csv: 'Wireless MAC' },
  { key: 'macAddressLan', label: 'MAC Address (LAN)', csv: 'LAN MAC' },
  { key: 'ipAddress', label: 'IP Address', csv: 'IP Address' },
  { key: 'computerDescription', label: 'Computer Description', csv: 'Description', wide: 220 },
  { key: 'assetStatus', label: 'Asset Status', csv: 'Status' },
  { key: 'staffCode', label: 'Staff Code', csv: 'Staff Code' },
  { key: 'assignedTo', label: 'Assigned To', csv: 'Assigned To' },
  { key: 'mailUser', label: 'Mail User', csv: 'Mail User' },
  { key: 'department', label: 'Department', csv: 'Department' },
  { key: 'managedBy', label: 'Managed By', csv: 'Managed By' },
  { key: 'managedByGroup', label: 'Managed By Group', csv: 'Managed By Group' },
  { key: 'purchaseDate', label: 'Purchase Date', csv: 'Purchase Date' },
  { key: 'note', label: 'Note', csv: 'Note', wide: 150 },
];

/** Tên cột chấp nhận khi import (không phân biệt hoa thường / dấu) */
export const ASSET_IMPORT_COLUMNS = ASSET_COLUMNS.map((c) => ({
  key: c.key,
  headers: Array.from(new Set([c.csv, c.label, String(c.key)])),
}));

export const statusBadgeClass = (status?: string | null) =>
  status === 'In Use' ? 'bg-success'
    : status === 'In Stock' ? 'bg-warning text-dark'
      : status === 'Damaged' ? 'bg-danger'
        : status === 'Backup' ? 'bg-primary' : 'bg-secondary';

export const cellText = (a: AssetDTO, key: keyof AssetDTO): string => {
  const v = a[key];
  if (key === 'purchaseDate') return displayDate(v as string);
  return v == null || v === '' ? '-' : String(v);
};
