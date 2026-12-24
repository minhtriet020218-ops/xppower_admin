import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';
import type { AssetDTO } from '../dtos/AssetDTO';

export interface ProductionStats {
  totalLines: number;
  totalDevices: number;
  totalCategories: number;
  topLines: { name: string; count: number }[];
  categoryDistribution: { category: string; count: number }[];
}

interface StatusCounts { total: number; active: number; broken: number; other: number }

export interface LineSummary extends StatusCounts { code: string; owner: string | null }

export interface LineGroup {
  groupName: string;
  managerName: string | null;
  totalDevices: number;
  activeCount: number;
  brokenCount: number;
  otherCount: number;
  lines: LineSummary[];
}

export interface ProductionMap {
  totalGroups: number;
  totalLines: number;
  ungroupedLines: number;
  groups: LineGroup[];
}

export interface LineDetail extends StatusCounts {
  line: string;
  managers: string[];
  groups: string[];
  categories: { category: string; count: number }[];
}

export class ProductionService {
  static getStats(): Promise<ProductionStats> {
    return AxiosClient.get(API_ENDPOINTS.PRODUCTIONS.STATS);
  }

  static getMap(): Promise<ProductionMap> {
    return AxiosClient.get(API_ENDPOINTS.PRODUCTIONS.MAP);
  }

  static getLines(): Promise<LineDetail[]> {
    return AxiosClient.get(API_ENDPOINTS.PRODUCTIONS.LINES);
  }

  static getAssets(filter: { line?: string; group?: string }): Promise<AssetDTO[]> {
    return AxiosClient.get(API_ENDPOINTS.PRODUCTIONS.ASSETS, filter);
  }
}
