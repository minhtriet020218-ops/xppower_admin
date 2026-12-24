// xppower_backend/assetMapper.js
// Một nơi duy nhất khai báo cột bảng assets <-> trường DTO của Frontend.

/** [tên trường DTO (camelCase), tên cột DB (snake_case)] — các cột client được phép ghi */
const ASSET_FIELDS = [
  ['itAssetCode', 'it_asset_code'],
  ['hostname', 'hostname'],
  ['category', 'category'],
  ['product', 'product'],
  ['productionLine', 'production_line'],
  ['financeAssetCode', 'finance_asset_code'],
  ['poInvoice', 'po_invoice'],
  ['serialNumber', 'serial_number'],
  ['computerDescription', 'computer_description'],
  ['assetStatus', 'asset_status'],
  ['staffCode', 'staff_code'],
  ['assignedTo', 'assigned_to'],
  ['mailUser', 'mail_user'],
  ['department', 'department'],
  ['managedBy', 'managed_by'],
  ['managedByGroup', 'managed_by_group'],
  ['purchaseDate', 'purchase_date'],
  ['note', 'note'],
  ['macAddressWireless', 'mac_address_wireless'],
  ['macAddressLan', 'mac_address_lan'],
  ['ipAddress', 'ip_address'],
];

const ASSET_KEYS = ASSET_FIELDS.map(([key]) => key);

const iso = (v) => (v ? new Date(v).toISOString() : null);

/** Dòng DB -> DTO */
function mapAssetRow(row) {
  const dto = { id: String(row.id) };
  for (const [key, col] of ASSET_FIELDS) dto[key] = row[col];
  dto.imageUrl = row.image_url;
  dto.createdAt = iso(row.created_at);
  dto.updatedAt = iso(row.updated_at);
  return dto;
}

/** Chuẩn hóa giá trị client gửi lên (multipart luôn là chuỗi): bỏ khoảng trắng thừa, chuỗi rỗng giữ nguyên. */
function cleanValue(v) {
  if (v === undefined) return undefined;
  if (v === null) return null;
  return typeof v === 'string' ? v.trim() : String(v);
}

module.exports = { ASSET_FIELDS, ASSET_KEYS, mapAssetRow, cleanValue };
