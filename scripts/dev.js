// node scripts/dev.js (hoặc "npm run dev" ở thư mục gốc) — chạy backend + frontend cùng lúc, không cần cài thêm gì.
// Ctrl+C để tắt cả hai. Khi tắt, script dừng CẢ CÂY tiến trình con (trên Windows dùng taskkill /T),
// để không còn Vite / Node chạy ngầm giữ cổng 5173 / 8080.
const { spawn, spawnSync } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const isWin = process.platform === 'win32';

/** Dừng tiến trình con và mọi tiến trình cháu của nó */
function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null || child.treeKilled) return;
  child.treeKilled = true;
  if (isWin) {
    // shell:true => child.pid là cmd.exe; /T dừng luôn node (vite, server.js) bên trong
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } else {
    try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch { /* đã dừng */ } }
  }
}

const apps = [
  { name: 'backend ', color: '\x1b[36m', cwd: path.join(root, 'xppower_backend'),
    hint: 'Xem lỗi phía trên — thường do PostgreSQL chưa chạy hoặc sai PGPASSWORD trong xppower_backend/.env' },
  { name: 'frontend', color: '\x1b[35m', cwd: path.join(root, 'xppower_frontend'),
    hint: 'Nếu báo "Found another Vite dev process": đang có Vite khác chạy, tắt nó trước (xem README mục 7)' },
];

let stopping = false;
const procs = apps.map(({ name, color, cwd, hint }) => {
  const child = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'dev'], {
    cwd,
    shell: isWin,
    detached: !isWin, // Linux/macOS: nhóm tiến trình riêng để dừng được cả cây
    stdio: ['ignore', 'pipe', 'pipe'], // không nối stdin: tránh cmd.exe hỏi "Terminate batch job (Y/N)?"
    env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    windowsHide: true,
  });
  const prefix = `${color}[${name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      lines.forEach((l) => out.write(prefix + l + '\n'));
    });
    stream.on('end', () => { if (buf) out.write(prefix + buf + '\n'); });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('error', (err) => console.error(`${prefix}không chạy được: ${err.message}`));
  child.on('exit', (code) => {
    if (stopping) return;
    console.log(`${prefix}đã dừng (mã ${code ?? 'tín hiệu'}).${code ? ` ${hint}` : ''}`);
    stop(code || 0);
  });
  return child;
});

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  procs.forEach(killTree);
  process.exitCode = code;
  setTimeout(() => process.exit(code), 500).unref();
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
process.on('SIGHUP', () => stop(0)); // đóng cửa sổ terminal
process.on('exit', () => procs.forEach(killTree)); // lưới an toàn cuối cùng
