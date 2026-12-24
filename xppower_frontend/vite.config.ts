import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Đọc .env, .env.local, .env.[mode] (xem .env.example)
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_PROXY_TARGET || 'http://localhost:8080'

  return {
    plugins: [react()],
    server: {
      host: true, // mở được từ điện thoại cùng mạng LAN: http://<IP-máy-tính>:5173
      // Trình duyệt gọi /api ngay trên cổng 5173, Vite chuyển tiếp sang backend.
      // Giữ nguyên Host header (changeOrigin: false) để backend kiểm tra đúng origin khi chấm công vân tay.
      proxy: {
        '/api': { target, changeOrigin: false },
        '/uploads': { target, changeOrigin: false },
      },
    },
    preview: {
      host: true,
      proxy: {
        '/api': { target, changeOrigin: false },
        '/uploads': { target, changeOrigin: false },
      },
    },
    build: {
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        output: {
          // Tách thư viện biểu đồ ra file riêng: trang không có biểu đồ tải nhanh hơn
          codeSplitting: {
            groups: [
              { name: 'charts', test: /node_modules[\\/](chart\.js|react-chartjs-2)/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
  }
})
