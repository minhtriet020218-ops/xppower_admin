import React, { useEffect, useState } from 'react';
import { LoginRequestDTOBuilder } from '../dtos/AuthDTO';
import { RateLimiter } from '../utils/security';
import { AuthService } from '../services/AuthService';
import { errorMessage } from '../services/api/AxiosClient';
import { APP_CONFIG } from '../config';

interface LoginPageProps {
  onLoginSuccess: () => void;
  /** Thông báo hiển thị sau khi đăng xuất / hết phiên */
  logoutMessage?: string;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, logoutMessage = '' }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [logoutMsg, setLogoutMsg] = useState(logoutMessage);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => { document.title = `Đăng nhập · ${APP_CONFIG.appName}`; }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // Kiểm tra Rate Limiter chống brute-force
    if (!RateLimiter.checkAllowed()) {
      setErrorMsg('Thao tác quá nhiều lần. Vui lòng thử lại sau 1 phút.');
      return;
    }

    try {
      setIsLoading(true);

      // Builder Pattern. Không "sanitize" mật khẩu: đổi ký tự (&, <...) làm sai mật khẩu;
      // backend dùng câu lệnh tham số hoá nên an toàn với SQL injection.
      const loginDTO = new LoginRequestDTOBuilder()
        .setUsername(username)
        .setPassword(password)
        .setRememberMe(rememberMe)
        .build();

      // --- 2. GỌI API THẬT THÔNG QUA AuthService ---
      await AuthService.login(loginDTO);
      // Đăng nhập thành công từ Server -> Reset bộ đếm lỗi và gọi callback chuyển trang
      RateLimiter.reset();
      onLoginSuccess();

    } catch (err) {
      // Bắt lỗi từ server (sai mật khẩu, bị khoá, thử quá nhiều lần) hoặc lỗi mạng
      RateLimiter.recordFailedAttempt();
      setErrorMsg(errorMessage(err, 'Tên đăng nhập hoặc mật khẩu không chính xác!'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container-fluid min-vh-100 d-flex p-0 font-sans">
      <div className="row g-0 w-100">
        {/* Left Form Section */}
        <div 
          className="col-12 col-lg-5 col-xl-4 text-white p-4 p-md-5 d-flex flex-column justify-content-center align-items-center shadow-lg" 
          style={{ backgroundColor: '#2A5C36' }}
        >
          <div className="w-100" style={{ maxWidth: '380px' }}>
            <h1 className="fs-5 text-center fw-bold mb-3">
              CHÀO MỪNG ĐẾN VỚI<br />HỆ THỐNG QUẢN LÝ TÀI SẢN
            </h1>
            <p className="fst-italic text-center small text-light opacity-75 mb-1">
              "Thời gian là tài sản quý giá nhất mà chúng ta có."
            </p>
            <div className="text-center small fst-italic text-light opacity-50 mb-4">
              - Benjamin Franklin
            </div>

            <h2 className="text-center fs-4 fw-bold mb-4" style={{ color: '#4CAF50', opacity: 0.8 }}>
              ĐĂNG NHẬP
            </h2>

            {/* Thông báo đăng xuất / hết phiên */}
            {logoutMsg && (
              <div className={`alert ${/hết hạn|không hợp lệ|tự đăng xuất/i.test(logoutMsg) ? 'alert-warning' : 'alert-success'} py-2 text-center small rounded-pill mb-3 shadow-sm px-3`} role="status">
                <span>{logoutMsg}</span>
              </div>
            )}
            {infoMsg && (
              <div className="alert alert-info py-2 text-center small rounded-4 mb-3 shadow-sm" role="status">{infoMsg}</div>
            )}

            {/* Thông báo lỗi */}
            {errorMsg && (
              <div className="alert alert-danger py-2 text-center small rounded-pill mb-3 shadow-sm" role="alert">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {/* Ô nhập Tên đăng nhập với Icon cố định bên trái */}
              <div className="input-group mb-3 shadow-sm rounded-pill overflow-hidden">
                <span className="input-group-text border-0 text-white ps-3 pe-2" style={{ backgroundColor: '#5C9A69' }}>
                  👤
                </span>
                <input
                  type="text"
                  placeholder="Tên đăng nhập"
                  aria-label="Tên đăng nhập"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (logoutMsg) setLogoutMsg('');
                  }}
                  className="form-control border-0 text-white py-2 shadow-none"
                  style={{ backgroundColor: '#5C9A69', color: '#fff' }}
                  required
                />
              </div>

              {/* Ô nhập Mật khẩu với Icon cố định bên trái */}
              <div className="input-group mb-3 shadow-sm rounded-pill overflow-hidden">
                <span className="input-group-text border-0 text-white ps-3 pe-2" style={{ backgroundColor: '#5C9A69' }}>
                  🔒
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Mật khẩu"
                  aria-label="Mật khẩu"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (logoutMsg) setLogoutMsg('');
                  }}
                  className="form-control border-0 text-white py-2 shadow-none"
                  style={{ backgroundColor: '#5C9A69', color: '#fff' }}
                  required
                />
                <button
                  type="button"
                  className="input-group-text border-0 text-white px-3"
                  style={{ backgroundColor: '#5C9A69' }}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>

              <div className="d-flex justify-content-between align-items-center small fw-bold mb-4 px-1">
                <label className="d-flex align-items-center cursor-pointer text-white">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="form-check-input me-2 mt-0 shadow-sm"
                  />
                  <span title="Giữ đăng nhập trên máy này kể cả khi đóng trình duyệt (không tự đăng xuất khi để yên). Không dùng trên máy dùng chung.">Ghi nhớ đăng nhập</span>
                </label>
                <button
                  type="button"
                  className="btn btn-link p-0 text-white text-decoration-none opacity-75 small fw-bold"
                  onClick={() => setInfoMsg('Liên hệ bộ phận IT / quản trị viên để được đặt lại mật khẩu.')}
                >
                  Quên mật khẩu?
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="btn w-100 rounded-pill py-2 fw-bold text-white shadow"
                style={{ backgroundColor: '#23522B' }}
              >
                {isLoading ? (
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                ) : null}
                ĐĂNG NHẬP
              </button>
            </form>
          </div>
        </div>

        {/* Right Gradient Background Section */}
        <div 
          className="col-lg-7 col-xl-8 d-none d-lg-block"
          style={{ background: 'linear-gradient(135deg, #4A63E7 0%, #7B42A6 50%, #9B42A6 100%)' }}
        />
      </div>
    </div>
  );
};
