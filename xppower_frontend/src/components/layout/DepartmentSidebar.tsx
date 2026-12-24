import React from 'react';

export interface SidebarItem<K extends string> {
  key: K;
  label: string;
  icon: string;
  badge?: number;
}

interface DepartmentSidebarProps<K extends string> {
  title: string;
  icon: string;
  items: SidebarItem<K>[];
  active: K;
  onSelect: (key: K) => void;
}

/** Sidebar dùng chung cho HRM / Productions (trước đây mỗi trang tự chép 1 bản, nhiều nút không bấm được) */
export function DepartmentSidebar<K extends string>({ title, icon, items, active, onSelect }: DepartmentSidebarProps<K>) {
  return (
    <aside className="xp-sidebar text-white p-3 d-flex flex-column no-print" aria-label={title}>
      <div className="fw-bold fs-6 mb-3 d-flex align-items-center gap-2 px-2">
        <span aria-hidden="true">{icon}</span> {title}
      </div>
      <div className="xp-side-list d-flex flex-column gap-1">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`xp-side-btn ${active === item.key ? 'active' : ''}`}
            aria-current={active === item.key ? 'page' : undefined}
            onClick={() => onSelect(item.key)}
          >
            <span aria-hidden="true">{item.icon}</span>
            <span className="flex-grow-1">{item.label}</span>
            {!!item.badge && <span className="badge rounded-pill bg-danger">{item.badge > 99 ? '99+' : item.badge}</span>}
          </button>
        ))}
      </div>
    </aside>
  );
}

/** Khung trang con: sidebar + nội dung */
export const DepartmentLayout: React.FC<{ sidebar: React.ReactNode; children: React.ReactNode }> = ({ sidebar, children }) => (
  <div className="d-flex xp-dept-layout bg-light font-sans">
    {sidebar}
    <main className="flex-grow-1 p-3 p-md-4 min-w-0" style={{ minWidth: 0 }}>{children}</main>
  </div>
);
