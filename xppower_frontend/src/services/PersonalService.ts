import type {
  AttendanceDayDTO,
  AttendanceStatusDTO,
  LeaveRequestDTO,
  LeaveRequestPayload,
  MealOrderDTO,
  MealOrderItem,
  MyProfileDTO,
  PunchResultDTO,
  ShiftChangeDTO,
  ShiftChangePayload,
} from '../dtos/PersonalDTO';
import type { AssetDTO } from '../dtos/AssetDTO';
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';
import { SessionStore } from './SessionStore';

/**
 * Trang cá nhân — gọi thẳng API /api/v1/personal/* của backend.
 * Bản cũ: lỗi API thì tự lưu vào localStorage và báo "Đã gửi" => đơn trùng / bị từ chối vẫn hiện là thành công,
 * và hồ sơ được ghép bằng API /users (chỉ ADMIN gọi được). Nay lỗi được báo đúng cho người dùng.
 */
export class PersonalService {
  static getCurrentUsername(): string {
    return SessionStore.get()?.username || '';
  }

  /** Hồ sơ: ghép users (họ tên, email) + staff (chức vụ, ca làm) ngay trên server */
  static getMyProfile(): Promise<MyProfileDTO> {
    return AxiosClient.get<MyProfileDTO>(API_ENDPOINTS.PERSONAL.ME);
  }

  /** Tài sản đang dùng (staffCode / mail) và đang quản lý (managedBy) */
  static getMyAssets(): Promise<{ owned: AssetDTO[]; managed: AssetDTO[] }> {
    return AxiosClient.get(API_ENDPOINTS.PERSONAL.ASSETS);
  }

  static getAttendance(monthKey: string, signal?: AbortSignal): Promise<AttendanceDayDTO[]> {
    return AxiosClient.get<AttendanceDayDTO[]>(API_ENDPOINTS.PERSONAL.ATTENDANCE, { month: monthKey }, signal);
  }

  // ---------- Nghỉ phép ----------
  static getLeaveRequests(): Promise<LeaveRequestDTO[]> {
    return AxiosClient.get<LeaveRequestDTO[]>(API_ENDPOINTS.PERSONAL.LEAVE);
  }

  static createLeaveRequest(payload: LeaveRequestPayload): Promise<LeaveRequestDTO> {
    return AxiosClient.post<LeaveRequestDTO>(API_ENDPOINTS.PERSONAL.LEAVE, payload);
  }

  static cancelLeaveRequest(id: string): Promise<{ message: string }> {
    return AxiosClient.delete(`${API_ENDPOINTS.PERSONAL.LEAVE}/${id}`);
  }

  // ---------- Đổi ca ----------
  static getShiftChanges(): Promise<ShiftChangeDTO[]> {
    return AxiosClient.get<ShiftChangeDTO[]>(API_ENDPOINTS.PERSONAL.SHIFT_CHANGE);
  }

  static createShiftChange(payload: ShiftChangePayload): Promise<ShiftChangeDTO> {
    return AxiosClient.post<ShiftChangeDTO>(API_ENDPOINTS.PERSONAL.SHIFT_CHANGE, payload);
  }

  // ---------- Đặt cơm ----------
  static getMealOrders(): Promise<MealOrderDTO[]> {
    return AxiosClient.get<MealOrderDTO[]>(API_ENDPOINTS.PERSONAL.MEAL_ORDERS);
  }

  static createMealOrder(items: MealOrderItem[]): Promise<MealOrderDTO> {
    return AxiosClient.post<MealOrderDTO>(API_ENDPOINTS.PERSONAL.MEAL_ORDERS, {
      items: items.map(({ date, shift, dish }) => ({ date, shift, dish })),
    });
  }

  static cancelMealOrder(date: string): Promise<{ message: string }> {
    return AxiosClient.delete(`${API_ENDPOINTS.PERSONAL.MEAL_ORDERS}/${date}`);
  }

  // ---------- Chấm công vân tay ----------
  static getAttendanceStatus(): Promise<AttendanceStatusDTO> {
    return AxiosClient.get<AttendanceStatusDTO>(API_ENDPOINTS.ATTENDANCE.STATUS);
  }

  static async registerPasskey(deviceLabel?: string): Promise<{ verified: boolean; deviceLabel: string }> {
    // Tải thư viện WebAuthn khi cần (không làm nặng lần tải trang đầu)
    const { startRegistration } = await import('@simplewebauthn/browser');
    const optionsJSON = await AxiosClient.post<PublicKeyCredentialCreationOptionsJSON>(API_ENDPOINTS.ATTENDANCE.REGISTER_OPTIONS, { deviceLabel });
    const response = await startRegistration({ optionsJSON });
    return AxiosClient.post(API_ENDPOINTS.ATTENDANCE.REGISTER_VERIFY, { response, deviceLabel });
  }

  static async punch(location?: { latitude: number; longitude: number; accuracy: number } | null): Promise<PunchResultDTO> {
    const { startAuthentication } = await import('@simplewebauthn/browser');
    const optionsJSON = await AxiosClient.post<PublicKeyCredentialRequestOptionsJSON>(API_ENDPOINTS.ATTENDANCE.PUNCH_OPTIONS);
    const response = await startAuthentication({ optionsJSON });
    return AxiosClient.post<PunchResultDTO>(API_ENDPOINTS.ATTENDANCE.PUNCH_VERIFY, { response, location: location ?? undefined });
  }

  static removePasskey(id: string): Promise<{ message: string }> {
    return AxiosClient.delete(API_ENDPOINTS.ATTENDANCE.MY_PASSKEY(id));
  }
}
