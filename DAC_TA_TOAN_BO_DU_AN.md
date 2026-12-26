# ĐẶC TẢ HỆ THỐNG CHI TIẾT — SMART E-MOBILITY HUB

> **Hệ thống:** Quản lý & Điều phối Di chuyển Điện Thông minh — Khu đô thị ĐHQG-HCM
> **Kiến trúc:** Modular Monolith · NestJS 10 + Prisma 5 + PostgreSQL (Supabase) + Socket.IO · Next.js 16 App Router
> **Phiên bản tài liệu:** v3.0 — 26/12/2026
> **Đối tượng đọc:** Business Analyst (BA), Product Owner, Developer (BE/FE), QA/Tester, Hội đồng đánh giá đồ án

---

## 0. Thông tin tài liệu

### 0.1. Lịch sử phiên bản

| Phiên bản | Ngày | Nội dung chính |
| :--- | :--- | :--- |
| v1.0 | 12/2026 | Đặc tả kỹ thuật & đặc tả backend ban đầu (9 module, 15 bảng). |
| v2.0 | 25/12/2026 | Hợp nhất đặc tả, đối chiếu mã nguồn, hoàn thiện Giai đoạn 0 → 6 (M8 Analytics, test Unit/E2E). |
| **v3.0** | **26/12/2026** | **Thanh toán sạc trả trước + hoàn tiền; song ngữ Việt/Anh; chuẩn hóa UX Writing toàn bộ giao diện; bản đồ trên trang công khai; API danh sách tài khoản vận hành; quy ước định dạng & bộ nhãn hiển thị; tách vai trò BA/Dev trong tài liệu.** |

### 0.2. Cách đọc tài liệu

| Vai trò | Nên đọc |
| :--- | :--- |
| **BA / PO** | §1 Tổng quan · §3 Yêu cầu chức năng · §4 Quy tắc nghiệp vụ · §8 Luồng nghiệp vụ · §11 Đặc tả màn hình · §12 Hướng dẫn UX Writing |
| **Backend Dev** | §2 Kiến trúc · §4 · §5 Dữ liệu · §6 Máy trạng thái · §7 Thuật toán · §9 API · §10 Realtime & Cron · §13 Phi chức năng |
| **Frontend Dev** | §9 API · §10 Realtime · §11 Màn hình · §12 UX Writing & i18n · §13 |
| **QA** | §3 Tiêu chí chấp nhận · §4 · §14 Kiểm thử & UAT · §16 Rủi ro |

### 0.3. Thuật ngữ

| Thuật ngữ | Định nghĩa |
| :--- | :--- |
| **Hub / Trạm** | Điểm tập kết xe điện, gồm các ô đỗ, trụ sạc và đội xe. Có 4 loại: Ga Metro, Ký túc xá, Giảng đường, Dịch vụ. |
| **Ô đỗ (Parking Slot)** | Vị trí đỗ vật lý trong Hub, có thể hỗ trợ lắp trụ sạc (`has_charger`). |
| **Trụ sạc (Charging Point)** | Thiết bị sạc gắn 1–1 với một ô đỗ có `has_charger = true`. |
| **Xe dùng chung (SHARED)** | Xe do hệ thống sở hữu, cho sinh viên thuê theo phút. |
| **Xe cá nhân (PRIVATE)** | Xe sinh viên tự khai báo, dùng cho đặt chỗ đỗ và sạc có phí. |
| **Điểm Xanh (Green Points)** | Điểm thưởng tích lũy; 1 điểm = 100đ, chỉ dùng khấu trừ hóa đơn chuyến đi, không quy đổi tiền mặt. |
| **Mức ưu tiên (Priority Score)** | Điểm 0–130 dùng xếp thứ tự hàng đợi sạc. |
| **Peak Shaving** | Tự hạ mức sạc mục tiêu của xe dùng chung từ 90% xuống 80% khi hàng đợi đông. |
| **Optimistic Locking** | Chống ghi đè đồng thời bằng cột `version`. |
| **FSM** | Máy trạng thái hữu hạn kiểm soát chuyển trạng thái tài nguyên. |
| **Telemetry snapshot** | Bản ghi định kỳ chỉ số vận hành của Hub (UI gọi là "bản ghi vận hành"). |
| **What-if** | Mô phỏng kịch bản giả định chạy trên bản sao dữ liệu, không ghi DB thật (UI gọi là "Mô phỏng kịch bản"). |

---

## 1. Tổng quan hệ thống

### 1.1. Bối cảnh & mục tiêu
Khu đô thị ĐHQG-HCM có nhu cầu di chuyển nội khu lớn giữa Ga Metro Suối Tiên, các Ký túc xá và các trường thành viên. Hệ thống số hóa toàn bộ vòng đời: **tìm xe → giữ chỗ → thuê/trả → sạc → thanh toán → thưởng xanh**, đồng thời cung cấp **trung tâm điều hành** để giám sát, điều phối và dự báo.

**Mục tiêu đo lường được (KPI sản phẩm):**

| Mã | Mục tiêu | Chỉ số theo dõi trên hệ thống |
| :--- | :--- | :--- |
| G1 | Giảm tình trạng trạm quá tải / thiếu xe | Số Hub trạng thái *Quá tải*, *Thiếu xe* trên Tổng quan vận hành |
| G2 | Tối ưu sử dụng trụ sạc, dịch tải sang giờ thấp điểm | Tỷ lệ *Sạc giờ thấp điểm* (22:00–06:00), độ dài hàng đợi sạc |
| G3 | Khuyến khích hành vi xanh | Điểm Xanh phát ra, số lượt trả xe tại Hub có ưu đãi |
| G4 | Xử lý sự cố nhanh | Số *Sự cố chưa xử lý*, thời gian `created_at → resolved_at` |

### 1.2. Phạm vi

| Trong phạm vi (In-scope) | Ngoài phạm vi (Out-of-scope) |
| :--- | :--- |
| Ứng dụng web mobile-first cho sinh viên & khách | Ứng dụng native iOS/Android |
| Trung tâm điều hành (desktop) cho nhân sự vận hành | Cổng thanh toán thật (VNPay/MoMo) — dùng QR giả lập 2 bước |
| Mô phỏng dữ liệu IoT trên dữ liệu vận hành | Kết nối phần cứng khóa xe / trụ sạc thật |
| Dự báo nhu cầu bằng trung bình trượt có trọng số | Mô hình học máy (ML) |
| OTP giả lập (trả mã dùng thử) | Gửi SMS thật |
| Bản đồ Leaflet + OpenStreetMap | Dẫn đường từng chặng, tìm kiếm địa chỉ |

### 1.3. Tác nhân (Actors)

| Tác nhân | Mô tả | Giao diện |
| :--- | :--- | :--- |
| **Khách** | Chưa đăng nhập; xem mạng lưới trạm, bản đồ, sơ đồ bãi đỗ, xe tại trạm. | `/` |
| **Sinh viên (`STUDENT`)** | Thuê xe, đặt chỗ, sạc xe cá nhân, ví, Điểm Xanh, báo cáo sự cố. | `/student/*` (mobile) |
| **Nhân sự vận hành (`OPERATOR`)** | Giám sát, quản lý hạ tầng, điều phối sạc/xe, xử lý sự cố, chính sách, mô phỏng, phân tích, tạo tài khoản vận hành. | `/operator/*` (desktop) |
| **Hệ thống (Scheduler)** | Các tác vụ định kỳ: điều phối sạc, hết hạn giữ chỗ, ghi telemetry, sinh dự báo. | Cron |
| **Bộ mô phỏng IoT** | Giả lập hao pin, nạp pin, lỗi thiết bị. | Interval do vận hành bật/tắt |

### 1.4. Sơ đồ ngữ cảnh

```mermaid
flowchart LR
    Guest["Khách"] -->|Xem trạm, bản đồ| FE["Next.js Web App"]
    Student["Sinh viên"] -->|Thuê, đặt chỗ, sạc, ví| FE
    Operator["Nhân sự vận hành"] -->|Giám sát, điều phối| FE
    FE -->|REST /api + JWT| BE["NestJS API"]
    FE <-->|Socket.IO| BE
    BE -->|Prisma| DB[("PostgreSQL - Supabase")]
    BE --> Cron["Scheduler: 30s / 1p / 5p / 1h"]
    BE --> IoT["IoT Simulator"]
    FE -->|Tile bản đồ| OSM["OpenStreetMap DE / Esri"]
```

---

## 2. Kiến trúc & công nghệ

### 2.1. Tech stack

| Tầng | Công nghệ | Ghi chú |
| :--- | :--- | :--- |
| Backend | NestJS 10, TypeScript, Prisma 5, `@nestjs/schedule`, `@nestjs/jwt`, `passport-jwt`, `class-validator`, `zod`, `bcrypt`, Socket.IO, Swagger | `http://localhost:3000/api` · Swagger `/api/docs` |
| Database | PostgreSQL (Supabase) — pooler `:6543`, direct `:5432` | Check constraints, partial index, trigger, JSONB |
| Frontend | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, Zustand 5, Axios, `socket.io-client`, `recharts`, `leaflet`, `qrcode`, `lucide-react` | `http://localhost:3001` |
| Kiểm thử | Jest (unit), Supertest (E2E) | 4 suite unit (9 test), 7 test E2E |

### 2.2. Kiến trúc module

```mermaid
flowchart TB
    subgraph Common["common/"]
        Prisma["PrismaService"]
        Guards["JwtAuthGuard, RolesGuard"]
        WS["EventsGateway - Socket.IO"]
        Const["business.constants"]
    end
    M1["M1 Auth & Users"] --> Prisma
    M2["M2 Hub & Fleet + FSM"] --> Prisma
    M3["M3 IoT Simulator"] --> M2
    M4["M4 Booking & Trips"] --> M2
    M4 --> M7["M7 Billing & Incentives"]
    M4 --> M5["M5 Smart Charging"]
    M5 --> M2
    M5 --> M7
    M6["M6 Operations, Incidents, Redistribution"] --> M2
    M8["M8 Analytics & Forecast"] --> Prisma
    M9["M9 Scenario Simulation"] --> Prisma
    M2 --> WS
    M5 --> WS
    M6 --> WS
    M3 --> WS
```

**Nguyên tắc kiến trúc:**
- Mỗi module sở hữu controller/service/DTO riêng; giao tiếp liên module qua service được export, **không** truy cập chéo controller.
- Thao tác nghiệp vụ nhiều bước chạy trong một `prisma.$transaction`; truyền `tx: Prisma.TransactionClient` xuống service con, **không lồng transaction**.
- Mọi thay đổi trạng thái tài nguyên đi qua `StateMachineService` + Optimistic Locking.

### 2.3. Cấu trúc thư mục

```text
smart-e-mobility-hub/
├── database/
│   ├── migrations/001_init_schema.sql      # Bảng, enum, constraint, index
│   ├── migrations/002_init_triggers.sql    # 4 trigger toàn vẹn dữ liệu
│   ├── migrations/003_charging_bonus.sql   # bonus_priority, is_vip
│   └── seeds/001_vnu_hcm_hubs.sql          # 6 Hub ĐHQG-HCM
├── backend/
│   ├── prisma/schema.prisma, prisma/seed.ts
│   ├── src/common/                         # constants, guards, decorators, prisma, websocket
│   ├── src/modules/{auth,hub-fleet,iot-simulator,booking,charging,
│   │                operations,billing,analytics,simulation}/
│   └── test/app.e2e-spec.ts
└── frontend/src/
    ├── app/page.tsx                        # Trang công khai (khách)
    ├── app/(auth)/{login,register,forgot-password}
    ├── app/(student)/student/{page,trips,charging,wallet,profile,incidents}
    ├── app/(operator)/operator/{page,hubs,charging,redistribution,incidents,
    │                            incentives,simulator,simulation,analytics,users}
    ├── components/{Student,Operator,auth,ui}
    ├── lib/{api.ts,socket.ts,i18n.ts,constants.ts}
    ├── store/auth.store.ts
    └── type/index.ts
```

