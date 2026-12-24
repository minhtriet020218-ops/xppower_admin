/** Một ngày chấm công (giờ dạng "HH:mm", ngày dạng "YYYY-MM-DD") */
export interface AttendanceDayDTO {
  date: string;
  checkIn?: string | null;
  checkOut?: string | null;
  /** Số lần quẹt trong ngày */
  punches?: number;
  /** Có giờ do HRM chấm công bổ sung */
  manual?: boolean;
  /** Nghỉ phép đã duyệt, vd "Phép năm · Cả ngày" */
  leave?: string;
}

export type LeaveType = "Phép năm" | "Nghỉ ốm" | "Nghỉ việc riêng" | "Nghỉ không lương";
export type LeaveDuration = "Cả ngày" | "Nửa ngày sáng" | "Nửa ngày chiều";
export type RequestStatus = "Chờ duyệt" | "Đã duyệt" | "Từ chối";

export interface LeaveRequestPayload {
  managerEmail: string;
  leaderEmail?: string;
  supervisorEmail?: string;
  leaveType: LeaveType;
  duration: LeaveDuration;
  fromDate: string;
  toDate: string;
  reason?: string;
}

/** Kết quả duyệt (HRM) */
export interface ReviewInfo {
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface LeaveRequestDTO extends LeaveRequestPayload, ReviewInfo {
  id: string;
  status: RequestStatus;
  createdAt: string;
}

export interface ShiftChangePayload {
  currentShift: string;
  desiredShift: string;
  reason: string;
}

export interface ShiftChangeDTO extends ShiftChangePayload, ReviewInfo {
  id: string;
  status: RequestStatus;
  createdAt: string;
}

export interface MealOrderItem {
  date: string;
  shift: string;
  dish: string;
  /** Thời điểm đã nhận cơm (quét QR) */
  servedAt?: string | null;
}

export interface MealOrderDTO {
  id: string;
  items: MealOrderItem[];
  createdAt: string;
}

/** Thông tin người đang đăng nhập, ghép từ users + staff */
export interface MyProfileDTO {
  username: string;
  fullName: string;
  email: string;
  department: string;
  position: string;
  shift: string;
  role: string;
  /** Có hồ sơ trong bảng nhân sự (staff) */
  isStaff?: boolean;
}

/** Trạng thái chấm công vân tay của người đăng nhập */
export interface AttendanceStatusDTO {
  registered: boolean;
  passkeys: { id: string; deviceLabel: string; createdAt: string; lastUsedAt: string | null }[];
  maxPasskeys: number;
  today: { punches: { time: string; method: string }[]; checkIn: string | null; checkOut: string | null };
  geofence: { enabled: boolean; radiusM?: number };
}

export interface PunchResultDTO {
  punchedAt: string;
  time: string;
  type: 'in' | 'out';
  device: string;
  today: AttendanceStatusDTO['today'];
}
