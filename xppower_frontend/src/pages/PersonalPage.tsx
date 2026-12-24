import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from '../components/layout/Header';
import { AttendanceCalendar } from '../components/personal/AttendanceCalendar';
import { AttendancePunchPanel } from '../components/personal/AttendancePunchPanel';
import { MyAssetsPanel } from '../components/personal/MyAssetsPanel';
import { CanteenOrderPanel } from '../components/personal/CanteenOrderPanel';
import { LeaveRequestPanel } from '../components/personal/LeaveRequestPanel';
import { ShiftChangePanel } from '../components/personal/ShiftChangePanel';
import { PersonalService } from '../services/PersonalService';
import { useApi } from '../hooks/useApi';
import { toMonthKey } from '../utils/personalDate';
import type { PageProps } from '../types/navigation';
import './PersonalPage.css';

interface Notice {
  type: 'success' | 'danger';
  text: string;
}

export const PersonalPage: React.FC<PageProps> = ({ onLogout, onTabChange }) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIndex, setMonthIndex] = useState(now.getMonth());

  // Hồ sơ + thiết bị: 2 API riêng của Trang cá nhân (bản cũ gọi /users — chỉ ADMIN mới gọi được)
  const profileApi = useApi(() => PersonalService.getMyProfile(), []);
  const assetsApi = useApi(() => PersonalService.getMyAssets(), []);
  const attendance = useApi((signal) => PersonalService.getAttendance(toMonthKey(year, monthIndex), signal), [year, monthIndex]);
  const profile = profileApi.data ?? null;

  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  const showNotice = useCallback((type: Notice['type'], text: string) => {
    setNotice({ type, text });
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), type === 'danger' ? 7000 : 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const shiftMonth = (delta: number) => {
    const d = new Date(year, monthIndex + delta, 1);
    setYear(d.getFullYear());
    setMonthIndex(d.getMonth());
  };

  const goToday = () => {
    const d = new Date();
    setYear(d.getFullYear());
    setMonthIndex(d.getMonth());
  };

  return (
    <div className="bg-light min-vh-100 font-sans">
      <Header onLogout={onLogout} activeTab="personal" onTabChange={onTabChange} />

      {notice && (
        <div className="pp-toast">
          <div className={`alert alert-${notice.type} shadow d-flex justify-content-between align-items-start gap-2 m-0`} role={notice.type === 'danger' ? 'alert' : 'status'}>
            <span>{notice.text}</span>
            <button type="button" className="btn-close" aria-label="Đóng thông báo" onClick={() => setNotice(null)} />
          </div>
        </div>
      )}

      <main className="container-fluid px-3 px-md-4 py-4">
        <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-4">
          <h1 className="fs-3 fw-bold m-0">Trang cá nhân</h1>
          {profile && (
            <div className="small text-muted">
              <b className="text-dark">{profile.fullName}</b> · {profile.username} · {profile.department} · Ca: {profile.shift}
            </div>
          )}
        </div>
        {profileApi.error && <div className="alert alert-danger py-2 small">Không tải được hồ sơ: {profileApi.error}</div>}

        <div className="pp-layout">
          <div className="d-flex flex-column gap-3">
            <MyAssetsPanel
              owned={assetsApi.data?.owned ?? []}
              managed={assetsApi.data?.managed ?? []}
              loading={assetsApi.loading}
              error={assetsApi.error ? 'Không tải được danh sách thiết bị. Kiểm tra kết nối máy chủ rồi tải lại trang.' : null}
            />
            <CanteenOrderPanel username={profile?.username ?? PersonalService.getCurrentUsername()} onNotice={showNotice} />
          </div>

          <div>
            <AttendancePunchPanel onNotice={showNotice} onPunched={attendance.reload} />
            <AttendanceCalendar
              year={year}
              monthIndex={monthIndex}
              records={attendance.data ?? []}
              loading={attendance.loading}
              error={attendance.error}
              onPrev={() => shiftMonth(-1)}
              onNext={() => shiftMonth(1)}
              onToday={goToday}
            />
          </div>

          <div className="d-flex flex-column gap-3">
            <LeaveRequestPanel profile={profile} onNotice={showNotice} onChanged={attendance.reload} />
            <ShiftChangePanel profile={profile} onNotice={showNotice} />
          </div>
        </div>
      </main>
    </div>
  );
};
