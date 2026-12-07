# diet-control-system-KTPMUD-173820

**Hệ thống kiểm soát chế độ ăn cho người quan tâm tới sức khỏe** – Đồ án KTPMUD.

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
diet-control-system-KTPMUD-173820/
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
│   ├── schema.sql
│   └── seed.sql
├── docs/
├── wireframes/
├── docker-compose.yml
├── .env.example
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

### Bước 2: Cấu hình PostgreSQL cho Docker

Tạo file `.env` tại thư mục gốc, dựa trên `.env.example`.

Ví dụ:

```dotenv
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
POSTGRES_DB=diet_control
```

Thay `your_password` bằng mật khẩu do bạn tự thiết lập.

### Bước 3: Khởi chạy PostgreSQL

Tại thư mục gốc dự án:

```bash
docker compose up -d
```

Kiểm tra container:

```bash
docker compose ps
```

### Bước 4: Khởi tạo cơ sở dữ liệu

Sau khi PostgreSQL khởi chạy, thực hiện nạp schema và dữ liệu mẫu:

```bash
docker exec -i diet-control-postgres psql -U postgres -d diet_control < database/schema.sql
```

```bash
docker exec -i diet-control-postgres psql -U postgres -d diet_control < database/seed.sql
```

Nếu thay đổi `POSTGRES_USER` hoặc `POSTGRES_DB`, hãy điều chỉnh thông tin trong hai lệnh trên tương ứng.

### Bước 5: Cài đặt Backend

Chuyển vào thư mục `api-gateway`:

```bash
cd api-gateway
npm install
```

### Bước 6: Cấu hình Backend

Tạo file `.env` trong thư mục `api-gateway`, dựa trên `api-gateway/.env.example`.

Cấu hình các biến môi trường phù hợp với PostgreSQL đã khởi chạy:

- `PORT`: Cổng chạy Backend.
- `CORS_ORIGIN`: Địa chỉ Frontend được phép truy cập API.
- `DB_HOST`: Địa chỉ PostgreSQL.
- `DB_PORT`: Cổng PostgreSQL.
- `DB_USER`: Tên người dùng PostgreSQL.
- `DB_PASSWORD`: Mật khẩu PostgreSQL.
- `DB_NAME`: Tên cơ sở dữ liệu.
- `JWT_SECRET`: Khóa bí mật dùng để ký JWT.

Lưu ý: `DB_PASSWORD` phải khớp với mật khẩu PostgreSQL đã cấu hình ở thư mục gốc.

Không commit các file `.env` lên GitHub.

### Bước 7: Khởi chạy Backend

Tại thư mục `api-gateway`:

```bash
npm start
```

Backend mặc định chạy tại:

```text
http://localhost:3000
```

### Bước 8: Kiểm tra API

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
coverage/lcov-report/index.html
```

Lưu ý:

- Cần khởi chạy và cấu hình cơ sở dữ liệu phù hợp trước khi chạy integration tests.
- Sử dụng dữ liệu kiểm thử phù hợp với cấu hình trong test.
- Không sử dụng dữ liệu quan trọng của môi trường thực tế để chạy kiểm thử.

## 8. Tài liệu dự án

- `TEST_REPORT.md`: Báo cáo kiểm thử.
- `docs/`: Tài liệu phân tích và thiết kế hệ thống.
- `database/`: Schema và dữ liệu cơ sở dữ liệu.
- `wireframes/`: Thiết kế giao diện.

## 9. License

Xem file `LICENSE` trong repository.