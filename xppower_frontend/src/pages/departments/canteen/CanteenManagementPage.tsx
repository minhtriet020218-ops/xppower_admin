import React, { useMemo, useRef, useState } from 'react';
import { CanteenService, MENU_SLOTS, type MenuDTO, type MealOrderLookup } from '../../../services/CanteenService';
import { ApiError, errorMessage } from '../../../services/api/AxiosClient';
import { useApi } from '../../../hooks/useApi';
import { ReadOnlyNotice } from '../../../components/common/ReadOnlyNotice';
import { SHIFTS } from '../../../components/personal/constants';
import { addDays, formatDateVN, mondayOf, toDateKey } from '../../../utils/personalDate';
import { downloadCsv } from '../../../utils/csv';
import { toast } from '../../../utils/toast';

const DEADLINE_OPTIONS = [0, 1, 2, 3, 4, 6, 8, 12, 24];
const DOW = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];

const emptyMenu = (date: string, shift: string): MenuDTO => ({
  date, shift, mainDish: '', subDish1: '', subDish2: '', veggieDish: '', soupDish: '', dessert: '', note: '',
});

export const CanteenManagementPage: React.FC<{ canEdit?: boolean }> = ({ canEdit = false }) => {
  const today = toDateKey(new Date());
  const config = useApi(() => CanteenService.getConfig(), []);
  const dishes = useApi(() => CanteenService.getDishes(), []);
  const categories = config.data?.categories ?? [];
  const catLabel = (key: string) => categories.find((c) => c.key === key)?.label ?? key;

  // ---------------- Hạn chót
  const [deadlineEdits, setDeadlineEdits] = useState<Record<string, number>>({});
  const saveDeadline = async (shift: string) => {
    const hours = deadlineEdits[shift];
    if (hours === undefined) return;
    try {
      const saved = await CanteenService.updateDeadline(shift, hours);
      config.mutate((c) => c && { ...c, shifts: c.shifts.map((s) => (s.shift === shift ? saved : s)) });
      setDeadlineEdits((d) => { const next = { ...d }; delete next[shift]; return next; });
      toast.success(`Đã lưu hạn chót ${shift}: đặt trước ${hours} giờ.`);
    } catch (err) { toast.error(errorMessage(err)); }
  };

  // ---------------- Báo cáo
  const [reportType, setReportType] = useState<'week' | 'month'>('week');
  const [reportDate, setReportDate] = useState(today);
  const [exporting, setExporting] = useState(false);
  const exportReport = async () => {
    setExporting(true);
    try {
      const r = await CanteenService.getReport(reportType, reportDate);
      if (r.summary.length === 0) { toast.info(`Không có suất ăn nào từ ${formatDateVN(r.from)} đến ${formatDateVN(r.to)}.`); return; }
      downloadCsv(`Bao_cao_canteen_${r.from}_${r.to}.csv`,
        ['Ngày', 'Ca', 'Món', 'Suất nhân viên', 'Suất khách', 'Tổng suất', 'Đã nhận (NV)'],
        r.summary.map((s) => [s.date, s.shift, s.dish, s.employees, s.guests, s.employees + s.guests, s.served]));
      downloadCsv(`Chi_tiet_dat_com_${r.from}_${r.to}.csv`,
        ['Ngày', 'Ca', 'Món', 'Mã NV', 'Họ tên', 'Phòng ban', 'Giờ nhận'],
        r.details.map((d) => [d.date, d.shift, d.dish, d.username, d.fullName, d.department, d.servedTime ?? '']));
      toast.success(`Đã xuất ${r.totals.employees} suất NV + ${r.totals.guests} suất khách (${formatDateVN(r.from)} – ${formatDateVN(r.to)}).`);
    } catch (err) { toast.error(errorMessage(err)); } finally { setExporting(false); }
  };

  // ---------------- Quét QR nhận cơm
  const [scanCode, setScanCode] = useState('');
  const [scanResult, setScanResult] = useState<{ ok: boolean; text: string; order?: MealOrderLookup } | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  const serve = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    try {
      const r = await CanteenService.serveOrder(code, today);
      setScanResult({ ok: true, text: r.message, order: r.order });
    } catch (err) {
      const order = err instanceof ApiError ? (err.data as { order?: MealOrderLookup } | undefined)?.order : undefined;
      setScanResult({ ok: false, text: errorMessage(err), order });
    } finally {
      setScanCode('');
      scanRef.current?.focus();
    }
  };

  // ---------------- Xem trước menu tuần
  const [weekDate, setWeekDate] = useState(today);
  const [weekShift, setWeekShift] = useState(SHIFTS[0]);
  const weekStart = mondayOf(weekDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const week = useApi(() => CanteenService.getMenus(weekStart, addDays(weekStart, 6), weekShift), [weekStart, weekShift]);
  const weekMenus = new Map((week.data?.items ?? []).map((m) => [m.date, m]));

  // ---------------- Menu theo ngày + ca
  const [menuDate, setMenuDate] = useState(today);
  const [menuShift, setMenuShift] = useState(SHIFTS[0]);
  const [menu, setMenu] = useState<MenuDTO>(() => emptyMenu(today, SHIFTS[0]));
  const [savingMenu, setSavingMenu] = useState(false);
  const loadedMenu = useApi(() => CanteenService.getMenus(menuDate, menuDate, menuShift), [menuDate, menuShift]);
  const loadedKey = `${menuDate}|${menuShift}`;
  const [menuKey, setMenuKey] = useState('');
  // Đổi ngày/ca -> nạp menu đã lưu vào form (so khoá để không setState trong effect)
  if (!loadedMenu.loading && menuKey !== loadedKey) {
    setMenuKey(loadedKey);
    setMenu(loadedMenu.data?.items[0] ?? emptyMenu(menuDate, menuShift));
  }
  const activeDishes = useMemo(() => (dishes.data ?? []).filter((d) => d.status === 'ACTIVE'), [dishes.data]);
  const dishOptions = (category: string, current: string) => {
    const preferred = activeDishes.filter((d) => d.categories.includes(category));
    const others = activeDishes.filter((d) => !d.categories.includes(category));
    const names = [...preferred, ...others].map((d) => d.name);
    if (current && !names.includes(current)) names.unshift(current);
    return { preferredCount: preferred.length, names };
  };
  const saveMenu = async () => {
    setSavingMenu(true);
    try {
      const res = await CanteenService.saveMenu({ ...menu, date: menuDate, shift: menuShift });
      toast.success('deleted' in res ? res.message : `Đã lưu menu ${menuShift} ngày ${formatDateVN(menuDate)}.`);
      week.reload();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSavingMenu(false); }
  };

  // ---------------- Danh mục món
  const [dishName, setDishName] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['meat_main']);
  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dishName.trim()) return;
    if (selectedCategories.length === 0) return toast.warning('Chọn ít nhất 1 nhóm món.');
    try {
      const d = await CanteenService.createDish(dishName.trim(), selectedCategories);
      dishes.mutate((list) => [d, ...(list ?? [])]);
      setDishName('');
      toast.success('Thêm món ăn thành công!');
    } catch (err) { toast.error(errorMessage(err)); }
  };
  const toggleDish = async (id: string, status: 'ACTIVE' | 'INACTIVE') => {
    try {
      const d = await CanteenService.updateDish(id, { status });
      dishes.mutate((list) => list?.map((x) => (x.id === id ? d : x)));
    } catch (err) { toast.error(errorMessage(err)); }
  };
  const deleteDish = async (id: string, name: string) => {
    if (!window.confirm(`Xoá món "${name}" khỏi danh mục? (Menu đã lưu không bị ảnh hưởng)`)) return;
    try {
      await CanteenService.deleteDish(id);
      dishes.mutate((list) => list?.filter((x) => x.id !== id));
    } catch (err) { toast.error(errorMessage(err)); }
  };

  // ---------------- Cơm khách
  const [guestDate, setGuestDate] = useState(today);
  const [guestShift, setGuestShift] = useState(SHIFTS[0]);
  const [guestDish, setGuestDish] = useState('Món mặn');
  const [guestName, setGuestName] = useState('');
  const [guestCompany, setGuestCompany] = useState('');
  const [guestQty, setGuestQty] = useState(1);
  const guests = useApi(() => CanteenService.getGuests(guestDate), [guestDate]);
  const handleGuestBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const g = await CanteenService.createGuest({ date: guestDate, shift: guestShift, dishType: guestDish, guestName, company: guestCompany, quantity: guestQty });
      guests.mutate((list) => [...(list ?? []), g]);
      setGuestName(''); setGuestCompany(''); setGuestQty(1);
      toast.success('Đăng ký cơm khách thành công!');
    } catch (err) { toast.error(errorMessage(err)); }
  };
  const deleteGuest = async (id: string) => {
    try {
      await CanteenService.deleteGuest(id);
      guests.mutate((list) => list?.filter((g) => g.id !== id));
    } catch (err) { toast.error(errorMessage(err)); }
  };
  const guestTotal = (guests.data ?? []).reduce((s, g) => s + g.quantity, 0);

  return (
    <div className="bg-light min-vh-100 font-sans">
      <main className="container-fluid px-3 px-md-4 py-4">
        <h2 className="fs-4 fw-bold text-dark mb-2">🍽️ Quản Lý Canteen (Căng tin)</h2>
        {!canEdit && <ReadOnlyNotice />}
        {(config.error || dishes.error) && <div className="alert alert-danger py-2 small">{config.error || dishes.error}</div>}

        <div className="row g-4">
          {/* CỘT 1: Hạn chót đặt cơm, Quét QR & Xuất báo cáo */}
          <div className="col-12 col-xl-3 d-flex flex-column gap-4">
            <div className="card border-0 shadow-sm p-3 rounded-4 bg-white">
              <h5 className="fs-6 fw-bold text-secondary mb-1">🕒 Hạn chót đặt cơm theo ca</h5>
              <div className="small text-muted mb-3">Nhân viên phải đặt / huỷ trước giờ bắt đầu ca bao nhiêu giờ.</div>
              {(config.data?.shifts ?? []).map((item) => {
                const value = deadlineEdits[item.shift] ?? item.deadlineHours;
                return (
                  <div key={item.shift} className="mb-3 pb-2 border-bottom">
                    <div className="fw-bold small text-dark">{item.shift}</div>
                    <div className="text-muted" style={{ fontSize: '11px' }}>Start: {item.startTime} | End: {item.endTime}</div>
                    <div className="d-flex align-items-center gap-2 mt-1">
                      <select className="form-select form-select-sm" value={value} disabled={!canEdit} aria-label={`Hạn chót ${item.shift}`}
                        onChange={(e) => setDeadlineEdits((d) => ({ ...d, [item.shift]: Number(e.target.value) }))}>
                        {Array.from(new Set([...DEADLINE_OPTIONS, item.deadlineHours])).sort((a, b) => a - b).map((h) => <option key={h} value={h}>{h === 0 ? 'Đến giờ vào ca' : `${h} giờ`}</option>)}
                      </select>
                      <button className="btn btn-primary btn-sm px-3 fw-bold" style={{ fontSize: '12px' }} disabled={!canEdit || deadlineEdits[item.shift] === undefined} onClick={() => saveDeadline(item.shift)}>Lưu</button>
                    </div>
                  </div>
                );
              })}
              {config.loading && <div className="spinner-border spinner-border-sm" role="status" />}
            </div>

            <div className="card border-0 shadow-sm p-3 rounded-4 bg-white">
              <h5 className="fs-6 fw-bold text-secondary mb-1">📷 Quét QR nhận cơm (hôm nay)</h5>
              <div className="small text-muted mb-2">Dùng máy quét QR (hoạt động như bàn phím) hoặc gõ mã NV rồi Enter.</div>
              <form onSubmit={serve} className="d-flex gap-2">
                <input ref={scanRef} className="form-control form-control-sm" placeholder="Mã nhân viên" value={scanCode} onChange={(e) => setScanCode(e.target.value)} disabled={!canEdit} aria-label="Mã nhân viên quét QR" />
                <button className="btn btn-success btn-sm fw-bold text-nowrap" disabled={!canEdit || !scanCode.trim()}>Phát cơm</button>
              </form>
              {scanResult && (
                <div className={`alert ${scanResult.ok ? 'alert-success' : 'alert-warning'} py-2 small mt-2 mb-0`} role="status">
                  <div className="fw-bold">{scanResult.text}</div>
                  {scanResult.order && <div>{scanResult.order.username} · {scanResult.order.department} · {scanResult.order.shift} · {scanResult.order.dish}</div>}
                </div>
              )}
            </div>

            <div className="card border-0 shadow-sm p-3 rounded-4 bg-white">
              <h5 className="fs-6 fw-bold text-secondary mb-3">📊 Xuất báo cáo</h5>
              <div className="d-flex gap-3 mb-2 small fw-semibold">
                <label><input type="radio" name="reportType" checked={reportType === 'week'} onChange={() => setReportType('week')} /> Theo tuần</label>
                <label><input type="radio" name="reportType" checked={reportType === 'month'} onChange={() => setReportType('month')} /> Theo tháng</label>
              </div>
              <div className="mb-3">
                <label className="form-label small text-muted" htmlFor="rp-date">{reportType === 'week' ? 'Chọn ngày trong tuần' : 'Chọn ngày trong tháng'}</label>
                <input id="rp-date" type="date" className="form-control form-control-sm" value={reportDate} onChange={(e) => e.target.value && setReportDate(e.target.value)} />
              </div>
              <button className="btn btn-success btn-sm fw-bold w-100" style={{ backgroundColor: '#20bf6b' }} onClick={exportReport} disabled={exporting}>
                📥 {exporting ? 'Đang tổng hợp...' : 'Xuất Excel (CSV)'}
              </button>
            </div>
          </div>

          {/* CỘT 2: Menu món ăn theo ngày + ca */}
          <div className="col-12 col-xl-5">
            <div className="card border-0 shadow-sm p-4 rounded-4 bg-white h-100">
              <h5 className="fs-6 fw-bold text-secondary mb-3">🍱 Menu món ăn (theo ngày + ca)</h5>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label small fw-bold" htmlFor="mn-date">Ngày</label>
                  <input id="mn-date" type="date" className="form-control form-control-sm" value={menuDate} onChange={(e) => e.target.value && setMenuDate(e.target.value)} />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-bold" htmlFor="mn-shift">Ca</label>
                  <select id="mn-shift" className="form-select form-select-sm" value={menuShift} onChange={(e) => setMenuShift(e.target.value)}>
                    {(config.data?.shifts ?? SHIFTS.map((s) => ({ shift: s, startTime: '' }))).map((s) => <option key={s.shift} value={s.shift}>{s.shift}{s.startTime ? ` (${s.startTime})` : ''}</option>)}
                  </select>
                </div>
              </div>

              {MENU_SLOTS.map((slot) => {
                const { names, preferredCount } = dishOptions(slot.category, menu[slot.key]);
                return (
                  <div className="mb-2" key={slot.key}>
                    <label className="form-label small text-secondary fw-semibold" htmlFor={`mn-${slot.key}`}>{slot.label}</label>
                    <select id={`mn-${slot.key}`} className="form-select form-select-sm" value={menu[slot.key]} disabled={!canEdit || loadedMenu.loading}
                      onChange={(e) => setMenu((m) => ({ ...m, [slot.key]: e.target.value }))}>
                      <option value="">-- Chọn món --</option>
                      {names.map((n, i) => <option key={n} value={n}>{n}{i >= preferredCount && preferredCount > 0 ? ' (nhóm khác)' : ''}</option>)}
                    </select>
                  </div>
                );
              })}

              <div className="mb-3">
                <label className="form-label small text-secondary fw-semibold" htmlFor="mn-note">Ghi chú thêm</label>
                <textarea id="mn-note" className="form-control form-control-sm" rows={2} maxLength={500} placeholder="Ví dụ: trái cây + rau ghém..." value={menu.note} disabled={!canEdit}
                  onChange={(e) => setMenu((m) => ({ ...m, note: e.target.value }))} />
              </div>

              <div className="d-flex gap-2">
                <button className="btn btn-success btn-sm fw-bold px-4" style={{ backgroundColor: '#16a34a' }} onClick={saveMenu} disabled={!canEdit || savingMenu}>
                  💾 {savingMenu ? 'Đang lưu...' : 'Lưu menu'}
                </button>
                <button className="btn btn-secondary btn-sm fw-bold px-4" onClick={() => { setMenuKey(''); loadedMenu.reload(); }}>Tải lại</button>
              </div>
            </div>
          </div>

          {/* CỘT 3: Tạo món ăn & Đăng ký cơm khách */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 shadow-sm p-3 rounded-4 bg-white">
              <h5 className="fs-6 fw-bold text-secondary mb-3">🍳 Tạo món ăn (Danh mục)</h5>
              <form onSubmit={handleAddDish}>
                <div className="mb-2">
                  <label className="form-label small fw-bold" htmlFor="dish-name">Tên món</label>
                  <input id="dish-name" type="text" className="form-control form-control-sm" placeholder="VD: Gà chiên mắm / Bún bò..." maxLength={150} value={dishName} onChange={(e) => setDishName(e.target.value)} disabled={!canEdit} required />
                </div>
                <div className="mb-2">
                  <span className="form-label small fw-bold d-block">Chọn nhóm món</span>
                  <div className="border rounded p-2 bg-light" style={{ maxHeight: '130px', overflowY: 'auto', fontSize: '12px' }}>
                    {categories.map((cat) => (
                      <div key={cat.key} className="form-check">
                        <input className="form-check-input" type="checkbox" id={`cat_${cat.key}`} disabled={!canEdit}
                          checked={selectedCategories.includes(cat.key)}
                          onChange={(e) => setSelectedCategories((s) => (e.target.checked ? [...s, cat.key] : s.filter((x) => x !== cat.key)))} />
                        <label className="form-check-label" htmlFor={`cat_${cat.key}`}>{cat.label}</label>
                      </div>
                    ))}
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm fw-bold w-100 mt-2" style={{ backgroundColor: '#0ea5e9' }} disabled={!canEdit}>➕ Thêm món</button>
              </form>

              <div className="mt-3" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                {(dishes.data ?? []).length === 0 && !dishes.loading && <div className="small text-muted text-center py-2">Chưa có món nào.</div>}
                {(dishes.data ?? []).map((dish) => (
                  <div key={dish.id} className="d-flex justify-content-between align-items-center border-bottom py-1 small">
                    <div className={dish.status === 'INACTIVE' ? 'opacity-50' : ''}>
                      <div className="fw-bold text-dark">{dish.name}</div>
                      <div className="text-muted" style={{ fontSize: '10px' }}>{dish.categories.map(catLabel).join(', ')}</div>
                    </div>
                    <div className="d-flex gap-1">
                      <button type="button" className={`badge border-0 ${dish.status === 'ACTIVE' ? 'bg-success' : 'bg-secondary'}`} style={{ fontSize: '9px' }} disabled={!canEdit}
                        title="Bấm để bật/tắt món" onClick={() => toggleDish(dish.id, dish.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')}>
                        {dish.status}
                      </button>
                      <button className="btn btn-outline-danger btn-sm py-0 px-1" style={{ fontSize: '10px' }} disabled={!canEdit} onClick={() => deleteDish(dish.id, dish.name)}>Xóa</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card border-0 shadow-sm p-3 rounded-4 bg-white">
              <h5 className="fs-6 fw-bold text-secondary mb-3">👥 Đăng ký cơm cho khách</h5>
              <form onSubmit={handleGuestBooking}>
                <div className="row g-2 mb-2">
                  <div className="col-6">
                    <input type="date" className="form-control form-control-sm" min={today} value={guestDate} onChange={(e) => e.target.value && setGuestDate(e.target.value)} aria-label="Ngày" />
                  </div>
                  <div className="col-6">
                    <select className="form-select form-select-sm" value={guestShift} onChange={(e) => setGuestShift(e.target.value)} aria-label="Ca">
                      {SHIFTS.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="col-8">
                    <select className="form-select form-select-sm" value={guestDish} onChange={(e) => setGuestDish(e.target.value)} aria-label="Loại món">
                      {(config.data?.dishTypes ?? ['Món mặn', 'Món chay']).map((d) => <option key={d}>{d}</option>)}
                    </select>
                  </div>
                  <div className="col-4">
                    <input type="number" min={1} max={200} className="form-control form-control-sm" value={guestQty} onChange={(e) => setGuestQty(Math.max(1, Number(e.target.value) || 1))} aria-label="Số suất" title="Số suất" />
                  </div>
                </div>
                <div className="mb-2">
                  <input type="text" className="form-control form-control-sm" placeholder="Tên khách (tuỳ chọn)" maxLength={150} value={guestName} onChange={(e) => setGuestName(e.target.value)} />
                </div>
                <div className="mb-2">
                  <input type="text" className="form-control form-control-sm" placeholder="Công ty/đơn vị (tuỳ chọn)" maxLength={150} value={guestCompany} onChange={(e) => setGuestCompany(e.target.value)} />
                </div>
                <button type="submit" className="btn btn-success btn-sm fw-bold w-100" style={{ backgroundColor: '#16a34a' }} disabled={!canEdit}>
                  ✅ Đăng ký ({guestTotal} suất khách ngày {formatDateVN(guestDate)})
                </button>
              </form>
              {(guests.data ?? []).length > 0 && (
                <ul className="list-unstyled small mt-2 mb-0" style={{ maxHeight: 150, overflowY: 'auto' }}>
                  {(guests.data ?? []).map((g) => (
                    <li key={g.id} className="d-flex justify-content-between align-items-center border-bottom py-1">
                      <span>{g.shift} · {g.dishType} · <b>{g.quantity}</b> suất{g.company ? ` · ${g.company}` : ''}{g.guestName ? ` (${g.guestName})` : ''}</span>
                      {canEdit && <button className="btn btn-link btn-sm text-danger p-0" onClick={() => deleteGuest(g.id)}>Huỷ</button>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* PHẦN DƯỚI: Xem trước menu theo tuần */}
        <div className="card border-0 shadow-sm p-4 rounded-4 bg-white mt-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <h5 className="fs-6 fw-bold text-secondary m-0">📅 Xem trước menu theo tuần</h5>
            <span className="text-muted small">Bảng 7 ngày theo ca ăn • Bấm vào 1 ngày để sửa</span>
          </div>
          <div className="row g-2 mb-3">
            <div className="col-md-3">
              <input type="date" className="form-control form-control-sm" value={weekDate} onChange={(e) => e.target.value && setWeekDate(e.target.value)} aria-label="Ngày trong tuần" />
            </div>
            <div className="col-md-3">
              <select className="form-select form-select-sm" value={weekShift} onChange={(e) => setWeekShift(e.target.value)} aria-label="Ca">
                {SHIFTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-md-6 d-flex gap-2">
              <button className="btn btn-light border btn-sm" onClick={() => setWeekDate(addDays(weekStart, -7))}>← Tuần trước</button>
              <button className="btn btn-primary btn-sm fw-bold px-3" style={{ backgroundColor: '#4b7bec' }} onClick={() => setWeekDate(today)}>Tuần này</button>
              <button className="btn btn-light border btn-sm" onClick={() => setWeekDate(addDays(weekStart, 7))}>Tuần sau →</button>
            </div>
          </div>
          <div className="table-responsive">
            <table className="table table-bordered text-center align-middle" style={{ fontSize: '12px' }}>
              <thead className="table-light">
                <tr>
                  <th>Loại món / Ngày</th>
                  {weekDays.map((d, i) => (
                    <th key={d} role="button" className={d === today ? 'table-primary' : ''} onClick={() => { setMenuDate(d); setMenuShift(weekShift); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                      {DOW[i]}<br />{formatDateVN(d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weekMenus.size === 0 ? (
                  <tr><td colSpan={8} className="text-center py-4 text-muted">{week.loading ? 'Đang tải...' : 'Tuần này chưa có menu nào cho ca đã chọn.'}</td></tr>
                ) : (
                  <>
                    {MENU_SLOTS.map((slot) => (
                      <tr key={slot.key}>
                        <th className="text-start table-light">{slot.label}</th>
                        {weekDays.map((d) => <td key={d}>{weekMenus.get(d)?.[slot.key] || <span className="text-muted">-</span>}</td>)}
                      </tr>
                    ))}
                    <tr>
                      <th className="text-start table-light">📝 Ghi chú</th>
                      {weekDays.map((d) => <td key={d} className="small text-muted">{weekMenus.get(d)?.note || ''}</td>)}
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};
