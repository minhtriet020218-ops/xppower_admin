#!/usr/bin/env node
// xppower_backend/scripts/seed-data.js
// Nạp bộ dữ liệu 50 nhân viên + 200 tài sản (tên người, serial, MAC... đều là dữ liệu hư cấu).
//
//   npm run seed:data                      (hoặc: node xppower_backend/scripts/seed-data.js)
//   npm run seed:data -- --keep-samples    giữ lại dữ liệu mẫu cũ, chỉ thêm mới
//
// - Mỗi nhân viên có 1 tài khoản USER: tên đăng nhập = mã nhân viên, mật khẩu = SEED_PASSWORD trong .env,
//   mặc định chỉ vào được Trang cá nhân.
// - Mặc định XOÁ dữ liệu mẫu tự sinh của bản cũ (150 nhân viên employee...@xppower.com, tài khoản "Nhân Viên Test ...",
//   3 tài sản ASSET-1215/1216/1217). Dữ liệu bạn tự nhập không bị đụng tới; tài khoản mẫu đã có chấm công,
//   đơn từ, đặt cơm hoặc vân tay cũng được giữ lại.
// - Chạy lại nhiều lần không bị trùng: mã đã có thì bỏ qua, không ghi đè.

// [mã NV, họ tên, chức vụ, phòng ban, email, ngày vào làm, ca]
const STAFF = [
  ["VN1803020", "Phạm Quốc Khánh", "Manager", "PS Production", "khanh.phamquoc@xppower.com", "2018-03-05", "ca HC"],
  ["VN1804023", "Nguyễn Đình Khôi", "Manager", "Engineering", "khoi.nguyendinh@xppower.com", "2018-04-09", "ca HC"],
  ["VN1805037", "Trịnh Thị Minh Nguyệt", "Manager", "FINANCE", "nguyet.trinhthiminh@xppower.com", "2018-05-14", "ca HC"],
  ["VN1806045", "Trần Thị Thu Hằng", "Supervisor", "PS Production", "hang.tranthithu@xppower.com", "2018-06-11", "ca HC"],
  ["VN1807048", "Nguyễn Thị Ngọc Diệp", "Manager", "HRM", "diep.nguyenthingoc@xppower.com", "2018-07-09", "ca HC"],
  ["VN1808053", "Lương Thị Hải Yến", "Supervisor", "QA/QC", "yen.luongthihai@xppower.com", "2018-08-20", "ca HC"],
  ["VN1810061", "Đỗ Mạnh Hùng", "Manager", "IT Department", "hung.domanh@xppower.com", "2018-10-15", "ca HC"],
  ["VN1902072", "Lê Hoàng Phúc", "Supervisor", "PS Production", "phuc.lehoang@xppower.com", "2019-02-18", "ca HC"],
  ["VN1903080", "Đoàn Thị Thanh Tâm", "Supervisor", "CUSTOMS", "tam.doanthithanh@xppower.com", "2019-03-25", "ca HC"],
  ["VN1905083", "Nguyễn Văn Tài", "Team Leader", "PS Production", "tai.nguyenvan@xppower.com", "2019-05-06", "Ca 1"],
  ["VN1907088", "Trần Nhật Minh", "Team Leader", "Engineering", "minh.trannhat@xppower.com", "2019-07-15", "ca HC"],
  ["VN1908096", "Võ Thị Kim Ngân", "Team Leader", "PS Production", "ngan.vothikim@xppower.com", "2019-08-12", "Ca 1"],
  ["VN1911107", "Huỳnh Thị Lệ Thu", "Supervisor", "Canteen", "thu.huynhthile@xppower.com", "2019-11-18", "ca DL"],
  ["VN2002112", "Nguyễn Thị Lan Phương", "Staff", "FINANCE", "phuong.nguyenthilan@xppower.com", "2020-02-17", "ca HC"],
  ["VN2003126", "Huỳnh Minh Đạt", "Team Leader", "PS Production", "dat.huynhminh@xppower.com", "2020-03-16", "Ca 2"],
  ["VN2006140", "Nguyễn Thị Hồng Nhung", "Staff", "PS Production", "nhung.nguyenthihong@xppower.com", "2020-06-15", "Ca 1"],
  ["VN2007151", "Lê Thị Phương Uyên", "Engineer", "Engineering", "uyen.lethiphuong@xppower.com", "2020-07-13", "ca HC"],
  ["VN2009154", "Đặng Thị Mỹ Linh", "Team Leader", "PS Production", "linh.dangthimy@xppower.com", "2020-09-07", "Ca 2"],
  ["VN2010162", "Trần Văn Hậu", "Staff", "PS Production", "hau.tranvan@xppower.com", "2020-10-19", "Ca 1"],
  ["VN2011167", "Nguyễn Tấn Phát", "Engineer", "QA/QC", "phat.nguyentan@xppower.com", "2020-11-09", "ca HC"],
  ["VN2101178", "Nguyễn Hoàng Sơn", "Engineer", "IT Department", "son.nguyenhoang@xppower.com", "2021-01-11", "ca HC"],
  ["VN2103186", "Bùi Trọng Nhân", "Team Leader", "PS Production", "nhan.buitrong@xppower.com", "2021-03-08", "Ca 3"],
  ["VN2104197", "Lê Thị Bích Trâm", "Staff", "PS Production", "tram.lethibich@xppower.com", "2021-04-12", "Ca 1"],
  ["VN2105208", "Phạm Gia Huy", "Engineer", "Engineering", "huy.phamgia@xppower.com", "2021-05-17", "ca HC"],
  ["VN2106213", "Trần Hoài Nam", "Staff", "HRM", "nam.tranhoai@xppower.com", "2021-06-07", "ca HC"],
  ["VN2107216", "Phan Thanh Tùng", "Staff", "PS Production", "tung.phanthanh@xppower.com", "2021-07-05", "Ca 1"],
  ["VN2109227", "Tạ Văn Cường", "Staff", "QA/QC", "cuong.tavan@xppower.com", "2021-09-13", "Ca 1"],
  ["VN2110241", "Nguyễn Trung Kiên", "Staff", "CUSTOMS", "kien.nguyentrung@xppower.com", "2021-10-18", "ca HC"],
  ["VN2202244", "Ngô Thị Cẩm Tú", "Staff", "PS Production", "tu.ngothicam@xppower.com", "2022-02-14", "Ca 2"],
  ["VN2203255", "Mai Thị Quỳnh Như", "Engineer", "QA/QC", "nhu.maithiquynh@xppower.com", "2022-03-21", "ca HC"],
  ["VN2205263", "Đỗ Văn Lộc", "Staff", "PS Production", "loc.dovan@xppower.com", "2022-05-09", "Ca 2"],
  ["VN2207277", "Vũ Đức Long", "Engineer", "Engineering", "long.vuduc@xppower.com", "2022-07-04", "ca HC"],
  ["VN2208280", "Nguyễn Văn Phước", "Staff", "Canteen", "phuoc.nguyenvan@xppower.com", "2022-08-08", "ca DL"],
  ["VN2209285", "Nguyễn Thị Thanh Thảo", "Staff", "PS Production", "thao.nguyenthithanh@xppower.com", "2022-09-12", "Ca 2"],
  ["VN2211293", "Võ Thành Luân", "Staff", "FINANCE", "luan.vothanh@xppower.com", "2022-11-07", "ca HC"],
  ["VN2303307", "Hồ Công Danh", "Staff", "PS Production", "danh.hocong@xppower.com", "2023-03-06", "Ca 2"],
  ["VN2304318", "Hoàng Thị Thùy Dương", "Engineer", "Engineering", "duong.hoangthithuy@xppower.com", "2023-04-10", "ca HC"],
  ["VN2305332", "Nguyễn Thị Kiều Oanh", "Staff", "QA/QC", "oanh.nguyenthikieu@xppower.com", "2023-05-15", "Ca 2"],
  ["VN2306337", "Dương Thị Ngọc Ánh", "Staff", "PS Production", "anh.duongthingoc@xppower.com", "2023-06-19", "Ca 1"],
  ["VN2308342", "Lê Tuấn Kiệt", "Engineer", "IT Department", "kiet.letuan@xppower.com", "2023-08-14", "ca HC"],
  ["VN2310350", "Lý Quốc Bảo", "Staff", "PS Production", "bao.lyquoc@xppower.com", "2023-10-09", "Ca 3"],
  ["VN2403358", "Lâm Thị Yến Nhi", "Staff", "CUSTOMS", "nhi.lamthiyen@xppower.com", "2024-03-11", "ca HC"],
  ["VN2404363", "Trương Thị Diễm My", "Staff", "PS Production", "my.truongthidiem@xppower.com", "2024-04-15", "Ca 3"],
  ["VN2406377", "Đinh Công Thành", "Engineer", "Engineering", "thanh.dinhcong@xppower.com", "2024-06-10", "ca HC"],
  ["VN2408391", "Cao Văn Thịnh", "Staff", "PS Production", "thinh.caovan@xppower.com", "2024-08-05", "Ca 3"],
  ["VN2410402", "Phùng Minh Trí", "Staff", "QA/QC", "tri.phungminh@xppower.com", "2024-10-07", "Ca 3"],
  ["VN2502410", "Bùi Thị Hà My", "Staff", "HRM", "my.buithiha@xppower.com", "2025-02-17", "ca HC"],
  ["VN2505424", "Phạm Thị Tường Vi", "Staff", "FINANCE", "vi.phamthituong@xppower.com", "2025-05-12", "ca HC"],
  ["VN2609427", "Nguyễn Hữu Nghĩa", "Intern", "PS Production", "nghia.nguyenhuu@xppower.com", "2026-09-07", "Ca 1"],
  ["VN2609441", "Nguyễn Khánh Vy", "Intern", "Engineering", "vy.nguyenkhanh@xppower.com", "2026-09-14", "ca HC"],
];