### 2.4. Biến môi trường

| Biến | Tầng | Mô tả |
| :--- | :--- | :--- |
| `DATABASE_URL` | BE | Chuỗi kết nối pooler (`:6543`, `pgbouncer=true`) |
| `DIRECT_URL` | BE | Kết nối trực tiếp (`:5432`) cho migrate/seed |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | BE | Ký JWT (mặc định 7 ngày) |
| `PORT`, `FRONTEND_URL` | BE | Cổng API (`3000`) & nguồn CORS frontend (`http://localhost:3001`) |
| `NEXT_PUBLIC_API_URL` | FE | `http://localhost:3000/api` |
| `NEXT_PUBLIC_WS_URL` | FE | `http://localhost:3000` (Socket.IO) |

> [!CAUTION]
> `.env` chứa thông tin Supabase thật đã được `.gitignore`. Chỉ commit `.env.example` với giá trị giữ chỗ.

---

## 3. Yêu cầu chức năng (Functional Requirements)

Mã quy ước: `FR-<Epic>-<số>`. Mức ưu tiên theo MoSCoW (M = Must, S = Should, C = Could).

### Epic AUTH — Tài khoản & xác thực

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-AUTH-01 | Là sinh viên, tôi muốn đăng ký bằng số điện thoại có xác thực OTP. | M | **Given** SĐT chưa tồn tại, **When** gửi họ tên/SĐT/mật khẩu ≥ 8 ký tự, **Then** nhận OTP 6 số hiệu lực 5 phút (môi trường demo hiển thị "Mã OTP dùng thử"); nhập đúng OTP → tạo tài khoản `STUDENT` ví 0đ, 0 điểm, tự đăng nhập. Sai quá 5 lần → phải gửi lại OTP. |
| FR-AUTH-02 | Là người dùng, tôi muốn đăng nhập bằng SĐT và mật khẩu. | M | Đúng → điều hướng theo vai trò (`/student` hoặc `/operator`); nếu có `?redirect=` hợp lệ cùng phân vùng vai trò thì quay lại đúng trang đó. Sai → "Số điện thoại hoặc mật khẩu không chính xác." |
| FR-AUTH-03 | Là người dùng, tôi muốn đặt lại mật khẩu qua OTP. | M | 2 bước: nhận OTP → nhập OTP + mật khẩu mới. |
| FR-AUTH-04 | Là vận hành viên, tôi muốn tạo tài khoản vận hành nội bộ và xem danh sách tài khoản hiện có. | M | Chỉ `OPERATOR` truy cập. Trùng SĐT → 409. Sau khi tạo, bảng danh sách tự làm mới (Họ tên, SĐT tách cụm, Email, Ngày tạo). |
| FR-AUTH-05 | Là người dùng, tôi muốn chọn ngôn ngữ (Việt/Anh) và giao diện sáng/tối ngay trên thanh tiêu đề. | M | Nút `VI/EN` và nút sáng/tối có ở mọi giao diện; lựa chọn lưu vào `ui_config` của tài khoản (khách lưu `localStorage`). |
| FR-AUTH-06 | Là người dùng, tôi muốn đăng xuất nhanh từ thanh tiêu đề. | M | Nút icon đăng xuất có tooltip ở header Sinh viên và Vận hành. |

### Epic PROFILE — Hồ sơ & xe cá nhân

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-PRO-01 | Sửa họ tên, email. | M | Thẻ hồ sơ thu gọn; chỉ mở form khi bấm icon bút. Không cho sửa SĐT, vai trò, số dư, điểm. |
| FR-PRO-02 | Đổi mật khẩu. | M | Mục thu gọn, bấm để mở; yêu cầu mật khẩu hiện tại; mật khẩu mới ≥ 8 ký tự. |
| FR-PRO-03 | Khai báo / xóa xe cá nhân. | M | Form nhập chỉ hiện khi bấm "Thêm xe". Chặn xóa khi xe đang sạc, đang giữ chỗ, đang dùng hoặc đang chiếm ô đỗ. Danh sách hiển thị "Pin 42%", chỉ hiện nhãn trạng thái khi khác *Sẵn sàng*. |

### Epic MAP — Khám phá trạm

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-MAP-01 | Xem mạng lưới trạm trên bản đồ hoặc danh sách. | M | Thanh "Mạng lưới trạm (N)" + nút chuyển `Bản đồ | Danh sách` ở cả trang khách và trang sinh viên. Bấm ghim trên bản đồ ⇄ chọn pill trạm đồng bộ 2 chiều. Ghim màu: xanh *Thoáng*, cam *Đông* (≥ 60%), đỏ *Quá tải* (≥ 85% hoặc vượt ngưỡng). |
| FR-MAP-02 | Xem thống kê trạm. | M | Xe sẵn sàng, Trụ sạc trống, Chỗ đỗ trống, % lấp đầy; cập nhật realtime qua `hub:updated`. |
| FR-MAP-03 | Xem ưu đãi khi trả xe tại trạm. | M | Banner thống nhất: dòng 1 "Ưu đãi khi trả xe tại đây"; dòng 2 hai nhãn "Giảm X% phí chuyến" và "+Y Điểm Xanh". Ẩn khi không có ưu đãi. |
| FR-MAP-04 | Xem sơ đồ bãi đỗ. | M | Tiêu đề "Sơ đồ bãi đỗ · a/b ô trống"; chú thích 4 màu: Trống, Trống (có sạc), Đang giữ, Đã kín. |
| FR-MAP-05 | Là khách, khi chạm ô đỗ tôi nhận phản hồi rõ ràng. | M | Ô trống → "Ô A02 đang trống (có trụ sạc). Đăng nhập để đặt giữ chỗ." + nút "Đăng nhập ngay" (`/login?redirect=/student?hub=<id>`). Ô kín/giữ/bảo trì → thông báo trạng thái ngắn. |
| FR-MAP-06 | Là sinh viên, tôi đặt giữ ô đỗ cho xe cá nhân. | M | Chọn ô trống → popup xác nhận (chọn xe cá nhân) → giữ tối đa 15 phút. |

### Epic RENT — Thuê & trả xe dùng chung

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-RENT-01 | Xem xe tại trạm, lọc theo loại. | M | Thẻ xe: "Xe đạp điện · VNU-H1-04", pin (icon pin thường, không dùng tia sét), "Khởi điểm 2.000đ · 500đ/phút". |
| FR-RENT-02 | Giữ xe 15 phút trước khi ra trạm. | M | Nút "Đặt giữ 15p". Pin < 15% → không cho giữ. Mỗi người tối đa 1 đơn giữ xe đang hiệu lực. |
| FR-RENT-03 | Thuê ngay có bước xác nhận. | M | Nút "Thuê ngay" (icon ổ khóa mở) → popup tóm tắt mã xe, pin, bảng giá, số dư ví + "Cước phí sẽ bắt đầu tính ngay sau khi xe được mở khóa." → "Xác nhận mở khóa". Ví < 20.000đ → cảnh báo, chặn. |
| FR-RENT-04 | Trả xe & thanh toán có xác nhận. | M | Chọn trạm trả (bắt buộc), "Vị trí đỗ (không bắt buộc)" mặc định "Tự chọn ô trống bất kỳ", thanh trượt dùng Điểm Xanh → popup "Xác nhận trả xe & thanh toán" hiển thị cước tạm tính, dự kiến trừ ví → hóa đơn chi tiết. |
| FR-RENT-05 | Xe dùng chung pin < 30% khi trả được tự đưa vào hàng đợi sạc. | M | Hóa đơn hiển thị ghi chú tự động xếp hàng sạc. |

### Epic CHG — Sạc thông minh

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-CHG-01 | Đăng ký sạc xe cá nhân với thanh toán trước. | M | Chọn xe, trạm, "Sạc đến: X%" (50–100). Khung "Tạm tính chi phí sạc": Lượng pin cần sạc (+n% ≈ k kWh), Giá gốc, Ưu đãi giờ thấp điểm, Tổng thanh toán, Số dư ví. Nút "Thanh toán 8.400đ & Xếp hàng". Ví không đủ → chặn + link "Nạp tiền ngay". |
| FR-CHG-02 | Chọn Gói VIP. | S | Ô "Gói VIP" kèm mô tả "Nâng mức ưu tiên cho xe cá nhân ngang bằng với xe dùng chung… Hiện đang miễn phí trải nghiệm." Khi tích → nút đổi thành "… & Xếp hàng VIP". |
| FR-CHG-03 | Theo dõi phiên sạc. | M | Thẻ phiên: biển số, "Mức ưu tiên: 44.1 · VIP", "Pin: 42% → đến 95%", trụ sạc & công suất, thanh tiến độ, nhãn *Đã thanh toán*. |
| FR-CHG-04 | Hủy chờ hoặc dừng sạc sớm được hoàn tiền. | M | *Đang chờ* → "Hủy chờ & Hoàn tiền" (hoàn 100%). *Đang sạc* → "Dừng sạc sớm" (hoàn phần chưa sạc theo tỷ lệ). Hoàn tiền idempotent. |
| FR-CHG-05 | Xem hàng đợi sạc tại trạm. | S | Danh sách theo thứ tự ưu tiên. |

### Epic WALLET — Ví & Điểm Xanh

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-WAL-01 | Nạp tiền qua QR 2 bước. | M | Mức nhanh "50.000đ / 100.000đ / 200.000đ" hoặc nhập ≥ 10.000đ → QR VietQR (sinh cục bộ bằng `qrcode`), nội dung CK, thời hạn → xác nhận (demo: nút "[Giả lập] Xác nhận chuyển khoản thành công") → "Nạp tiền thành công!". Xác nhận lặp lại không cộng tiền lần 2. |
| FR-WAL-02 | Xem lịch sử giao dịch tách 2 tab. | M | Tab **Ví tiền** (số tiền ±đ) và tab **Điểm Xanh** (±điểm, icon chiếc lá, lý do: "Tích Điểm Xanh · Hoàn thành chuyến đi"…). Không còn dòng "+0đ". |
| FR-WAL-03 | Biết Điểm Xanh dùng để làm gì. | S | Dòng phụ "Dùng để giảm giá chuyến đi". |

### Epic BOOK — Hoạt động (đặt chỗ, chuyến đi)

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-BOOK-01 | Xem chỗ đang giữ với đếm ngược. | M | Mục "Đang đặt chỗ (n)", hiển thị "Giữ đến 05:21" / "Còn 14 phút". Hành động: "Mở khóa & Đi ngay", "Xác nhận vào bãi", "Xác nhận rời bãi", Hủy. |
| FR-BOOK-02 | Xem lịch sử chuyến đi. | M | "Xe đạp điện · VNU-H2-03", "08:37 · 24/12/2026", chi phí chuyến (−16.500đ). Không hiển thị ID nội bộ. |

### Epic INC — Sự cố

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-INC-01 | Sinh viên báo cáo sự cố thiết bị. | M | Nút "Báo cáo sự cố" (vàng cảnh báo) trên bản đồ và trang cá nhân; chọn trạm, loại thiết bị, mức độ, thiết bị, mô tả. Trùng sự cố đang mở trên cùng thiết bị → từ chối. |
| FR-INC-02 | Vận hành viên xử lý sự cố. | M | Lọc "Tất cả · Chưa xử lý · Đang xử lý · Đã xử lý"; hiển thị mã thiết bị thực ("Xe VNU-H1-01"); chuyển *Đang xử lý* / *Đã xử lý* kèm tùy chọn khôi phục thiết bị. Mức *Nghiêm trọng* tự động tạm khóa thiết bị. |

