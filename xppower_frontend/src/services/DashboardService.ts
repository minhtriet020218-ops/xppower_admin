import { type DashboardStatsDTO } from '../dtos/DashboardDTO';
import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';

export class DashboardService {
  /** Lấy số liệu thống kê tổng quan cho Dashboard từ Backend */
  static getStats(): Promise<DashboardStatsDTO> {
    return AxiosClient.get<DashboardStatsDTO>(API_ENDPOINTS.DASHBOARD.GET_STATS);
  }
}