// [mã tài sản, hostname, loại, sản phẩm, line, mã kế toán, PO, serial, mô tả, trạng thái, mã NV đang dùng,
//  phòng ban, người quản lý, nhóm quản lý, ngày mua, ghi chú, MAC wifi, MAC LAN, IP]
const ASSETS = [
  ["VN-10001", "VN-DT-001", "Desktop", "HP ProDesk 400 G6 SFF", "IT-IDL", "TOOL-2019-001", "PO-2019-0029", "MXL938XJ1W", "Core i5-9500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Retired", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Hết khấu hao, thay bằng OptiPlex 7010.", "", "C8:D9:D2:C8:4C:99", ""],
  ["VN-10002", "VN-DT-002", "Desktop", "HP ProDesk 400 G6 SFF", "IT-IDL", "TOOL-2019-002", "PO-2019-0029", "MXL938F4KD", "Core i5-9500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Retired", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Hết khấu hao, thay bằng OptiPlex 7010.", "", "C8:D9:D2:F3:93:77", ""],
  ["VN-10003", "VN-DT-003", "Desktop", "HP ProDesk 400 G6 SFF", "IT-IDL", "TOOL-2019-003", "PO-2019-0029", "MXL938TREV", "Core i5-9500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Write off", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Cháy nguồn, đã lập biên bản thanh lý tháng 03/2026.", "", "B0:5C:DA:B1:C5:D4", ""],
  ["VN-10004", "VN-DT-004", "Desktop", "HP ProDesk 400 G6 SFF", "IT-IDL", "TOOL-2019-004", "PO-2019-0029", "MXL938M4QB", "Core i5-9500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Máy dự phòng cho trạm sản xuất.", "", "B0:5C:DA:04:BA:03", ""],
  ["VN-10005", "", "Monitor", "HP EliteDisplay E243", "PS Production", "TOOL-2019-005", "PO-2019-0029", "CNK938VEVW", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1806045", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2019-10-22", "", "", "", ""],
  ["VN-10006", "", "Monitor", "HP EliteDisplay E243", "PS Production", "TOOL-2019-006", "PO-2019-0029", "CNK938TY6L", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1902072", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2019-10-22", "", "", "", ""],
  ["VN-10007", "", "Monitor", "HP EliteDisplay E243", "QA-IDL", "TOOL-2019-007", "PO-2019-0029", "CNK938LE04", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1808053", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2019-10-22", "", "", "", ""],
  ["VN-10008", "", "Monitor", "HP EliteDisplay E243", "IT-IDL", "TOOL-2019-008", "PO-2019-0029", "CNK938CAV3", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "Damaged", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Sọc màn hình, chờ thanh lý.", "", "", ""],
  ["VN-10009", "", "Monitor", "HP EliteDisplay E243", "IT-IDL", "TOOL-2019-009", "PO-2019-0029", "CNK938SYQ5", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "Damaged", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Không nhận tín hiệu HDMI.", "", "", ""],
  ["VN-10010", "", "Monitor", "HP EliteDisplay E243", "IT-IDL", "TOOL-2019-010", "PO-2019-0029", "CNK938YWVQ", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "Write off", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2019-10-22", "Vỡ panel, đã lập biên bản thanh lý tháng 03/2026.", "", "", ""],
  ["VN-10011", "VN-LT-001", "Laptop", "Dell Latitude 5410", "IT-IDL", "TOOL-2020-001", "PO-2020-0047", "4WLMLY2", "Core i5-10310U, 8GB RAM, SSD 256GB, 14\" FHD, Windows 10 Pro", "Write off", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2020-07-14", "Hỏng mainboard, hết bảo hành. Đã lập biên bản thanh lý tháng 03/2026.", "14:F6:D8:2E:43:79", "A4:BB:6D:59:3E:BF", ""],
  ["VN-10012", "VN-LT-002", "Laptop", "Dell Latitude 5410", "IT-IDL", "TOOL-2020-002", "PO-2020-0047", "DJG0Q03", "Core i5-10310U, 8GB RAM, SSD 256GB, 14\" FHD, Windows 10 Pro", "Retired", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2020-07-14", "Hết khấu hao, pin chai. Đã thu hồi và xoá dữ liệu.", "14:F6:D8:DC:EE:4E", "D8:9E:F3:9F:C0:C3", ""],
  ["VN-10013", "VN-LT-003", "Laptop", "Dell Latitude 5410", "IT-IDL", "TOOL-2020-003", "PO-2020-0047", "2STCZJ3", "Core i5-10310U, 8GB RAM, SSD 256GB, 14\" FHD, Windows 10 Pro", "Damaged", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2020-07-14", "Liệt bàn phím, chờ báo giá sửa chữa.", "14:F6:D8:B2:41:5C", "D8:9E:F3:05:37:27", ""],
  ["VN-10014", "VN-LT-004", "Laptop", "Dell Latitude 5410", "IT-IDL", "TOOL-2020-004", "PO-2020-0047", "DDCLVU2", "Core i5-10310U, 8GB RAM, SSD 256GB, 14\" FHD, Windows 10 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2020-07-14", "Máy dự phòng cho mượn ngắn hạn.", "14:F6:D8:9A:39:DB", "8C:EC:4B:96:56:18", ""],
  ["VN-10015", "VN-SW-01", "Network Device", "Cisco Catalyst 9300-24T", "IT-IDL", "FA-2021-001", "PO-2021-0039", "FOC25054VQS", "Switch core L3, 24 port 1G, 4 uplink 10G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "Core switch, tủ rack phòng server.", "", "70:D3:79:D3:80:25", "192.168.1.2"],
  ["VN-10016", "VN-SW-02", "Network Device", "Cisco Catalyst 9300-24T", "IT-IDL", "FA-2021-002", "PO-2021-0039", "FOC2505MQW9", "Switch core L3, 24 port 1G, 4 uplink 10G", "Backup", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "Core switch dự phòng, để tại phòng server.", "", "70:D3:79:0B:27:40", ""],
  ["VN-10017", "VN-SW-03", "Network Device", "Cisco Catalyst 9200L-48P-4G", "IT-IDL", "FA-2021-003", "PO-2021-0039", "FOC25059NAJ", "Switch access 48 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "Tủ mạng văn phòng tầng 1.", "", "70:D3:79:76:61:54", "192.168.1.3"],
  ["VN-10018", "VN-SW-04", "Network Device", "Cisco Catalyst 9200L-48P-4G", "IT-IDL", "FA-2021-004", "PO-2021-0039", "FOC2505QM3U", "Switch access 48 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "Tủ mạng văn phòng tầng 2.", "", "70:D3:79:EA:D9:0D", "192.168.1.4"],
  ["VN-10019", "VN-SW-05", "Network Device", "Cisco Catalyst 9200L-48P-4G", "IT-IDL", "FA-2021-005", "PO-2021-0039", "FOC2505FAAP", "Switch access 48 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "Tủ mạng xưởng PS, line 01-03.", "", "70:D3:79:70:59:A3", "192.168.1.5"],
  ["VN-10020", "", "Other", "APC Smart-UPS SMT1500IC", "IT-IDL", "TOOL-2021-001", "PO-2021-0039", "AS2105061854", "Bộ lưu điện 1500VA/1000W", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "UPS cho tủ rack phòng server.", "", "00:C0:B7:7A:91:4F", "192.168.5.10"],
  ["VN-10021", "", "Other", "APC Smart-UPS SMT1500IC", "IT-IDL", "TOOL-2021-002", "PO-2021-0039", "AS2105086985", "Bộ lưu điện 1500VA/1000W", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2021-03-09", "UPS cho tủ mạng xưởng PS.", "", "00:C0:B7:C9:F5:45", "192.168.5.11"],
  ["VN-10022", "VN-DT-005", "Desktop", "Dell OptiPlex 3080 SFF", "PS-LINE-01", "TOOL-2021-003", "PO-2021-0064", "99Q99D2", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-01.", "", "A4:BB:6D:25:21:E5", "192.168.20.11"],
  ["VN-10023", "VN-DT-006", "Desktop", "Dell OptiPlex 3080 SFF", "PS-LINE-02", "TOOL-2021-004", "PO-2021-0064", "36HWM83", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-02.", "", "8C:EC:4B:98:0E:91", "192.168.20.12"],
  ["VN-10024", "VN-DT-007", "Desktop", "Dell OptiPlex 3080 SFF", "PS-LINE-03", "TOOL-2021-005", "PO-2021-0064", "GTTEBH2", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-03.", "", "A4:BB:6D:81:24:7A", "192.168.20.13"],
  ["VN-10025", "VN-DT-008", "Desktop", "Dell OptiPlex 3080 SFF", "PS-LINE-04", "TOOL-2021-006", "PO-2021-0064", "CHLNWZ3", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-04.", "", "D8:9E:F3:A4:83:0C", "192.168.20.14"],
  ["VN-10026", "VN-DT-009", "Desktop", "Dell OptiPlex 3080 SFF", "PS-LINE-05", "TOOL-2021-007", "PO-2021-0064", "3G8CYT2", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-05.", "", "8C:EC:4B:42:10:A4", "192.168.20.15"],
  ["VN-10027", "VN-DT-010", "Desktop", "Dell OptiPlex 3080 SFF", "PACKING", "TOOL-2021-008", "PO-2021-0064", "9P98HD3", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PACKING.", "", "A4:BB:6D:ED:BB:EA", "192.168.20.16"],
  ["VN-10028", "VN-DT-011", "Desktop", "Dell OptiPlex 3080 SFF", "FACILITY", "TOOL-2021-009", "PO-2021-0064", "8AL4N13", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "In Use", "VN1911107", "Canteen", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "", "", "A4:BB:6D:0F:39:7E", "192.168.10.11"],
  ["VN-10029", "VN-DT-012", "Desktop", "Dell OptiPlex 3080 SFF", "IT-IDL", "TOOL-2021-010", "PO-2021-0064", "4PTPG23", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Damaged", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "Không lên nguồn, chờ thay bộ nguồn.", "", "8C:EC:4B:61:43:50", ""],
  ["VN-10030", "VN-DT-013", "Desktop", "Dell OptiPlex 3080 SFF", "IT-IDL", "TOOL-2021-011", "PO-2021-0064", "5B8HQ92", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "Máy dự phòng cho trạm sản xuất.", "", "D8:9E:F3:A2:E4:A7", ""],
  ["VN-10031", "VN-DT-014", "Desktop", "Dell OptiPlex 3080 SFF", "IT-IDL", "TOOL-2021-012", "PO-2021-0064", "7TSYUN3", "Core i5-10500, 8GB RAM, SSD 256GB, Windows 10 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "Máy dự phòng cho trạm sản xuất.", "", "D8:9E:F3:A9:F9:58", ""],
  ["VN-10032", "", "Monitor", "Dell P2419H", "PS-LINE-01", "TOOL-2021-013", "PO-2021-0064", "CN0NTECP345778QH", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-01.", "", "", ""],
  ["VN-10033", "", "Monitor", "Dell P2419H", "PS-LINE-02", "TOOL-2021-014", "PO-2021-0064", "CN0N1BDY49278T98", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-02.", "", "", ""],
  ["VN-10034", "", "Monitor", "Dell P2419H", "PS-LINE-03", "TOOL-2021-015", "PO-2021-0064", "CN087NDG09942YGZ", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-03.", "", "", ""],
  ["VN-10035", "", "Monitor", "Dell P2419H", "PS-LINE-04", "TOOL-2021-016", "PO-2021-0064", "CN0YW83N82996Y6D", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-04.", "", "", ""],
  ["VN-10036", "", "Monitor", "Dell P2419H", "PS-LINE-05", "TOOL-2021-017", "PO-2021-0064", "CN01K17T17587NFR", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PS-LINE-05.", "", "", ""],
  ["VN-10037", "", "Monitor", "Dell P2419H", "PACKING", "TOOL-2021-018", "PO-2021-0064", "CN0GL6PW29246E5Y", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2021-04-13", "Trạm nhập liệu đầu line PACKING.", "", "", ""],
  ["VN-10038", "", "Monitor", "Dell P2419H", "FACILITY", "TOOL-2021-019", "PO-2021-0064", "CN06APL231171LQ4", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1911107", "Canteen", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "", "", "", ""],
  ["VN-10039", "", "Monitor", "Dell P2419H", "QA-IDL", "TOOL-2021-020", "PO-2021-0064", "CN0WTAL275670H45", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN2011167", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-04-13", "", "", "", ""],
  ["VN-10040", "", "Monitor", "Dell P2419H", "QA-IDL", "TOOL-2021-021", "PO-2021-0064", "CN0XR0YR25323PKR", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN2203255", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-04-13", "", "", "", ""],
  ["VN-10041", "", "Monitor", "Dell P2419H", "CUSTOMS-IDL", "TOOL-2021-022", "PO-2021-0064", "CN0JNLVB35346CY8", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1903080", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "", "", "", ""],
  ["VN-10042", "", "Monitor", "Dell P2419H", "HR-IDL", "TOOL-2021-023", "PO-2021-0064", "CN05WHL859754Q26", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN2106213", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "", "", "", ""],
  ["VN-10043", "", "Monitor", "Dell P2419H", "IT-IDL", "TOOL-2021-024", "PO-2021-0064", "CN06YLH35780877E", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-04-13", "Màn hình dự phòng.", "", "", ""],
  ["VN-10044", "VN-PRN-001", "Printer", "HP LaserJet Pro M404dn", "FINANCE", "TOOL-2021-025", "PO-2021-0098", "PHB7UWPDMZ", "Máy in laser A4 đen trắng, in 2 mặt, mạng LAN", "In Use", "", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-05-18", "Phòng Finance.", "", "C8:D9:D2:D5:A2:6C", "192.168.30.11"],
  ["VN-10045", "VN-PRN-002", "Printer", "HP LaserJet Pro M404dn", "HR-IDL", "TOOL-2021-026", "PO-2021-0098", "PHBYNUTZAY", "Máy in laser A4 đen trắng, in 2 mặt, mạng LAN", "In Use", "", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-05-18", "Phòng HR.", "", "C8:D9:D2:29:4B:2D", "192.168.30.12"],
  ["VN-10046", "VN-PRN-003", "Printer", "HP LaserJet Pro M404dn", "CUSTOMS-IDL", "TOOL-2021-027", "PO-2021-0098", "PHBXPRA9MB", "Máy in laser A4 đen trắng, in 2 mặt, mạng LAN", "In Use", "", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-05-18", "Phòng Customs, in tờ khai.", "", "C8:D9:D2:B7:21:9F", "192.168.30.13"],
  ["VN-10047", "VN-PRN-004", "Printer", "HP LaserJet Pro M404dn", "ENG-PS-IDL", "TOOL-2021-028", "PO-2021-0098", "PHBL7FUX1U", "Máy in laser A4 đen trắng, in 2 mặt, mạng LAN", "In Use", "", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-05-18", "Phòng Engineering.", "", "C8:D9:D2:64:64:D2", "192.168.30.14"],
  ["VN-10048", "VN-PRN-005", "Printer", "HP LaserJet Pro M404dn", "IT-IDL", "TOOL-2021-029", "PO-2021-0098", "PHBR7PEQ9C", "Máy in laser A4 đen trắng, in 2 mặt, mạng LAN", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-05-18", "Máy in dự phòng.", "", "C8:D9:D2:1B:1A:5B", ""],
  ["VN-10049", "", "Scanner", "Fujitsu fi-7160", "CUSTOMS-IDL", "TOOL-2021-030", "PO-2021-0098", "A36D708381", "Máy scan tài liệu A4 2 mặt, 60 ppm", "In Use", "", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-05-18", "Scan chứng từ xuất nhập khẩu.", "", "", ""],
  ["VN-10050", "", "Scanner", "Fujitsu fi-7160", "FINANCE", "TOOL-2021-031", "PO-2021-0098", "A36D034221", "Máy scan tài liệu A4 2 mặt, 60 ppm", "In Use", "", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-05-18", "Scan hoá đơn, chứng từ kế toán.", "", "", ""],
  ["VN-10051", "VN-PRN-006", "Printer", "Zebra ZT411", "SMT-01", "FA-2021-006", "PO-2021-0131", "99J211911405", "Máy in tem công nghiệp 4\", 300 dpi, mạng LAN", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2021-06-15", "In tem barcode bo mạch.", "", "00:07:4D:A3:8F:7E", "192.168.30.15"],
  ["VN-10052", "VN-PRN-007", "Printer", "Zebra ZT411", "PS-LINE-01", "FA-2021-007", "PO-2021-0131", "99J211962335", "Máy in tem công nghiệp 4\", 300 dpi, mạng LAN", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2021-06-15", "In tem serial thành phẩm.", "", "00:07:4D:23:B4:0B", "192.168.30.16"],
  ["VN-10053", "", "Scanner", "Zebra DS2208", "SMT-01", "TOOL-2021-032", "PO-2021-0131", "21190S025307", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line SMT-01.", "", "", ""],
  ["VN-10054", "", "Scanner", "Zebra DS2208", "SMT-02", "TOOL-2021-033", "PO-2021-0131", "21190S094655", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line SMT-02.", "", "", ""],
  ["VN-10055", "", "Scanner", "Zebra DS2208", "PS-LINE-01", "TOOL-2021-034", "PO-2021-0131", "21190S062964", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line PS-LINE-01.", "", "", ""],
  ["VN-10056", "", "Scanner", "Zebra DS2208", "PS-LINE-02", "TOOL-2021-035", "PO-2021-0131", "21190S050251", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line PS-LINE-02.", "", "", ""],
  ["VN-10057", "", "Scanner", "Zebra DS2208", "PS-LINE-03", "TOOL-2021-036", "PO-2021-0131", "21190S029436", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line PS-LINE-03.", "", "", ""],
  ["VN-10058", "", "Scanner", "Zebra DS2208", "PS-LINE-04", "TOOL-2021-037", "PO-2021-0131", "21190S013011", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line PS-LINE-04.", "", "", ""],
  ["VN-10059", "", "Scanner", "Zebra DS2208", "PS-LINE-05", "TOOL-2021-038", "PO-2021-0131", "21190S051466", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line PS-LINE-05.", "", "", ""],
  ["VN-10060", "", "Scanner", "Zebra DS2208", "PACKING", "TOOL-2021-039", "PO-2021-0131", "21190S015273", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2021-06-15", "Trạm quét line PACKING.", "", "", ""],
  ["VN-10061", "VN-LT-005", "Laptop", "Dell Latitude 3420", "PS Production", "TOOL-2021-040", "PO-2021-0149", "9KMYVH2", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1905083", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "A4:C3:F0:20:E6:64", "8C:EC:4B:87:92:29", "192.168.10.12"],
  ["VN-10062", "VN-LT-006", "Laptop", "Dell Latitude 3420", "PS Production", "TOOL-2021-041", "PO-2021-0149", "CPEMU43", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1908096", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "8C:8D:28:80:0A:11", "D8:9E:F3:5D:C2:73", "192.168.10.13"],
  ["VN-10063", "VN-LT-007", "Laptop", "Dell Latitude 3420", "PS Production", "TOOL-2021-042", "PO-2021-0149", "5XKA553", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2003126", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "A4:C3:F0:3B:D9:1A", "A4:BB:6D:51:3C:04", "192.168.10.14"],
  ["VN-10064", "VN-LT-008", "Laptop", "Dell Latitude 3420", "PS Production", "TOOL-2021-043", "PO-2021-0149", "614LHN2", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2009154", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "14:F6:D8:F1:74:D0", "8C:EC:4B:A9:42:52", "192.168.10.15"],
  ["VN-10065", "VN-LT-009", "Laptop", "Dell Latitude 3420", "PS Production", "TOOL-2021-044", "PO-2021-0149", "5DX6PR2", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2103186", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "14:F6:D8:C2:E4:59", "8C:EC:4B:09:45:C0", "192.168.10.16"],
  ["VN-10066", "VN-LT-010", "Laptop", "Dell Latitude 3420", "IT-IDL", "TOOL-2021-045", "PO-2021-0149", "8M787A3", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-09-21", "Máy dự phòng cho khối sản xuất.", "8C:8D:28:AB:49:F6", "8C:EC:4B:8F:15:1E", ""],
  ["VN-10067", "VN-LT-011", "Laptop", "Dell Latitude 3420", "IT-IDL", "TOOL-2021-046", "PO-2021-0149", "FPYYE43", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-09-21", "Máy dự phòng cho khối văn phòng.", "A4:C3:F0:05:EF:88", "D8:9E:F3:95:34:62", ""],
  ["VN-10068", "VN-LT-012", "Laptop", "Dell Latitude 3420", "IT-IDL", "TOOL-2021-047", "PO-2021-0149", "6E4GDB2", "Core i5-1135G7, 8GB RAM, SSD 256GB, 14\" FHD, Windows 11 Pro", "Damaged", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-09-21", "Vỡ màn hình, đã gửi nhà cung cấp kiểm tra.", "14:F6:D8:93:85:25", "8C:EC:4B:22:CF:F8", ""],
  ["VN-10069", "", "Monitor", "LG 24MP400", "FINANCE", "TOOL-2021-048", "PO-2021-0149", "109NTRH97556", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN2002112", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10070", "", "Monitor", "LG 24MP400", "ENG-PS-IDL", "TOOL-2021-049", "PO-2021-0149", "109NTQA88673", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN2304318", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10071", "", "Monitor", "LG 24MP400", "IE-IDL", "TOOL-2021-050", "PO-2021-0149", "109NTXY52238", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN2406377", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10072", "", "Monitor", "LG 24MP400", "IE-IDL", "TOOL-2021-051", "PO-2021-0149", "109NTQT93169", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN2609441", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10073", "", "Monitor", "LG 24MP400", "IT-IDL", "TOOL-2021-052", "PO-2021-0149", "109NTWZ84479", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN2101178", "IT Department", "Đỗ Mạnh Hùng", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10074", "", "Monitor", "LG 24MP400", "PS Production", "TOOL-2021-053", "PO-2021-0149", "109NTLM15115", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN1803020", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10075", "", "Monitor", "LG 24MP400", "ENG-PS-IDL", "TOOL-2021-054", "PO-2021-0149", "109NTDZ86279", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN1804023", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10076", "", "Monitor", "LG 24MP400", "FINANCE", "TOOL-2021-055", "PO-2021-0149", "109NTSA25485", "Màn hình 23.8\" FHD IPS, HDMI/VGA", "In Use", "VN1805037", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2021-09-21", "", "", "", ""],
  ["VN-10077", "VN-PRN-008", "Printer", "Canon imageRUNNER 2625i", "FACILITY", "FA-2022-001", "PO-2022-0061", "2YK41795", "Máy photocopy A3 đen trắng: in, scan, copy", "In Use", "", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2022-02-22", "Dùng chung, hành lang văn phòng tầng 1.", "", "60:12:8B:88:C8:DE", "192.168.30.17"],
  ["VN-10078", "", "Other", "Epson EB-X51", "FACILITY", "TOOL-2022-001", "PO-2022-0061", "X4VM3327097", "Máy chiếu 3800 lumens, XGA", "In Use", "", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2022-02-22", "Phòng họp lớn.", "", "", ""],
  ["VN-10079", "VN-FW-01", "Network Device", "Fortinet FortiGate 100F", "IT-IDL", "FA-2022-002", "PO-2022-0086", "FG100FTK22133558", "Firewall, 22 port 1G, 2 port 10G SFP+", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-03-15", "Firewall biên, tủ rack phòng server.", "", "E0:23:FF:E8:B0:04", "192.168.1.1"],
  ["VN-10080", "VN-SRV-01", "Other", "Dell PowerEdge R450", "IT-IDL", "FA-2022-003", "PO-2022-0086", "6ZW3R43", "Server 1U, Xeon Silver 4310, 64GB RAM, 4x SSD 960GB", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-03-15", "Server chạy ứng dụng nội bộ và database.", "", "8C:EC:4B:4C:87:63", "192.168.5.12"],
  ["VN-10081", "VN-NAS-01", "Other", "Synology RS1221+", "IT-IDL", "FA-2022-004", "PO-2022-0086", "2240S9RXGH4NT", "NAS 8 khay, 6x HDD 8TB, RAID 6", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-03-15", "Lưu trữ file dùng chung và backup.", "", "00:11:32:64:A7:AA", "192.168.5.13"],
  ["VN-10082", "VN-SW-06", "Network Device", "Cisco Catalyst 9200L-48P-4G", "IT-IDL", "FA-2022-005", "PO-2022-0126", "FOC26198BZA", "Switch access 48 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Tủ mạng xưởng PS, line 04-05.", "", "70:D3:79:92:9E:6A", "192.168.1.6"],
  ["VN-10083", "VN-SW-07", "Network Device", "Cisco Catalyst 9200L-48P-4G", "IT-IDL", "FA-2022-006", "PO-2022-0126", "FOC2619T9HE", "Switch access 48 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Tủ mạng khu SMT.", "", "70:D3:79:AB:05:F7", "192.168.1.7"],
  ["VN-10084", "VN-SW-08", "Network Device", "Cisco Catalyst 9200L-24P-4G", "IT-IDL", "TOOL-2022-002", "PO-2022-0126", "FOC2619H201", "Switch access 24 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Tủ mạng kho và khu đóng gói.", "", "70:D3:79:5D:FD:56", "192.168.1.8"],
  ["VN-10085", "VN-SW-09", "Network Device", "Cisco Catalyst 9200L-24P-4G", "IT-IDL", "TOOL-2022-003", "PO-2022-0126", "FOC2619U1WD", "Switch access 24 port PoE+, 4 uplink 1G", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Tủ mạng nhà ăn.", "", "70:D3:79:1C:14:A3", "192.168.1.9"],
  ["VN-10086", "VN-SW-10", "Network Device", "Cisco Catalyst 9200L-24P-4G", "IT-IDL", "TOOL-2022-004", "PO-2022-0126", "FOC261934RX", "Switch access 24 port PoE+, 4 uplink 1G", "In Stock", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Switch dự phòng, chưa cấu hình.", "", "70:D3:79:E4:70:E2", ""],
  ["VN-10087", "VN-AP-01", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2022-005", "PO-2022-0126", "784558E2D8A9", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Access point WiFi 6 - văn phòng tầng 1.", "", "78:45:58:C2:A7:1D", "192.168.1.10"],
  ["VN-10088", "VN-AP-02", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2022-006", "PO-2022-0126", "784558B30FC9", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Access point WiFi 6 - văn phòng tầng 2.", "", "78:45:58:63:B5:CE", "192.168.1.11"],
  ["VN-10089", "VN-AP-03", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2022-007", "PO-2022-0126", "784558ABD1AF", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Access point WiFi 6 - phòng họp lớn.", "", "78:45:58:AA:22:14", "192.168.1.12"],
  ["VN-10090", "VN-AP-04", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2022-008", "PO-2022-0126", "7845582441C6", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Access point WiFi 6 - xưởng PS khu A.", "", "78:45:58:CF:28:3F", "192.168.1.13"],
  ["VN-10091", "VN-AP-05", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2022-009", "PO-2022-0126", "784558F2898D", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Access point WiFi 6 - xưởng PS khu B.", "", "78:45:58:4E:CC:03", "192.168.1.14"],
  ["VN-10092", "VN-AP-06", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2022-010", "PO-2022-0126", "784558129114", "Access point WiFi 6, PoE", "Damaged", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2022-06-14", "Không phát sóng 5GHz, chờ bảo hành.", "", "78:45:58:9D:0E:40", ""],
  ["VN-10093", "VN-LT-013", "Laptop", "Lenovo ThinkPad T14 Gen 3", "PS Production", "TOOL-2022-011", "PO-2022-0145", "PF54J7Q8", "Core i5-1240P, 16GB RAM, SSD 512GB, 14\" WUXGA, Windows 11 Pro", "In Use", "VN1806045", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2022-08-16", "", "A4:C3:F0:C6:22:00", "8C:16:45:9D:27:A1", "192.168.10.17"],
  ["VN-10094", "VN-LT-014", "Laptop", "Lenovo ThinkPad T14 Gen 3", "PS Production", "TOOL-2022-012", "PO-2022-0145", "PF41JKF0", "Core i5-1240P, 16GB RAM, SSD 512GB, 14\" WUXGA, Windows 11 Pro", "In Use", "VN1902072", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2022-08-16", "", "A4:C3:F0:26:00:BA", "8C:16:45:87:88:77", "192.168.10.18"],
  ["VN-10095", "VN-LT-015", "Laptop", "Lenovo ThinkPad T14 Gen 3", "QA-IDL", "TOOL-2022-013", "PO-2022-0145", "PF3KYEJ3", "Core i5-1240P, 16GB RAM, SSD 512GB, 14\" WUXGA, Windows 11 Pro", "In Use", "VN1808053", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2022-08-16", "", "14:F6:D8:C2:DA:1D", "8C:16:45:94:0E:F6", "192.168.10.19"],
  ["VN-10096", "VN-LT-016", "Laptop", "Lenovo ThinkPad T14 Gen 3", "QA-IDL", "TOOL-2022-014", "PO-2022-0145", "PF3L56QF", "Core i5-1240P, 16GB RAM, SSD 512GB, 14\" WUXGA, Windows 11 Pro", "In Use", "VN2011167", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2022-08-16", "", "8C:8D:28:53:AC:21", "8C:16:45:B3:70:8F", "192.168.10.20"],
  ["VN-10097", "VN-LT-017", "Laptop", "Lenovo ThinkPad T14 Gen 3", "QA-IDL", "TOOL-2022-015", "PO-2022-0145", "PF5X4MHY", "Core i5-1240P, 16GB RAM, SSD 512GB, 14\" WUXGA, Windows 11 Pro", "In Use", "VN2203255", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2022-08-16", "", "14:F6:D8:B9:FA:7A", "8C:16:45:E9:58:F1", "192.168.10.21"],
  ["VN-10098", "VN-LT-018", "Laptop", "Lenovo ThinkPad T14 Gen 3", "CUSTOMS-IDL", "TOOL-2022-016", "PO-2022-0145", "PF4ATN0F", "Core i5-1240P, 16GB RAM, SSD 512GB, 14\" WUXGA, Windows 11 Pro", "In Use", "VN1903080", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2022-08-16", "", "14:F6:D8:38:78:CC", "8C:16:45:CE:E4:C9", "192.168.10.22"],
  ["VN-10099", "VN-DT-015", "Desktop", "Dell OptiPlex 5000 SFF", "SMT-01", "TOOL-2022-017", "PO-2022-0172", "GA3SSD2", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm AOI line SMT-01.", "", "8C:EC:4B:3D:EB:26", "192.168.20.17"],
  ["VN-10100", "VN-DT-016", "Desktop", "Dell OptiPlex 5000 SFF", "SMT-01", "TOOL-2022-018", "PO-2022-0172", "2SMQZY3", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm nhập liệu line SMT-01.", "", "D8:9E:F3:D8:F7:F3", "192.168.20.18"],
  ["VN-10101", "VN-DT-017", "Desktop", "Dell OptiPlex 5000 SFF", "SMT-01", "TOOL-2022-019", "PO-2022-0172", "CTP49P2", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm sửa lỗi line SMT-01.", "", "8C:EC:4B:F4:4A:95", "192.168.20.19"],
  ["VN-10102", "VN-DT-018", "Desktop", "Dell OptiPlex 5000 SFF", "SMT-02", "TOOL-2022-020", "PO-2022-0172", "C4R4C32", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm AOI line SMT-02.", "", "A4:BB:6D:9E:6E:0A", "192.168.20.20"],
  ["VN-10103", "VN-DT-019", "Desktop", "Dell OptiPlex 5000 SFF", "SMT-02", "TOOL-2022-021", "PO-2022-0172", "891XTL2", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm nhập liệu line SMT-02.", "", "8C:EC:4B:E1:46:03", "192.168.20.21"],
  ["VN-10104", "VN-DT-020", "Desktop", "Dell OptiPlex 5000 SFF", "SMT-02", "TOOL-2022-022", "PO-2022-0172", "HVZQA63", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm sửa lỗi line SMT-02.", "", "8C:EC:4B:AB:F2:D1", "192.168.20.22"],
  ["VN-10105", "VN-DT-021", "Desktop", "Dell OptiPlex 5000 SFF", "PS-LINE-01", "TOOL-2022-023", "PO-2022-0172", "B142Q92", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-01.", "", "A4:BB:6D:00:06:50", "192.168.20.23"],
  ["VN-10106", "VN-DT-022", "Desktop", "Dell OptiPlex 5000 SFF", "PS-LINE-02", "TOOL-2022-024", "PO-2022-0172", "6W23Q92", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-02.", "", "D8:9E:F3:DF:62:7F", "192.168.20.24"],
  ["VN-10107", "VN-DT-023", "Desktop", "Dell OptiPlex 5000 SFF", "PS-LINE-03", "TOOL-2022-025", "PO-2022-0172", "8KEK402", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-03.", "", "A4:BB:6D:E4:AB:C4", "192.168.20.25"],
  ["VN-10108", "VN-DT-024", "Desktop", "Dell OptiPlex 5000 SFF", "PS-LINE-04", "TOOL-2022-026", "PO-2022-0172", "FFAR283", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-04.", "", "A4:BB:6D:6D:8D:0A", "192.168.20.26"],
  ["VN-10109", "VN-DT-025", "Desktop", "Dell OptiPlex 5000 SFF", "PS-LINE-05", "TOOL-2022-027", "PO-2022-0172", "BDMJJK2", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-05.", "", "D8:9E:F3:D6:32:2B", "192.168.20.27"],
  ["VN-10110", "VN-DT-026", "Desktop", "Dell OptiPlex 5000 SFF", "CUSTOMS-IDL", "TOOL-2022-028", "PO-2022-0172", "BCH4742", "Core i5-12500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "VN2110241", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2022-10-18", "", "", "8C:EC:4B:FD:11:43", "192.168.10.23"],
  ["VN-10111", "", "Monitor", "Dell P2422H", "SMT-01", "TOOL-2022-029", "PO-2022-0172", "CN0H1GBE54642UTM", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm AOI line SMT-01.", "", "", ""],
  ["VN-10112", "", "Monitor", "Dell P2422H", "SMT-01", "TOOL-2022-030", "PO-2022-0172", "CN09F9D297070M1T", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm nhập liệu line SMT-01.", "", "", ""],
  ["VN-10113", "", "Monitor", "Dell P2422H", "SMT-01", "TOOL-2022-031", "PO-2022-0172", "CN02K9L597834L5L", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm sửa lỗi line SMT-01.", "", "", ""],
  ["VN-10114", "", "Monitor", "Dell P2422H", "SMT-02", "TOOL-2022-032", "PO-2022-0172", "CN0FDNLC878992XU", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm AOI line SMT-02.", "", "", ""],
  ["VN-10115", "", "Monitor", "Dell P2422H", "SMT-02", "TOOL-2022-033", "PO-2022-0172", "CN05C75J068804LK", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm nhập liệu line SMT-02.", "", "", ""],
  ["VN-10116", "", "Monitor", "Dell P2422H", "SMT-02", "TOOL-2022-034", "PO-2022-0172", "CN0J0ACQ44000424", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Nguyễn Văn Tài", "Asia - Vietnam - Production", "2022-10-18", "Trạm sửa lỗi line SMT-02.", "", "", ""],
  ["VN-10117", "", "Monitor", "Dell P2422H", "PS-LINE-01", "TOOL-2022-035", "PO-2022-0172", "CN0MUTJM478590S9", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-01.", "", "", ""],
  ["VN-10118", "", "Monitor", "Dell P2422H", "PS-LINE-02", "TOOL-2022-036", "PO-2022-0172", "CN02DE0M24542UDL", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-02.", "", "", ""],
  ["VN-10119", "", "Monitor", "Dell P2422H", "PS-LINE-03", "TOOL-2022-037", "PO-2022-0172", "CN0DHXVH12377FQV", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-03.", "", "", ""],
  ["VN-10120", "", "Monitor", "Dell P2422H", "PS-LINE-04", "TOOL-2022-038", "PO-2022-0172", "CN0N6SKZ64886VLG", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-04.", "", "", ""],
  ["VN-10121", "", "Monitor", "Dell P2422H", "PS-LINE-05", "TOOL-2022-039", "PO-2022-0172", "CN042HFP514370JW", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2022-10-18", "Trạm test điện line PS-LINE-05.", "", "", ""],
  ["VN-10122", "", "Monitor", "Dell P2422H", "CUSTOMS-IDL", "TOOL-2022-040", "PO-2022-0172", "CN0LFEMU73714YR6", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN2110241", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2022-10-18", "", "", "", ""],
  ["VN-10123", "", "Monitor", "Dell P2422H", "HR-IDL", "TOOL-2022-041", "PO-2022-0172", "CN05DPAT67563MAT", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1807048", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2022-10-18", "", "", "", ""],
  ["VN-10124", "", "Monitor", "Dell P2422H", "IT-IDL", "TOOL-2022-042", "PO-2022-0172", "CN0EM5ML74396R8R", "Màn hình 23.8\" FHD IPS, HDMI/DP/VGA", "In Use", "VN1810061", "IT Department", "Đỗ Mạnh Hùng", "Asia - Vietnam", "2022-10-18", "", "", "", ""],
  ["VN-10125", "VN-MB-001", "Mobile Device", "Samsung Galaxy Tab A8", "QA-IDL", "TOOL-2023-001", "PO-2023-0036", "R9WT7FMHMGR", "Máy tính bảng 10.5\", 4GB RAM, 64GB, LTE", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-02-14", "Checklist kiểm tra chất lượng tại line.", "5C:CB:99:B8:98:4E", "", "192.168.40.11"],
  ["VN-10126", "VN-MB-002", "Mobile Device", "Samsung Galaxy Tab A8", "IE-IDL", "TOOL-2023-002", "PO-2023-0036", "R9GT0ZJ4DNB", "Máy tính bảng 10.5\", 4GB RAM, 64GB, LTE", "In Use", "", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-02-14", "Đo thời gian thao tác tại line.", "5C:CB:99:EA:D3:83", "", "192.168.40.12"],
  ["VN-10127", "VN-LT-019", "Laptop", "Dell Latitude 5430", "HR-IDL", "TOOL-2023-003", "PO-2023-0054", "JU13Y33", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2106213", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-03-14", "", "8C:8D:28:EF:98:7C", "8C:EC:4B:60:FF:C8", "192.168.10.24"],
  ["VN-10128", "VN-LT-020", "Laptop", "Dell Latitude 5430", "FINANCE", "TOOL-2023-004", "PO-2023-0054", "98NTWE3", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2002112", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-03-14", "", "A4:C3:F0:A3:C9:71", "8C:EC:4B:71:7B:CB", "192.168.10.25"],
  ["VN-10129", "VN-LT-021", "Laptop", "Dell Latitude 5430", "ENG-PS-IDL", "TOOL-2023-005", "PO-2023-0054", "HFMXL52", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2304318", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-03-14", "", "14:F6:D8:42:0B:EB", "D8:9E:F3:58:70:EF", "192.168.10.26"],
  ["VN-10130", "VN-LT-022", "Laptop", "Dell Latitude 5430", "IE-IDL", "TOOL-2023-006", "PO-2023-0054", "3WEKRY2", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2406377", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-03-14", "", "8C:8D:28:2A:5F:AD", "D8:9E:F3:1D:7A:48", "192.168.10.27"],
  ["VN-10131", "VN-LT-023", "Laptop", "Dell Latitude 5430", "IE-IDL", "TOOL-2023-007", "PO-2023-0054", "3CK8YC2", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2609441", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-03-14", "", "14:F6:D8:9A:47:8D", "D8:9E:F3:8D:5F:17", "192.168.10.28"],
  ["VN-10132", "VN-LT-024", "Laptop", "Dell Latitude 5430", "IT-IDL", "TOOL-2023-008", "PO-2023-0054", "GEL4WS2", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2101178", "IT Department", "Đỗ Mạnh Hùng", "Asia - Vietnam", "2023-03-14", "", "14:F6:D8:91:4B:54", "A4:BB:6D:57:B9:3A", "192.168.10.29"],
  ["VN-10133", "VN-LT-025", "Laptop", "Dell Latitude 5430", "IT-IDL", "TOOL-2023-009", "PO-2023-0054", "69HZ813", "Core i5-1245U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-03-14", "Máy dự phòng cho cấp quản lý.", "A4:C3:F0:7C:6B:55", "A4:BB:6D:98:22:78", ""],
  ["VN-10134", "VN-DT-027", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "PS-LINE-01", "TOOL-2023-010", "PO-2023-0091", "PF57W02Q", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-01.", "", "8C:16:45:09:67:16", "192.168.20.28"],
  ["VN-10135", "VN-DT-028", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "PS-LINE-02", "TOOL-2023-011", "PO-2023-0091", "PF5D4T35", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-02.", "", "8C:16:45:71:6D:77", "192.168.20.29"],
  ["VN-10136", "VN-DT-029", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "PS-LINE-03", "TOOL-2023-012", "PO-2023-0091", "PF4MHMH9", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-03.", "", "8C:16:45:B3:8B:73", "192.168.20.30"],
  ["VN-10137", "VN-DT-030", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "QA-IDL", "TOOL-2023-013", "PO-2023-0091", "PF4E584M", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-07-11", "Phòng lab QA, trạm đo điện áp.", "", "8C:16:45:63:A0:1E", "192.168.10.30"],
  ["VN-10138", "VN-DT-031", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "QA-IDL", "TOOL-2023-014", "PO-2023-0091", "PF4H4B8Y", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-07-11", "Phòng lab QA, trạm burn-in.", "", "8C:16:45:39:75:EB", "192.168.10.31"],
  ["VN-10139", "VN-DT-032", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "FINANCE", "TOOL-2023-015", "PO-2023-0091", "PF4P79ES", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "VN2211293", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-07-11", "", "", "8C:16:45:1B:AB:DA", "192.168.10.32"],
  ["VN-10140", "VN-DT-033", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "CUSTOMS-IDL", "TOOL-2023-016", "PO-2023-0091", "PF4PSW4G", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "VN2403358", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-07-11", "", "", "8C:16:45:B5:65:9C", "192.168.10.33"],
  ["VN-10141", "VN-DT-034", "Desktop", "Lenovo ThinkCentre M70s Gen 3", "PACKING", "TOOL-2023-017", "PO-2023-0091", "PF5EZNGH", "Core i5-12400, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2023-07-11", "Trạm in tem đóng gói.", "", "8C:16:45:2B:49:FF", "192.168.20.31"],
  ["VN-10142", "", "Monitor", "Dell E2423H", "PS-LINE-01", "TOOL-2023-018", "PO-2023-0091", "CN09VBA795246QBE", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "PS Production", "Võ Thị Kim Ngân", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-01.", "", "", ""],
  ["VN-10143", "", "Monitor", "Dell E2423H", "PS-LINE-02", "TOOL-2023-019", "PO-2023-0091", "CN02AP7B29980FMS", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "PS Production", "Huỳnh Minh Đạt", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-02.", "", "", ""],
  ["VN-10144", "", "Monitor", "Dell E2423H", "PS-LINE-03", "TOOL-2023-020", "PO-2023-0091", "CN01D8BS35063YDG", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-03.", "", "", ""],
  ["VN-10145", "", "Monitor", "Dell E2423H", "QA-IDL", "TOOL-2023-021", "PO-2023-0091", "CN0USWXX92551565", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-07-11", "Phòng lab QA, trạm đo điện áp.", "", "", ""],
  ["VN-10146", "", "Monitor", "Dell E2423H", "QA-IDL", "TOOL-2023-022", "PO-2023-0091", "CN0A8SE5404555S1", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-07-11", "Phòng lab QA, trạm burn-in.", "", "", ""],
  ["VN-10147", "", "Monitor", "Dell E2423H", "FINANCE", "TOOL-2023-023", "PO-2023-0091", "CN0X7UUK14584A60", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "VN2211293", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-07-11", "", "", "", ""],
  ["VN-10148", "", "Monitor", "Dell E2423H", "CUSTOMS-IDL", "TOOL-2023-024", "PO-2023-0091", "CN0CS6XT35605ZAS", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "VN2403358", "CUSTOMS", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-07-11", "", "", "", ""],
  ["VN-10149", "", "Monitor", "Dell E2423H", "PACKING", "TOOL-2023-025", "PO-2023-0091", "CN0N8BEJ38506H01", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2023-07-11", "Trạm in tem đóng gói.", "", "", ""],
  ["VN-10150", "", "Monitor", "Dell E2423H", "IT-IDL", "TOOL-2023-026", "PO-2023-0091", "CN0C0MJ824093GUJ", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "VN2308342", "IT Department", "Đỗ Mạnh Hùng", "Asia - Vietnam", "2023-07-11", "", "", "", ""],
  ["VN-10151", "", "Monitor", "Dell E2423H", "PS-LINE-04", "TOOL-2023-027", "PO-2023-0091", "CN01ZKKW16547CEN", "Màn hình 23.8\" FHD VA, DP/VGA", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2023-07-11", "Trạm kiểm tra cuối line PS-LINE-04.", "", "", ""],
  ["VN-10152", "VN-PRN-009", "Printer", "Zebra ZT411", "PS-LINE-03", "FA-2023-001", "PO-2023-0113", "99J232797954", "Máy in tem công nghiệp 4\", 300 dpi, mạng LAN", "In Use", "", "PS Production", "Đặng Thị Mỹ Linh", "Asia - Vietnam - Production", "2023-08-08", "In tem serial thành phẩm.", "", "00:07:4D:C0:42:43", "192.168.30.18"],
  ["VN-10153", "VN-PRN-010", "Printer", "Zebra ZT411", "PACKING", "FA-2023-002", "PO-2023-0113", "99J232712543", "Máy in tem công nghiệp 4\", 300 dpi, mạng LAN", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2023-08-08", "In tem thùng và pallet.", "", "00:07:4D:19:B7:3C", "192.168.30.19"],
  ["VN-10154", "VN-PRN-011", "Printer", "Zebra ZD421", "PS-LINE-05", "TOOL-2023-028", "PO-2023-0113", "99J232774662", "Máy in tem để bàn 4\", 203 dpi", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2023-08-08", "In tem serial thành phẩm.", "", "", ""],
  ["VN-10155", "VN-PRN-012", "Printer", "Zebra ZD421", "IT-IDL", "TOOL-2023-029", "PO-2023-0113", "99J232765378", "Máy in tem để bàn 4\", 203 dpi", "Backup", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-08-08", "Máy in tem dự phòng cho xưởng.", "", "", ""],
  ["VN-10156", "", "Scanner", "Honeywell Xenon 1950g", "PACKING", "TOOL-2023-030", "PO-2023-0113", "2327G04823", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2023-08-08", "Quét mã thùng trước khi xuất kho.", "", "", ""],
  ["VN-10157", "", "Scanner", "Honeywell Xenon 1950g", "QA-IDL", "TOOL-2023-031", "PO-2023-0113", "2327S24963", "Máy quét mã vạch 1D/2D có dây USB", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-08-08", "Trạm kiểm tra đầu vào IQC.", "", "", ""],
  ["VN-10158", "", "Scanner", "Honeywell Xenon 1950g", "IT-IDL", "TOOL-2023-032", "PO-2023-0113", "2327F31728", "Máy quét mã vạch 1D/2D có dây USB", "Không xác định", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-08-08", "Không tìm thấy khi kiểm kê tháng 06/2026, đang xác minh.", "", "", ""],
  ["VN-10159", "", "Scanner", "Honeywell Xenon 1950g", "IT-IDL", "TOOL-2023-033", "PO-2023-0113", "2327K10201", "Máy quét mã vạch 1D/2D có dây USB", "Damaged", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-08-08", "Đứt cáp USB, chờ thay cáp.", "", "", ""],
  ["VN-10160", "VN-MB-003", "Mobile Device", "Zebra TC21", "PACKING", "TOOL-2023-034", "PO-2023-0113", "23275408251044", "Máy kiểm kho cầm tay Android, quét 1D/2D, 5\"", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2023-08-08", "Kiểm kê thành phẩm.", "94:FB:29:5F:D3:BD", "", "192.168.40.13"],
  ["VN-10161", "VN-MB-004", "Mobile Device", "Zebra TC21", "PACKING", "TOOL-2023-035", "PO-2023-0113", "23275540814036", "Máy kiểm kho cầm tay Android, quét 1D/2D, 5\"", "In Use", "", "PS Production", "Lê Hoàng Phúc", "Asia - Vietnam - Production", "2023-08-08", "Nhập xuất kho.", "94:FB:29:FF:44:75", "", "192.168.40.14"],
  ["VN-10162", "VN-MB-005", "Mobile Device", "Zebra TC21", "IT-IDL", "TOOL-2023-036", "PO-2023-0113", "23275301098757", "Máy kiểm kho cầm tay Android, quét 1D/2D, 5\"", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2023-08-08", "Dự phòng cho kho.", "94:FB:29:20:1A:7D", "", ""],
  ["VN-10163", "VN-LT-026", "Laptop", "Dell Precision 3581", "ENG-PS-IDL", "FA-2023-003", "PO-2023-0128", "3UAAAN3", "Core i7-13700H, 32GB RAM, SSD 1TB, RTX A1000, 15.6\" FHD, Windows 11 Pro", "In Use", "VN1907088", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "14:F6:D8:1F:B8:CF", "8C:EC:4B:9F:2E:33", "192.168.10.34"],
  ["VN-10164", "VN-LT-027", "Laptop", "Dell Precision 3581", "IE-IDL", "FA-2023-004", "PO-2023-0128", "GX6B6D3", "Core i7-13700H, 32GB RAM, SSD 1TB, RTX A1000, 15.6\" FHD, Windows 11 Pro", "In Use", "VN2007151", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "14:F6:D8:06:86:20", "D8:9E:F3:13:5B:5A", "192.168.10.35"],
  ["VN-10165", "VN-LT-028", "Laptop", "Dell Precision 3581", "ENG-PS-IDL", "FA-2023-005", "PO-2023-0128", "3G3CP32", "Core i7-13700H, 32GB RAM, SSD 1TB, RTX A1000, 15.6\" FHD, Windows 11 Pro", "In Use", "VN2105208", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "8C:8D:28:49:20:0C", "D8:9E:F3:0C:BC:86", "192.168.10.36"],
  ["VN-10166", "VN-LT-029", "Laptop", "Dell Precision 3581", "ENG-PS-IDL", "FA-2023-006", "PO-2023-0128", "CXWVZ62", "Core i7-13700H, 32GB RAM, SSD 1TB, RTX A1000, 15.6\" FHD, Windows 11 Pro", "In Use", "VN2207277", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "A4:C3:F0:F2:32:D9", "D8:9E:F3:D4:89:3C", "192.168.10.37"],
  ["VN-10167", "", "Monitor", "Dell U2723QE", "ENG-PS-IDL", "TOOL-2023-037", "PO-2023-0128", "CN0ZFDWN21108F5G", "Màn hình 27\" 4K IPS, USB-C 90W", "In Use", "VN1907088", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "", "", ""],
  ["VN-10168", "", "Monitor", "Dell U2723QE", "IE-IDL", "TOOL-2023-038", "PO-2023-0128", "CN03NVJ478801DT8", "Màn hình 27\" 4K IPS, USB-C 90W", "In Use", "VN2007151", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "", "", ""],
  ["VN-10169", "", "Monitor", "Dell U2723QE", "ENG-PS-IDL", "TOOL-2023-039", "PO-2023-0128", "CN0ETX6V88914W55", "Màn hình 27\" 4K IPS, USB-C 90W", "In Use", "VN2105208", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "", "", ""],
  ["VN-10170", "", "Monitor", "Dell U2723QE", "ENG-PS-IDL", "TOOL-2023-040", "PO-2023-0128", "CN0U4HVE22517UYZ", "Màn hình 27\" 4K IPS, USB-C 90W", "In Use", "VN2207277", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2023-11-07", "", "", "", ""],
  ["VN-10171", "VN-AP-07", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2024-001", "PO-2024-0041", "7845584685E9", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2024-03-12", "Access point WiFi 6 - khu SMT.", "", "78:45:58:49:13:BC", "192.168.1.15"],
  ["VN-10172", "VN-AP-08", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2024-002", "PO-2024-0041", "7845585212F1", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2024-03-12", "Access point WiFi 6 - kho và khu đóng gói.", "", "78:45:58:E1:80:4B", "192.168.1.16"],
  ["VN-10173", "VN-AP-09", "Network Device", "Ubiquiti UniFi U6-Pro", "IT-IDL", "TOOL-2024-003", "PO-2024-0041", "784558EE6117", "Access point WiFi 6, PoE", "In Use", "", "IT Department", "Nguyễn Hoàng Sơn", "Asia - Vietnam - Infrastructure", "2024-03-12", "Access point WiFi 6 - nhà ăn.", "", "78:45:58:CF:99:A8", "192.168.1.17"],
  ["VN-10174", "VN-LT-030", "Laptop", "Dell Latitude 5440", "PS Production", "TOOL-2024-004", "PO-2024-0078", "HRCYGD2", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1803020", "PS Production", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2024-05-21", "", "14:F6:D8:CA:22:D0", "A4:BB:6D:FC:76:93", "192.168.10.38"],
  ["VN-10175", "VN-LT-031", "Laptop", "Dell Latitude 5440", "ENG-PS-IDL", "TOOL-2024-005", "PO-2024-0078", "9QVRBE3", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1804023", "Engineering", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2024-05-21", "", "A4:C3:F0:E5:D4:9A", "A4:BB:6D:4D:92:67", "192.168.10.39"],
  ["VN-10176", "VN-LT-032", "Laptop", "Dell Latitude 5440", "FINANCE", "TOOL-2024-006", "PO-2024-0078", "FAS3N03", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1805037", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-05-21", "", "A4:C3:F0:62:38:76", "8C:EC:4B:79:4F:BB", "192.168.10.40"],
  ["VN-10177", "VN-LT-033", "Laptop", "Dell Latitude 5440", "HR-IDL", "TOOL-2024-007", "PO-2024-0078", "6VMV0Q3", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1807048", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-05-21", "", "8C:8D:28:CD:CC:3D", "D8:9E:F3:7A:0D:B5", "192.168.10.41"],
  ["VN-10178", "VN-LT-034", "Laptop", "Dell Latitude 5440", "IT-IDL", "TOOL-2024-008", "PO-2024-0078", "DZN8LL2", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN1810061", "IT Department", "Đỗ Mạnh Hùng", "Asia - Vietnam", "2024-05-21", "", "14:F6:D8:ED:4B:AE", "D8:9E:F3:15:69:91", "192.168.10.42"],
  ["VN-10179", "VN-LT-035", "Laptop", "Dell Latitude 5440", "IT-IDL", "TOOL-2024-009", "PO-2024-0078", "DVETZH2", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Use", "VN2308342", "IT Department", "Đỗ Mạnh Hùng", "Asia - Vietnam", "2024-05-21", "", "A4:C3:F0:86:3B:F8", "A4:BB:6D:39:1D:F0", "192.168.10.43"],
  ["VN-10180", "VN-LT-036", "Laptop", "Dell Latitude 5440", "IT-IDL", "TOOL-2024-010", "PO-2024-0078", "4HR7RD3", "Core i5-1345U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-05-21", "Đã cài sẵn Windows, sẵn sàng bàn giao.", "8C:8D:28:ED:E7:77", "D8:9E:F3:B8:A5:39", ""],
  ["VN-10181", "VN-DT-035", "Desktop", "Dell OptiPlex 7010 SFF", "PS-LINE-04", "TOOL-2024-011", "PO-2024-0093", "H4TSY83", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Bùi Trọng Nhân", "Asia - Vietnam - Production", "2024-10-15", "Trạm kiểm tra cuối line PS-LINE-04.", "", "A4:BB:6D:86:94:0B", "192.168.20.32"],
  ["VN-10182", "VN-DT-036", "Desktop", "Dell OptiPlex 7010 SFF", "PS-LINE-05", "TOOL-2024-012", "PO-2024-0093", "CPC7YW2", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2024-10-15", "Trạm kiểm tra cuối line PS-LINE-05.", "", "8C:EC:4B:0F:F6:D7", "192.168.20.33"],
  ["VN-10183", "VN-DT-037", "Desktop", "Dell OptiPlex 7010 SFF", "QA-IDL", "TOOL-2024-013", "PO-2024-0093", "6EQYD02", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2024-10-15", "Máy dùng chung cho nhân viên QC theo ca.", "", "8C:EC:4B:9E:E9:E9", "192.168.10.44"],
  ["VN-10184", "VN-DT-038", "Desktop", "Dell OptiPlex 7010 SFF", "FINANCE", "TOOL-2024-014", "PO-2024-0093", "HK5P202", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "VN2505424", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "", "", "8C:EC:4B:44:45:8B", "192.168.10.45"],
  ["VN-10185", "VN-DT-039", "Desktop", "Dell OptiPlex 7010 SFF", "HR-IDL", "TOOL-2024-015", "PO-2024-0093", "JWB1152", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Use", "VN2502410", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "", "", "A4:BB:6D:91:82:DC", "192.168.10.46"],
  ["VN-10186", "VN-DT-040", "Desktop", "Dell OptiPlex 7010 SFF", "IT-IDL", "TOOL-2024-016", "PO-2024-0093", "6M3ATT2", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Đã cài sẵn Windows, sẵn sàng bàn giao.", "", "D8:9E:F3:92:CA:11", ""],
  ["VN-10187", "VN-DT-041", "Desktop", "Dell OptiPlex 7010 SFF", "IT-IDL", "TOOL-2024-017", "PO-2024-0093", "7RAEQY2", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Đã cài sẵn Windows, sẵn sàng bàn giao.", "", "8C:EC:4B:FA:8B:BF", ""],
  ["VN-10188", "VN-DT-042", "Desktop", "Dell OptiPlex 7010 SFF", "IT-IDL", "TOOL-2024-018", "PO-2024-0093", "2UTBLT3", "Core i5-13500, 16GB RAM, SSD 512GB, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Đã cài sẵn Windows, sẵn sàng bàn giao.", "", "8C:EC:4B:2B:BD:47", ""],
  ["VN-10189", "", "Monitor", "HP E24 G5", "PS-LINE-05", "TOOL-2024-019", "PO-2024-0093", "CNK437DX1R", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Use", "", "PS Production", "Trần Thị Thu Hằng", "Asia - Vietnam - Production", "2024-10-15", "Trạm kiểm tra cuối line PS-LINE-05.", "", "", ""],
  ["VN-10190", "", "Monitor", "HP E24 G5", "QA-IDL", "TOOL-2024-020", "PO-2024-0093", "CNK437VRYB", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Use", "", "QA/QC", "Nguyễn Hoàng Sơn", "Asia - Vietnam", "2024-10-15", "Máy dùng chung cho nhân viên QC theo ca.", "", "", ""],
  ["VN-10191", "", "Monitor", "HP E24 G5", "FINANCE", "TOOL-2024-021", "PO-2024-0093", "CNK437RKCA", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Use", "VN2505424", "FINANCE", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "", "", "", ""],
  ["VN-10192", "", "Monitor", "HP E24 G5", "HR-IDL", "TOOL-2024-022", "PO-2024-0093", "CNK437DFYZ", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Use", "VN2502410", "HRM", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "", "", "", ""],
  ["VN-10193", "", "Monitor", "HP E24 G5", "IT-IDL", "TOOL-2024-023", "PO-2024-0093", "CNK4378RNP", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Hàng mới, còn nguyên hộp.", "", "", ""],
  ["VN-10194", "", "Monitor", "HP E24 G5", "IT-IDL", "TOOL-2024-024", "PO-2024-0093", "CNK437SVMJ", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Hàng mới, còn nguyên hộp.", "", "", ""],
  ["VN-10195", "", "Monitor", "HP E24 G5", "IT-IDL", "TOOL-2024-025", "PO-2024-0093", "CNK437VFS2", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Hàng mới, còn nguyên hộp.", "", "", ""],
  ["VN-10196", "", "Monitor", "HP E24 G5", "IT-IDL", "TOOL-2024-026", "PO-2024-0093", "CNK437EAPJ", "Màn hình 23.8\" FHD IPS, HDMI/DP", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2024-10-15", "Hàng mới, còn nguyên hộp.", "", "", ""],
  ["VN-10197", "VN-LT-037", "Laptop", "Dell Latitude 5450", "IT-IDL", "TOOL-2025-001", "PO-2025-0055", "CFFHGH3", "Core Ultra 5 135U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2025-08-12", "Máy mới, chưa bóc niêm phong.", "8C:8D:28:72:50:B3", "A4:BB:6D:AF:B2:33", ""],
  ["VN-10198", "VN-LT-038", "Laptop", "Dell Latitude 5450", "IT-IDL", "TOOL-2025-002", "PO-2025-0055", "DMXMF93", "Core Ultra 5 135U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2025-08-12", "Máy mới, chưa bóc niêm phong.", "14:F6:D8:53:E2:EB", "D8:9E:F3:E3:9D:8F", ""],
  ["VN-10199", "VN-LT-039", "Laptop", "Dell Latitude 5450", "IT-IDL", "TOOL-2025-003", "PO-2025-0055", "95C29G2", "Core Ultra 5 135U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2025-08-12", "Máy mới, chưa bóc niêm phong.", "A4:C3:F0:F8:63:C4", "A4:BB:6D:98:ED:FA", ""],
  ["VN-10200", "VN-LT-040", "Laptop", "Dell Latitude 5450", "IT-IDL", "TOOL-2025-004", "PO-2025-0055", "GHXXLQ2", "Core Ultra 5 135U, 16GB RAM, SSD 512GB, 14\" FHD, Windows 11 Pro", "In Stock", "", "IT Department", "Lê Tuấn Kiệt", "Asia - Vietnam", "2025-08-12", "Máy mới, chưa bóc niêm phong.", "14:F6:D8:70:D7:41", "A4:BB:6D:86:73:23", ""],
];

const { config } = require('../config');
config.seed.sampleData = false; // database mới: tạo bảng nhưng không tự nạp 150 nhân viên mẫu
const pool = require('../db');
const { hashPassword } = require('../authToken');
const { initCoreTables, initCanteenTables } = require('../schema');
const { initPersonalTables } = require('../personalDb');

/** Tài khoản chưa có dữ liệu cá nhân nào (xoá tài khoản sẽ xoá theo các dữ liệu này) */
const NO_ACTIVITY = ['attendance_logs', 'passkey_credentials', 'leave_requests', 'shift_change_requests', 'meal_orders']
  .map((t) => `NOT EXISTS (SELECT 1 FROM ${t} x WHERE x.username = u.username)`).join(' AND ');

/** Chỉ xoá đúng các dòng do bản cũ tự sinh ra, nhận diện bằng nhiều cột cùng lúc. */
async function removeSamples(db) {
  const users = await db.query(`
    DELETE FROM users u
     WHERE u.full_name ~ '^Nhân Viên Test [0-9]+$' AND u.username ~ '^VN[0-9]{7}$'
       AND lower(u.email) = lower(u.username) || '@xppower.com' AND ${NO_ACTIVITY}`);
  const staff = await db.query(`
    DELETE FROM staff s
     WHERE s.email ~ '^employee[0-9]{1,3}@xppower[.]com$'
       AND s.staff_code = 'VN' || (2610768 + substring(s.email from '^employee([0-9]{1,3})@')::int)::text
       AND NOT EXISTS (SELECT 1 FROM users u WHERE u.username = s.staff_code)`);
  const assets = await db.query(`
    DELETE FROM assets
     WHERE (it_asset_code, serial_number) IN (('ASSET-1215', '5KSGHB3'), ('ASSET-1216', '7X99LP2'), ('ASSET-1217', 'MXL239'))
       AND updated_at IS NULL AND image_url IS NULL`);
  const left = await db.query("SELECT username, full_name FROM users WHERE full_name ~ '^Nhân Viên Test [0-9]+$' ORDER BY id");
  return { users: users.rowCount, staff: staff.rowCount, assets: assets.rowCount, left: left.rows };
}

async function insertAll(db) {
  const added = { staff: 0, users: 0, assets: 0 };
  const byCode = new Map(STAFF.map((s) => [s[0], s]));

  const adminHash = await hashPassword(config.seed.password);
  const admin = await db.query(
    `INSERT INTO users (username, full_name, email, department, role, status, password_hash, permissions)
     VALUES ('admin', 'Quản Trị Viên Hệ Thống', 'admin@xppower.com', 'IT Department', 'ADMIN', 'Hoạt động', $1, '[]'::jsonb)
     ON CONFLICT (username) DO NOTHING`, [adminHash]);
  added.admin = admin.rowCount;

  for (const [code, name, position, department, email, hireDate, shift] of STAFF) {
    const s = await db.query(
      `INSERT INTO staff (staff_code, full_name, position, department, email, hire_date, shift, created_at)
       VALUES ($1, $2, $3, $4, $5, $6::text, $7, ($6::text)::date + time '08:30') ON CONFLICT (staff_code) DO NOTHING`,
      [code, name, position, department, email, hireDate, shift]);
    added.staff += s.rowCount;
    const u = await db.query(
      `INSERT INTO users (username, full_name, email, department, role, status, password_hash, permissions)
       VALUES ($1, $2, $3, $4, 'USER', 'Hoạt động', $5, '[]'::jsonb) ON CONFLICT (username) DO NOTHING`,
      [code, name, email, department, await hashPassword(config.seed.password)]);
    added.users += u.rowCount;
  }

  for (const [code, host, category, product, line, finance, po, serial, desc, status, staffCode,
    department, managedBy, group, purchased, note, wifi, lan, ip] of ASSETS) {
    const person = byCode.get(staffCode);
    const r = await db.query(
      `INSERT INTO assets (it_asset_code, hostname, category, product, production_line, finance_asset_code, po_invoice,
         serial_number, computer_description, asset_status, staff_code, assigned_to, mail_user, department,
         managed_by, managed_by_group, purchase_date, note, mac_address_wireless, mac_address_lan, ip_address, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::text, $18, $19, $20, $21, ($17::text)::date + time '09:00')
       ON CONFLICT (it_asset_code) DO NOTHING`,
      [code, host || null, category, product, line, finance, po, serial, desc, status, staffCode || null,
        person?.[1] ?? null, person?.[4] ?? null, department, managedBy, group, purchased, note || null, wifi || null, lan || null, ip || null]);
    added.assets += r.rowCount;
  }
  const { rows: [a] } = await db.query("SELECT count(*)::int AS n FROM users WHERE role = 'ADMIN' AND status = 'Hoạt động'");
  if (!a.n) throw new Error('sau khi nạp sẽ không còn tài khoản ADMIN nào đang hoạt động. Hãy mở lại quyền cho 1 tài khoản ADMIN trước.');
  return added;
}

async function main() {
  const keepSamples = process.argv.includes('--keep-samples');
  await initCoreTables();
  await initCanteenTables();
  await initPersonalTables();

  // Một transaction: lỗi ở bất kỳ dòng nào thì database giữ nguyên như trước khi chạy
  const { removed, added } = await pool.withTransaction(async (db) => ({
    removed: keepSamples ? null : await removeSamples(db),
    added: await insertAll(db),
  }));

  if (removed) {
    console.log(`🧹 Đã xoá dữ liệu mẫu cũ: ${removed.staff} nhân viên, ${removed.users} tài khoản, ${removed.assets} tài sản.`);
    if (removed.left.length) {
      console.log(`   Giữ lại ${removed.left.length} tài khoản "Nhân Viên Test" vì đã có chấm công / đơn từ / đặt cơm / vân tay: ${removed.left.map((u) => u.username).join(', ')}`);
    }
  }
  console.log(`✅ Đã thêm: ${added.staff} nhân viên, ${added.users} tài khoản, ${added.assets} tài sản${added.admin ? ', tài khoản admin' : ''}.`);
  const skipped = (STAFF.length - added.staff) + (STAFF.length - added.users) + (ASSETS.length - added.assets);
  if (skipped) console.log(`   Bỏ qua ${skipped} dòng vì mã đã có sẵn.`);
  const { rows: [t] } = await pool.query('SELECT (SELECT count(*) FROM staff) AS staff, (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM assets) AS assets');
  console.log(`📊 Trong database hiện có: ${t.staff} nhân viên, ${t.users} tài khoản, ${t.assets} tài sản.`);
  console.log(`🔑 Đăng nhập thử: ${STAFF[0][0]} (${STAFF[0][1]}), mật khẩu ${config.seed.password === '123456' ? '123456' : 'theo SEED_PASSWORD trong .env'}.`);
}

main()
  .catch((err) => {
    console.error(`❌ Không nạp được dữ liệu, database giữ nguyên: ${err.message || err.code}`);
    if (err.code === 'ECONNREFUSED') console.error('   -> PostgreSQL chưa chạy. Mở Services và Start dòng postgresql-x64-...');
    if (err.code === '28P01') console.error('   -> Sai PGUSER/PGPASSWORD trong xppower_backend/.env');
    if (err.code === '3D000') console.error(`   -> Chưa có database "${config.db.database}". Tạo trong pgAdmin rồi chạy lại.`);
    process.exitCode = 1;
  })
  .finally(() => pool.end().catch(() => {}));