### Epic OPS — Trung tâm điều hành

| Mã | User story | Ưu tiên | Tiêu chí chấp nhận |
| :--- | :--- | :---: | :--- |
| FR-OPS-01 | Xem tổng quan vận hành. | M | 6 thẻ KPI (lưới 3×2, 6 cột màn rộng): Tổng số Hub (Đang hoạt động), Xe sẵn sàng (Tổng · Bảo trì), Đang di chuyển (Chuyến đang chạy · % đội xe), Đang sạc (Chờ sạc), Sự cố chưa xử lý (Cảnh báo), Lệnh điều chuyển (Đang thực hiện). Không dùng hiển thị dạng "1 / 0". |
| FR-OPS-02 | Xem biến động vận hành theo Hub. | M | Biểu đồ 2 trục tung: trái = số lượng (Xe sẵn sàng, Hàng đợi sạc), phải = Lấp đầy (%) 0–100. Nút "Lưu bản ghi hiện tại". |
| FR-OPS-03 | Xem bảng trạng thái Hub. | M | Cột số canh phải + `tabular-nums`; Trạng thái *Ổn định/Quá tải/Thiếu xe/Ùn ứ sạc*; Pin TB làm tròn số nguyên; bấm dòng để đổi biểu đồ (hover + cursor-pointer). |
| FR-OPS-04 | Quản lý Hub & Đội xe. | M | Tạo chỗ đỗ hàng loạt (Ký hiệu dãy, Số lượng ô, Hỗ trợ lắp trụ sạc); Gắn trụ sạc vào ô đỗ (Ô đỗ lắp đặt, Công suất kW); Thêm xe dùng chung (Mã xe, Loại xe, Mức pin %). Danh sách ô: tia sét cam = đã gắn trụ, tia sét xám + "Chưa gắn trụ" = chỉ hỗ trợ lắp; "Ô đỗ: Có xe"; công suất "3,5 kW". Không hiển thị `version`. |
| FR-OPS-05 | Điều phối sạc. | M | "Điều phối ngay"; dòng mô tả "Tự động điều phối mỗi 30 giây · Giảm mức sạc mục tiêu xuống 80% khi có trên 5 xe chờ."; "Ưu tiên: 54 · Đang sạc"; "Dừng sạc" có xác nhận. |
| FR-OPS-06 | Điều chuyển xe liên Hub. | M | Hub lấy xe / Hub nhận xe, "Chọn xe cần điều chuyển (0/10)"; quy trình *Chờ thực hiện → Đang chuyển → Hoàn tất* hoặc Hủy. |
| FR-OPS-07 | Cấu hình chính sách Điểm Xanh. | M | Hai loại: ưu đãi trả xe tại Hub thiếu xe, ưu đãi sạc giờ thấp điểm; giảm giá ≤ 50%. |
| FR-OPS-08 | Mô phỏng dữ liệu IoT. | S | Bắt đầu/Tạm dừng mô phỏng, Chạy 1 chu kỳ, "Chu kỳ cập nhật (giây)" (1–60, gửi API ×1000), Hệ số tốc độ ×1–20, "Lỗi ngẫu nhiên (0,5%/chu kỳ)". Hai thẻ "Đặt mức pin thủ công" (Chọn xe, thanh trượt) và "Giả lập lỗi trụ sạc" (Chọn Hub, Chọn trụ sạc) có nút đáy thẳng hàng. Nhật ký mô phỏng trực tiếp. |
| FR-OPS-09 | Mô phỏng kịch bản vận hành. | S | Tên kịch bản (placeholder tự khớp Hub), Hub mục tiêu, Lượt trả xe thêm, Lượt thuê xe thêm, Yêu cầu sạc thêm, Số trụ sạc hỏng thêm, Giả lập đầy bãi (100%), Lưu vào lịch sử; "Lấy dữ liệu từ Dự báo"; kết quả Trước/Sau, Tỷ lệ đáp ứng, Mức ảnh hưởng, đề xuất điều phối. |
| FR-OPS-10 | Phân tích & Dự báo nhu cầu. | S | 4 thẻ: Tổng chuyến (28 ngày), Khung giờ cao điểm (07:00 – 08:00 · n lượt thuê), Hub nhiều lượt nhất (n lượt thuê), Sạc giờ thấp điểm (x,y% · 22:00 – 06:00 · a/b phiên). Biểu đồ nhiệt Hub × 24 giờ (tab Lượt thuê / Lượt trả / Nhu cầu sạc, chú thích Thấp → Cao, tooltip "Hub · 17:00 – 18:00 · 17 lượt thuê"). Dự báo 24 giờ tới theo Hub (trục tung số nguyên). Icon (i) giải thích trọng số 0,4 / 0,3 / 0,2 / 0,1. |

---

## 4. Quy tắc nghiệp vụ (Business Rules)

Nguồn hằng số: `backend/src/common/constants/business.constants.ts` (BE) và `frontend/src/lib/constants.ts` (FE hiển thị).

### 4.1. Giá & thanh toán

| Mã | Quy tắc | Giá trị |
| :--- | :--- | :--- |
| BR-PAY-01 | Cước thuê Xe đạp điện (`E_BIKE`) | 2.000đ khởi điểm + 500đ/phút, làm tròn lên theo phút |
| BR-PAY-02 | Cước thuê Xe máy điện (`E_MOTO`) | 5.000đ khởi điểm + 1.000đ/phút, làm tròn lên theo phút |
| BR-PAY-03 | Số dư tối thiểu để thuê xe | 20.000đ |
| BR-PAY-04 | Giá sạc xe cá nhân | 3.500đ/kWh; 1% pin = 0,05 kWh |
| BR-PAY-05 | Sạc xe dùng chung | Miễn phí (chi phí vận hành nội bộ) |
| BR-PAY-06 | **Sạc xe cá nhân trả trước** | Trừ ví ngay khi vào hàng đợi = `round(n% × 0,05 × 3.500) − ưu đãi`. Ví không đủ → từ chối. |
| BR-PAY-07 | **Hoàn tiền sạc** | Hủy khi *Đang chờ* → hoàn 100%. Dừng khi *Đang sạc* → hoàn theo tỷ lệ phần pin chưa nạp so với kế hoạch. Mỗi phiên chỉ hoàn 1 lần. |
| BR-PAY-08 | Nạp ví tối thiểu | 10.000đ |
| BR-PAY-09 | Sổ cái bất biến | Không xóa giao dịch; không sửa `amount`, `points_delta`, `user_id`; chỉ cho `PENDING → SUCCESS/FAILED`. |
| BR-PAY-10 | Không âm ví | Quyết toán luôn đảm bảo `wallet_balance ≥ 0`; thiếu hụt ghi log `[SHORTFALL]`. |

### 4.2. Giữ chỗ & thuê

| Mã | Quy tắc | Giá trị |
| :--- | :--- | :--- |
| BR-BOOK-01 | Thời gian giữ chỗ | 15 phút; hết hạn → `EXPIRED`, giải phóng tài nguyên (cron 1 phút) |
| BR-BOOK-02 | Pin tối thiểu để giữ/thuê | 15% |
| BR-BOOK-03 | Giới hạn đơn | Tối đa 1 đơn `CONFIRMED` mỗi loại (`RENTAL`, `PRIVATE_PARKING`) mỗi người |
| BR-BOOK-04 | Tự xếp hàng sạc | Xe `SHARED` trả với pin < 30% |

### 4.3. Điểm Xanh & ưu đãi

| Mã | Quy tắc | Giá trị |
| :--- | :--- | :--- |
| BR-PTS-01 | Tích điểm chuyến đi | 5 điểm/km, tối thiểu 2 điểm/chuyến |
| BR-PTS-02 | Quy đổi | 1 điểm = 100đ, chỉ khấu trừ hóa đơn chuyến đi |
| BR-PTS-03 | Trần giảm giá | Tổng giảm giá ưu đãi ≤ 50% cước gốc |
| BR-PTS-04 | Ưu đãi trả xe (`RETURN_LOW_HUB`) | Điều kiện `{"max_occupancy_pct": n}` hoặc `{"max_available_vehicles": n}` tại Hub trả |
| BR-PTS-05 | Ưu đãi sạc thấp điểm (`OFF_PEAK_CHARGE`) | `{"start_hour": 22, "end_hour": 6}`, giờ Việt Nam, hỗ trợ qua đêm |
| BR-PTS-06 | Kiểm tra cấu hình | `condition_json` được validate bằng Zod trước khi lưu |

### 4.4. Sạc thông minh

| Mã | Quy tắc | Giá trị |
| :--- | :--- | :--- |
| BR-CHG-01 | Mục tiêu mặc định xe dùng chung | 90% |
| BR-CHG-02 | Peak Shaving | Hàng đợi tại Hub > 5 → mục tiêu xe `SHARED` = 80% |
| BR-CHG-03 | Bù lỗi trụ | Phiên bị gián đoạn do trụ `FAULT` được tái xếp hàng với +30 điểm |
| BR-CHG-04 | Pin yếu | < 15% → +20 vào thành phần pin; ≤ 15% phát cảnh báo `LOW_BATTERY` |
| BR-CHG-05 | Mỗi xe 1 phiên | Tối đa 1 phiên `QUEUED`/`CHARGING` |
| BR-CHG-06 | Mục tiêu sạc người dùng chọn | 50–100% |
| BR-CHG-07 | Xe cá nhân phải ở đúng Hub đăng ký sạc | Bắt buộc |
| BR-CHG-08 | Thời gian chờ ước tính | 15 phút cho mỗi lượt phía trước trên một trụ |

### 4.5. Vận hành

| Mã | Quy tắc |
| :--- | :--- |
| BR-OPS-01 | `occupancy_pct = (OCCUPIED + RESERVED) / total_slots × 100`; `is_overloaded = occupancy_pct ≥ warning_threshold_pct` (mặc định 85). |
| BR-OPS-02 | Phân loại sức khỏe Hub: *Quá tải* (vượt ngưỡng), *Thiếu xe* (xe sẵn sàng < 20% hoặc ≤ 2), *Ùn ứ sạc* (hàng đợi > 2 × số trụ hoặc có trụ lỗi), còn lại *Ổn định*. |
| BR-OPS-03 | Sự cố mức `HIGH`: xe/ô đỗ → `MAINTENANCE`, trụ → `FAULT`. Đóng sự cố kèm khôi phục → `AVAILABLE`. |
| BR-OPS-04 | Không mở 2 sự cố đang hoạt động trên cùng `(target_type, target_id)`. |
| BR-OPS-05 | Điều chuyển: Hub lấy ≠ Hub nhận; chỉ xe `SHARED` *Sẵn sàng*; khi bắt đầu xe bị khóa `MAINTENANCE`. |
| BR-OPS-06 | Đồng bộ ô–trụ: trụ *Đang sạc* thì ô tương ứng phải *Có xe*; ô trống thì trụ không được ở *Đang sạc*. |

---

## 5. Mô hình dữ liệu

### 5.1. Sơ đồ quan hệ (ERD rút gọn)

```mermaid
erDiagram
    users ||--o{ vehicles : "sở hữu PRIVATE"
    users ||--o{ reservations : tạo
    users ||--o{ trips : thực_hiện
    users ||--o{ charging_sessions : đăng_ký
    users ||--o{ transactions : phát_sinh
    users ||--o{ incidents : báo_cáo
    users ||--o{ redistribution_orders : tạo
    users ||--o{ simulation_scenarios : chạy
    hubs ||--o{ parking_slots : gồm
    hubs ||--o{ charging_points : gồm
    hubs ||--o{ vehicles : chứa
    hubs ||--o{ hub_telemetry_logs : ghi
    hubs ||--o{ demand_forecasts : dự_báo
    hubs ||--o{ incidents : xảy_ra
    parking_slots ||--o| charging_points : "gắn 1-1"
    parking_slots ||--o{ vehicles : "đang đỗ"
    vehicles ||--o{ trips : dùng
    vehicles ||--o{ charging_sessions : sạc
    charging_points ||--o{ charging_sessions : phục_vụ
    reservations ||--o| trips : khởi_tạo
    redistribution_orders ||--|{ redistribution_items : gồm
    vehicles ||--o{ redistribution_items : được_chuyển
```

