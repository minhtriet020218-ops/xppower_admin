import React, { useEffect, useState } from 'react';
import type { AttendanceStatusDTO } from '../../dtos/PersonalDTO';
import { PersonalService } from '../../services/PersonalService';
import { errorMessage } from '../../services/api/AxiosClient';
import { formatDateTime } from '../../utils/personalDate';

interface AttendancePunchPanelProps {
  onNotice: (type: 'success' | 'danger', text: string) => void;
  /** Gọi sau khi chấm công thành công (để lịch tải lại) */
  onPunched?: () => void;
}

const supportsWebAuthn = () => typeof window !== 'undefined' && !!window.PublicKeyCredential;

/** Lỗi của trình duyệt khi quét vân tay -> câu dễ hiểu */
const webAuthnMessage = (err: unknown): string => {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError') return 'Bạn đã huỷ hoặc quá thời gian quét vân tay.';
  if (name === 'InvalidStateError') return 'Thiết bị này đã được đăng ký trước đó.';
  if (name === 'SecurityError') return 'Trình duyệt chặn vì địa chỉ web không hợp lệ cho vân tay (cần HTTPS và đúng tên miền).';
  if (name === 'NotSupportedError') return 'Thiết bị/trình duyệt không hỗ trợ vân tay (WebAuthn).';
  return errorMessage(err, 'Không thực hiện được. Vui lòng thử lại.');
};

const getLocation = (): Promise<{ latitude: number; longitude: number; accuracy: number } | null> =>
  new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  });

/**
 * Chấm công bằng vân tay / FaceID / Windows Hello (WebAuthn).
 * Vân tay không rời khỏi thiết bị; server chỉ lưu khoá công khai. Chỉ chạy trên HTTPS hoặc localhost.
 */
export const AttendancePunchPanel: React.FC<AttendancePunchPanelProps> = ({ onNotice, onPunched }) => {
  const [status, setStatus] = useState<AttendanceStatusDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'punch' | 'register' | null>(null);
  const [showDevices, setShowDevices] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const secure = window.isSecureContext;
  const supported = supportsWebAuthn();

  const load = () => PersonalService.getAttendanceStatus()
    .then((s) => { setStatus(s); setLoadError(null); })
    .catch((err) => setLoadError(errorMessage(err)));

  useEffect(() => {
    let alive = true;
    PersonalService.getAttendanceStatus()
      .then((s) => { if (alive) setStatus(s); })
      .catch((err) => { if (alive) setLoadError(errorMessage(err)); });
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);

  const register = async () => {
    setBusy('register');
    try {
      const label = window.prompt('Đặt tên cho thiết bị này (vd: iPhone của tôi):', /iPhone|iPad|Android|Windows|Mac/.exec(navigator.userAgent)?.[0] ?? 'Điện thoại') ?? undefined;
      if (label === undefined) return;
      const r = await PersonalService.registerPasskey(label.trim() || undefined);
      onNotice('success', `Đã đăng ký vân tay trên "${r.deviceLabel}". Từ giờ bạn có thể chấm công.`);
      await load();
    } catch (err) {
      onNotice('danger', webAuthnMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const punch = async () => {
    setBusy('punch');
    try {
      const location = status?.geofence.enabled ? await getLocation() : null;
      const r = await PersonalService.punch(location);
      onNotice('success', `${r.type === 'in' ? '✅ Chấm công VÀO' : '✅ Chấm công RA'} lúc ${r.time} (${r.device}).`);
      setStatus((s) => (s ? { ...s, today: r.today } : s));
      onPunched?.();
    } catch (err) {
      onNotice('danger', webAuthnMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const removeDevice = async (id: string, label: string) => {
    if (!window.confirm(`Xoá vân tay đã đăng ký trên "${label}"?`)) return;
    try {
      await PersonalService.removePasskey(id);
      onNotice('success', 'Đã xoá thiết bị.');
      await load();
    } catch (err) { onNotice('danger', errorMessage(err)); }
  };

  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const today = status?.today;

  return (
    <section className="pp-panel pp-panel-green mb-3" aria-label="Chấm công vân tay">
      <div className="pp-panel-head fs-6 d-flex justify-content-between align-items-center">
        <span>🔐 Chấm công vân tay</span>
        <span className="fs-5 fw-bold text-dark" aria-label={`Bây giờ là ${clock}`}>{clock}</span>
      </div>
      <div className="pp-panel-body d-flex flex-column gap-2">
        {!secure && (
          <div className="alert alert-warning py-2 small m-0">
            Vân tay chỉ hoạt động khi mở web bằng <b>https://</b> (hoặc http://localhost). Hãy mở hệ thống qua địa chỉ HTTPS của công ty.
          </div>
        )}
        {secure && !supported && <div className="alert alert-warning py-2 small m-0">Trình duyệt này không hỗ trợ vân tay (WebAuthn). Hãy dùng Chrome/Safari/Edge bản mới.</div>}
        {loadError && <div className="alert alert-danger py-2 small m-0">{loadError}</div>}

        <div className="d-flex flex-wrap align-items-center gap-3">
          {status?.registered ? (
            <button type="button" className="btn btn-success btn-lg fw-bold px-4" onClick={punch} disabled={!!busy || !secure || !supported}>
              {busy === 'punch' ? 'Đang xác thực...' : today?.checkIn ? '👆 Chấm công RA' : '👆 Chấm công VÀO'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary fw-bold" onClick={register} disabled={!!busy || !secure || !supported || !status}>
              {busy === 'register' ? 'Đang đăng ký...' : '➕ Đăng ký vân tay trên thiết bị này'}
            </button>
          )}
          <div className="small">
            <div>Hôm nay: vào <b>{today?.checkIn ?? '--:--'}</b> · ra <b>{today?.checkOut ?? '--:--'}</b></div>
            {today && today.punches.length > 0 && <div className="text-muted">{today.punches.length} lần quẹt: {today.punches.map((p) => p.time).join(', ')}</div>}
            {status?.geofence.enabled && <div className="text-muted">📍 Cần bật vị trí, trong phạm vi {status.geofence.radiusM}m quanh văn phòng.</div>}
          </div>
        </div>

        {status?.registered && (
          <div className="small">
            <button type="button" className="btn btn-link btn-sm p-0" aria-expanded={showDevices} onClick={() => setShowDevices((v) => !v)}>
              {showDevices ? 'Ẩn' : 'Quản lý'} thiết bị đã đăng ký ({status.passkeys.length}/{status.maxPasskeys})
            </button>
            {showDevices && (
              <ul className="list-unstyled m-0 mt-1 d-flex flex-column gap-1">
                {status.passkeys.map((k) => (
                  <li key={k.id} className="d-flex justify-content-between align-items-center border rounded-2 px-2 py-1">
                    <span><b>{k.deviceLabel}</b> <span className="text-muted">· đăng ký {formatDateTime(k.createdAt)}{k.lastUsedAt ? ` · dùng lần cuối ${formatDateTime(k.lastUsedAt)}` : ''}</span></span>
                    <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => removeDevice(k.id, k.deviceLabel)}>Xoá</button>
                  </li>
                ))}
                {status.passkeys.length < status.maxPasskeys && (
                  <li><button type="button" className="btn btn-outline-primary btn-sm" onClick={register} disabled={!!busy || !secure || !supported}>+ Thêm thiết bị khác</button></li>
                )}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
