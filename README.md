# Diet Control System – KTPMUD-173820

**Hệ thống kiểm soát chế độ ăn cho người quan tâm tới sức khỏe** – Đồ án KTPMUD.

**Bản chạy online:** https://dietcare-n05.vercel.app

## 1. Giới thiệu

Diet Control System là ứng dụng Web tiếng Việt hỗ trợ người dùng theo dõi và quản lý chế độ ăn uống, bao gồm:

- **Kế hoạch dinh dưỡng và BMI:** Tính BMI theo chuẩn châu Á, BMR, TDEE và hỗ trợ thiết lập mục tiêu dinh dưỡng.
- **Lịch ăn:** Thiết lập lịch ăn theo nhịp sinh hoạt và số bữa trong ngày.
- **Nhật ký ăn uống:** Ghi nhận bữa ăn, tìm kiếm thực phẩm không dấu, lựa chọn khẩu phần và theo dõi lịch sử ăn uống.
- **Cảnh báo dinh dưỡng:** Theo dõi tình trạng vượt chỉ tiêu dinh dưỡng.
- **Báo cáo:** Tổng hợp dữ liệu và xuất báo cáo PDF.

Ứng dụng triển khai frontend và API trên Vercel, sử dụng PostgreSQL trên Neon cho môi trường online.

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS, TypeScript |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| Authentication | JSON Web Token (JWT) |
| Password Hashing | bcryptjs |
| PDF | PDFKit |
| Testing | Jest, Supertest |
| Container | Docker, Docker Compose |
| Deployment | Vercel, Neon PostgreSQL |

## 3. Cấu trúc dự án

```text
diet-control-system-KTPMUD-173820/
├── api/
│   └── index.js
├── api-gateway/
│   ├── src/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── db/
│   │   └── utils/
│   ├── tests/
│   ├── fonts/
│   ├── package.json
│   └── .env.example
├── frontend/
├── database/
│   ├── schema.sql
│   └── seed.sql
├── docs/
├── scripts/           # lệnh setup, start, test; nạp dữ liệu demo; đo tốc độ
├── wireframes/
├── docker-compose.yml
├── vercel.json
├── .env.example
├── LICENSE
├── README.md
└── TEST_REPORT.md
```

## 4. Yêu cầu môi trường

Cần cài đặt:

- Git
- Node.js và npm
- Docker Desktop hoặc Docker Engine

## 5. Cài đặt và chạy dự án local

### Cách nhanh

Điều kiện: Node.js 22 trở lên, npm, Docker Desktop đang mở (để chạy PostgreSQL 16).

```bash
git clone https://github.com/Zeref52/diet-control-system-KTPMUD-173820.git
cd diet-control-system-KTPMUD-173820

npm run setup      # cài thư viện, tạo file .env, dựng CSDL, nạp 176 thực phẩm
npm start          # chạy API và giao diện cùng lúc
npm test           # chạy test backend trên CSDL riêng diet_control_test
```

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:5173 | Giao diện web |
| http://localhost:3000/health | Kiểm tra API, trả `{"status":"ok"}` |

- `npm run setup` tự sinh mật khẩu CSDL và `JWT_SECRET` riêng cho mỗi máy, ghi cùng lúc vào `.env` và `api-gateway/.env` nên hai nơi luôn khớp nhau.
- Máy đã có sẵn PostgreSQL thì tạo `api-gateway/.env` theo `api-gateway/.env.example`, rồi chạy `npm run setup -- --no-docker`.
- Muốn có dữ liệu thử: khi ứng dụng đang chạy, mở terminal khác và chạy `node scripts/seed-demo.mjs`. Lệnh này tạo tài khoản demo giả lập kèm nhật ký 7 ngày gần nhất.
- Đo tốc độ bản online: `node scripts/do-toc-do.mjs https://dietcare-n05.vercel.app`.

Các bước dưới đây là cách làm tay từng phần.

### Bước 1: Clone repository

```bash
git clone https://github.com/Zeref52/diet-control-system-KTPMUD-173820.git
cd diet-control-system-KTPMUD-173820
```

### Bước 2: Cấu hình PostgreSQL

Tạo file `.env` tại thư mục gốc dự án bằng cách sao chép `.env.example`.

Ví dụ:

```dotenv
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
POSTGRES_DB=diet_control
```

Thay `your_password` bằng mật khẩu PostgreSQL do bạn tự thiết lập.

### Bước 3: Khởi chạy PostgreSQL

Tại thư mục gốc:

```bash
docker compose up -d
```

Kiểm tra trạng thái container:

```bash
docker compose ps
```

### Bước 4: Khởi tạo cơ sở dữ liệu

Nạp cấu trúc bảng:

```bash
docker exec -i diet-control-postgres psql -U postgres -d diet_control < database/schema.sql
```

Nạp dữ liệu mẫu:

```bash
docker exec -i diet-control-postgres psql -U postgres -d diet_control < database/seed.sql
```

Nếu thay đổi `POSTGRES_USER` hoặc `POSTGRES_DB`, hãy điều chỉnh thông tin tương ứng trong các lệnh trên.

### Bước 5: Cài đặt Backend

```bash
cd api-gateway
npm install
```

### Bước 6: Cấu hình Backend

