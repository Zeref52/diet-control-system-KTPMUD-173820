# diet-control-system-KTPMUD-173820
Hệ thống kiểm soát chế độ ăn cho người quan tâm tới sức khỏe - Đồ án KTPMUD

## 1. Giới thiệu

Dự án xây dựng hệ thống kiểm soát chế độ ăn, hỗ trợ người dùng ghi chép bữa ăn, theo dõi dinh dưỡng, thiết lập mục tiêu và tạo báo cáo.

Backend được xây dựng theo mô hình REST API, sử dụng PostgreSQL để lưu trữ dữ liệu.

## 2. Công nghệ sử dụng

- **Backend:** Node.js, Express.js
- **Database:** PostgreSQL
- **Authentication:** JSON Web Token (JWT)
- **Password Hashing:** bcryptjs
- **PDF:** PDFKit
- **Testing:** Jest, Supertest
- **Container:** Docker, Docker Compose

## 3. Cấu trúc dự án

```text
diet-control-system/
├── api/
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
├── database/
├── docs/
├── wireframes/
├── docker-compose.yml
├── LICENSE
├── README.md
└── TEST_REPORT.md
```

## 4. Yêu cầu môi trường

Cài đặt các công cụ:

- Node.js và npm
- Docker Desktop hoặc Docker Engine
- Git

## 5. Cài đặt dự án

### Bước 1: Clone repository

```bash
git clone https://github.com/Zeref52/diet-control-system-KTPMUD-173820.git
cd diet-control-system-KTPMUD-173820
```

### Bước 2: Cài đặt Backend

```bash
cd api-gateway
npm install
```

### Bước 3: Cấu hình biến môi trường

Tạo file `.env` trong thư mục `api-gateway` dựa trên `.env.example`.

Điền các thông tin kết nối PostgreSQL và JWT theo cấu hình môi trường của bạn.

Không commit file `.env` lên GitHub.

### Bước 4: Khởi chạy PostgreSQL

Tại thư mục gốc dự án:

```bash
docker compose up -d
```

Kiểm tra container:

```bash
docker ps
```

Nếu dự án yêu cầu khởi tạo schema và dữ liệu mẫu riêng, thực hiện theo các file SQL trong thư mục `database/`.

### Bước 5: Khởi chạy Backend

Quay lại thư mục `api-gateway`:

```bash
npm start
```

### Bước 6: Kiểm tra API

Truy cập:

```text
http://localhost:3000/health
```

API hoạt động bình thường khi trả về trạng thái `ok`.

## 6. Các nhóm API

| Nhóm API | Chức năng |
|---|---|
| `/api/auth` | Đăng ký, đăng nhập, xác thực |
| `/api/foods` | Tra cứu thực phẩm |
| `/api/meals` | Quản lý bữa ăn |
| `/api/goals` | Quản lý mục tiêu dinh dưỡng |
| `/api/reports` | Báo cáo dinh dưỡng |
| `/api/alerts` | Quản lý cảnh báo |
| `/api/profiles` | Quản lý hồ sơ người dùng |

Các API yêu cầu xác thực sử dụng JWT Bearer Token.

## 7. Kiểm thử

Tại thư mục `api-gateway`, chạy:

```bash
npm test
```

Lệnh này thực hiện kiểm thử và tạo báo cáo Coverage.

Để xem báo cáo Coverage dạng HTML, mở:

```text
api-gateway/coverage/lcov-report/index.html
```

Lưu ý: cần cấu hình cơ sở dữ liệu kiểm thử riêng và nạp schema, dữ liệu phù hợp trước khi chạy integration tests.

## 8. Tài liệu dự án

- `TEST_REPORT.md`: Báo cáo kiểm thử.
- `docs/`: Tài liệu phân tích và thiết kế hệ thống.
- `database/`: Schema và dữ liệu cơ sở dữ liệu.
- `wireframes/`: Thiết kế giao diện.

## 9. License

Xem file `LICENSE` trong repository.