### 5.2. Danh mục enum (19)

| Enum | Giá trị | Nhãn hiển thị (VI) |
| :--- | :--- | :--- |
| `user_role` | STUDENT, OPERATOR | Sinh viên, Vận hành |
| `hub_type` | METRO, DORM, CAMPUS, SERVICE | Ga Metro, Ký túc xá, Giảng đường, Dịch vụ |
| `hub_status` | ACTIVE, MAINTENANCE, CLOSED | Hoạt động, Bảo trì, Đóng |
| `slot_status` | AVAILABLE, RESERVED, OCCUPIED, MAINTENANCE | Trống, Đã giữ chỗ, Có xe, Đang bảo trì |
| `charger_status` | AVAILABLE, CHARGING, FAULT, MAINTENANCE | Sẵn sàng, Đang sạc, Đang lỗi, Đang bảo trì |
| `vehicle_type` | E_BIKE, E_MOTO | Xe đạp điện, Xe máy điện |
| `ownership_type` | SHARED, PRIVATE | Xe dùng chung, Xe cá nhân |
| `vehicle_status` | AVAILABLE, RESERVED, IN_USE, CHARGING, MAINTENANCE | Sẵn sàng, Đã giữ chỗ, Đang sử dụng, Đang sạc, Đang bảo trì |
| `reservation_type` | RENTAL, PRIVATE_PARKING | Thuê xe, Đỗ xe cá nhân |
| `reservation_status` | CONFIRMED, CHECKED_IN, CANCELLED, EXPIRED | Đang giữ chỗ, Đã vào bãi, Đã hủy, Hết hạn |
| `trip_status` | ONGOING, COMPLETED | Đang di chuyển, Hoàn thành |
| `charging_status` | QUEUED, CHARGING, COMPLETED, INTERRUPTED | Đang chờ, Đang sạc, Hoàn thành, Đã dừng |
| `order_status` | PENDING, IN_PROGRESS, COMPLETED, CANCELLED | Chờ thực hiện, Đang chuyển, Hoàn tất, Đã hủy |
| `incident_target_type` | VEHICLE, CHARGING_POINT, PARKING_SLOT | Xe điện, Trụ sạc, Chỗ đỗ xe |
| `incident_severity` | LOW, MEDIUM, HIGH | Nhẹ, Trung bình, Nghiêm trọng |
| `incident_status` | OPEN, IN_PROGRESS, RESOLVED | Chưa xử lý, Đang xử lý, Đã xử lý |
| `incentive_rule_type` | RETURN_LOW_HUB, OFF_PEAK_CHARGE | Ưu đãi trả xe, Ưu đãi sạc giờ thấp điểm |
| `transaction_ref_type` | TRIP, CHARGING, TOPUP, INCENTIVE | Chuyến đi, Sạc xe, Nạp tiền, Thưởng |
| `transaction_status` | SUCCESS, FAILED, PENDING | Thành công, Thất bại, Chờ xác nhận |

> [!IMPORTANT]
> Giá trị enum là **hợp đồng dữ liệu** giữa BE và FE, không bao giờ hiển thị thô lên giao diện. FE bắt buộc dùng các hàm `format*` trong `lib/i18n.ts` (§12.3).

### 5.3. Danh mục bảng (17)

| Bảng | Cột chính | Ràng buộc nổi bật |
| :--- | :--- | :--- |
| `users` | id, phone (unique), email?, password_hash, full_name, role, wallet_balance, green_points, ui_config (JSONB), created_at | `wallet_balance ≥ 0`, `green_points ≥ 0` |
| `hubs` | id, name, hub_type, latitude, longitude, max_parking_capacity, warning_threshold_pct (85), status | capacity > 0; ngưỡng 1–100 |
| `parking_slots` | id, hub_id, slot_code, has_charger, status, version | unique (hub_id, slot_code) |
| `charging_points` | id, hub_id, parking_slot_id (unique), power_kw, status, version | power_kw > 0; trigger cùng Hub & `has_charger` |
| `vehicles` | id, code (unique), vehicle_type, ownership_type, owner_id, current_hub_id, current_slot_id, battery_pct, status, version, updated_at | pin 0–100; `chk_vehicle_owner`; trigger cùng Hub với ô |
| `reservations` | id, user_id, hub_id, vehicle_id?, parking_slot_id?, reservation_type, status, start_time, expires_at | expires_at > start_time; partial index `CONFIRMED` |
| `trips` | id, reservation_id?, user_id, vehicle_id, start_hub_id, end_hub_id?, start_time, end_time?, start/end_battery_pct, status | |
| `charging_sessions` | id, vehicle_id, charging_point_id?, user_id?, priority_score, status, requested_at, started_at?, ended_at?, start_battery_pct, target_battery_pct (90), energy_kwh, **bonus_priority**, **is_vip** | partial index `QUEUED` |
| `redistribution_orders` | id, operator_id, from_hub_id, to_hub_id, status, created_at, completed_at | from ≠ to |
| `redistribution_items` | order_id, vehicle_id | PK kép |
| `incidents` | id, reported_by, hub_id, target_type, target_id, severity, description, status, created_at, resolved_at | partial index OPEN/IN_PROGRESS |
| `incentive_rules` | id, rule_name, rule_type, condition_json, reward_points, discount_pct, is_active | discount 0–100 (nghiệp vụ ≤ 50) |
| `transactions` | id, user_id, reference_type, reference_id, amount, points_delta, status, created_at | trigger chống sửa/xóa |
| `hub_telemetry_logs` | id, hub_id, recorded_at, occupancy_pct, available_vehicles, available_chargers, charging_queue_len, avg_battery_pct | index (hub_id, recorded_at DESC) |
| `demand_forecasts` | id, hub_id, forecast_slot, predicted_arrivals, predicted_departures, predicted_charge_demand | unique (hub_id, forecast_slot) |
| `simulation_scenarios` | id, operator_id, scenario_name, base_snapshot, input_parameters, result_metrics, recommendations (JSONB) | |

**Quy ước ghi sổ cái (`transactions`):**

| Nghiệp vụ | reference_type | amount | points_delta |
| :--- | :--- | :---: | :---: |
| Nạp tiền | TOPUP | +số tiền | 0 |
| Thanh toán chuyến | TRIP | −số tiền | −điểm dùng / +điểm tích |
| Thanh toán sạc trả trước | CHARGING | −số tiền | 0 |
| Hoàn tiền sạc | CHARGING | +số tiền | 0 |
| Thưởng ưu đãi | INCENTIVE | 0 | +điểm |

### 5.4. Trigger PostgreSQL

1. `set_timestamp_vehicles` — cập nhật `updated_at` khi UPDATE.
2. `chk_charger_slot_consistency` — trụ cùng Hub với ô và ô có `has_charger = TRUE`.
3. `chk_vehicle_slot_consistency` — `current_hub_id` khớp Hub của `current_slot_id`.
4. `prevent_transaction_tampering` — cấm DELETE; cấm UPDATE tiền/điểm/user.

### 5.5. Dữ liệu mẫu (seed)

- 6 Hub duy nhất (đã khử trùng "Hub KTX Khu A" → **Ký túc xá Khu A**), ô đỗ, trụ sạc, đội xe `VNU-Hx-yy`.
- 28 ngày lịch sử chuyến đi & phiên sạc phục vụ biểu đồ nhiệt/dự báo.
- Tài khoản demo:

| Vai trò | SĐT | Mật khẩu |
| :--- | :--- | :--- |
| Vận hành | 0912345678 | Password123 |
| Sinh viên | 0901112221 | Password123 |

---

## 6. Máy trạng thái (State Machines)

### 6.1. Xe

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE
    AVAILABLE --> RESERVED: Giữ xe
    AVAILABLE --> CHARGING: Vào sạc
    AVAILABLE --> MAINTENANCE: Sự cố / điều chuyển
    RESERVED --> IN_USE: Mở khóa
    RESERVED --> AVAILABLE: Hủy / hết hạn
    RESERVED --> MAINTENANCE
    IN_USE --> AVAILABLE: Trả xe
    IN_USE --> CHARGING: Trả xe pin thấp
    IN_USE --> MAINTENANCE: Hết pin
    CHARGING --> AVAILABLE: Đạt mục tiêu / dừng
    CHARGING --> MAINTENANCE
    MAINTENANCE --> AVAILABLE: Khôi phục
```

### 6.2. Ô đỗ & trụ sạc

```mermaid
stateDiagram-v2
    state "Ô đỗ" as Slot {
        [*] --> S_AVAILABLE
        S_AVAILABLE --> S_RESERVED
        S_AVAILABLE --> S_OCCUPIED
        S_AVAILABLE --> S_MAINTENANCE
        S_RESERVED --> S_OCCUPIED
        S_RESERVED --> S_AVAILABLE
        S_RESERVED --> S_MAINTENANCE
        S_OCCUPIED --> S_AVAILABLE
        S_OCCUPIED --> S_MAINTENANCE
        S_MAINTENANCE --> S_AVAILABLE
    }
    state "Trụ sạc" as Charger {
        [*] --> C_AVAILABLE
        C_AVAILABLE --> C_CHARGING
        C_AVAILABLE --> C_FAULT
        C_AVAILABLE --> C_MAINTENANCE
        C_CHARGING --> C_AVAILABLE
        C_CHARGING --> C_FAULT
        C_FAULT --> C_MAINTENANCE
        C_FAULT --> C_AVAILABLE
        C_MAINTENANCE --> C_AVAILABLE
    }
