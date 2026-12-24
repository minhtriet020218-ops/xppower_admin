import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';
import type { ImportResultDTO } from '../dtos/AssetDTO';

export interface StaffDTO {
  id: string;
  staffCode: string;
  fullName: string;
  position: string;
  department: string;
  email: string;
  hireDate: string;
  shift: string;
}

export class DepartmentService {
  // Lấy danh sách nhân viên từ PostgreSQL
  static getStaffList(): Promise<StaffDTO[]> {
    return AxiosClient.get<StaffDTO[]>(API_ENDPOINTS.STAFF.LIST);
  }

  // ➕ Tạo mới nhân viên và lưu vào database
  static createStaff(data: Omit<StaffDTO, 'id'>): Promise<StaffDTO> {
    return AxiosClient.post<StaffDTO>(API_ENDPOINTS.STAFF.LIST, data);
  }

  // ✏️ Cập nhật thông tin nhân viên trong database (chỉ gửi trường cần đổi)
  static updateStaff(id: string, data: Partial<StaffDTO>): Promise<StaffDTO> {
    return AxiosClient.put<StaffDTO>(API_ENDPOINTS.STAFF.BY_ID(id), data);
  }

  // 🗑️ Xóa nhân viên khỏi database
  static async deleteStaff(id: string): Promise<void> {
    await AxiosClient.delete(API_ENDPOINTS.STAFF.BY_ID(id));
  }

  // 🗑️ Xoá nhiều nhân viên trong 1 request
  static deleteManyStaff(ids: string[]): Promise<{ message: string; deletedIds: string[] }> {
    return AxiosClient.delete(API_ENDPOINTS.STAFF.LIST, { ids });
  }

  // 📥 Import CSV
  static importStaff(rows: (Partial<StaffDTO> & { __line?: number })[], mode: 'skip' | 'update'): Promise<ImportResultDTO<StaffDTO>> {
    return AxiosClient.post(API_ENDPOINTS.STAFF.IMPORT, { rows, mode });
  }
}
