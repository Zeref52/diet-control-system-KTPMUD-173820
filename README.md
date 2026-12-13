# diet-control-system-KTPMUD-173820

**Hệ thống kiểm soát chế độ ăn cho người quan tâm tới sức khỏe** – Đồ án KTPMUD.

**Bản chạy online:** https://dietcare-n05.vercel.app

## 1. Giới thiệu

Web App tiếng Việt giúp người quan tâm tới sức khỏe kiểm soát chế độ ăn:

- **Kế hoạch & BMI**: nhập tuổi, giới tính, chiều cao, cân nặng → tính BMI theo chuẩn châu Á, BMR/TDEE, gợi ý mục tiêu (giảm/giữ/tăng cân), calo mỗi ngày và lộ trình theo tuần.
- **Lịch ăn theo nhịp sinh hoạt**: thiên về sáng, giờ hành chính, thiên về đêm, làm ca đêm, hoặc tự chỉnh giờ và số bữa (2–6 bữa). Calo được chia theo từng bữa.
- **Nhật ký ăn theo khung giờ**: tự chọn bữa theo giờ hiện tại, tìm món khi đang gõ (không dấu), chọn khẩu phần quen thuộc (bát, đĩa, ổ, suất) thay vì cân gram, món gần đây, lặp lại bữa hôm qua.
- Cảnh báo vượt chỉ tiêu, gợi ý "Hôm nay ăn gì?", lịch theo dõi, báo cáo PDF.

Bản chạy online: frontend + API trên Vercel, CSDL PostgreSQL trên Neon.

## 2. Công nghệ sử dụng

- **Frontend:** React 19, Vite, Tailwind CSS, TypeScript
- **Backend:** Node.js, Express.js
- **Database:** PostgreSQL
- **Authentication:** JSON Web Token (JWT)
- **Password Hashing:** bcryptjs
- **PDF:** PDFKit
- **Testing:** Jest, Supertest
- **Container:** Docker, Docker Compose
- **Deploy:** Vercel (frontend + Serverless API), Neon (PostgreSQL)

## 3. Cấu trúc dự án

```text
diet-control-system-KTPMUD-173820/
├── api/index.js          # điểm vào Serverless Function cho Vercel
├── vercel.json           # cấu hình deploy
├── frontend/             # React + Vite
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
| `/api/profile` | Quản lý hồ sơ người dùng |
| `/api/health` | BMI, kế hoạch cá nhân, lịch ăn, cân nặng |
| `/api/diary` | Nhật ký ăn theo khung giờ, khẩu phần, lặp lại bữa |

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

## 8. Chạy frontend và deploy online

Chạy thử trên máy (backend đang chạy ở cổng 3000):

```bash
cd frontend
npm install
npm run dev
```

Deploy lên Vercel (một lần):

1. Vào vercel.com, đăng nhập bằng GitHub, chọn **Add New → Project**, import repo này, để nguyên Root Directory là thư mục gốc.
2. Ở tab **Storage**, thêm **Neon (Postgres)**, chọn vùng Singapore. Vercel tự thêm biến `DATABASE_URL`.
3. Ở **Settings → Environment Variables**, thêm `JWT_SECRET` (chuỗi ngẫu nhiên dài).
4. Bấm **Deploy**. Lần truy cập đầu tiên, API tự tạo bảng và nạp 150 món ăn.

Kiểm tra: mở `https://<tên-dự-án>.vercel.app/health`.

## 9. Tài liệu dự án

- `TEST_REPORT.md`: Báo cáo kiểm thử.
- `docs/`: Tài liệu phân tích và thiết kế hệ thống.
- `database/`: Schema và dữ liệu cơ sở dữ liệu.
- `wireframes/`: Thiết kế giao diện.

## 10. License

Xem file `LICENSE` trong repository.