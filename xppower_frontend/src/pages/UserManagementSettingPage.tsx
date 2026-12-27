import React, { useState, useEffect, useMemo } from 'react';
import { Header } from '../components/layout/Header';
import { UserService, type UserDTO, type TabPermission } from '../services/UserService';
import { errorMessage } from '../services/api/AxiosClient';
import { SessionStore } from '../services/SessionStore';
import { Pagination } from '../components/common/Pagination';
import { AuditLogPanel } from '../components/settings/AuditLogPanel';
import { usePagination } from '../hooks/usePagination';
import { DEFAULT_PERMISSIONS, isAdmin as isSessionAdmin, mergePermissions, PERMISSION_TABS } from '../utils/permissions';
import { formatDateTime } from '../utils/personalDate';
import { toast } from '../utils/toast';
import type { PageProps } from '../types/navigation';

type UserManagementSettingPageProps = PageProps;
const MIN_PASSWORD = 6;
const clonePermissions = (list: TabPermission[]) => list.map((p) => ({ ...p }));

/** Giải thích ý nghĩa ma trận quyền (dùng ở form tạo mới và hộp thoại sửa) */
const PermissionMatrixNote = () => (
  <div className="small text-muted mb-2">
    ℹ️ Tài khoản mới mặc định chỉ vào được <b>Trang cá nhân</b>.
    {' '}<b>Không được phép</b>: USER không thấy tab đó.
    {' '}<b>View only</b> / <b>View + Edit</b>: USER xem được tab đó, nhưng chỉ ADMIN được thêm / sửa / xoá (USER chỉ sửa Trang cá nhân của mình).
    {' '}Tick <b>Admin</b> thì có toàn quyền, không cần ma trận.
  </div>
);

type SettingTabType = 'users' | 'branches' | 'history' | 'general' | 'security';