Tạo file `.env` trong thư mục `api-gateway` dựa trên `api-gateway/.env.example`.

Ví dụ:

```dotenv
PORT=3000
ALLOWED_ORIGINS=http://localhost:5173

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=diet_control

JWT_SECRET=replace_with_a_long_random_secret
```

Giải thích các biến môi trường:

| Biến | Ý nghĩa |
|---|---|
| `PORT` | Cổng chạy Backend |
| `ALLOWED_ORIGINS` | Danh sách địa chỉ frontend được phép truy cập API, phân cách bằng dấu phẩy |
| `DB_HOST` | Địa chỉ PostgreSQL |
| `DB_PORT` | Cổng PostgreSQL |
| `DB_USER` | Tài khoản PostgreSQL |
| `DB_PASSWORD` | Mật khẩu PostgreSQL |
| `DB_NAME` | Tên cơ sở dữ liệu |
| `JWT_SECRET` | Khóa bí mật dùng để ký JWT |

**Lưu ý:**
- `DB_PASSWORD` phải khớp với `POSTGRES_PASSWORD` ở file `.env` thư mục gốc.
- Hãy thay giá trị mẫu của `JWT_SECRET` bằng một chuỗi bí mật riêng khi chạy thực tế.
- Không commit file `.env` lên GitHub.

### Bước 7: Khởi chạy Backend

Tại thư mục `api-gateway`:

```bash
npm start
```

Backend mặc định chạy tại:

```text
http://localhost:3000
```

### Bước 8: Kiểm tra Backend

Mở trình duyệt và truy cập:

```text
http://localhost:3000/health
```

Hoặc:

```text
http://localhost:3000/api/health-check
```

Nếu hoạt động bình thường, API trả về JSON có trường:

```json
{
  "status": "ok"
}
```

## 6. Các nhóm API

| Nhóm API | Chức năng |
|---|---|
| `/api/auth` | Đăng ký, đăng nhập, xác thực tài khoản |
| `/api/foods` | Tra cứu và quản lý thực phẩm |
| `/api/meals` | Quản lý bữa ăn |
| `/api/diary` | Nhật ký ăn uống |
| `/api/goals` | Quản lý mục tiêu dinh dưỡng |
| `/api/health` | BMI, kế hoạch cá nhân, lịch ăn và cân nặng |
| `/api/plans` | Quản lý kế hoạch |
| `/api/recommendations` | Gợi ý dinh dưỡng |
| `/api/reports` | Báo cáo dinh dưỡng |
| `/api/alerts` | Quản lý cảnh báo |
| `/api/profile` | Quản lý hồ sơ người dùng |

Các API yêu cầu đăng nhập sử dụng JWT Bearer Token.

## 7. Kiểm thử

Tại thư mục gốc:

```bash
npm test
```

Test cần xóa dữ liệu người dùng giữa các lần chạy, nên lệnh này tự tạo và dùng CSDL riêng `diet_control_test`, không đụng tới dữ liệu đang chạy thử.

Lệnh này chạy Jest và tạo báo cáo Coverage.

Để xem báo cáo Coverage dạng HTML, mở:

```text
coverage/lcov-report/index.html
```

**Lưu ý:**

- Cần cấu hình PostgreSQL phù hợp trước khi chạy các integration tests.
- Sử dụng dữ liệu kiểm thử theo cấu hình trong test.
- Không sử dụng dữ liệu quan trọng của môi trường thực tế để chạy kiểm thử.

## 8. Chạy Frontend

Mở terminal mới tại thư mục gốc dự án:

```bash
cd frontend
npm install
npm run dev
```

Frontend mặc định được Vite cung cấp tại:

```text
http://localhost:5173
```

Đảm bảo Backend đang chạy tại cổng `3000` và `ALLOWED_ORIGINS` đã bao gồm địa chỉ frontend.

## 9. Triển khai online

Dự án sử dụng Vercel để triển khai frontend và Serverless API, PostgreSQL được lưu trữ trên Neon.

Các bước triển khai tổng quát:

1. Đăng nhập Vercel bằng tài khoản GitHub.
2. Import repository `Zeref52/diet-control-system-KTPMUD-173820`.
3. Giữ Root Directory tại thư mục gốc dự án để sử dụng cấu hình trong `vercel.json`.
4. Cấu hình các biến môi trường cần thiết trên Vercel, bao gồm thông tin kết nối PostgreSQL và `JWT_SECRET`.
5. Kết nối PostgreSQL trên Neon và cung cấp thông tin kết nối theo cấu hình ứng dụng.
6. Tiến hành Deploy và kiểm tra các endpoint sau khi triển khai.

Ứng dụng có cơ chế khởi tạo schema và dữ liệu mẫu thông qua module database migration khi API khởi động.

**Bản triển khai:** https://dietcare-n05.vercel.app

## 10. Tài liệu dự án

- `TEST_REPORT.md`: Báo cáo kiểm thử và Coverage.
- `docs/`: Tài liệu phân tích, thiết kế hệ thống.
- `database/`: Schema và dữ liệu mẫu PostgreSQL.
- `wireframes/`: Thiết kế giao diện.

## 11. License

Xem file `LICENSE` trong repository.
