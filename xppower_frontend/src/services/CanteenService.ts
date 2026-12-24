import { AxiosClient } from './api/AxiosClient';
import { API_ENDPOINTS } from './api/Endpoints';

export interface ShiftConfig { shift: string; startTime: string; endTime: string; deadlineHours: number }
export interface CanteenConfig {
  shifts: ShiftConfig[];
  dishTypes: string[];
  categories: { key: string; label: string }[];
}

export interface DishDTO { id: string; name: string; categories: string[]; status: 'ACTIVE' | 'INACTIVE' }

export interface MenuDTO {
  id?: string;
  date: string;
  shift: string;
  mainDish: string;
  subDish1: string;
  subDish2: string;
  veggieDish: string;
  soupDish: string;
  dessert: string;
  note: string;
}

export const MENU_SLOTS: { key: keyof Omit<MenuDTO, 'id' | 'date' | 'shift' | 'note'>; label: string; category: string }[] = [
  { key: 'mainDish', label: '🥩 Món mặn chính', category: 'meat_main' },
  { key: 'subDish1', label: '🍗 Món phụ 1', category: 'meat_1' },
  { key: 'subDish2', label: '🍤 Món phụ 2', category: 'meat_2' },
  { key: 'veggieDish', label: '🥗 Món chay 1', category: 'veggie_1' },
  { key: 'soupDish', label: '🍲 Món canh', category: 'soup' },
  { key: 'dessert', label: '🍉 Tráng miệng', category: 'dessert' },
];

export interface GuestDTO {
  id: string;
  date: string;
  shift: string;
  dishType: string;
  guestName: string;
  company: string;
  quantity: number;
  createdBy: string | null;
}

export interface CanteenReport {
  type: 'week' | 'month' | 'day';
  from: string;
  to: string;
  totals: { employees: number; guests: number; served: number };
  summary: { date: string; shift: string; dish: string; employees: number; guests: number; served: number }[];
  details: { date: string; shift: string; dish: string; username: string; fullName: string; department: string; servedTime: string | null }[];
}

export interface MealOrderLookup {
  id: string;
  date: string;
  username: string;
  fullName: string;
  department: string;
  shift: string;
  dish: string;
  servedTime: string | null;
  servedBy: string | null;
}

export class CanteenService {
  static getConfig(): Promise<CanteenConfig> {
    return AxiosClient.get(API_ENDPOINTS.CANTEEN.CONFIG);
  }

  static updateDeadline(shift: string, deadlineHours: number): Promise<ShiftConfig> {
    return AxiosClient.put(API_ENDPOINTS.CANTEEN.DEADLINE(shift), { deadlineHours });
  }

  static getDishes(): Promise<DishDTO[]> {
    return AxiosClient.get(API_ENDPOINTS.CANTEEN.DISHES);
  }

  static createDish(name: string, categories: string[]): Promise<DishDTO> {
    return AxiosClient.post(API_ENDPOINTS.CANTEEN.DISHES, { name, categories });
  }

  static updateDish(id: string, changes: Partial<Pick<DishDTO, 'status' | 'categories' | 'name'>>): Promise<DishDTO> {
    return AxiosClient.patch(`${API_ENDPOINTS.CANTEEN.DISHES}/${id}`, changes);
  }

  static deleteDish(id: string): Promise<{ message: string }> {
    return AxiosClient.delete(`${API_ENDPOINTS.CANTEEN.DISHES}/${id}`);
  }

  static getMenus(from: string, to: string, shift?: string): Promise<{ from: string; to: string; items: MenuDTO[] }> {
    return AxiosClient.get(API_ENDPOINTS.CANTEEN.MENUS, { from, to, shift });
  }

  static saveMenu(menu: MenuDTO): Promise<MenuDTO | { deleted: true; message: string }> {
    return AxiosClient.put(API_ENDPOINTS.CANTEEN.MENUS, menu);
  }

  static getGuests(date: string): Promise<GuestDTO[]> {
    return AxiosClient.get(API_ENDPOINTS.CANTEEN.GUESTS, { date });
  }

  static createGuest(payload: Omit<GuestDTO, 'id' | 'createdBy'>): Promise<GuestDTO> {
    return AxiosClient.post(API_ENDPOINTS.CANTEEN.GUESTS, payload);
  }

  static deleteGuest(id: string): Promise<{ message: string }> {
    return AxiosClient.delete(`${API_ENDPOINTS.CANTEEN.GUESTS}/${id}`);
  }

  static getReport(type: 'week' | 'month' | 'day', date: string): Promise<CanteenReport> {
    return AxiosClient.get(API_ENDPOINTS.CANTEEN.REPORT, { type, date });
  }

  static lookupOrder(code: string, date: string): Promise<MealOrderLookup> {
    return AxiosClient.get(API_ENDPOINTS.CANTEEN.LOOKUP, { code, date });
  }

  static serveOrder(code: string, date: string): Promise<{ message: string; order: MealOrderLookup }> {
    return AxiosClient.post(API_ENDPOINTS.CANTEEN.SERVE, { code, date });
  }
}
