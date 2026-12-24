import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from '../components/layout/Header';
import { Pagination } from '../components/common/Pagination';
import { Modal } from '../components/common/Modal';
import { ReadOnlyNotice } from '../components/common/ReadOnlyNotice';
import { ImportCsvModal } from '../components/common/ImportCsvModal';
import { AssetLabelsModal } from '../components/assets/AssetLabelsModal';
import { AssetHistoryModal, HandoverModal, RecallModal } from '../components/assets/AssetActionModals';
import { ASSET_COLUMNS, ASSET_IMPORT_COLUMNS, cellText, statusBadgeClass } from '../components/assets/assetColumns';
import { AssetService } from '../services/AssetService';
import { AxiosClient, errorMessage } from '../services/api/AxiosClient';
import type { AssetDTO, AssetStatusValue } from '../dtos/AssetDTO';
import { compressImage } from '../utils/imageCompress';
import { SEARCH_SCOPES, DEFAULT_SCOPE, createSearch, filterAssets, isActive } from '../utils/assetSearch';
import { downloadCsv, rowsToObjects } from '../utils/csv';
import { escapeHtml } from '../utils/security';
import { canEdit as canEditTab, PERMISSION_TABS } from '../utils/permissions';
import { toDateKey } from '../utils/personalDate';
import { toast } from '../utils/toast';
import type { PageProps } from '../types/navigation';

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB - khớp giới hạn của backend
// Ảnh chụp bằng iPhone có thể là HEIC; trình duyệt sẽ chuyển sang JPEG khi nén
const INPUT_IMAGE_TYPES = [...ACCEPTED_IMAGE_TYPES, 'image/heic', 'image/heif'];

const PAGE_SIZE = 15; // Mặc định 15 tài sản mỗi trang
const COLUMNS_KEY = 'assets.hiddenColumns';

type AssetForm = Omit<AssetDTO, 'id' | 'imageUrl' | 'createdAt' | 'updatedAt'> & {
  assignedTo: string; mailUser: string; department: string; purchaseDate: string; managedBy: string; managedByGroup: string; note: string;
};

const emptyForm = (): AssetForm => ({
  itAssetCode: 'VN-' + Math.floor(10000 + Math.random() * 90000),
  hostname: '',
  category: '',
  product: '',
  productionLine: '',
  financeAssetCode: '',
  poInvoice: '',
  serialNumber: '',
  macAddressWireless: '',
  macAddressLan: '',
  ipAddress: '',
  computerDescription: '',
  assetStatus: 'In Stock',
  staffCode: '',
  assignedTo: '',
  mailUser: '',
  department: '0',
  purchaseDate: '',
  managedBy: 'Johnny Anh',
  managedByGroup: 'Asia - Vietnam',
  note: '',
});

const toForm = (a: AssetDTO): AssetForm => ({
  itAssetCode: a.itAssetCode || '',
  hostname: a.hostname || '',
  category: a.category || '',
  product: a.product || '',
  productionLine: a.productionLine || '',
  financeAssetCode: a.financeAssetCode || '',
  poInvoice: a.poInvoice || '',
  serialNumber: a.serialNumber || '',
  macAddressWireless: a.macAddressWireless || '',
  macAddressLan: a.macAddressLan || '',
  ipAddress: a.ipAddress || '',
  computerDescription: a.computerDescription || '',
  assetStatus: a.assetStatus || 'In Stock',
  staffCode: a.staffCode || '',
  assignedTo: a.assignedTo || '',
  mailUser: a.mailUser || '',
  department: a.department || '0',
  purchaseDate: a.purchaseDate || '',
  managedBy: a.managedBy || 'Johnny Anh',
  managedByGroup: a.managedByGroup || 'Asia - Vietnam',
  note: a.note || '',
});

/** Danh sách lựa chọn = mặc định + giá trị đang có trong dữ liệu (để giá trị lạ vẫn hiển thị đúng) */
const withCurrent = (defaults: string[], current: string) => (current && !defaults.includes(current) ? [...defaults, current] : defaults);

const readHiddenColumns = (): string[] => {
  try { return JSON.parse(localStorage.getItem(COLUMNS_KEY) || '[]'); } catch { return []; }
};

