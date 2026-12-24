import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';
import type { LeaveRequestDTO, RequestStatus, ShiftChangeDTO } from '../dtos/PersonalDTO';

export interface HrmStats {
  totalStaff: number;
  forgotCheckIn: number;
  forgotCheckOut: number;
  pendingLeave: number;
  pendingShiftChanges: number;
  departmentDistribution: { name: string; count: number }[];
  shiftDistribution: { shift: string; count: number }[];
}

interface Person { username: string; fullName: string; department: string }
export type HrmLeaveRequest = LeaveRequestDTO & Person;
export type HrmShiftChange = ShiftChangeDTO & Person & { staffShift: string | null };

export type DayStatus = 'Đủ công' | 'Đang làm' | 'Thiếu giờ ra' | 'Thiếu giờ vào' | 'Nghỉ phép' | 'Cuối tuần' | 'Chưa chấm công' | 'Chưa đến ngày';

export interface AttendanceRow {
  username: string;
  fullName: string;
  department: string;
  shift: string;
  checkIn: string | null;
  checkOut: string | null;
  punches: number;
  manual: boolean;
  leave: string | null;
  late: boolean;
  status: DayStatus;
}

export interface PunchLog { id: string; time: string; method: string; note: string | null; createdBy: string | null; ip: string | null }

export interface ReportRow {
  username: string;
  fullName: string;
  department: string;
  shift: string;
  workDays: number;
  missingPunchDays: number;
  lateDays: number;
  leaveDays: number;
  totalMinutes: number;
}

type Review = Extract<RequestStatus, 'Đã duyệt' | 'Từ chối'>;

export class HrmService {
  static getStats(): Promise<HrmStats> {
    return AxiosClient.get(API_ENDPOINTS.HRM.STATS);
  }

  static getPendingCounts(): Promise<{ leave: number; shift: number }> {
    return AxiosClient.get(API_ENDPOINTS.HRM.PENDING);
  }

  static getLeaveRequests(params: { status?: string; q?: string } = {}): Promise<HrmLeaveRequest[]> {
    return AxiosClient.get(API_ENDPOINTS.HRM.LEAVE, params);
  }

  static reviewLeave(id: string, status: Review, note?: string): Promise<{ message: string }> {
    return AxiosClient.patch(`${API_ENDPOINTS.HRM.LEAVE}/${id}`, { status, note });
  }

  static getShiftChanges(params: { status?: string; q?: string } = {}): Promise<HrmShiftChange[]> {
    return AxiosClient.get(API_ENDPOINTS.HRM.SHIFT, params);
  }

  static reviewShift(id: string, status: Review, note?: string): Promise<{ message: string }> {
    return AxiosClient.patch(`${API_ENDPOINTS.HRM.SHIFT}/${id}`, { status, note });
  }

  static getAttendance(date: string): Promise<{ date: string; items: AttendanceRow[] }> {
    return AxiosClient.get(API_ENDPOINTS.HRM.ATTENDANCE, { date });
  }

  static getPunchLogs(username: string, date: string): Promise<PunchLog[]> {
    return AxiosClient.get(API_ENDPOINTS.HRM.ATTENDANCE_LOGS, { username, date });
  }

  static addManualPunch(payload: { username: string; date: string; time: string; note: string }): Promise<{ message: string }> {
    return AxiosClient.post(API_ENDPOINTS.HRM.MANUAL_PUNCH, payload);
  }

  static removeManualPunch(id: string): Promise<{ message: string }> {
    return AxiosClient.delete(`${API_ENDPOINTS.HRM.ATTENDANCE_LOGS}/${id}`);
  }

  static getReport(month: string): Promise<{ month: string; items: ReportRow[] }> {
    return AxiosClient.get(API_ENDPOINTS.HRM.REPORT, { month });
  }
}