```

### 6.3. Đơn giữ chỗ, phiên sạc, lệnh điều chuyển, sự cố

| Thực thể | Chuyển trạng thái hợp lệ |
| :--- | :--- |
| Reservation | CONFIRMED → CHECKED_IN (vào bãi / mở khóa) · CONFIRMED → CANCELLED (hủy) · CONFIRMED → EXPIRED (cron) |
| Charging session | QUEUED → CHARGING (gán trụ) · CHARGING → COMPLETED (đạt mục tiêu) · QUEUED/CHARGING → INTERRUPTED (hủy, dừng, trụ lỗi) |
| Redistribution order | PENDING → IN_PROGRESS → COMPLETED · PENDING/IN_PROGRESS → CANCELLED (hoàn tác xe về Hub lấy) |
| Incident | OPEN → IN_PROGRESS → RESOLVED · OPEN → RESOLVED |

### 6.4. Optimistic Locking

```sql
UPDATE vehicles
SET status = :new, version = version + 1
WHERE id = :id AND status = :old AND version = :expected_version;
-- affected = 0  → 409 Conflict: "Tài nguyên đã thay đổi, vui lòng tải lại."
```

FE gửi `expected_version` lấy từ lần đọc gần nhất; `version` **không hiển thị** trên UI.

---

## 7. Thuật toán & logic lõi

### 7.1. Mức ưu tiên sạc

$$
P = \min\Big(130,\; 0{,}45\,S_{battery} + 0{,}30\,S_{booking} + 0{,}15\,S_{type} + 0{,}10\,S_{wait} + B\Big)
$$

| Thành phần | Công thức |
| :--- | :--- |
| $S_{battery}$ | $\min(100,\ 100 - pin + 20_{\text{nếu pin} < 15\%})$ |
| $S_{booking}$ | 100 nếu có đơn giữ chỗ trong 30 phút tới · 70 nếu Hub thiếu xe (xe dùng chung sẵn sàng < 20%) · 20 mặc định |
| $S_{type}$ | 80 (`SHARED`) · 60 (`PRIVATE`) · +20 nếu `PRIVATE` + VIP |
| $S_{wait}$ | $\min(100,\ \text{phút chờ} \times 2)$ — chống "đói" tài nguyên |
| $B$ | `bonus_priority` (+30 khi bị gián đoạn do trụ lỗi) |

> [!NOTE]
> Gói VIP nâng $S_{type}$ của xe cá nhân từ 60 lên 80 (bằng xe dùng chung), tương đương +3 điểm sau trọng số. Hiện miễn phí.

### 7.2. Bộ điều phối sạc (cron 30 giây, có mutex)
1. Phát hiện trụ `FAULT` có phiên `CHARGING` → phiên `INTERRUPTED`, tạo phiên mới `QUEUED` với `bonus_priority = 30`.
2. Đóng phiên đạt `target_battery_pct` → `COMPLETED`, trụ/xe về `AVAILABLE`, phát `charging:completed`.
3. Tính lại mức ưu tiên toàn hàng đợi (giữ nguyên `bonus_priority`, `is_vip`).
4. Gán trụ trống theo `priority_score DESC, requested_at ASC`, phát `charging:started`, `charging:queue_updated`.

### 7.3. Thanh toán sạc trả trước & hoàn tiền

```mermaid
sequenceDiagram
    participant SV as Sinh viên
    participant FE as Web
    participant CS as ChargingService
    participant BS as BillingService
    participant DB as PostgreSQL
    SV->>FE: Chọn xe, trạm, Sạc đến 90%
    FE->>FE: Tạm tính chi phí và hiển thị
    SV->>FE: Thanh toán 8.400đ & Xếp hàng
    FE->>CS: POST /charging/requests
    CS->>DB: BEGIN
    CS->>DB: Tạo phiên QUEUED
    CS->>BS: prepayCharging(tx)
    BS->>DB: Áp ưu đãi giờ thấp điểm, kiểm tra số dư
    BS->>DB: Trừ ví, ghi CHARGING âm, ghi INCENTIVE nếu có
    CS->>DB: COMMIT
    CS-->>FE: Phiên + biên nhận thanh toán
    Note over SV,DB: Hủy khi Đang chờ: hoàn 100%. Dừng khi Đang sạc: hoàn phần chưa nạp.
```

Công thức hoàn tiền khi dừng sớm:

$$
\text{refund} = \text{prepaid} \times \frac{\max(0,\ target - current)}{\max(1,\ target - start)}
$$

### 7.4. Quyết toán chuyến đi (trong cùng transaction với `endTrip`)
1. `base = unlock + perMin × ceil(phút)`.
2. Đánh giá `RETURN_LOW_HUB` tại Hub trả → `discount = min(50%, discount_pct) × base`.
3. `points_used = min(points_to_use, green_points, ⌊(base − discount)/100⌋)`.
4. `payable = base − discount − points_used × 100` → trừ ví (không âm).
5. `earned = max(2, 5 × km) + reward_points` → cộng Điểm Xanh.
6. Ghi `transactions` và trả về `settlement` cho hóa đơn.

### 7.5. Dự báo nhu cầu (Module 8)
- Dữ liệu: `trips.start_time` (lượt thuê), `trips.end_time` (lượt trả), `charging_sessions.requested_at` (nhu cầu sạc), quy về giờ Việt Nam (`Asia/Ho_Chi_Minh`).
- Gom theo `(hub, thứ trong tuần, giờ, tuần cách đây 0..3)` trong 28 ngày gần nhất.
- Trung bình trượt có trọng số: $\hat{y} = \text{round}(0{,}4\,w_0 + 0{,}3\,w_1 + 0{,}2\,w_2 + 0{,}1\,w_3)$ ($w_0$ = tuần gần nhất).
- Cron mỗi giờ (`0 0 * * * *`) sinh 24 khung giờ tới × 6 Hub = 144 bản ghi, bulk `INSERT … ON CONFLICT DO UPDATE`.
- Summary: tổng chuyến, phiên sạc, giờ cao điểm, Hub nhiều lượt nhất, tỷ lệ sạc giờ thấp điểm (22:00–06:00).

### 7.6. Mô phỏng kịch bản (Module 9)
1. Chụp trạng thái các Hub `ACTIVE` vào bộ nhớ (chỉ đọc).
2. Áp tham số: lượt trả/thuê thêm, yêu cầu sạc thêm, số trụ hỏng, đầy bãi.
3. Tính Trước/Sau: lấp đầy, xe sẵn sàng, trụ trống, hàng đợi, thời gian chờ.
4. `service_level_pct = (1 − nhu cầu không đáp ứng / tổng nhu cầu) × 100`.
5. Mức ảnh hưởng: *Nghiêm trọng* (< 50% hoặc vừa quá tải vừa ùn sạc) · *Cao* (< 75%, tràn bãi, thiếu ≥ 5 xe) · *Trung bình* (quá tải / thiếu xe / ùn sạc) · *Thấp*.
6. Đề xuất: điều chuyển xe vào, giải tỏa xe ra, điều hướng người dùng trả xe, điều chỉnh lịch sạc — kèm Hub gợi ý và số lượng.

### 7.7. Bộ mô phỏng IoT (Module 3)

| Tham số | Mặc định | Ràng buộc |
| :--- | :--- | :--- |
| Trạng thái | Tắt khi khởi động | |
| Chu kỳ | 5 giây (UI nhập giây, API nhận ms) | 1–60 giây |
| Hệ số tốc độ | ×1 | ×1–×20 |
| Lỗi ngẫu nhiên | Tắt | 0,5% mỗi chu kỳ |

| Loại xe | Đang sử dụng | Đang sạc |
| :--- | :--- | :--- |
| Xe đạp điện | −1%/chu kỳ | +round(kW × 1,5)%/chu kỳ |
| Xe máy điện | −2%/chu kỳ | +round(kW × 0,8)%/chu kỳ |

Pin ≤ 15% → cảnh báo `LOW_BATTERY`; pin 0% → xe `MAINTENANCE` + `BATTERY_DEPLETED`; gặp xung đột 409 → bỏ qua xe đó trong chu kỳ.

---

## 8. Luồng nghiệp vụ End-to-End

### WF1 — Khách khám phá → đăng nhập → quay lại đúng trạm

```mermaid
sequenceDiagram
    participant K as Khách
    participant H as Trang công khai
    participant L as Đăng nhập
    participant S as Bản đồ sinh viên
    K->>H: Chọn trạm trên bản đồ / pill
    K->>H: Chạm ô A02 trống
    H-->>K: Ô A02 đang trống. Đăng nhập để đặt giữ chỗ.
    K->>L: Đăng nhập ngay, redirect=/student?hub=1
    L->>S: Điều hướng đúng redirect
    S-->>K: Trạm đã được chọn sẵn
```

### WF2 — Thuê & trả xe dùng chung

```mermaid
sequenceDiagram
    participant SV as Sinh viên
    participant FE as Web
    participant API as API
    SV->>FE: Thuê ngay
    FE-->>SV: Popup xác nhận: xe, pin, giá, số dư
    SV->>FE: Xác nhận mở khóa
    FE->>API: POST /trips/start {vehicle_id, expected_version}
    API-->>FE: Chuyến ONGOING
    SV->>FE: Chọn trạm trả, vị trí đỗ, Điểm Xanh
    FE-->>SV: Popup xác nhận trả xe & thanh toán
    FE->>API: POST /trips/:id/end
    API->>API: Quyết toán + ưu đãi + điểm, tự xếp sạc nếu pin < 30%
    API-->>FE: settlement
    FE-->>SV: Hóa đơn chuyến
```

### WF3 — Đỗ & sạc xe cá nhân (trả trước)
Khai báo xe → đặt giữ ô đỗ (15 phút) → Xác nhận vào bãi → Đăng ký sạc + thanh toán trước → Dispatcher gán trụ → Hoàn thành / Dừng sớm (hoàn tiền) → Xác nhận rời bãi.

### WF4 — Nạp ví QR 2 bước
`POST /billing/topup/init` (`PENDING`, mã CK, QR) → người dùng chuyển khoản → `POST /billing/topup/confirm` (`SUCCESS`, cộng ví; gọi lặp không cộng thêm).

### WF5 — Sự cố
Sinh viên báo cáo → nếu *Nghiêm trọng* thiết bị tự tạm khóa + `incident:updated` → vận hành chuyển *Đang xử lý* → *Đã xử lý* (+ khôi phục) → thiết bị về *Sẵn sàng*.

### WF6 — Điều chuyển xe
Tạo lệnh (Hub lấy, Hub nhận, danh sách xe) → Bắt đầu (khóa xe, giải phóng ô) → Hoàn tất (đổi Hub, mở cho thuê) hoặc Hủy (hoàn tác).

### WF7 — Phân tích → mô phỏng → điều phối
Xem *Phân tích & Dự báo* → "Lấy dữ liệu từ Dự báo" sang *Mô phỏng kịch bản* → chạy → áp dụng đề xuất bằng *Điều chuyển xe* / *Chính sách Điểm Xanh*.

---

## 9. Đặc tả API

### 9.1. Quy ước chung

| Hạng mục | Quy ước |
| :--- | :--- |
| Base URL | `http://localhost:3000/api` · Swagger: `/api/docs` |
| Xác thực | `Authorization: Bearer <JWT>` (hạn 7 ngày) |
| Phân quyền | `Public` · `Auth` (mọi vai trò đã đăng nhập) · `STUDENT` · `OPERATOR` |
| ID | `BigInt` ở DB, trả về dạng **string** trong JSON |
| Thời gian | ISO 8601 UTC; FE hiển thị giờ Việt Nam `HH:mm · dd/MM/yyyy` |
| Tiền | Số nguyên VND |
| Validate | `class-validator` (DTO) + Zod (`condition_json`) |

**Mã lỗi:**

| HTTP | Khi nào | Ví dụ thông điệp |
| :---: | :--- | :--- |
| 400 | Dữ liệu sai, vi phạm quy tắc nghiệp vụ | "Số dư ví không đủ để thanh toán trước phí sạc…" |
| 401 | Thiếu/hết hạn token, sai mật khẩu | "Số điện thoại hoặc mật khẩu không chính xác." |
| 403 | Sai vai trò | "Forbidden resource" |
| 404 | Không tìm thấy | "Không tìm thấy Hub đang hoạt động…" |
| 409 | Xung đột phiên bản / trùng dữ liệu | "Số điện thoại đã được đăng ký." |

Định dạng lỗi: `{ "statusCode": 400, "message": "…" | ["…"], "error": "Bad Request" }`. FE dùng `getErrorMessage(err, fallback)` để hiển thị.

### 9.2. Danh mục endpoint