export const AssetManagementPage: React.FC<PageProps> = ({ onLogout, onTabChange }) => {
  const canEdit = canEditTab(PERMISSION_TABS.ASSETS);
  const [assets, setAssets] = useState<AssetDTO[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [searchField, setSearchField] = useState<string>(DEFAULT_SCOPE);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE);
  // Lọc theo ngày mua (Purchase Date): nhập ở ô ngày, bấm "Lọc" để áp dụng
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ from: string; to: string }>({ from: '', to: '' });

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [formData, setFormData] = useState<AssetForm>(emptyForm);

  const [actionModal, setActionModal] = useState<null | 'handover' | 'recall' | 'history' | 'labels' | 'import' | 'columns'>(null);
  const [ioMenuOpen, setIoMenuOpen] = useState(false);
  const ioMenuRef = useRef<HTMLDivElement>(null);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>(readHiddenColumns);
  const visibleColumns = ASSET_COLUMNS.filter((c) => !hiddenColumns.includes(c.key));

  // --- HÌNH ẢNH TÀI SẢN (trong modal Create / Edit) ---
  const [imageFile, setImageFile] = useState<File | null>(null);          // file người dùng vừa chọn
  const [imagePreview, setImagePreview] = useState<string | null>(null);  // URL tạm để xem trước
  const [currentImageUrl, setCurrentImageUrl] = useState<string>('');     // ảnh đang lưu trên server (khi Edit)
  const [removeImage, setRemoveImage] = useState(false);                  // xoá ảnh hiện tại khi lưu
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isProcessingImage, setIsProcessingImage] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);    // chọn ảnh từ thư viện / tệp
  const cameraInputRef = useRef<HTMLInputElement>(null);  // mở camera để chụp trực tiếp
  // Chỉ hiện nút chụp ảnh trên thiết bị cảm ứng (điện thoại, máy tính bảng)
  const [isTouchDevice] = useState<boolean>(() => window.matchMedia('(pointer: coarse)').matches);

  // Giải phóng URL tạm khi đổi ảnh khác hoặc đóng modal để không rò rỉ bộ nhớ
  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  // Đóng menu "Xuất nhập dữ liệu" khi bấm ra ngoài
  useEffect(() => {
    if (!ioMenuOpen) return;
    const close = (e: MouseEvent) => { if (!ioMenuRef.current?.contains(e.target as Node)) setIoMenuOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [ioMenuOpen]);

  const fetchAssets = () => {
    setIsLoading(true);
    AssetService.getAssets()
      .then((data) => { setAssets(data); setLoadError(null); })
      .catch((err) => setLoadError(errorMessage(err)))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    let alive = true;
    AssetService.getAssets()
      .then((data) => { if (alive) { setAssets(data); setLoadError(null); } })
      .catch((err) => { if (alive) setLoadError(errorMessage(err)); })
      .finally(() => { if (alive) setIsLoading(false); });
    return () => { alive = false; };
  }, []);

  const resetImagePicker = (existingUrl: string = '') => {
    setImageFile(null);
    setImagePreview(null);
    setCurrentImageUrl(existingUrl);
    setRemoveImage(false);
  };

  const handleImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // cho phép chọn/chụp lại đúng ảnh vừa rồi
    if (!file) return;

    if (!INPUT_IMAGE_TYPES.includes(file.type)) {
      toast.error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF!');
      return;
    }

    setIsProcessingImage(true);
    try {
      // Thu nhỏ + nén trước khi upload (ảnh chụp điện thoại thường rất nặng)
      let processed = file;
      try {
        processed = await compressImage(file);
      } catch {
        // Không đọc được (vd HEIC trên trình duyệt không hỗ trợ): chỉ dùng tiếp nếu backend nhận được định dạng gốc
        if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
          toast.error('Không đọc được định dạng ảnh này. Hãy chọn ảnh JPG hoặc PNG!');
          return;
        }
      }

      if (processed.size > MAX_IMAGE_SIZE) {
        toast.error('Ảnh vượt quá 5MB, vui lòng chọn ảnh nhỏ hơn!');
        return;
      }
      setImageFile(processed);
      setImagePreview(URL.createObjectURL(processed));
      setRemoveImage(false);
    } finally {
      setIsProcessingImage(false);
    }
  };

  // Ưu tiên ảnh vừa chọn, nếu chưa có thì dùng ảnh đã lưu trên server
  const displayedImage = imagePreview ?? (currentImageUrl && !removeImage ? AxiosClient.resolveUrl(currentImageUrl) : null);

  const closeModal = () => {
    setIsModalOpen(false);
    resetImagePicker();
  };

  // --- TÌM KIẾM REALTIME (lọc trực tiếp trên bảng, không dropdown) ---
  // useDeferredValue: ô nhập luôn phản hồi tức thì, việc lọc bảng được ưu tiên thấp hơn
  const deferredKeyword = useDeferredValue(searchKeyword);
  const search = useMemo(() => createSearch(deferredKeyword, searchField), [deferredKeyword, searchField]);
  const filteredAssets = useMemo(() => {
    const byText = filterAssets(assets, search);
    const { from, to } = appliedRange;
    if (!from && !to) return byText;
    return byText.filter((a) => {
      const d = (a.purchaseDate || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
      return (!from || d >= from) && (!to || d <= to);
    });
  }, [assets, search, appliedRange]);
  const isSearching = isActive(search) || !!appliedRange.from || !!appliedRange.to;

  // Tính toán dữ liệu phân trang (trang hiện tại tự lùi lại nếu vượt số trang)
  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / pageSize));
  const page = Math.min(currentPage, totalPages);
  const paginatedAssets = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAssets.slice(start, start + pageSize);
  }, [filteredAssets, page, pageSize]);

  // Chỉ thao tác trên các dòng đang nhìn thấy (bỏ chọn dòng đã bị lọc ẩn để tránh sửa/xoá nhầm)
  const visibleIdSet = useMemo(() => new Set(filteredAssets.map((a) => a.id)), [filteredAssets]);
  const selectedVisibleIds = selectedAssetIds.filter((id) => visibleIdSet.has(id));
  const selectedAssets = assets.filter((a) => selectedVisibleIds.includes(a.id));

  const handleToggleSelectRow = (id: string) => {
    setSelectedAssetIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const allVisibleSelected = filteredAssets.length > 0 && filteredAssets.every((item) => selectedAssetIds.includes(item.id));

  const handleToggleSelectAll = () => {
    setSelectedAssetIds(allVisibleSelected ? [] : filteredAssets.map((item) => item.id));
  };

  const requireSelection = (message: string): AssetDTO[] | null => {
    if (selectedAssets.length === 0) { toast.warning(message); return null; }
    return selectedAssets;
  };

  // 1. Xuất Excel (CSV): toàn bộ danh sách đang lọc hoặc các dòng đã chọn
  const handleExportExcel = () => {
    setIoMenuOpen(false);
    const dataToExport = selectedAssets.length > 0 ? selectedAssets : filteredAssets;
    if (dataToExport.length === 0) {
      toast.warning('Không có dữ liệu tài sản nào để xuất!');
      return;
    }
    downloadCsv(`Danh_sach_tai_san_${toDateKey(new Date())}.csv`,
      ASSET_COLUMNS.map((c) => c.csv),
      dataToExport.map((item) => ASSET_COLUMNS.map((c) => item[c.key] ?? '')));
  };

  // 2. Xuất PDF: mở trang báo cáo rồi gọi lệnh in / lưu PDF của trình duyệt (dữ liệu đã thoát HTML, chống XSS)
  const handleExportPDF = () => {
    setIoMenuOpen(false);
    const dataToExport = selectedAssets.length > 0 ? selectedAssets : filteredAssets;
    if (dataToExport.length === 0) {
      toast.warning('Không có dữ liệu tài sản nào để xuất PDF!');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Vui lòng cho phép trình duyệt mở popup để xuất PDF!');
      return;
    }
    const e = escapeHtml;
    const htmlContent = `<!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <title>Báo cáo danh sách tài sản IT - XP Power</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 11px; color: #333; margin: 20px; }
        h2 { text-align: center; color: #2A5C36; margin-bottom: 5px; }
        p { text-align: center; color: #666; margin-top: 0; margin-bottom: 20px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #ddd; padding: 6px 8px; text-align: left; }
        th { background-color: #23522B; color: white; text-transform: uppercase; font-size: 10px; }
        tr:nth-child(even) { background-color: #f9f9f9; }
        .footer { margin-top: 20px; text-align: right; font-style: italic; font-size: 10px; }
      </style>
    </head>
    <body>
      <h2>XP POWER - HỆ THỐNG QUẢN LÝ TÀI SẢN IT</h2>
      <p>Báo cáo danh sách tài sản ngày ${e(new Date().toLocaleDateString('vi-VN'))}</p>
      <table>
        <thead>
          <tr><th>STT</th><th>IT Asset Code</th><th>Hostname</th><th>Category</th><th>Product</th><th>Status</th><th>Department</th><th>Assigned To</th></tr>
        </thead>
        <tbody>
          ${dataToExport.map((item, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><b>${e(item.itAssetCode)}</b></td>
              <td>${e(item.hostname)}</td>
              <td>${e(item.category)}</td>
              <td>${e(item.product)}</td>
              <td>${e(item.assetStatus)}</td>
              <td>${e(item.department)}</td>
              <td>${e(item.assignedTo || '-')}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="footer">Người báo cáo: ${e(document.querySelector('header .fw-bold.text-dark')?.textContent || 'Admin')} | Tổng số tài sản: ${dataToExport.length}</div>
      <script>window.onload = function () { window.print(); };</script>
    </body>
    </html>`;
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleOpenCreate = () => {
    setModalMode('create');
    setEditingId(null);
    setFormData(emptyForm());
    resetImagePicker();
    setIsModalOpen(true);
  };

  const openEditFor = (targetAsset: AssetDTO) => {
    setModalMode('edit');
    setEditingId(targetAsset.id);
    setFormData(toForm(targetAsset));
    resetImagePicker(targetAsset.imageUrl || '');
    setIsModalOpen(true);
  };

  const handleOpenEdit = () => {
    const list = requireSelection('Vui lòng tích chọn một tài sản trong bảng cần chỉnh sửa!');
    if (list) openEditFor(list[0]);
  };

  // --- HÀM XỬ LÝ XÓA / THANH LÝ TÀI SẢN (ASSET LIQUIDATION) ---
  const handleLiquidation = async () => {
    const list = requireSelection('Vui lòng tích chọn ít nhất một tài sản cần thanh lý/xóa!');
    if (!list) return;
    if (!window.confirm(`Bạn có chắc chắn muốn thanh lý (xóa) ${list.length} tài sản đã chọn không?\nLịch sử của tài sản vẫn được giữ trong nhật ký hệ thống.`)) return;
    try {
      const ids = list.map((a) => a.id);
      await AssetService.deleteAssets(ids);
      setAssets((prev) => prev.filter((item) => !ids.includes(item.id)));
      setSelectedAssetIds([]);
      toast.success(`Đã xóa ${ids.length} tài sản trên hệ thống!`);
    } catch (err) {
      toast.error(errorMessage(err, 'Không thể xóa tài sản, vui lòng thử lại!'));
    }
  };

  // Cập nhật lại các dòng sau khi bàn giao / thu hồi
  const applyUpdated = (items: AssetDTO[]) => {
    const byId = new Map(items.map((a) => [a.id, a]));
    setAssets((prev) => prev.map((a) => byId.get(a.id) ?? a));
    setActionModal(null);
  };

  // --- XỬ LÝ LƯU (CREATE / EDIT) QUA BACKEND ---
  // Dữ liệu và hình ảnh gửi trong CÙNG một request nên không bao giờ bị lệch nhau.
  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (modalMode === 'create') {
        const created = await AssetService.createAsset(formData, imageFile);
        setAssets((prev) => [created, ...prev]);
      } else if (editingId) {
        const updated = await AssetService.updateAsset(editingId, formData, imageFile, removeImage);
        setAssets((prev) => prev.map((item) => (item.id === editingId ? updated : item)));
      }
      closeModal();
      toast.success('Lưu dữ liệu thành công!');
    } catch (error) {
      toast.error(errorMessage(error, 'Có lỗi xảy ra khi lưu dữ liệu vào Backend.'));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleColumn = (key: string) => {
    setHiddenColumns((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      if (next.length >= ASSET_COLUMNS.length) return prev; // luôn giữ ít nhất 1 cột
      try { localStorage.setItem(COLUMNS_KEY, JSON.stringify(next)); } catch { /* bỏ qua */ }
      return next;
    });
  };

  const actionBtn = 'btn btn-sm d-flex align-items-center gap-1 fw-bold px-3 py-2 rounded-2';

  return (
    <div className="bg-light min-vh-100 font-sans position-relative">
      <Header onLogout={onLogout} activeTab="assets" onTabChange={onTabChange} />

      <main className="container-fluid px-3 px-md-4 py-4">
        {/* 1. KHU VỰC THANH CÔNG CỤ */}
        <div className="card border-0 shadow-sm p-3 mb-3 bg-white rounded-3">
          <div className="d-flex justify-content-between text-secondary small fw-bold mb-2">
            <span>Thao tác</span>
            {selectedVisibleIds.length > 0 && (
              <span className="text-primary">
                Đã chọn {selectedVisibleIds.length} tài sản · <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => setSelectedAssetIds([])}>Bỏ chọn</button>
              </span>
            )}
          </div>
          {!canEdit && <ReadOnlyNotice className="mb-2" />}
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <button onClick={handleOpenCreate} className={`${actionBtn} btn-success`} disabled={!canEdit}>➕ Create New</button>
            <button onClick={handleOpenEdit} className={`${actionBtn} btn-primary`} disabled={!canEdit}>✏️ Edit</button>
            <button className={`${actionBtn} btn-secondary text-white`} style={{ backgroundColor: '#9C88EB' }}
              onClick={() => requireSelection('Chọn 1 tài sản để xem lịch sử!') && setActionModal('history')}>
              📜 History
            </button>
            <button className={`${actionBtn} btn-warning text-dark`} style={{ backgroundColor: '#FAD390' }}
              onClick={() => requireSelection('Chọn các tài sản cần in tem QR!') && setActionModal('labels')}>
              🖨️ In mã tài sản
            </button>
            <button className={`${actionBtn} btn-success`} style={{ backgroundColor: '#20bf6b' }} disabled={!canEdit}
              onClick={() => requireSelection('Chọn tài sản cần bàn giao!') && setActionModal('handover')}>
              🤝 Bàn giao
            </button>
            <button className={`${actionBtn} btn-danger`} style={{ backgroundColor: '#eb3b5a' }} disabled={!canEdit}
              onClick={() => requireSelection('Chọn tài sản cần thu hồi!') && setActionModal('recall')}>
              🔄 Thu hồi
            </button>
            <button className={`${actionBtn} btn-info text-white`} style={{ backgroundColor: '#0fb9b1' }}
              onClick={() => toast.info('Chưa cấu hình tích hợp Freshservice (cần domain + API key của Freshservice).')}>
              ☁️ Sync to Freshservice
            </button>
            {/* DROPDOWN XUẤT NHẬP DỮ LIỆU (React, không cần Bootstrap JS) */}
            <div className="position-relative" ref={ioMenuRef}>
              <button className={`${actionBtn} btn-primary dropdown-toggle`} type="button" aria-haspopup="menu" aria-expanded={ioMenuOpen}
                onClick={() => setIoMenuOpen((v) => !v)} style={{ backgroundColor: '#4b7bec' }}>
                📊 Xuất nhập dữ liệu
              </button>
              {ioMenuOpen && (
                <ul className="dropdown-menu show shadow border-0 mt-1" role="menu" style={{ position: 'absolute' }}>
                  <li><button role="menuitem" className="dropdown-item d-flex align-items-center gap-2 fw-semibold py-2" onClick={handleExportExcel}>🟢 Xuất Excel (.csv)</button></li>
                  <li><button role="menuitem" className="dropdown-item d-flex align-items-center gap-2 fw-semibold py-2" onClick={handleExportPDF}>🔴 Xuất PDF / In trang</button></li>
                  <li><hr className="dropdown-divider" /></li>
                  <li>
                    <button role="menuitem" className="dropdown-item d-flex align-items-center gap-2 fw-semibold py-2 text-primary" disabled={!canEdit}
                      onClick={() => { setIoMenuOpen(false); setActionModal('import'); }}>
                      🔵 Import Excel (.csv)
                    </button>
                  </li>
                </ul>
              )}
            </div>
            {/* Nút Asset Liquidation thực hiện chức năng Xóa */}
            <button onClick={handleLiquidation} className={`${actionBtn} btn-danger`} style={{ backgroundColor: '#fc5c65' }} disabled={!canEdit}>
              🗑️ Asset Liquidation
            </button>
          </div>
        </div>

        {/* 2. Bộ lọc tìm kiếm */}
        <div className="card border-0 shadow-sm p-3 mb-3 bg-white rounded-3">
          <form className="row g-2 align-items-center" onSubmit={(e) => { e.preventDefault(); setAppliedRange({ from: dateFrom, to: dateTo }); setCurrentPage(1); }}>
            <div className="col-12 col-md-3">
              <select className="form-select form-select-sm fw-bold bg-light text-dark" value={searchField} aria-label="Phạm vi tìm kiếm"
                onChange={(e) => { setSearchField(e.target.value); setCurrentPage(1); }}>
                {Object.keys(SEARCH_SCOPES).map((label) => (
                  <option key={label} value={label}>{label}</option>
                ))}
              </select>
            </div>
            <div className="col-12 col-md-3">
              <input
                type="search"
                className="form-control form-control-sm"
                placeholder="Gõ để tìm: laptop, vn1, dell..."
                aria-label="Từ khoá tìm kiếm"
                value={searchKeyword}
                onChange={(e) => { setSearchKeyword(e.target.value); setCurrentPage(1); }}
                onKeyDown={(e) => { if (e.key === 'Escape') setSearchKeyword(''); }}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div className="col-6 col-md-2">
              <input type="date" className="form-control form-control-sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="Ngày mua từ" title="Ngày mua (Purchase Date) từ" />
            </div>
            <span className="col-auto text-muted text-center d-none d-md-block">→</span>
            <div className="col-6 col-md-2">
              <input type="date" className="form-control form-control-sm" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} aria-label="Ngày mua đến" title="Ngày mua (Purchase Date) đến" />
            </div>
            <div className="col-12 col-md-auto d-flex gap-2">
              <button type="submit" className="btn btn-primary btn-sm px-3 fw-bold">🔍 Lọc</button>
              <button type="button" className="btn btn-secondary btn-sm px-3 fw-bold" style={{ backgroundColor: '#718093' }}
                onClick={() => { setSearchKeyword(''); setDateFrom(''); setDateTo(''); setAppliedRange({ from: '', to: '' }); setCurrentPage(1); }}>
                🧹 Xóa lọc
              </button>
            </div>
          </form>
          {isSearching && (
            <div className="small text-muted mt-2" role="status" aria-live="polite">
              Tìm thấy <strong className="text-dark">{filteredAssets.length}</strong> / {assets.length} tài sản
              {isActive(search) && <> khớp “<strong className="text-dark">{deferredKeyword.trim()}</strong>”</>}
              {(appliedRange.from || appliedRange.to) && <> · ngày mua {appliedRange.from || '…'} → {appliedRange.to || '…'}</>}
            </div>
          )}
        </div>

        {loadError && (
          <div className="alert alert-danger py-2 small d-flex justify-content-between align-items-center">
            <span>Không tải được danh sách tài sản: {loadError}</span>
            <button className="btn btn-sm btn-outline-danger" onClick={fetchAssets}>Thử lại</button>
          </div>
        )}

        {/* 3. Tùy chỉnh cột */}
        <div className="mb-3 d-flex align-items-center gap-2">
          <button className="btn btn-primary btn-sm d-flex align-items-center gap-1 fw-bold px-3 py-1 shadow-sm" onClick={() => setActionModal('columns')}>
            👁️ Hiển thị cột
          </button>
          <span className="text-muted small fw-semibold">
            {hiddenColumns.length === 0 ? '(Đang hiển thị đầy đủ thông tin)' : `(Đang ẩn ${hiddenColumns.length} cột)`}
          </span>
          <button className="btn btn-light border btn-sm ms-auto" onClick={fetchAssets} disabled={isLoading} title="Tải lại danh sách">🔄</button>
        </div>

        {/* 4. Bảng dữ liệu kèm phân trang */}
        <div className="card border-0 shadow-sm rounded-3 overflow-hidden bg-white">
          <div className="table-responsive">
            <table className="table table-hover table-bordered align-middle mb-0 text-nowrap" style={{ fontSize: '13px' }}>
              <thead className="table-light text-secondary text-uppercase fs-7" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr>
                  <th style={{ width: '40px' }} className="text-center">
                    <input type="checkbox" className="form-check-input" aria-label="Chọn tất cả" checked={allVisibleSelected} onChange={handleToggleSelectAll} />
                  </th>
                  {visibleColumns.map((c) => <th key={c.key}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {isLoading && assets.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length + 1} className="text-center py-4">
                      <div className="spinner-border spinner-border-sm text-success" role="status"></div> Đang tải dữ liệu...
                    </td>
                  </tr>
                ) : filteredAssets.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length + 1} className="text-center py-4 text-muted">
                      {isSearching ? 'Không tìm thấy tài sản nào khớp bộ lọc.' : 'Không có dữ liệu tài sản nào.'}
                    </td>
                  </tr>
                ) : (
                  paginatedAssets.map((item) => {
                    const isSelected = selectedAssetIds.includes(item.id);
                    return (
                      <tr key={item.id} onClick={() => handleToggleSelectRow(item.id)} onDoubleClick={() => canEdit && openEditFor(item)}
                        className={isSelected ? 'table-active' : ''} style={{ cursor: 'pointer' }} title={canEdit ? 'Bấm đúp để sửa' : undefined}>
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={isSelected} aria-label={`Chọn ${item.itAssetCode}`} onChange={() => handleToggleSelectRow(item.id)} className="form-check-input" />
                        </td>
                        {visibleColumns.map((c) => {
                          if (c.key === 'itAssetCode') {
                            return <td key={c.key} className="fw-bold text-primary">{item.itAssetCode}{item.imageUrl && <span className="ms-1" title="Có ảnh">🖼️</span>}</td>;
                          }
                          if (c.key === 'assetStatus') {
                            return <td key={c.key}><span className={`badge fw-bold px-2 py-1 ${statusBadgeClass(item.assetStatus)}`}>{item.assetStatus}</span></td>;
                          }
                          return <td key={c.key} className={c.wide ? 'text-wrap' : undefined} style={c.wide ? { minWidth: c.wide } : undefined}>{cellText(item, c.key)}</td>;
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-3 pb-3">
            <Pagination
              totalItems={filteredAssets.length}
              itemsPerPage={pageSize}
              currentPage={page}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={setPageSize}
              pageSizeOptions={[15, 30, 50, 100]}
              itemName="tài sản"
            />
          </div>
        </div>
      </main>

      {/* --- MODAL CREATE / EDIT --- */}
      {isModalOpen && (
        <div className="modal show d-block fade" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1050 }}
          onKeyDown={(e) => { if (e.key === 'Escape') closeModal(); }}>
          <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
            <div className="modal-content border-0 shadow-lg rounded-4 p-3 p-md-4">
              <div className="text-center border-bottom pb-3 mb-3 position-relative">
                <h3 className="fs-5 fw-bold text-dark m-0">
                  {modalMode === 'create' ? 'Add New Asset' : 'Edit Asset'}
                </h3>
                <button type="button" className="btn-close position-absolute top-0 end-0" aria-label="Đóng" onClick={closeModal}></button>
              </div>

              <form onSubmit={handleSaveForm}>
                {/* Hình ảnh tài sản: 1 khung ảnh lớn + nút bút chì để đổi ảnh */}
                <div className="d-flex justify-content-center mb-4">
                  <div className="position-relative" style={{ width: '100%', maxWidth: '380px' }}>
                    <div
                      className="border rounded-4 bg-light d-flex align-items-center justify-content-center overflow-hidden"
                      style={{ width: '100%', height: '260px' }}
                    >
                      {displayedImage ? (
                        <img
                          src={displayedImage}
                          alt={formData.itAssetCode || 'Asset'}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      ) : (
                        <div className="text-center text-muted">
                          <div style={{ fontSize: '64px', lineHeight: 1 }}>🖼️</div>
                          <div className="small mt-2">{removeImage ? 'Ảnh sẽ bị xoá khi lưu' : 'Chưa có hình ảnh'}</div>
                        </div>
                      )}
                    </div>

                    {isProcessingImage && (
                      <div
                        className="position-absolute top-0 start-0 w-100 d-flex align-items-center justify-content-center rounded-4 bg-white bg-opacity-75"
                        style={{ height: '260px' }}
                      >
                        <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                        <span className="small fw-bold">Đang xử lý ảnh...</span>
                      </div>
                    )}

                    {/* Nút xoá ảnh hiện tại (chỉ khi sửa và đang có ảnh trên server) */}
                    {modalMode === 'edit' && currentImageUrl && !imagePreview && (
                      <button
                        type="button"
                        className="btn btn-light border btn-sm rounded-pill shadow-sm position-absolute"
                        style={{ top: '8px', right: '8px' }}
                        onClick={() => setRemoveImage((v) => !v)}
                      >
                        {removeImage ? '↩️ Giữ ảnh' : '🗑️ Xoá ảnh'}
                      </button>
                    )}

                    {/* Nút bút chì: chọn ảnh từ thư viện / tệp */}
                    <button
                      type="button"
                      className="btn btn-primary rounded-circle shadow d-flex align-items-center justify-content-center position-absolute"
                      style={{ width: '42px', height: '42px', bottom: '-12px', right: '-12px' }}
                      title="Chọn ảnh từ thư viện"
                      aria-label="Chọn ảnh từ thư viện"
                      disabled={isProcessingImage}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      ✏️
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={INPUT_IMAGE_TYPES.join(',')}
                      className="d-none"
                      onChange={handleImageSelected}
                    />

                    {/* Nút máy ảnh: chỉ hiện trên điện thoại / máy tính bảng, mở thẳng camera sau */}
                    {isTouchDevice && (
                      <>
                        <button
                          type="button"
                          className="btn btn-success rounded-circle shadow d-flex align-items-center justify-content-center position-absolute"
                          style={{ width: '42px', height: '42px', bottom: '-12px', right: '38px' }}
                          title="Chụp ảnh"
                          aria-label="Chụp ảnh"
                          disabled={isProcessingImage}
                          onClick={() => cameraInputRef.current?.click()}
                        >
                          📷
                        </button>
                        <input
                          ref={cameraInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="d-none"
                          onChange={handleImageSelected}
                        />
                      </>
                    )}
                  </div>
                </div>

                <div className="row g-3">
                  <div className="col-12 col-md-6">
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Asset Code</label>
                      <input type="text" className="form-control form-control-sm" value={formData.itAssetCode} onChange={(e) => setFormData({...formData, itAssetCode: e.target.value})} required />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Hostname</label>
                      <input type="text" className="form-control form-control-sm" value={formData.hostname} onChange={(e) => setFormData({...formData, hostname: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Device Type (Category)</label>
                      <select className="form-select form-select-sm" value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})}>
                        <option value="">-- Chọn loại thiết bị --</option>
                        {withCurrent(['Laptop', 'Monitor', 'Desktop', 'Network Device', 'Printer', 'Scanner', 'Mobile Device', 'Other'], formData.category).map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Finance Code</label>
                      <input type="text" className="form-control form-control-sm" value={formData.financeAssetCode} onChange={(e) => setFormData({...formData, financeAssetCode: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Serial Number</label>
                      <input type="text" className="form-control form-control-sm" value={formData.serialNumber} onChange={(e) => setFormData({...formData, serialNumber: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Description</label>
                      <input type="text" className="form-control form-control-sm" value={formData.computerDescription} onChange={(e) => setFormData({...formData, computerDescription: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Product</label>
                      <input type="text" className="form-control form-control-sm" value={formData.product} onChange={(e) => setFormData({...formData, product: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">PO/Invoice</label>
                      <input type="text" className="form-control form-control-sm" value={formData.poInvoice} onChange={(e) => setFormData({...formData, poInvoice: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Status</label>
                      <select 
                        className="form-select form-select-sm" 
                        value={formData.assetStatus} 
                        onChange={(e) => setFormData({ ...formData, assetStatus: e.target.value as AssetStatusValue })}
                      >
                        <option value="In Stock">In Stock</option>
                        <option value="In Use">In Use</option>
                        <option value="Damaged">Damaged</option>
                        <option value="Không xác định">Không xác định</option>
                        <option value="Write off">Write off</option>
                        <option value="Retired">Retired</option>
                        <option value="Backup">Backup</option>
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Production Line</label>
                      <select className="form-select form-select-sm" value={formData.productionLine} onChange={(e) => setFormData({...formData, productionLine: e.target.value})}>
                        <option value="">-- Chọn Production Line --</option>
                        {withCurrent(['PS Production', 'ENG-PS-IDL', 'IE-IDL', 'FACILITY', 'FINANCE'], formData.productionLine).map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="col-12 col-md-6">
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Staff Code</label>
                      <input type="text" className="form-control form-control-sm" value={formData.staffCode} onChange={(e) => setFormData({...formData, staffCode: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Assigned To</label>
                      <input type="text" className="form-control form-control-sm" value={formData.assignedTo} onChange={(e) => setFormData({...formData, assignedTo: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Mail User</label>
                      <input type="email" className="form-control form-control-sm" value={formData.mailUser} onChange={(e) => setFormData({...formData, mailUser: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">MAC Address (Wireless)</label>
                      <input type="text" className="form-control form-control-sm" placeholder="AA:BB:CC:DD:EE:FF" value={formData.macAddressWireless} onChange={(e) => setFormData({...formData, macAddressWireless: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">MAC Address (LAN)</label>
                      <input type="text" className="form-control form-control-sm" placeholder="AA:BB:CC:DD:EE:FF" value={formData.macAddressLan} onChange={(e) => setFormData({...formData, macAddressLan: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">IP Address</label>
                      <input type="text" className="form-control form-control-sm" placeholder="192.168.1.10" value={formData.ipAddress} onChange={(e) => setFormData({...formData, ipAddress: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Department</label>
                      <select className="form-select form-select-sm" value={formData.department} onChange={(e) => setFormData({...formData, department: e.target.value})}>
                        <option value="0">0 - Mặc định</option>
                        {withCurrent(['PS Production', 'Engineering', 'FINANCE'], formData.department === '0' ? '' : formData.department).map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Purchase Date</label>
                      <input type={!formData.purchaseDate || /^\d{4}-\d{2}-\d{2}$/.test(formData.purchaseDate) ? 'date' : 'text'} className="form-control form-control-sm" value={formData.purchaseDate} onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Managed By</label>
                      <input type="text" className="form-control form-control-sm" value={formData.managedBy} onChange={(e) => setFormData({...formData, managedBy: e.target.value})} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Managed By Group</label>
                      <select className="form-select form-select-sm" value={formData.managedByGroup} onChange={(e) => setFormData({...formData, managedByGroup: e.target.value})}>
                        {withCurrent(['Asia - Vietnam'], formData.managedByGroup).map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-bold text-secondary">Note</label>
                      <textarea className="form-control form-control-sm" rows={3} value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})}></textarea>
                    </div>
                  </div>
                </div>

                <div className="d-flex justify-content-center gap-3 mt-4 pt-3 border-top">
                  <button type="submit" className="btn btn-primary px-5 fw-bold rounded-pill" disabled={isSaving || isProcessingImage}>{isSaving ? 'Đang lưu...' : 'Save'}</button>
                  <button type="button" className="btn btn-secondary px-5 fw-bold rounded-pill" style={{ backgroundColor: '#6c757d' }} onClick={closeModal}>Cancel</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {actionModal === 'handover' && <HandoverModal assets={selectedAssets} onClose={() => setActionModal(null)} onDone={applyUpdated} />}
      {actionModal === 'recall' && <RecallModal assets={selectedAssets} onClose={() => setActionModal(null)} onDone={applyUpdated} />}
      {actionModal === 'history' && selectedAssets[0] && <AssetHistoryModal asset={selectedAssets[0]} onClose={() => setActionModal(null)} />}
      {actionModal === 'labels' && <AssetLabelsModal assets={selectedAssets} onClose={() => setActionModal(null)} />}

      {actionModal === 'import' && (
        <ImportCsvModal<Partial<Record<keyof AssetDTO, string>> & { __line: number }, AssetDTO>
          title="📥 Import tài sản từ CSV"
          templateHeaders={ASSET_COLUMNS.map((c) => c.csv)}
          templateName="Mau_import_tai_san.csv"
          templateExample={['VN-10001', 'PC-VN-10', 'Laptop', 'Dell Latitude 5440', 'PS Production', 'FA-001', 'PO-123', 'SN123456', '', '', '192.168.1.10', 'Dell Latitude 5440, i5', 'In Use', 'VN2612246', 'Nguyễn Văn A', 'a.nguyen@xppower.com', 'PS Production', 'Johnny Anh', 'Asia - Vietnam', '2025-01-15', '']}
          toRows={(table) => rowsToObjects(table, ASSET_IMPORT_COLUMNS)}
          describe={(r) => `${r.itAssetCode || '(thiếu mã)'} — ${[r.category, r.product, r.assignedTo].filter(Boolean).join(' · ') || '...'}`}
          onImport={(rows, mode) => AssetService.importAssets(rows as Parameters<typeof AssetService.importAssets>[0], mode)}
          onDone={(r) => { if (r.created || r.updated) fetchAssets(); }}
          onClose={() => setActionModal(null)}
        />
      )}

      {actionModal === 'columns' && (
        <Modal title="👁️ Hiển thị cột" onClose={() => setActionModal(null)} maxWidth={480}
          footer={<button className="btn btn-light border btn-sm" onClick={() => { setHiddenColumns([]); try { localStorage.removeItem(COLUMNS_KEY); } catch { /* bỏ qua */ } }}>Hiện tất cả</button>}>
          <div className="row g-1">
            {ASSET_COLUMNS.map((c) => (
              <div key={c.key} className="col-6">
                <div className="form-check">
                  <input id={`col-${c.key}`} type="checkbox" className="form-check-input" checked={!hiddenColumns.includes(c.key)} onChange={() => toggleColumn(c.key)} />
                  <label className="form-check-label small" htmlFor={`col-${c.key}`}>{c.label}</label>
                </div>
              </div>
            ))}
          </div>
          <div className="small text-muted mt-2">Lựa chọn được ghi nhớ trên trình duyệt này.</div>
        </Modal>
      )}
    </div>
  );
};