export const UserManagementSettingPage: React.FC<UserManagementSettingPageProps> = ({ onLogout, onTabChange }) => {
  const [activeTab, setActiveTab] = useState<SettingTabType>('users');

  // State form tạo người dùng mới
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);

  // Ma trận quyền mặc định (dùng chung với Header/backend: utils/permissions.ts)
  const [permissions, setPermissions] = useState<TabPermission[]>(() => clonePermissions(DEFAULT_PERMISSIONS));

  // State danh sách users từ Database
  const [users, setUsers] = useState<UserDTO[]>([]);
  // USER (có quyền xem Cài đặt) không gọi API danh sách user — chỉ ADMIN được xem
  const [isLoading, setIsLoading] = useState<boolean>(() => isSessionAdmin());
  const [searchKeyword, setSearchKeyword] = useState('');

  // --- 🛠️ STATE QUẢN LÝ MODAL EDIT USER ---
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDTO | null>(null);
  const [editForm, setEditForm] = useState({
    username: '',
    fullName: '',
    email: '',
    department: '',
    isActive: true,
    isAdmin: false,
    newPassword: '',
  });
  const [editPermissions, setEditPermissions] = useState<TabPermission[]>(() => clonePermissions(DEFAULT_PERMISSIONS));
  const [loadError, setLoadError] = useState<string | null>(() => (isSessionAdmin() ? null : 'chỉ tài khoản ADMIN mới xem được danh sách người dùng.'));
  const [statusFilter, setStatusFilter] = useState<'' | UserDTO['status'] | 'ADMIN'>('');
  const me = SessionStore.get()?.username;

  const fetchUsers = async () => {
    if (!isSessionAdmin()) return;
    setIsLoading(true);
    try {
      setUsers(await UserService.getUsers());
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  // Tải danh sách user từ Backend PostgreSQL khi vào trang
  useEffect(() => {
    if (!isSessionAdmin()) return;
    let alive = true;
    UserService.getUsers()
      .then((data) => { if (alive) { setUsers(data); setLoadError(null); } })
      .catch((err) => { if (alive) setLoadError(errorMessage(err)); })
      .finally(() => { if (alive) setIsLoading(false); });
    return () => { alive = false; };
  }, []);

  // Không sửa trực tiếp object cũ (bản trước làm thay đổi luôn ma trận mặc định)
  const handlePermissionChange = (index: number, newPerm: TabPermission['permission'], isEditing = false) => {
    const update = (list: TabPermission[]) => list.map((p, i) => (i === index ? { ...p, permission: newPerm } : p));
    if (isEditing) setEditPermissions(update);
    else setPermissions(update);
  };

  // ➕ TẠO USER MỚI VÀ LƯU VÀO DATABASE
  const handleCreateUser = async () => {
    if (!employeeCode.trim() || !fullName.trim() || !email.trim() || !department.trim()) {
      toast.warning('Vui lòng nhập đầy đủ Mã nhân viên, Họ và tên, Email và Phòng ban!');
      return;
    }
    if (password.length < MIN_PASSWORD) {
      toast.warning(`Mật khẩu tối thiểu ${MIN_PASSWORD} ký tự.`);
      return;
    }

    try {
      const newUserData = {
        username: employeeCode.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        department: department.trim(),
        role: isAdmin ? ('ADMIN' as const) : ('USER' as const),
        status: 'Hoạt động' as const,
        password: password || '',
        permissions: permissions,
      };

      const created = await UserService.createUser(newUserData);
      setUsers(prev => [created, ...prev]);
 toast.success(`Đã tạo người dùng ${created.username}!`);
      
      // Reset form
      setEmployeeCode('');
      setFullName('');
      setEmail('');
      setDepartment('');
      setPassword('');
      setIsAdmin(false);
      setPermissions(clonePermissions(DEFAULT_PERMISSIONS));
    } catch (err) {
      toast.error(errorMessage(err, 'Không thể tạo user (Có thể trùng Tên đăng nhập).'));
    }
  };

  // --- MỞ MODAL EDIT CHO USER ĐƯỢC CHỌN ---
  const handleOpenEditModal = (user: UserDTO) => {
    setEditingUser(user);
    setEditForm({
      username: user.username,
      fullName: user.fullName,
      email: user.email || '',
      department: user.department || '',
      isActive: user.status === 'Hoạt động',
      isAdmin: user.role === 'ADMIN',
      newPassword: '',
    });
    // User cũ có permissions = [] -> vẫn hiện đủ các dòng (trước đây bảng bị trống, không phân quyền được)
    setEditPermissions(mergePermissions(user.permissions));
    setIsEditModalOpen(true);
  };

  // --- LƯU THAY ĐỔI SAU KHI EDIT ---
  const handleSaveEdit = async () => {
    if (!editingUser) return;
    if (editForm.newPassword && editForm.newPassword.length < MIN_PASSWORD) {
      toast.warning(`Mật khẩu mới tối thiểu ${MIN_PASSWORD} ký tự.`);
      return;
    }

    try {
      const updatedData: Partial<UserDTO> = {
        username: editForm.username,
        fullName: editForm.fullName,
        email: editForm.email,
        department: editForm.department,
        role: editForm.isAdmin ? ('ADMIN' as const) : ('USER' as const),
        status: editForm.isActive ? ('Hoạt động' as const) : ('Đã khóa' as const),
        permissions: editPermissions,
        ...(editForm.newPassword ? { password: editForm.newPassword } : {}),
      };

      const updated = await UserService.updateUser(editingUser.id, updatedData);
      setUsers(prev => prev.map(u => u.id === editingUser.id ? updated : u));
      setIsEditModalOpen(false);
      toast.success(editForm.newPassword
        ? 'Đã cập nhật và đặt lại mật khẩu. Người dùng sẽ phải đăng nhập lại.'
        : 'Đã cập nhật thông tin người dùng thành công!');
    } catch (err) {
      toast.error(errorMessage(err, 'Không thể cập nhật thông tin user.'));
    }
  };

  // --- XÓA USER TRONG MODAL ---
  const handleDeleteUser = async () => {
    if (!editingUser) return;
    if (window.confirm(`Bạn có chắc chắn muốn xóa user "${editingUser.fullName}" không?`)) {
      try {
        await UserService.deleteUser(editingUser.id);
        setUsers(prev => prev.filter(u => u.id !== editingUser.id));
        setIsEditModalOpen(false);
        toast.success('Đã xóa người dùng thành công!');
      } catch (err) {
        toast.error(errorMessage(err, 'Không thể xóa người dùng này.'));
      }
    }
  };

  // Xoá vân tay đã đăng ký (nhân viên đổi / mất điện thoại)
  const handleResetPasskeys = async () => {
    if (!editingUser) return;
    if (!window.confirm(`Xoá toàn bộ vân tay đã đăng ký của "${editingUser.username}"? Họ sẽ phải đăng ký lại trên điện thoại mới.`)) return;
    try {
      toast.success((await UserService.resetPasskeys(editingUser.username)).message);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // Lọc danh sách user theo từ khóa + trạng thái
  const filteredUsers = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    return users.filter((u) => (
      !kw || u.username.toLowerCase().includes(kw) || (u.fullName || '').toLowerCase().includes(kw) || (u.email || '').toLowerCase().includes(kw)
    ) && (!statusFilter || (statusFilter === 'ADMIN' ? u.role === 'ADMIN' : u.status === statusFilter)));
  }, [users, searchKeyword, statusFilter]);

  // Tích hợp hook usePagination (mặc định 20 dòng/trang)
  const {
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    paginatedItems: paginatedUsers,
    totalItems,
  } = usePagination(filteredUsers, 20);


  return (
    <div className="bg-light min-vh-100 font-sans">
      <Header onLogout={onLogout} activeTab="settings" onTabChange={onTabChange} />

      <div className="d-flex xp-dept-layout" style={{ minHeight: 'calc(100vh - 56px)' }}>
        {/* Sidebar Cài đặt */}
        <aside className="text-white p-3 d-flex flex-column flex-shrink-0 xp-settings-aside" style={{ backgroundColor: '#1E2337' }}>
          <div className="fw-bold fs-6 mb-4 d-flex align-items-center gap-2 px-2">
            <span>⚙️</span> Trung tâm cài đặt
          </div>
          <div className="list-group list-group-flush gap-2">
            <button 
              className="list-group-item list-group-item-action border-0 rounded-3 py-2 px-3 text-white d-flex align-items-center gap-2"
              style={{ 
                background: activeTab === 'users' ? 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' : 'transparent',
                opacity: activeTab === 'users' ? 1 : 0.7
              }}
              onClick={() => setActiveTab('users')}
            >
              👥 Người dùng & quyền
            </button>
            <button 
              className="list-group-item list-group-item-action border-0 rounded-3 py-2 px-3 text-white d-flex align-items-center gap-2"
              style={{ 
                background: activeTab === 'branches' ? 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' : 'transparent',
                opacity: activeTab === 'branches' ? 1 : 0.7
              }}
              onClick={() => setActiveTab('branches')}
            >
              🏢 Chi nhánh
            </button>
            <button 
              className="list-group-item list-group-item-action border-0 rounded-3 py-2 px-3 text-white d-flex align-items-center gap-2"
              style={{ 
                background: activeTab === 'history' ? 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' : 'transparent',
                opacity: activeTab === 'history' ? 1 : 0.7
              }}
              onClick={() => setActiveTab('history')}
            >
              📜 Lịch sử hệ thống
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-grow-1 p-3 p-md-4 overflow-auto" style={{ minWidth: 0 }}>
          {!isSessionAdmin() && (
            <div className="alert alert-warning py-2 small">
              Bạn đang đăng nhập bằng tài khoản <b>USER</b>. Xem / tạo / sửa người dùng và Lịch sử hệ thống cần tài khoản <b>ADMIN</b> (như bản cũ).
            </div>
          )}
          {activeTab === 'users' && (
            <>
              <div className="card border-0 shadow-sm p-4 mb-4 rounded-4 bg-white">
                <h4 className="fw-bold mb-4 text-dark d-flex align-items-center gap-2">
                  👥 Quản lý người dùng
                </h4>

                <fieldset disabled={!isSessionAdmin()} className="border-0 p-0 m-0 min-w-0">
                <div className="mb-4">
                  <h6 className="fw-bold text-secondary mb-3">Tạo người dùng mới</h6>
                  <div className="row g-3">
                    <div className="col-md-3">
                      <label className="form-label small text-muted fw-bold">Mã nhân viên</label>
                      <input 
                        type="text" 
                        name="new_emp_code"
                        autoComplete="off"
                        className="form-control" 
                        placeholder="VD: VN2612246"
                        value={employeeCode} 
                        onChange={(e) => setEmployeeCode(e.target.value)} 
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small text-muted fw-bold">Họ và tên</label>
                      <input 
                        type="text" 
                        name="new_emp_fullname"
                        autoComplete="off"
                        className="form-control" 
                        placeholder="VD: Nguyễn Văn A" 
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small text-muted fw-bold">Email</label>
                      <input 
                        type="email" 
                        name="new_emp_email"
                        autoComplete="off"
                        className="form-control" 
                        placeholder="VD: nva@company.com" 
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small text-muted fw-bold">Phòng ban (*)</label>
                      <input 
                        type="text" 
                        name="new_emp_dept"
                        autoComplete="off"
                        readOnly
                        onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                        className="form-control" 
                        list="departmentOptions"
                        placeholder="Chọn hoặc tự gõ phòng ban" 
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                      />
                      <datalist id="departmentOptions">
                        <option value="PS Production" />
                        <option value="Engineering" />
                        <option value="FINANCE" />
                        <option value="CUSTOMS" />
                        <option value="QA/QC" />
                        <option value="Canteen" />
                        <option value="HRM" />
                      </datalist>
                    </div>
                  </div>

                  <div className="row g-3 mt-1">
                    <div className="col-md-3">
                      <label className="form-label small text-muted fw-bold">Mật khẩu</label>
                      <input 
                        type="password" 
                        name="new_emp_password"
                        autoComplete="new-password"
                        readOnly
                        onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                        className="form-control"
                        placeholder="Tối thiểu 6 ký tự" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="mb-4">
                  <h6 className="fw-bold text-secondary mb-3">Phân quyền theo tab</h6>
                  <PermissionMatrixNote />

                  <div className="card border p-3 rounded-3 bg-light">
                    <span className="fw-bold small text-muted mb-3 d-block">Ma trận phân quyền chi tiết</span>
                    <div className="table-responsive bg-white rounded-3 border">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th className="py-2 px-3">Tab/Chức năng</th>
                            <th className="py-2 px-3 text-end">Quyền hạn</th>
                          </tr>
                        </thead>
                        <tbody>
                          {permissions.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-2 px-3">{item.tabName}</td>
                              <td className="py-2 px-3 text-end">
                                <select 
                                  className={`form-select form-select-sm d-inline-block w-auto fw-bold text-center ${
                                    item.permission === 'View + Edit' ? 'bg-success-subtle text-success border-success' :
                                    item.permission === 'View only' ? 'bg-warning-subtle text-warning border-warning' :
                                    'bg-danger-subtle text-danger border-danger'
                                  }`}
                                  value={item.permission}
                                  disabled={isAdmin || item.tabName === PERMISSION_TABS.PERSONAL}
                                  title={item.tabName === PERMISSION_TABS.PERSONAL ? 'Trang cá nhân luôn được mở cho mọi tài khoản' : undefined}
                                  onChange={(e) => handlePermissionChange(idx, e.target.value as TabPermission['permission'])}
                                >
                                  <option value="View + Edit">View + Edit</option>
                                  <option value="View only">View only</option>
                                  <option value="Không được phép">Không được phép</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <div className="form-check mb-4">
                  <input 
                    className="form-check-input" 
                    type="checkbox" 
                    id="adminCheck" 
                    checked={isAdmin}
                    onChange={(e) => setIsAdmin(e.target.checked)}
                  />
                  <label className="form-check-label fw-bold text-danger" htmlFor="adminCheck">
                    Admin (Toàn quyền hệ thống)
                  </label>
                </div>

                </fieldset>

                <div className="d-flex gap-3">
                  <button className="btn btn-primary px-4 fw-bold shadow-sm" onClick={handleCreateUser} disabled={!isSessionAdmin()}>
                    Tạo người dùng
                  </button>
                  <button className="btn btn-danger px-4 fw-bold shadow-sm" onClick={() => fetchUsers()}>
                    🔄 Làm mới danh sách
                  </button>
                </div>
              </div>

              {/* BẢNG HIỂN THỊ DANH SÁCH USER TỪ DATABASE */}
              <div className="card border-0 shadow-sm p-4 rounded-4 bg-white">
                <h5 className="fw-bold mb-3 text-dark">Danh sách người dùng ({totalItems})</h5>
                {loadError && <div className="alert alert-danger py-2 small">Không tải được danh sách: {loadError}</div>}

                <div className="row g-3 align-items-center mb-4">
                  <div className="col-md-5">
                    <div className="input-group">
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="Tìm theo username / tên / email" 
                        value={searchKeyword}
                        onChange={(e) => { setSearchKeyword(e.target.value); setCurrentPage(1); }}
                      />
                    </div>
                  </div>
                  <div className="col-md-3">
                    <select className="form-select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setCurrentPage(1); }} aria-label="Lọc trạng thái">
                      <option value="">Tất cả tài khoản</option>
                      <option value="Hoạt động">Đang hoạt động</option>
                      <option value="Đã khóa">Đã khoá</option>
                      <option value="ADMIN">Chỉ ADMIN</option>
                    </select>
                  </div>
                  <div className="col-md-4 d-flex justify-content-end align-items-center gap-2">
                    <span className="small text-muted">Hiển thị</span>
                    <select 
                      className="form-select form-select-sm w-auto" 
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                    >
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                    <span className="small text-muted">dòng/trang</span>
                  </div>
                </div>

                <div className="table-responsive rounded-3 border">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="py-3 px-3">Username</th>
                        <th className="py-3 px-3">Tên đầy đủ</th>
                        <th className="py-3 px-3">Email</th>
                        <th className="py-3 px-3">Phòng ban</th>
                        <th className="py-3 px-3">Quyền</th>
                        <th className="py-3 px-3">Trạng thái</th>
                        <th className="py-3 px-3">Đăng nhập gần nhất</th>
                        <th className="py-3 px-3 text-end">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading ? (
                        <tr>
                          <td colSpan={8} className="text-center py-4">
                            <div className="spinner-border spinner-border-sm text-primary" role="status"></div> Đang tải dữ liệu từ Database...
                          </td>
                        </tr>
                      ) : paginatedUsers.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-4 text-muted">Không tìm thấy người dùng nào trong cơ sở dữ liệu.</td>
                        </tr>
                      ) : (
                        paginatedUsers.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3 px-3 fw-semibold text-primary">{u.username}{u.username === me && <span className="badge text-bg-light border ms-1">Bạn</span>}</td>
                            <td className="py-3 px-3 fw-bold">{u.fullName}</td>
                            <td className="py-3 px-3 text-muted">{u.email || '-'}</td>
                            <td className="py-3 px-3">{u.department || '-'}</td>
                            <td className="py-3 px-3">
                              <span className={`badge ${u.role === 'ADMIN' ? 'bg-danger' : 'bg-secondary'} px-2 py-1`}>
                                {u.role}
                              </span>
                            </td>
                            <td className={`py-3 px-3 fw-semibold ${u.status === 'Hoạt động' ? 'text-success' : 'text-danger'}`}>{u.status}</td>
                            <td className="py-3 px-3 small text-muted">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Chưa đăng nhập'}</td>
                            <td className="py-3 px-3 text-end">
                              <button 
                                className="btn btn-sm btn-primary px-3 fw-bold shadow-sm d-inline-flex align-items-center gap-1"
                                onClick={() => handleOpenEditModal(u)}
                              >
                                ✏️ Edit
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* COMPONENT PHÂN TRANG */}
                {!isLoading && (
                  <Pagination
                    totalItems={totalItems}
                    itemsPerPage={itemsPerPage}
                    currentPage={currentPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={setItemsPerPage}
                    pageSizeOptions={[10, 20, 50]}
                    itemName="người dùng"
                  />
                )}
              </div>
            </>
          )}

          {activeTab === 'branches' && (
            <div className="card border-0 shadow-sm p-5 rounded-4 bg-white text-center">
              <h3 className="fw-bold text-dark mb-3">🏢 Quản lý Chi nhánh</h3>
              <p className="text-muted">Giao diện quản lý cấu hình các chi nhánh XP Power.</p>
            </div>
          )}

          {activeTab === 'history' && (isSessionAdmin()
            ? <AuditLogPanel />
            : <div className="alert alert-secondary small">Lịch sử hệ thống chỉ tài khoản ADMIN mới xem được.</div>)}
        </main>
      </div>

      {/* --- 📝 MODAL CHỈNH SỬA USER (POPUP EDIT) --- */}
      {isEditModalOpen && (
        <div className="modal show d-block fade" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1050 }}>
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content border-0 shadow-lg rounded-4">
              <div className="modal-header text-white rounded-top-4" style={{ background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)' }}>
                <h5 className="modal-title fw-bold d-flex align-items-center gap-2 m-0">
                  ✏️ Chỉnh sửa User: {editForm.fullName}
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setIsEditModalOpen(false)}></button>
              </div>

              <div className="modal-body p-4 bg-light">
                <div className="card border-0 shadow-sm p-4 rounded-4 bg-white mb-3">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-secondary">Tên đăng nhập</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        value={editForm.username} 
                        onChange={(e) => setEditForm({...editForm, username: e.target.value})} 
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-secondary">Họ và tên</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        value={editForm.fullName} 
                        onChange={(e) => setEditForm({...editForm, fullName: e.target.value})} 
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-secondary">Email</label>
                      <input 
                        type="email" 
                        className="form-control" 
                        value={editForm.email} 
                        onChange={(e) => setEditForm({...editForm, email: e.target.value})} 
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-secondary">Phòng ban</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        value={editForm.department} 
                        onChange={(e) => setEditForm({...editForm, department: e.target.value})} 
                      />
                    </div>
                  </div>

                  <div className="mt-3 d-flex flex-column gap-2">
                    <div className="form-check">
                      <input 
                        className="form-check-input" 
                        type="checkbox" 
                        id="activeCheck" 
                        checked={editForm.isActive} 
                        onChange={(e) => setEditForm({...editForm, isActive: e.target.checked})} 
                      />
                      <label className="form-check-label fw-semibold" htmlFor="activeCheck">Tài khoản hoạt động</label>
                    </div>
                    <div className="form-check">
                      <input 
                        className="form-check-input" 
                        type="checkbox" 
                        id="adminRoleCheck" 
                        checked={editForm.isAdmin} 
                        onChange={(e) => setEditForm({...editForm, isAdmin: e.target.checked})} 
                      />
                      <label className="form-check-label fw-semibold text-danger" htmlFor="adminRoleCheck">Quyền Admin</label>
                    </div>
                    {editingUser?.username === me && <div className="small text-muted">Bạn không thể tự khoá hoặc tự bỏ quyền Admin của chính mình.</div>}
                  </div>

                  <div className="row g-3 mt-1">
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-secondary" htmlFor="edit-pw">Đặt lại mật khẩu (để trống = giữ nguyên)</label>
                      <input id="edit-pw" type="password" className="form-control" autoComplete="new-password" placeholder={`Tối thiểu ${MIN_PASSWORD} ký tự`}
                        value={editForm.newPassword} onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })} />
                    </div>
                    <div className="col-md-6 d-flex align-items-end">
                      <button type="button" className="btn btn-outline-danger w-100 fw-semibold" onClick={handleResetPasskeys}>🔐 Xoá vân tay đã đăng ký</button>
                    </div>
                    <div className="col-12 small text-muted">
                      Tạo lúc: {formatDateTime(editingUser?.createdAt)} · Đăng nhập gần nhất: {editingUser?.lastLoginAt ? formatDateTime(editingUser.lastLoginAt) : 'chưa đăng nhập'}
                    </div>
                  </div>
                </div>

                <div className="card border-0 shadow-sm p-4 rounded-4 bg-white mb-3">
                  <h6 className="fw-bold text-secondary mb-3">Ma trận phân quyền chi tiết theo tab</h6>
                  <PermissionMatrixNote />

                  <div className="table-responsive rounded-3 border">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="py-2 px-3">Tab/Chức năng</th>
                          <th className="py-2 px-3 text-end">Quyền hạn</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editPermissions.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3">{item.tabName}</td>
                            <td className="py-2 px-3 text-end">
                              <select 
                                className="form-select form-select-sm d-inline-block w-auto fw-bold text-center"
                                value={item.permission}
                                disabled={editForm.isAdmin || item.tabName === PERMISSION_TABS.PERSONAL}
                                title={item.tabName === PERMISSION_TABS.PERSONAL ? 'Trang cá nhân luôn được mở cho mọi tài khoản' : undefined}
                                onChange={(e) => handlePermissionChange(idx, e.target.value as TabPermission['permission'], true)}
                              >
                                <option value="View + Edit">View + Edit</option>
                                <option value="View only">View only</option>
                                <option value="Không được phép">Không được phép</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="modal-footer bg-white border-top px-4 py-3 d-flex justify-content-between align-items-center">
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-primary fw-bold px-3 shadow-sm" onClick={handleSaveEdit}>
                    💾 Lưu thay đổi
                  </button>
                  <button type="button" className="btn btn-dark fw-bold px-3 shadow-sm" style={{ backgroundColor: '#ff4757', border: 'none' }} onClick={handleDeleteUser}>
                    🗑️ Xóa User
                  </button>
                </div>
                <button type="button" className="btn btn-secondary fw-bold px-4" onClick={() => setIsEditModalOpen(false)}>
                  ❌ Hủy
                </button>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
};