| Module | Method & Path | Quyền | Mô tả |
| :--- | :--- | :---: | :--- |
| **Auth** | `POST /auth/register/init` | Public | Gửi OTP đăng ký (trả `dev_otp` ở môi trường demo) |
| | `POST /auth/register/verify` | Public | Xác thực OTP, tạo `STUDENT`, trả JWT |
| | `POST /auth/login` | Public | Đăng nhập |
| | `POST /auth/forgot-password` · `POST /auth/reset-password` | Public | Đặt lại mật khẩu qua OTP |
| | `GET /auth/operators` | OPERATOR | **(mới v3.0)** Danh sách tài khoản vận hành `{id, full_name, phone, email, created_at}` mới nhất trước |
| | `POST /auth/operators` | OPERATOR | Tạo tài khoản vận hành |
| **Users** | `GET /users/me` · `PATCH /users/me` | Auth | Hồ sơ; sửa tên/email; đổi mật khẩu |
| | `PATCH /users/me/ui-config` | Auth | Lưu `{ theme, language }` |
| | `GET · POST /users/me/vehicles` · `PATCH · DELETE /users/me/vehicles/:id` | STUDENT | Xe cá nhân |
| **Hub & Fleet** | `GET /hubs` · `GET /hubs/:id` | Public | Danh sách / chi tiết Hub kèm `stats` live, ô đỗ, trụ sạc, xe |
| | `POST /hubs` · `PATCH /hubs/:id` | OPERATOR | Tạo/sửa Hub |
| | `POST /hubs/:hubId/slots/bulk` | OPERATOR | Tạo ô hàng loạt `{prefix, count, charger_slot_count}` |
| | `POST /hubs/:hubId/chargers` | OPERATOR | Gắn trụ `{parking_slot_id, power_kw}` |
| | `PATCH /slots/:id/status` · `PATCH /chargers/:id/status` | OPERATOR | Chuyển trạng thái + `expected_version` |
| | `GET /vehicles` · `GET /vehicles/:id` | Auth | Tra cứu đội xe |
| | `POST /vehicles` · `PATCH /vehicles/:id/status` | OPERATOR | Thêm xe dùng chung / chuyển trạng thái |
| **Booking** | `POST /reservations` · `GET /reservations/me` | Auth | Giữ xe / giữ ô đỗ 15 phút |
| | `PATCH /reservations/:id/{cancel,check-in,check-out}` | Auth | Hủy / vào bãi / rời bãi |
| | `POST /trips/start` · `POST /trips/:id/end` · `GET /trips/me` | Auth | Chuyến đi (lịch sử có `total_cost`) |
| **Charging** | `POST /charging/requests` | Auth | Đăng ký sạc `{hub_id, vehicle_id, target_battery_pct 50–100, is_vip}`; xe cá nhân **trả trước** |
| | `GET /charging/me` · `GET /charging/hubs/:hubId/queue` | Auth | Phiên của tôi / hàng đợi trạm |
| | `PATCH /charging/requests/:id/cancel` | Auth | Hủy chờ / dừng sớm + **hoàn tiền** |
| | `POST /charging/hubs/:hubId/dispatch` | OPERATOR | Điều phối ngay |
| **Billing** | `GET /billing/wallet` · `GET /billing/transactions` | Auth | Ví & sổ cái (lọc `refType`) |
| | `POST /billing/topup/init` · `POST /billing/topup/confirm` | Auth | Nạp ví 2 bước, idempotent |
| | `GET /incentives/rules` · `GET /incentives/hubs/:hubId/preview` | Auth / Public | Luật ưu đãi / xem trước ưu đãi tại Hub |
| | `POST /incentives/rules` · `PATCH /incentives/rules/:id` | OPERATOR | Tạo/sửa chính sách |
| **Operations** | `GET /operations/dashboard` | OPERATOR | KPI, cảnh báo, trạng thái Hub |
| | `GET /operations/hubs/:hubId/telemetry` · `POST /operations/telemetry/snapshot` | OPERATOR | Lịch sử / lưu bản ghi vận hành |
| | `GET · POST /operations/redistributions` · `PATCH …/:id/{start,complete,cancel}` | OPERATOR | Điều chuyển xe |
| | `POST /incidents` · `GET /incidents/me` | Auth | Báo cáo / sự cố của tôi |
| | `GET /incidents` · `PATCH /incidents/:id/status` | OPERATOR | Danh sách (kèm `target_label`) / xử lý + `restore_target` |
| **Simulator** | `GET /simulator/status` · `PATCH /simulator/config` · `POST /simulator/tick` | OPERATOR | Điều khiển mô phỏng IoT |
| | `POST /simulator/inject/battery` · `POST /simulator/inject/charger-fault` | OPERATOR | Đặt mức pin / giả lập lỗi trụ |
| **Simulation** | `POST /simulation/run` · `GET /simulation/scenarios` · `GET · DELETE /simulation/scenarios/:id` | OPERATOR | Mô phỏng kịch bản |
| **Analytics** | `GET /analytics/heatmap?metric=departures\|arrivals\|charging` | OPERATOR | Ma trận Hub × 24 giờ, `max_value`, `total` |
| | `GET /analytics/forecasts?hub_id&hours=24` · `POST /analytics/forecasts/generate` | OPERATOR | Đọc / sinh lại dự báo |
| | `GET /analytics/summary?days=28` | OPERATOR | Tổng chuyến, phiên sạc, giờ cao điểm, Hub nhiều lượt nhất, tỷ lệ sạc thấp điểm |

### 9.3. Payload tiêu biểu

**`POST /charging/requests` → 201**

```json
{
  "session": { "id": "57", "status": "QUEUED", "priority_score": 44.1, "is_vip": true,
               "start_battery_pct": 42, "target_battery_pct": 90 },
  "prepayment": { "estimated_energy_kwh": 2.4, "base_cost": 8400, "discount_pct": 0,
                  "final_cost": 8400, "bonus_green_points": 0, "wallet_balance": 91600,
                  "applied_rules": [] }
}
```

**`GET /analytics/summary?days=28` → 200**

```json
{ "period_days": 28, "total_trips": 310, "total_charging_sessions": 56,
  "peak_hour_vn": 7, "peak_hour_trips": 54,
  "busiest_hub": { "hub_id": "1", "hub_name": "Ký túc xá Khu A", "total": 89 },
  "off_peak_charge_ratio_pct": 1.8 }
```

---

## 10. Thời gian thực & tác vụ định kỳ

### 10.1. Socket.IO

**Phòng (rooms):** `user:{userId}` (tự join theo JWT), `operators` (vai trò vận hành), `hub:{hubId}` (client gửi `hub:join` / `hub:leave`).

| Sự kiện | Phạm vi | Payload chính | Màn hình lắng nghe |
| :--- | :--- | :--- | :--- |
| `hub:updated` | broadcast | hubId, total/available slots, available vehicles/chargers, occupancy_pct, is_overloaded | Trang công khai, Bản đồ SV, Tổng quan vận hành |
| `iot:telemetry` | broadcast | tick, updates[{vehicle_id, hub_id, status, battery_pct}] | Trang công khai, Mô phỏng IoT |
| `operator:alert` | broadcast | type (HUB_OVERLOADED, LOW_BATTERY, BATTERY_DEPLETED, CHARGER_FAULT), message, hub | OperatorShell (banner), Tổng quan |
| `charging:started` | broadcast | session, charger, hub | Trạm sạc SV, Điều phối sạc |
| `charging:session_updated` | `user:{id}` | trạng thái phiên của chủ xe | Trạm sạc SV |
| `charging:completed` | broadcast | vehicle_id, charger_id, hub_id, battery_pct | Trạm sạc SV, Điều phối sạc |
| `charging:queue_updated` | broadcast | hubId, queue_length | Trạm sạc SV, Điều phối sạc |
| `incident:updated` | broadcast | incident | Xử lý sự cố, Tổng quan |
| `redistribution:updated` | broadcast | order | Điều chuyển xe, Tổng quan |

### 10.2. Tác vụ định kỳ

| Lịch | Service | Nhiệm vụ | Bảo vệ |
| :--- | :--- | :--- | :--- |
| Mỗi 30 giây | `ChargingDispatcherService` | Xử lý trụ lỗi, đóng phiên, tính ưu tiên, gán trụ | Mutex `isRunning` |
| Mỗi 1 phút | `ReservationsService` | Hết hạn giữ chỗ, giải phóng tài nguyên | |
| Mỗi 5 phút | `OperationsService` | Ghi `hub_telemetry_logs` cho Hub `ACTIVE` | Mutex |
| Mỗi giờ (phút 0) | `ForecastService` | Sinh 144 bản ghi dự báo 24 giờ tới | Bulk upsert |
| Theo cấu hình | `IotSimulatorService` | Chu kỳ mô phỏng pin/lỗi | Tắt mặc định |

---

## 11. Đặc tả giao diện (Screens)

### 11.1. Sơ đồ điều hướng

```mermaid
flowchart TD
    Home["/ Trang công khai"] --> Login["/login"]
    Home --> Register["/register"]
    Login --> Forgot["/forgot-password"]
    Login -->|STUDENT| SMap["/student Bản đồ"]
    Login -->|OPERATOR| ODash["/operator Tổng quan vận hành"]
    SMap --- STrips["/student/trips Hoạt động"]
    SMap --- SCharge["/student/charging Trạm sạc"]
    SMap --- SWallet["/student/wallet Ví & Điểm"]
    SMap --- SProfile["/student/profile Cá nhân"]
    SProfile --> SInc["/student/incidents Báo cáo sự cố"]
    ODash --- OHubs["/operator/hubs"]
    ODash --- OChg["/operator/charging"]
    ODash --- ORed["/operator/redistribution"]
    ODash --- OInc["/operator/incidents"]
    ODash --- OIncent["/operator/incentives"]
    ODash --- OSimIoT["/operator/simulator"]
    ODash --- OSim["/operator/simulation"]
    ODash --- OAna["/operator/analytics"]
    ODash --- OUsers["/operator/users"]
```

`RouteGuard` chặn truy cập sai vai trò; layout Sinh viên & Vận hành đặt `export const instant = false`.

### 11.2. Khung giao diện (Shell)

| Shell | Thành phần |
| :--- | :--- |
| **Trang công khai** | Header: logo ĐHQG-HCM · khách: "Đăng nhập", "Đăng ký" · đã đăng nhập: điểm/"Command Center", đăng xuất · `VI/EN` · sáng/tối. Banner chế độ khách. |
| **StudentShell** (mobile `max-w-md`) | Header: logo, pill "120 Điểm Xanh" (link ví), `VI/EN`, sáng/tối, đăng xuất. Bottom nav 5 tab: Bản đồ · Hoạt động · Trạm sạc · Ví & Điểm · Cá nhân. |
| **OperatorShell** (desktop) | Sidebar: "COMMAND CENTER / SMART E-MOBILITY", 10 mục menu, "Giao diện người dùng", thẻ người dùng. Topbar: "Hệ thống vận hành · ĐHQG-HCM", `VI/EN`, sáng/tối, đăng xuất. Dưới `lg`: tab ngang thay sidebar. Banner cảnh báo realtime. |

**Menu vận hành:** Tổng quan vận hành · Quản lý Hub & Đội xe · Điều phối sạc · Điều chuyển xe · Xử lý sự cố · Chính sách Điểm Xanh · Mô phỏng IoT · Mô phỏng kịch bản · Phân tích & Dự báo · Tài khoản vận hành.

### 11.3. Màn hình Sinh viên & Khách

