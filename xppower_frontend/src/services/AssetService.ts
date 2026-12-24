import type { AssetDTO, AuditLogDTO, ImportResultDTO } from '../dtos/AssetDTO';
import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';

type AssetPayload = Partial<Omit<AssetDTO, 'id' | 'imageUrl' | 'createdAt' | 'updatedAt'>>;

/** Đóng gói dữ liệu + file ảnh thành multipart/form-data. imageUrl do server quản lý nên không gửi. */
const toFormData = (data: AssetPayload, image: File): FormData => {
  const form = new FormData();
  Object.entries(data).forEach(([key, value]) => {
    if (value !== undefined && value !== null && key !== 'createdAt' && key !== 'updatedAt' && key !== 'imageUrl' && key !== 'id') {
      form.append(key, String(value));
    }
  });
  form.append('image', image);
  return form;
};

export interface HandoverPayload {
  ids: string[];
  staffCode: string;
  assignedTo: string;
  mailUser?: string;
  department?: string;
  note?: string;
}

export class AssetService {
  // Lấy danh sách
  static getAssets(): Promise<AssetDTO[]> {
    return AxiosClient.get<AssetDTO[]>(API_ENDPOINTS.ASSETS.GET_LIST);
  }

  // Tạo mới (có thể kèm hình ảnh)
  static createAsset(data: AssetPayload, image?: File | null): Promise<AssetDTO> {
    return image
      ? AxiosClient.postForm<AssetDTO>(API_ENDPOINTS.ASSETS.GET_LIST, toFormData(data, image))
      : AxiosClient.post<AssetDTO>(API_ENDPOINTS.ASSETS.GET_LIST, data);
  }

  // Cập nhật (kèm ảnh mới; removeImage = xoá ảnh hiện tại; không gửi gì = giữ nguyên ảnh)
  static updateAsset(id: string, data: AssetPayload, image?: File | null, removeImage = false): Promise<AssetDTO> {
    const url = API_ENDPOINTS.ASSETS.GET_BY_ID(id);
    if (image) return AxiosClient.putForm<AssetDTO>(url, toFormData(data, image));
    return AxiosClient.put<AssetDTO>(url, removeImage ? { ...data, removeImage: true } : data);
  }

  // Xóa / Thanh lý (Asset Liquidation)
  static async deleteAssets(ids: string[]): Promise<void> {
    await AxiosClient.delete(API_ENDPOINTS.ASSETS.GET_LIST, { ids });
  }

  /** Import nhiều dòng trong 1 request (server chạy 1 transaction, báo lỗi theo từng dòng) */
  static importAssets(rows: (AssetPayload & { __line?: number })[], mode: 'skip' | 'update'): Promise<ImportResultDTO<AssetDTO>> {
    return AxiosClient.post(API_ENDPOINTS.ASSETS.IMPORT, { rows, mode });
  }

  static handover(payload: HandoverPayload): Promise<{ message: string; items: AssetDTO[] }> {
    return AxiosClient.post(API_ENDPOINTS.ASSETS.HANDOVER, payload);
  }

  static recall(ids: string[], status: string, note?: string): Promise<{ message: string; items: AssetDTO[] }> {
    return AxiosClient.post(API_ENDPOINTS.ASSETS.RECALL, { ids, status, note });
  }

  static getHistory(id: string): Promise<AuditLogDTO[]> {
    return AxiosClient.get<AuditLogDTO[]>(API_ENDPOINTS.ASSETS.HISTORY(id));
  }
}
