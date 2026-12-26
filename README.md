# Smart E-Mobility Hub — Khu đô thị ĐHQG-HCM

> **Hệ thống Quản lý, Chia sẻ Phương tiện & Điều phối Sạc Điện Thông minh theo Thời gian thực**  
> Kiến trúc **Modular Monolith**: **NestJS 10** · **Prisma 5** · **PostgreSQL (Supabase)** · **Socket.IO** · **Next.js 16 (App Router)**

Tài liệu đặc tả nghiệp vụ & kỹ thuật chuyên sâu (v3.0 — dành cho BA, Dev, QA): **[`DAC_TA_TOAN_BO_DU_AN.md`](./DAC_TA_TOAN_BO_DU_AN.md)**

---

## Mục lục

1. [Giới thiệu dự án](#1-giới-thiệu-dự-án)
2. [Tính năng nổi bật](#2-tính-năng-nổi-bật)
3. [Kiến trúc & Công nghệ](#3-kiến-trúc--công-nghệ)
4. [Cấu trúc thư mục](#4-cấu-trúc-thư-mục)
5. [Hướng dẫn cài đặt & khởi chạy](#5-hướng-dẫn-cài-đặt--khởi-chạy)
6. [Tài khoản dùng thử & Mạng lưới 6 Hub](#6-tài-khoản-dùng-thử--mạng-lưới-6-hub)
7. [Quy tắc nghiệp vụ & Thuật toán cốt lõi](#7-quy-tắc-nghiệp-vụ--thuật-toán-cốt-lõi)
8. [Tổng quan API, WebSocket & Tác vụ ngầm](#8-tổng-quan-api-websocket--tác-vụ-ngầm)
9. [Kiểm thử & Xác minh chất lượng](#9-kiểm-thử--xác-minh-chất-lượng)
10. [Tài liệu tham chiếu](#10-tài-liệu-tham-chiếu)

---

## 1. Giới thiệu dự án

**Smart E-Mobility Hub** giải quyết bài toán di chuyển xanh nội khu giữa **Ga Metro Suối Tiên**, các **Ký túc xá** và các **Trường đại học thành viên ĐHQG-HCM**. Hệ thống số hóa trọn vẹn vòng đời dịch vụ trên một nền tảng duy nhất:

- **Khách & Sinh viên (`/` & `/student/*`):** Tìm trạm trên bản đồ thời gian thực, giữ chỗ xe dùng chung hoặc ô đỗ xe cá nhân trong 15 phút, thuê/trả xe có khấu trừ **Điểm Xanh**, đăng ký sạc thông minh trả trước (tự động hoàn tiền phần chưa sạc), nạp ví qua mã **VietQR** và báo cáo sự cố thiết bị.
- **Nhân sự vận hành (`/operator/*`):** Giám sát sức khỏe toàn mạng lưới qua **Command Center**, quản lý hạ tầng Hub – Ô đỗ – Trụ sạc – Đội xe, điều phối hàng đợi sạc thông minh, điều chuyển xe liên Hub, xử lý sự cố, cấu hình chính sách Điểm Xanh, vận hành bộ mô phỏng IoT, chạy **Mô phỏng kịch bản (What-if)** và theo dõi **Phân tích & Dự báo nhu cầu 24 giờ**.

---

## 2. Tính năng nổi bật

### 2.1. Giao diện Công khai & Sinh viên *(Mobile-first · Song ngữ Việt/Anh · Sáng/Tối)*
- **Bản đồ tương tác thời gian thực:** Tích hợp **Leaflet + OpenStreetMap** (kèm lớp dự phòng Esri), chuyển nhanh `Bản đồ | Danh sách`, đồng bộ 2 chiều giữa ghim bản đồ và thanh chọn trạm. Ghim đổi màu trực quan theo mật độ (*Thoáng* · *Đông* · *Quá tải*).
- **Chế độ khách thân thiện:** Sơ đồ bãi đỗ 4 màu (*Trống* · *Trống có sạc* · *Đang giữ* · *Đã kín*) phản hồi trực tiếp khi chạm, gợi ý đăng nhập kèm deep-link `?redirect=/student?hub=<id>` để quay lại đúng trạm đang xem.
- **Thuê & trả xe dùng chung (`SHARED`):**
  - Giữ xe trước **15 phút** hoặc **Thuê ngay** kèm hộp thoại xác nhận tóm tắt mã xe, mức pin, bảng giá và số dư ví.
  - Trả xe tại bất kỳ Hub nào, chọn ô đỗ tùy ý, trượt chọn số **Điểm Xanh** muốn khấu trừ, nhận **ưu đãi trả xe tại trạm thiếu xe** (giảm phí chuyến + thưởng Điểm Xanh) và xuất hóa đơn chi tiết.
  - Xe dùng chung có pin `< 30%` khi trả được tự động đưa vào hàng đợi sạc.
- **Đỗ xe & Sạc xe cá nhân trả trước (`PRIVATE`):**
  - Khai báo xe điện cá nhân, đặt giữ ô đỗ 15 phút và xác nhận vào/rời bãi.
  - Khung **Tạm tính chi phí sạc** minh bạch (lượng pin cần nạp, giá gốc, ưu đãi giờ thấp điểm `22:00–06:00`, tổng thanh toán), hỗ trợ **Gói VIP** nâng mức ưu tiên ngang xe dùng chung.
  - **Thanh toán trả trước & hoàn tiền tự động:** Hoàn **100%** khi hủy lúc đang chờ; hoàn **theo tỷ lệ phần pin chưa nạp** khi dừng sạc sớm (chống hoàn đúp idempotent).
- **Ví điện tử & Điểm Xanh:** Nạp ví 2 bước bằng mã **VietQR** sinh cục bộ (`qrcode`), lịch sử giao dịch tách bạch 2 tab **Ví tiền** và **Điểm Xanh**.
- **Trải nghiệm tinh gọn:** Đổi ngôn ngữ (`VI`/`EN`), chế độ Sáng/Tối và Đăng xuất ngay trên thanh tiêu đề (đồng bộ vào `ui_config` của tài khoản); hồ sơ cá nhân, đổi mật khẩu và thêm xe cá nhân thiết kế đóng/mở gọn gàng.

### 2.2. Trung tâm Điều hành Vận hành *(Desktop Command Center)*
- **Tổng quan vận hành:** 6 thẻ KPI tách biệt (*Tổng số Hub*, *Xe sẵn sàng*, *Đang di chuyển*, *Đang sạc*, *Sự cố chưa xử lý*, *Lệnh điều chuyển*), biểu đồ biến động 2 trục tung (`recharts`), luồng cảnh báo trực tiếp và bảng trạng thái Hub.
- **Quản lý Hub & Đội xe:** Tạo ô đỗ hàng loạt, lắp trụ sạc vào ô hỗ trợ sạc, thêm xe dùng chung và chuyển trạng thái thủ công dưới sự bảo vệ của **Máy trạng thái (FSM)**, **Optimistic Locking (`version`)** và luật đồng bộ Ô đỗ ↔ Trụ sạc.
- **Điều phối sạc thông minh:** Hàng đợi ưu tiên 4 trọng số, cơ chế **Peak Shaving** (hạ mức sạc xe dùng chung từ `90%` xuống `80%` khi có trên 5 xe chờ), tự động bù `+30` điểm ưu tiên khi trụ gặp sự cố và nút **Điều phối ngay**.
- **Điều chuyển xe & Xử lý sự cố:** Quản lý vòng đời lệnh điều chuyển liên Hub (`Chờ thực hiện → Đang chuyển → Hoàn tất / Hủy`); tự động tạm khóa thiết bị khi phát sinh sự cố mức *Nghiêm trọng* và khôi phục về *Sẵn sàng* ngay khi đóng sự cố.
- **Chính sách Điểm Xanh:** Cấu hình linh hoạt luật ưu đãi trả xe và sạc giờ thấp điểm, kiểm tra điều kiện JSON nghiêm ngặt bằng **Zod** (trần giảm giá tối đa `50%`).
- **Mô phỏng dữ liệu IoT & Mô phỏng kịch bản (What-if):**
  - *Mô phỏng IoT:* Điều chỉnh chu kỳ theo giây (`1–60s`), hệ số tốc độ (`×1–×20`), tỷ lệ lỗi ngẫu nhiên (`0,5%/chu kỳ`), đặt mức pin thủ công và giả lập lỗi trụ sạc kèm nhật ký trực tiếp.
  - *Mô phỏng kịch bản:* Chạy độc lập trên bản sao bộ nhớ (không ảnh hưởng dữ liệu thật), hỗ trợ lấy tham số trực tiếp từ Dự báo, đánh giá Trước/Sau, chấm tỷ lệ đáp ứng dịch vụ và đề xuất điều phối cụ thể.
- **Phân tích & Dự báo nhu cầu:** Biểu đồ nhiệt (Heatmap) mật độ theo Hub × 24 khung giờ và biểu đồ dự báo 24 giờ tới bằng thuật toán trung bình trượt có trọng số 4 tuần.
- **Tài khoản vận hành:** Cấp tài khoản nội bộ và tra cứu danh sách nhân sự vận hành hiện có.

---

## 3. Kiến trúc & Công nghệ

```mermaid
flowchart LR
    Guest["Khách (/)"] --> FE["Next.js 16 App Router"]
    Student["Sinh viên (/student/*)"] --> FE
    Operator["Vận hành (/operator/*)"] --> FE
    FE -->|REST API + JWT| BE["NestJS 10 Modular Monolith"]
    FE <-->|Socket.IO Rooms| BE
    BE -->|Prisma ORM 5| DB[("PostgreSQL (Supabase)")]
    BE --> Cron["Cron: 30s / 1p / 5p / 1h"]
    BE --> IoT["IoT Data Simulator"]
    FE -->|Map Tiles| OSM["OpenStreetMap DE / Esri"]
```

| Tầng | Công nghệ sử dụng | Cổng / Đường dẫn mặc định |
| :--- | :--- | :--- |
| **Backend** | NestJS 10, TypeScript, Prisma 5, `@nestjs/schedule`, `@nestjs/jwt`, `passport-jwt`, `class-validator`, `zod`, `bcrypt`, Socket.IO, Swagger | API: `http://localhost:3000/api`<br>Swagger: `http://localhost:3000/api/docs` |
| **Database** | PostgreSQL (Supabase — Transaction Pooler `:6543` & Direct `:5432`), Check Constraints, Partial Indexes, 4 Triggers, JSONB | Cloud / Local PostgreSQL 15+ |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Zustand 5, Axios, `socket.io-client`, `leaflet`, `recharts`, `qrcode`, `lucide-react` | Web: `http://localhost:3001` |
| **Testing** | Jest (Unit Tests — 4 suites / 9 tests), Supertest (E2E Tests — 7 tests) | `npm test` · `npm run test:e2e` |

**9 Module nghiệp vụ Backend (`backend/src/modules/`):**
1. `auth` — Xác thực OTP 2 bước, JWT, RBAC (`STUDENT`/`OPERATOR`), hồ sơ, `ui_config`, xe cá nhân & tài khoản vận hành.
2. `hub-fleet` — Quản trị Hub, Ô đỗ, Trụ sạc, Đội xe, `StateMachineService` (FSM) & Optimistic Locking.
3. `iot-simulator` — Mô phỏng hao/nạp pin theo loại xe & công suất trụ, giả lập sự cố thời gian thực.
4. `booking` — Giữ chỗ 15 phút (`RENTAL`, `PRIVATE_PARKING`), check-in/out bãi đỗ, vòng đời chuyến đi `trips`.
5. `charging` — `PriorityEngineService`, Peak Shaving, khôi phục lỗi trụ và `ChargingDispatcherService` (cron 30s).
6. `operations` — Tổng quan KPI, snapshot `hub_telemetry_logs` (cron 5p), điều chuyển xe liên Hub & xử lý sự cố.
7. `billing` — Ví điện tử, nạp QR 2 bước idempotent, trả trước & hoàn tiền sạc, quyết toán chuyến đi, `IncentivesService`.
8. `analytics` — Tổng hợp thống kê, biểu đồ nhiệt theo giờ Việt Nam và `ForecastService` (WMA 4 tuần, cron 1h).
9. `simulation` — Mô phỏng kịch bản What-if trên RAM snapshot & sinh khuyến nghị điều phối.

---

## 4. Cấu trúc thư mục

```text
smart-e-mobility-hub/
├── DAC_TA_TOAN_BO_DU_AN.md                 # Đặc tả hệ thống chi tiết v3.0 (BA / Dev / QA)
├── README.md                               # Tài liệu hướng dẫn tổng quan dự án
├── database/
│   ├── migrations/
│   │   ├── 001_init_schema.sql             # DDL 19 enums, các bảng, constraints & partial indexes
│   │   ├── 002_init_triggers.sql           # 4 PostgreSQL triggers bảo vệ toàn vẹn & sổ cái bất biến
│   │   └── 003_charging_bonus.sql          # Bổ sung bonus_priority & is_vip cho phiên sạc
│   └── seeds/
│       └── 001_vnu_hcm_hubs.sql            # Dữ liệu SQL khởi tạo mạng lưới Hub ĐHQG-HCM
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma                   # Prisma schema đồng bộ PostgreSQL
│   │   └── seed.ts                         # Script seed idempotent (4 user, 6 Hub, xe, 28 ngày lịch sử)
│   ├── src/
│   │   ├── common/                         # Constants, Guards, Decorators, PrismaService, EventsGateway
│   │   └── modules/                        # 9 module nghiệp vụ (auth → simulation)
│   └── test/
│       └── app.e2e-spec.ts                 # Bộ kiểm thử tích hợp End-to-End
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx                    # Trang chủ công khai (Bản đồ, Sơ đồ bãi đỗ, Xe tại trạm)
        │   ├── (auth)/                     # /login, /register, /forgot-password
        │   ├── (student)/student/          # Bản đồ, Hoạt động, Trạm sạc, Ví & Điểm, Cá nhân, Sự cố
        │   └── (operator)/operator/        # 10 phân hệ Command Center cho nhân sự vận hành
        ├── components/                     # StudentShell, OperatorShell, HubLeafletMap, RouteGuard, UI
        ├── lib/                            # api.ts (Axios), socket.ts (Socket.IO), i18n.ts (VI/EN), constants.ts
        ├── store/                          # auth.store.ts (Zustand)
        └── type/                           # index.ts (TypeScript contracts)
```

---

## 5. Hướng dẫn cài đặt & khởi chạy

### 5.1. Yêu cầu hệ thống
- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- **PostgreSQL** `>= 15` (khuyến nghị **Supabase PostgreSQL** hoặc PostgreSQL cục bộ)

### 5.2. Cấu hình biến môi trường

**1) Backend (`backend/.env` — sao chép từ `backend/.env.example`):**

```env
PORT=3000
JWT_SECRET="replace_with_a_strong_secret_key"
FRONTEND_URL=http://localhost:3001

# Kết nối qua Transaction Pooler (PgBouncer - cổng 6543 trên Supabase)
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/postgres?pgbouncer=true"

# Kết nối trực tiếp phục vụ Prisma Migrate / Seed (cổng 5432)
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/postgres"
```

**2) Frontend (`frontend/.env.local` — sao chép từ `frontend/.env.example`):**

```env
NEXT_PUBLIC_API_URL=http://localhost:3000/api
NEXT_PUBLIC_WS_URL=http://localhost:3000
```

> **Lưu ý bảo mật:** Tuyệt đối không commit file `.env` / `.env.local` chứa thông tin kết nối thật lên Git.

### 5.3. Cài đặt phụ thuộc & Khởi tạo Cơ sở dữ liệu

```powershell
# Bước 1: Cài đặt & đồng bộ schema ở Backend
cd backend
npm install
npm run prisma:generate
npx prisma db push
```

- Nếu khởi tạo trên database mới tinh, chạy thêm file trigger [`database/migrations/002_init_triggers.sql`](./database/migrations/002_init_triggers.sql) trên SQL Editor của Supabase/PostgreSQL để kích hoạt 4 trigger bảo vệ toàn vẹn dữ liệu & sổ cái bất biến.
- Chạy script tạo dữ liệu mẫu (idempotent — chạy nhiều lần không tạo trùng):

```powershell
npm run seed
```

### 5.4. Khởi chạy môi trường phát triển (Development)

Mở 2 cửa sổ terminal độc lập:

**Terminal 1 — Backend API & WebSocket (`http://localhost:3000`):**
```powershell
cd backend
npm run start:dev
```
- REST API Base URL: `http://localhost:3000/api`
- Tài liệu Swagger UI: `http://localhost:3000/api/docs`

**Terminal 2 — Frontend Web App (`http://localhost:3001`):**
```powershell
cd frontend
npm install
npm run dev
```
- Giao diện Web: `http://localhost:3001`

> *Ghi chú cho Windows PowerShell 5.1:* Không sử dụng toán tử `&&` khi gộp lệnh; hãy chạy từng dòng hoặc nối bằng dấu `;`.

---

## 6. Tài khoản dùng thử & Mạng lưới 6 Hub

Sau khi chạy `npm run seed`, hệ thống có sẵn các tài khoản dùng thử (mật khẩu chung: **`Password123`**):

| Vai trò | Họ và tên | Số điện thoại | Mật khẩu | Số dư ví mẫu | Điểm Xanh | Điều hướng mặc định |
| :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| **Vận hành (`OPERATOR`)** | Vận hành viên ĐHQG | `0912345678` | `Password123` | 500.000đ | 100 | `/operator` |
| **Sinh viên (`STUDENT`)** | Nguyễn Minh Khoa *(có sẵn 1 xe cá nhân)* | `0901112221` | `Password123` | 150.000đ | 120 | `/student` |
| **Sinh viên (`STUDENT`)** | Trần Thảo Vy | `0901112222` | `Password123` | 200.000đ | 85 | `/student` |
| **Sinh viên (`STUDENT`)** | Lê Hoàng Nam | `0901112223` | `Password123` | 100.000đ | 40 | `/student` |

**Mạng lưới 6 Hub thực tế tại Khu đô thị ĐHQG-HCM** (kèm 28 ngày dữ liệu lịch sử chuyến đi & phiên sạc):

| # | Tên Hub | Phân loại | Sức chứa bãi đỗ | Ngưỡng cảnh báo |
| :-: | :--- | :--- | :---: | :---: |
| 1 | **Ga Metro Suối Tiên** | Ga Metro (`METRO`) | 30 ô | 85% |
| 2 | **Ký túc xá Khu A** | Ký túc xá (`DORM`) | 25 ô | 85% |
| 3 | **Ký túc xá Khu B** | Ký túc xá (`DORM`) | 25 ô | 85% |
| 4 | **ĐH Bách Khoa (Cơ sở 2)** | Giảng đường (`CAMPUS`) | 20 ô | 85% |
| 5 | **ĐH Khoa học Tự nhiên** | Giảng đường (`CAMPUS`) | 20 ô | 85% |
| 6 | **Nhà Văn hóa Sinh viên** | Dịch vụ (`SERVICE`) | 20 ô | 85% |

---

## 7. Quy tắc nghiệp vụ & Thuật toán cốt lõi

### 7.1. Bảng tham số nghiệp vụ chuẩn

| Hạng mục | Quy tắc áp dụng |
| :--- | :--- |
| **Giá thuê xe dùng chung** | **Xe đạp điện:** `2.000đ` khởi điểm + `500đ/phút` · **Xe máy điện:** `5.000đ` khởi điểm + `1.000đ/phút` *(làm tròn lên theo phút)* |
| **Điều kiện thuê & giữ chỗ** | Ví tối thiểu **`20.000đ`** để mở khóa xe · Pin tối thiểu **`15%`** · Thời gian giữ chỗ tối đa **`15 phút`** |
| **Điểm Xanh & Ưu đãi** | Tích lũy `5 điểm/km` (tối thiểu `2 điểm/chuyến`) · Quy đổi **`1 điểm = 100đ`** khấu trừ trực tiếp cước chuyến đi · Trần ưu đãi tối đa **`50%`** |
| **Sạc xe cá nhân (trả trước)** | Đơn giá **`3.500đ/kWh`** (`1% pin = 0,05 kWh`), áp dụng tự động ưu đãi giờ thấp điểm (`22:00–06:00`) ngay lúc thanh toán |
| **Chính sách hoàn tiền sạc** | Hủy khi *Đang chờ*: hoàn **100%** · Dừng sớm khi *Đang sạc*: hoàn theo tỷ lệ `prepaid × (target − current) / (target − start)` |
| **Tự động sạc đội xe** | Xe dùng chung sạc **miễn phí**; khi trả xe có pin `< 30%` tự động xếp vào hàng đợi sạc |

### 7.2. Thuật toán chấm điểm ưu tiên sạc (thang 0 – 130)

$$
P = \min\Big(130,\; 0{,}45 \cdot S_{\text{battery}} + 0{,}30 \cdot S_{\text{booking}} + 0{,}15 \cdot S_{\text{type}} + 0{,}10 \cdot S_{\text{wait}} + B\Big)
$$

- **$S_{\text{battery}}$:** $\min(100,\ 100 - \text{pin} + 20 \text{ nếu pin} < 15\%)$
- **$S_{\text{booking}}$:** `100` nếu có đơn giữ chỗ trong 30 phút tới · `70` nếu Hub thiếu xe (`< 20%` xe sẵn sàng) · `20` mặc định
- **$S_{\text{type}}$:** `80` cho xe dùng chung (`SHARED`) · `60` cho xe cá nhân (`PRIVATE`), cộng thêm `+20` nếu đăng ký **Gói VIP**
- **$S_{\text{wait}}$:** $\min(100,\ \text{số phút chờ} \times 2)$ *(cơ chế chống đói tài nguyên — Anti-Starvation)*
- **$B$ (`bonus_priority`):** `+30` điểm bù ưu tiên khi phiên sạc trước bị gián đoạn do trụ gặp lỗi (`FAULT`)

### 7.3. Thuật toán dự báo nhu cầu 24 giờ
Gom dữ liệu 28 ngày gần nhất theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`) cho từng cặp `(Hub, Thứ trong tuần, Khung giờ)` trên 3 chiều (*Lượt thuê*, *Lượt trả*, *Nhu cầu sạc*) và tính trung bình trượt có trọng số 4 tuần:

$$
\hat{y} = \text{round}\big(0{,}4\,w_0 + 0{,}3\,w_1 + 0{,}2\,w_2 + 0{,}1\,w_3\big)
$$

*(trong đó $w_0$ là tuần gần nhất, $w_3$ là 4 tuần trước).*

---

## 8. Tổng quan API, WebSocket & Tác vụ ngầm

### 8.1. Nhóm RESTful Endpoints (`/api/*`)

| Phân hệ | Đường dẫn chính | Phân quyền |
| :--- | :--- | :--- |
| **Auth & Operators** | `POST /auth/register/{init,verify}`, `POST /auth/login`, `POST /auth/{forgot,reset}-password`, `GET/POST /auth/operators` | Public / `OPERATOR` |
| **Users & Private Vehicles** | `GET/PATCH /users/me`, `PATCH /users/me/ui-config`, `GET/POST/PATCH/DELETE /users/me/vehicles` | Auth / `STUDENT` |
| **Hubs, Slots & Fleet** | `GET /hubs`, `GET /hubs/:id`, `POST/PATCH /hubs`, `POST /hubs/:hubId/slots/bulk`, `POST /hubs/:hubId/chargers`, `GET/POST /vehicles`, `PATCH /{vehicles,slots,chargers}/:id/status` | Public / Auth / `OPERATOR` |
| **Reservations & Trips** | `GET/POST /reservations`, `PATCH /reservations/:id/{cancel,check-in,check-out}`, `POST /trips/start`, `POST /trips/:id/end`, `GET /trips/me` | Auth |
| **Smart Charging** | `POST /charging/requests`, `GET /charging/me`, `GET /charging/hubs/:hubId/queue`, `PATCH /charging/requests/:id/cancel`, `POST /charging/hubs/:hubId/dispatch` | Auth / `OPERATOR` |
| **Billing & Incentives** | `GET /billing/wallet`, `GET /billing/transactions`, `POST /billing/topup/{init,confirm}`, `GET/POST/PATCH /incentives/rules`, `GET /incentives/hubs/:hubId/preview` | Public / Auth / `OPERATOR` |
| **Operations & Incidents** | `GET /operations/dashboard`, `GET /operations/hubs/:hubId/telemetry`, `POST /operations/telemetry/snapshot`, `GET/POST/PATCH /operations/redistributions/*`, `GET/POST/PATCH /incidents/*` | Auth / `OPERATOR` |
| **IoT & Scenario Sim** | `GET /simulator/status`, `PATCH /simulator/config`, `POST /simulator/tick`, `POST /simulator/inject/*`, `POST /simulation/run`, `GET/DELETE /simulation/scenarios/*` | `OPERATOR` |
| **Analytics & Forecast** | `GET /analytics/summary`, `GET /analytics/heatmap`, `GET /analytics/forecasts`, `POST /analytics/forecasts/generate` | `OPERATOR` |

### 8.2. Sự kiện Thời gian thực (Socket.IO) & Cron Jobs
- **Socket.IO Events:** `hub:updated`, `iot:telemetry`, `operator:alert`, `charging:started`, `charging:session_updated` (room `user:{id}`), `charging:completed`, `charging:queue_updated`, `incident:updated`, `redistribution:updated`.
- **Background Schedulers:**
  - **Mỗi 30 giây:** Điều phối hàng đợi sạc, thu hồi trụ lỗi, đóng phiên hoàn tất (`ChargingDispatcherService`).
  - **Mỗi 1 phút:** Quét & hủy các đơn giữ chỗ quá hạn 15 phút, giải phóng xe/ô đỗ (`ReservationsService`).
  - **Mỗi 5 phút:** Ghi bản ghi chỉ số vận hành của các Hub đang hoạt động (`OperationsService`).
  - **Mỗi 1 giờ:** Cập nhật 144 bản ghi dự báo nhu cầu 24 giờ tới cho toàn mạng lưới (`ForecastService`).

---

## 9. Kiểm thử & Xác minh chất lượng

```powershell
# 1. Kiểm tra biên dịch Backend
npm --prefix backend run build

# 2. Chạy Unit Tests (Priority Engine, Forecast WMA, Incentives Zod, FSM)
npm --prefix backend test

# 3. Chạy End-to-End Tests (cần kết nối DB hoạt động)
npm --prefix backend run test:e2e

# 4. Kiểm tra kiểu dữ liệu TypeScript toàn bộ Frontend
cd frontend
npx tsc --noEmit
```

---

## 10. Tài liệu tham chiếu

Mọi chi tiết sâu hơn dành cho **Business Analyst (BA)**, **Backend/Frontend Developer** và **QA/Tester** được trình bày đầy đủ trong **[`DAC_TA_TOAN_BO_DU_AN.md`](./DAC_TA_TOAN_BO_DU_AN.md)**:
- **BA / Product Owner:** Yêu cầu chức năng & tiêu chí chấp nhận (§3), Quy tắc nghiệp vụ (§4), Luồng End-to-End (§8), Đặc tả 20 màn hình (§11), Chuẩn UX Writing & thuật ngữ song ngữ (§12).
- **Developer:** Sơ đồ ERD, 19 Enums, 17 bảng & 4 Triggers (§5), Máy trạng thái FSM & Optimistic Locking (§6), Công thức thuật toán (§7), Hợp đồng API & WebSocket (§9–§10).
- **QA / Hội đồng:** Yêu cầu phi chức năng (§13), Kịch bản nghiệm thu UAT (§14), Nhật ký thay đổi v3.0 & danh mục rủi ro/backlog (§16–§17).