| Màn hình | Khối chính (theo thứ tự) | API / Socket | Trạng thái đặc biệt |
| :--- | :--- | :--- | :--- |
| **Trang công khai `/`** | Mạng lưới trạm + `Bản đồ \| Danh sách` → Bản đồ Leaflet → pill trạm → thẻ trạm (3 chỉ số) → banner ưu đãi → Sơ đồ bãi đỗ (4 màu, ô bấm được, hộp thông báo) → lọc loại xe → danh sách xe ("Đăng nhập để đặt" khi khách) | `GET /hubs`, `GET /hubs/:id`, `GET /incentives/hubs/:id/preview`; `hub:updated`, `iot:telemetry` | Đang tải; không có xe; khách chạm ô |
| **Bản đồ `/student`** | Như trên + nút "Báo cáo sự cố"; ô trống → popup "Xác nhận đặt chỗ đỗ xe cá nhân"; xe → "Đặt giữ 15p" / "Thuê ngay" → popup "Xác nhận thuê xe" | + `POST /reservations`, `POST /trips/start` | Ví < 20.000đ; pin < 15%; xung đột 409 → tải lại |
| **Hoạt động `/student/trips`** | Chuyến đang chạy (thời gian, trạm trả, vị trí đỗ, Điểm Xanh, "Trả xe & Thanh toán" → popup xác nhận → hóa đơn) · Đang đặt chỗ · Lịch sử chuyến đi | `GET /trips/me`, `GET /reservations/me`, `POST /trips/:id/end`, `PATCH /reservations/*` | Không có đơn; không có lịch sử |
| **Trạm sạc `/student/charging`** | Phiên sạc hiện tại · Đăng ký sạc xe cá nhân (xe, trạm, Sạc đến, Gói VIP, Tạm tính chi phí sạc, nút thanh toán động) · Hàng đợi tại trạm · Lịch sử sạc | `/charging/*`; `charging:*` | Chưa có xe cá nhân → hướng dẫn thêm xe; ví không đủ |
| **Ví & Điểm `/student/wallet`** | Số dư ví · Điểm Xanh (+ "Dùng để giảm giá chuyến đi") · nạp nhanh/nhập số · QR VietQR · Lịch sử giao dịch 2 tab | `/billing/*` | QR hết hạn; chờ xác nhận |
| **Cá nhân `/student/profile`** | "Tài khoản & Cài đặt" + "Báo cáo sự cố" · thẻ hồ sơ thu gọn (bút) · Xe của tôi (nút "Thêm xe") · Đổi mật khẩu thu gọn · Đăng xuất | `/users/me*` | Không còn khối "Tùy chỉnh hiển thị" (đã chuyển lên header) |
| **Báo cáo sự cố `/student/incidents`** | Form báo cáo · Lịch sử báo cáo của bạn | `/incidents`, `/incidents/me` | Trùng sự cố đang mở |

### 11.4. Màn hình Vận hành

