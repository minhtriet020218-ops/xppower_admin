/** Thông báo nổi dùng chung (thay cho alert() chặn màn hình). Hiển thị bởi <ToastHost />. */
export type ToastType = 'success' | 'danger' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  text: string;
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const toastStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  getSnapshot: () => items,
  dismiss(id: number) {
    items = items.filter((t) => t.id !== id);
    emit();
  },
};

function show(type: ToastType, text: string, ms = type === 'danger' ? 6000 : 3500) {
  const id = nextId++;
  items = [...items.slice(-4), { id, type, text }]; // tối đa 5 thông báo
  emit();
  window.setTimeout(() => toastStore.dismiss(id), ms);
  return id;
}

export const toast = {
  success: (text: string) => show('success', text),
  error: (text: string) => show('danger', text),
  warning: (text: string) => show('warning', text),
  info: (text: string) => show('info', text),
};