| Màn hình | Khối chính | Ghi chú UX |
| :--- | :--- | :--- |
| **Tổng quan vận hành** | "Lưu bản ghi hiện tại", "Làm mới" · 6 thẻ KPI · Biến động vận hành theo Hub (2 trục tung) · Cảnh báo hiện tại · Bảng trạng thái Hub | Cột số canh phải; bấm dòng đổi biểu đồ |
| **Quản lý Hub & Đội xe** | Pill Hub (% lấp đầy) · 3 thẻ tạo mới có nhãn trường · Đội xe tại Hub (dropdown trạng thái) · Ô đỗ & Trụ sạc | Không hiển thị `version`; FSM kiểm tra ngầm |
| **Điều phối sạc** | "Điều phối sạc thông minh" + mô tả nghiệp vụ · "Điều phối ngay" · Hàng đợi theo Hub ("Ưu tiên: 54 · Đang sạc", "Dừng sạc") | Giờ dạng `07:40` |
| **Điều chuyển xe** | Quy trình 3 bước · Hub lấy xe / Hub nhận xe · Chọn xe cần điều chuyển · Danh sách lệnh | |
| **Xử lý sự cố** | Mô tả quy tắc tự tạm khóa · bộ lọc 4 trạng thái · thẻ "Sự cố #1 · Xe VNU-H1-01", mức độ, trạng thái, thời gian | |
| **Chính sách Điểm Xanh** | Danh sách luật, bật/tắt, tạo/sửa | Giảm giá ≤ 50% |
| **Mô phỏng IoT** | Trạng thái (Chu kỳ #n) · cấu hình chu kỳ (giây), tốc độ, lỗi ngẫu nhiên · 2 thẻ thao tác cân bằng · Nhật ký mô phỏng trực tiếp | Nút đáy thẳng hàng (`mt-auto`) |
| **Mô phỏng kịch bản** | Form tham số · "Lấy dữ liệu từ Dự báo" · "Chạy mô phỏng" · kết quả · Lịch sử kịch bản đã lưu | Không ghi dữ liệu thật |
| **Phân tích & Dự báo** | 4 thẻ thống kê · Biểu đồ nhiệt · Dự báo 24 giờ tới | Tooltip tức thì; trục tung số nguyên |
| **Tài khoản vận hành** | Bố cục 2 cột: form "Thêm nhân sự mới" (2/5) · bảng "Tài khoản vận hành hiện có (n)" (3/5) | Placeholder "Ví dụ: Nguyễn Văn An" |

---

## 12. Hướng dẫn UX Writing, i18n & định dạng

### 12.1. Nguyên tắc UX Writing (áp dụng cho mọi chuỗi mới)

| # | Nguyên tắc | Không nên | Nên |
| :---: | :--- | :--- | :--- |
| 1 | Viết theo nghiệp vụ, không theo tên biến/thuật toán | `has_charger = true`, `Priority Queue`, `Cron`, `Peak Shaving`, `FSM`, `Optimistic Locking` | "Hỗ trợ lắp trụ sạc", "Tự động điều phối mỗi 30 giây" |
| 2 | Không hiển thị enum thô, đường dẫn API, backtick, mã đồ án | `AVAILABLE`, `POST /auth/operators`, `Module 8`, `(M8)` | "Sẵn sàng", "Phân tích & Dự báo nhu cầu" |
| 3 | Không hiển thị ID nội bộ / `version` | `Chuyến #9`, `VEHICLE #1`, `v3` | "Xe đạp điện · VNU-H2-03", "Xe VNU-H1-01" |
| 4 | Một khái niệm – một tên gọi trên toàn hệ thống | "Xe khả dụng" và "Xe sẵn sàng" | Luôn "Xe sẵn sàng"; luôn "lượt thuê" |
| 5 | Tránh ghép 2 khái niệm bằng `&` làm tiêu đề trang | "Chuyến đi & Đặt chỗ" | "Hoạt động" |
| 6 | Tiêu đề 1 dòng, hướng dẫn tách thành dòng phụ | "Chỗ đỗ & Trụ sạc (chạm ô xanh để giữ chỗ…)" | "Sơ đồ bãi đỗ" + "Chọn ô trống để đặt chỗ" |
| 7 | Nút mô tả đúng hành động sắp xảy ra, có số tiền nếu trừ tiền | "⊕ Thanh toán & Tham gia hàng đợi sạc" | "Thanh toán 8.400đ & Xếp hàng" |
| 8 | Hành động tài chính/không hoàn tác phải có bước xác nhận (không bắt nhập lại mật khẩu) | Bấm là mở khóa ngay | Popup "Xác nhận mở khóa", "Xác nhận trả xe" |
| 9 | Phần tử trông như nút thì phải phản hồi khi bấm | Ô đỗ không có `onClick` | Hiện thông báo + gợi ý đăng nhập |
| 10 | Icon khớp ngữ nghĩa | ▷ cho "Mở khóa", tia sét cho xe không sạc, ↗ cho chỉ số thấp | Ổ khóa mở, pin thường, mặt trăng cho sạc đêm |
| 11 | Màu phản ánh đúng trạng thái chỉ số | 1,8% màu xanh lá + mũi tên lên | Cam khi < 15%, xanh dương 15–29%, xanh lá ≥ 30% |
| 12 | Văn phong vận hành trung tính | "Hub sôi động nhất", "Luật Điểm Xanh" | "Hub nhiều lượt nhất", "Chính sách Điểm Xanh" |

### 12.2. Bảng thuật ngữ chuẩn (Glossary UI)

| Khái niệm | Tiếng Việt | English |
| :--- | :--- | :--- |
| Trang hoạt động SV | Hoạt động | Activity |
| Giữ xe tạm | Đặt giữ 15p | Hold 15 min |
| Thuê ngay | Thuê ngay | Rent Now |
| Giá thuê | Khởi điểm 2.000đ · 500đ/phút | Base 2,000₫ · 500₫/min |
| Xe ở trạm | Xe tại trạm | Vehicles Here |
| Mục tiêu sạc | Sạc đến: 90% | Charge to: 90% |
| Báo lỗi thiết bị | Báo cáo sự cố | Report Issue |
| Ưu đãi trả xe | Ưu đãi khi trả xe tại đây · Giảm 20% phí chuyến · +15 Điểm Xanh | Return-here perks · 20% off trip fare · +15 Green Points |
| Ô có xe | Có xe | Occupied |
| Telemetry snapshot | Lưu bản ghi hiện tại | Save Current Record |
| What-if | Mô phỏng kịch bản | Scenario Simulation |
| Tick | Chu kỳ | Cycle |

### 12.3. Kiến trúc i18n (Frontend)

- **Nguồn duy nhất:** `frontend/src/lib/i18n.ts` gồm `DICTIONARY` (key → `{vi, en}`) và các bảng nhãn enum.
- **Hook:** `const { t, lang } = useT();` — `t('map.reserve15m')`. Các màn hình vận hành có thể dùng mẫu `isEn ? '…' : '…'` cho chuỗi cục bộ, nhưng **bắt buộc đủ cả 2 ngôn ngữ**.
- **Lưu trạng thái:** Zustand `auth.store` (`language`, `ui_config.theme`) → `PATCH /users/me/ui-config` khi đã đăng nhập; `localStorage('language')` cho khách.
- **Quy ước key:** `<phạm vi>.<tên>` — `common.*`, `auth.*`, `home.*`, `nav.*`, `op.nav.*`, `map.*`, `trips.*`, `charging.*`, `wallet.*`, `profile.*`, `incidents.*`.

**Hàm định dạng bắt buộc dùng:**

| Hàm | Đầu ra (VI / EN) |
| :--- | :--- |
| `formatStatus(status, lang)` | Sẵn sàng / Available … |
| `formatSlotStatus(status, lang)` | Trống, Có xe … / Free, Occupied … |
| `formatVehicleType`, `formatOwnership`, `formatHubType`, `formatHubHealth`, `formatSeverity`, `formatTargetType` | Nhãn đọc được thay enum |
| `formatTripRate(type, lang)` | Khởi điểm 2.000đ · 500đ/phút |
| `formatCurrency(amount, lang)` | 8.400đ / 8,400₫ |
| `formatShortTime(iso)` · `formatShortDateTime(iso)` | `07:40` · `07:40 · 26/12/2026` (không hiển thị giây) |
| `formatRemainingMinutes(iso, lang)` | Còn 14 phút / 14 min left |
| `formatPhoneDisplay(phone)` | `0901 112 221` |

### 12.4. Quy tắc định dạng số

| Loại | Quy tắc |
| :--- | :--- |
| Tiền | Phân tách hàng nghìn theo locale; tiếng Việt hậu tố `đ`, tiếng Anh `₫` |
| Phần trăm | Lấp đầy, pin: số nguyên; tỷ lệ phân tích: tối đa 1 chữ số thập phân theo locale (`1,8%` / `1.8%`) |
| Công suất | `toLocaleString` theo locale + ` kW` (`3,5 kW`) |
| Cột số trong bảng | Canh phải + `tabular-nums` |
| Biểu đồ đếm | `allowDecimals={false}` trên trục tung |
| Khung giờ | Dạng khoảng `07:00 – 08:00`; không ghi `(UTC+7)` |

---

## 13. Yêu cầu phi chức năng

| Mã | Nhóm | Yêu cầu |
| :--- | :--- | :--- |
| NFR-SEC-01 | Bảo mật | Mật khẩu bcrypt (cost 10); JWT 7 ngày; RBAC qua `RolesGuard`; `requireUserId()` ném 401 khi thiếu ID. |
| NFR-SEC-02 | Bảo mật | Không cho tự đăng ký `OPERATOR`; người dùng không tự sửa `role`, `wallet_balance`, `green_points`, `phone`. |
| NFR-SEC-03 | Bảo mật | `redirect` sau đăng nhập chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng `/` (chặn `//`) và đúng phân vùng vai trò. |
| NFR-DATA-01 | Toàn vẹn | Giao dịch tài chính trong `$transaction` (`maxWait` 10s, `timeout` 15s); sổ cái bất biến bằng trigger. |
| NFR-DATA-02 | Đồng thời | Optimistic Locking trên xe/ô/trụ; xung đột trả 409, FE tải lại dữ liệu. |
| NFR-DATA-03 | Idempotency | Xác nhận nạp ví và hoàn tiền sạc không thực hiện 2 lần. |
| NFR-PERF-01 | Hiệu năng | API đọc thông thường < 500ms; sinh dự báo bằng 1 câu bulk upsert (E2E hoàn tất ≈ 15s). |
| NFR-PERF-02 | Hiệu năng | Bản đồ lazy-load (`ssr: false`); có thể ẩn bằng chế độ Danh sách. |
| NFR-RT-01 | Thời gian thực | Thay đổi trạng thái Hub phản ánh lên UI qua `hub:updated` không cần tải lại trang. |
| NFR-REL-01 | Tin cậy | Cron có mutex chống chạy chồng; mô phỏng IoT bỏ qua bản ghi xung đột thay vì dừng. |
| NFR-I18N-01 | Đa ngôn ngữ | 100% chuỗi hiển thị có bản Việt & Anh; không enum thô. |
| NFR-UX-01 | Khả dụng | Mobile-first cho SV (≥ 360px); vận hành responsive, sidebar → tab ngang dưới `lg`. |
| NFR-UX-02 | Khả dụng | Hỗ trợ giao diện sáng/tối cho mọi màn hình; nút icon có `title`/`aria-label`. |
| NFR-MAP-01 | Bản đồ | Tile chính `tile.openstreetmap.de`, dự phòng Esri World Street Map; không dùng dịch vụ cần API key. |

---

## 14. Kiểm thử & nghiệm thu

### 14.1. Tự động

| Loại | Lệnh | Phạm vi |
| :--- | :--- | :--- |
| Build BE | `npm --prefix backend run build` | Biên dịch NestJS |
| Unit | `npm --prefix backend test` | Priority engine, forecast WMA, incentives Zod, state machine (4 suite, 9 test) |
| E2E | `npm --prefix backend run test:e2e` | Đăng nhập, Hub, đặt chỗ, sạc, analytics… (7 test) |
| Typecheck FE | `cd frontend; npx tsc --noEmit` | 0 lỗi |

### 14.2. Checklist UAT (trích)

| # | Kịch bản | Kết quả mong đợi |
| :---: | :--- | :--- |
| 1 | Khách chạm ô trống trên trang công khai | Thông báo + "Đăng nhập ngay"; đăng nhập xong về đúng trạm |
| 2 | SV thuê xe khi ví 15.000đ | Bị chặn, cảnh báo số dư tối thiểu 20.000đ |
| 3 | SV thuê → trả tại Hub có ưu đãi, dùng 20 điểm | Hóa đơn: cước gốc, ưu đãi, khấu trừ 2.000đ, trừ ví, điểm tích mới |
| 4 | SV đăng ký sạc 42% → 90% | Trừ ví trước đúng tạm tính; phiên *Đang chờ* có nhãn *Đã thanh toán* |
| 5 | Hủy phiên khi *Đang chờ* | Hoàn 100%, tab Ví tiền có dòng "Hoàn tiền sạc chưa dùng" |
| 6 | Hai người cùng giữ 1 xe | 1 thành công, 1 nhận 409 |
| 7 | Báo cáo sự cố *Nghiêm trọng* cho trụ | Trụ chuyển *Đang lỗi*; phiên đang sạc bị gián đoạn và tái xếp hàng +30 |
| 8 | Hàng đợi > 5 xe tại Hub | Xe dùng chung mới có mục tiêu 80% |
| 9 | Đổi ngôn ngữ EN trên header | Toàn bộ màn hình hiện tại chuyển tiếng Anh, không còn chuỗi Việt/enum |
| 10 | Vận hành tạo tài khoản mới | Bảng "Tài khoản vận hành hiện có" tăng 1 dòng ngay lập tức |

---

## 15. Cài đặt & vận hành

```powershell
# 1. Backend
cd backend
npm install
npx prisma generate
npx prisma db push          # hoặc chạy database/migrations/*.sql theo thứ tự
npx ts-node prisma/seed.ts  # dữ liệu mẫu
npm run start:dev           # http://localhost:3000/api

# 2. Frontend
cd ../frontend
npm install
npm run dev                 # http://localhost:3001
```

> [!TIP]
> Trên Windows PowerShell 5.1 không dùng `&&`; chạy từng lệnh hoặc nối bằng `;`.

---

## 16. Tổng hợp thay đổi phiên bản v3.0

### 16.1. Backend

| Hạng mục | Thay đổi | File chính |
| :--- | :--- | :--- |
| Thanh toán sạc | Chuyển sang **trả trước** (`prepayCharging`) khi vào hàng đợi; **hoàn tiền** tự động 100% / theo tỷ lệ (`refundCharging`), idempotent | `billing.service.ts`, `charging.service.ts` |
| Gói VIP | Lưu `is_vip`, `bonus_priority` trên phiên sạc; giữ nguyên khi tính lại hàng đợi | `priority-engine.service.ts`, `003_charging_bonus.sql` |
| Tài khoản vận hành | Thêm `GET /auth/operators` | `auth.controller.ts`, `auth.service.ts` |
| Sự cố | Bổ sung `target_label` (mã xe/trụ/ô thực tế) | `incidents.service.ts` |
| Chuyến đi | `findMyTrips` trả kèm chi phí chuyến | `trips.service.ts` |
| Đồng bộ ô–trụ | Đồng bộ trạng thái ô đỗ ↔ trụ sạc | `slots.service.ts` |
| Dữ liệu | Khử trùng Hub "Ký túc xá Khu A", mô tả sự cố mẫu tiếng Việt có dấu | seed, SQL |

### 16.2. Frontend — chức năng

| Hạng mục | Thay đổi |
| :--- | :--- |
| Song ngữ | Toàn bộ giao diện Việt/Anh; nút `VI/EN` + sáng/tối + đăng xuất trên header SV & vận hành; bỏ khối "Tùy chỉnh hiển thị" và tùy chọn "Bố cục" |
| Bản đồ | Sửa tile (OSM DE + Esri); thêm bản đồ vào trang công khai; nút `Bản đồ \| Danh sách` ở trang công khai và trang SV; đồng bộ chọn trạm 2 chiều |
| Trang công khai | Ô đỗ bấm được với phản hồi theo trạng thái; deep-link `?redirect=` và `?hub=` |
| Xác nhận thao tác | Popup xác nhận thuê xe, trả xe, đặt ô đỗ |
| Sạc | Khung tạm tính chi phí, nút thanh toán có số tiền, nút VIP động, hủy/dừng có hoàn tiền |
| Ví | QR cục bộ; lịch sử tách tab Ví tiền / Điểm Xanh |
| Hồ sơ | Thẻ hồ sơ, đổi mật khẩu, thêm xe đều thu gọn |
| Vận hành | KPI 6 thẻ; biểu đồ 2 trục; bảng Hub canh phải + chọn dòng; Hub & Đội xe có nhãn trường, phân biệt trụ đã gắn/chưa gắn; Mô phỏng IoT đổi sang giây, cân bằng thẻ; Phân tích có tooltip & thống nhất "lượt thuê"; Tài khoản vận hành 2 cột có bảng danh sách |

### 16.3. Frontend — UX Writing (trích các đổi tên tiêu biểu)

| Trước | Sau |
| :--- | :--- |
| Chuyến đi & Đặt chỗ | Hoạt động |
| Xe sẵn sàng (10) / Xe có thể thuê | Xe tại trạm (10) |
| Giữ xe (15p) / Mở khóa ngay | Đặt giữ 15p / Thuê ngay |
| Mục tiêu pin | Sạc đến |
| Sự cố của tôi / Báo sự cố | Báo cáo sự cố |
| Thanh toán trước khi sạc | Tạm tính chi phí sạc |
| Chụp Telemetry Snapshot | Lưu bản ghi hiện tại |
| Xe khả dụng / Đang chạy / Sạc (1 / 0) | Xe sẵn sàng · Đang di chuyển · Đang sạc (tách thẻ) |
| Điều phối Sạc Thông minh (Priority Queue) | Điều phối sạc thông minh |
| Luật Điểm Xanh / Tạo Operator | Chính sách Điểm Xanh / Tài khoản vận hành |
| IoT Data Simulator (Live DB) · Tick · Tiêm lỗi | Mô phỏng dữ liệu IoT · Chu kỳ · Giả lập sự cố |
| What-if Simulation (Module 9) | Mô phỏng kịch bản vận hành |
| Phân tích Nhu cầu & Dự báo (Module 8) | Phân tích & Dự báo nhu cầu |
| Hub sôi động nhất / Tỷ lệ sạc thấp điểm | Hub nhiều lượt nhất / Sạc giờ thấp điểm |
| Ô đỗ: Đang đỗ | Ô đỗ: Có xe |
| Sơ đồ chỗ đỗ trực tiếp (30 chỗ) | Sơ đồ bãi đỗ · 29/30 ô trống |
| Ưu đãi trả xe tại trạm này: Giảm 20% & thưởng +15 Điểm Xanh | Ưu đãi khi trả xe tại đây · Giảm 20% phí chuyến · +15 Điểm Xanh |

---

## 17. Vấn đề đã biết, rủi ro & backlog

| Mã | Mô tả | Mức độ | Đề xuất xử lý |
| :--- | :--- | :---: | :--- |
| ISS-01 | Sau nhiều giờ chạy liên tục, log ghi nhận *"Timed out fetching a new connection from the connection pool (limit 13)"* ở cron điều phối sạc và hết hạn giữ chỗ. | Cao | Tăng `connection_limit`/`pool_timeout` trong `DATABASE_URL`; giảm truy vấn song song trong cron; bỏ qua tick khi tick trước chưa xong; theo dõi transaction treo. |
| ISS-02 | OTP lưu trong bộ nhớ tiến trình → mất khi khởi động lại; không dùng được khi chạy nhiều instance. | Trung bình | Chuyển sang Redis hoặc bảng `otp_codes` có TTL. |
| ISS-03 | Next.js dev cảnh báo *"Could not validate instant navigation"* cho một số trang con. | Thấp | Đặt `export const instant = false` ở từng `page.tsx` liên quan hoặc render segment. |
| ISS-04 | Số phiên sạc giờ thấp điểm trên thẻ phân tích được FE suy ra từ tỷ lệ × tổng phiên. | Thấp | Bổ sung trường `off_peak_charge_sessions` vào `GET /analytics/summary`. |
| ISS-05 | `distance_km` của chuyến đi là ước tính (chưa có GPS thật). | Thấp | Tích hợp dữ liệu GPS khi có phần cứng. |
| ISS-06 | Gói VIP đang miễn phí, chưa có mô hình giá. | Thấp | Định nghĩa phụ phí VIP trong `incentive_rules` hoặc bảng giá riêng. |
| BL-01 | Thanh toán thật (VNPay/MoMo webhook) thay QR giả lập. | — | Giai đoạn thương mại hóa |
| BL-02 | Dẫn đường & tìm địa chỉ (OSRM/Nominatim hoặc Goong/VietMap/Google Maps). | — | Khi mở rộng ngoài khu ĐHQG |
| BL-03 | Thông báo đẩy (Web Push) khi sạc xong / giữ chỗ sắp hết hạn. | — | |
| BL-04 | Mô hình dự báo nâng cao (theo thời tiết, lịch học). | — | |

---

*Hết tài liệu — Smart E-Mobility Hub · Đặc tả hệ thống v3.0*
