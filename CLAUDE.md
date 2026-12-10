# DietCare – Hệ thống kiểm soát chế độ ăn (Nhóm 5, lớp 173820, KTPMUD)

Trả lời bằng tiếng Việt, ngắn gọn. Người dùng chính (Đạt, BA/Tester) mới làm quen với Git: mỗi lệnh Git cần giải thích một dòng trước khi chạy.

## Cấu trúc repo
- `api-gateway/`: backend Node.js + Express. Điểm vào `src/index.js`, route ở `src/routes/`, công thức dinh dưỡng ở `src/services/nutrition.js`, CSDL ở `src/db/` (`database.js` kết nối, `migrate.js` tự tạo bảng + nạp dữ liệu, `portions.js` sinh khẩu phần).
- `api-gateway/tests/`: Jest + Supertest chạy trên PostgreSQL thật (`integration.test.js`, `personal-plan.test.js`, `nutrition.unit.test.js`).
- `database/schema.sql`, `database/seed.sql`: tạo bảng (mọi lệnh IF NOT EXISTS) và 150 món ăn. Cần extension `pgcrypto`, `unaccent`.
- `frontend/`: React 19 + Vite + Tailwind + TypeScript. Gọi API qua `src/services/api.ts` và `src/services/diet.ts`. Trang chính: `pages/main/home` (Hôm nay), `diary` (Nhật ký ăn theo khung giờ), `plan` (Kế hoạch & BMI).
- `api/index.js` + `vercel.json` + `package.json` ở thư mục gốc: deploy cả frontend và API lên Vercel (API chạy dạng Serverless Function, cùng tên miền nên không cần CORS).

## API mới (10/12)
- `GET /api/health`, `POST /api/health/preview`, `PUT /api/health/plan`, `POST /api/health/weight`: BMI (chuẩn châu Á), BMR/TDEE, mục tiêu, lộ trình, lịch ăn theo nhịp sinh hoạt (early, office, night_owl, night_shift).
- `GET /api/diary`, `POST /api/diary/items`, `DELETE /api/diary/items/:id`, `POST /api/diary/copy`, `GET /api/diary/recent`: nhật ký theo bữa, khẩu phần bát/đĩa/ổ, lặp lại hôm qua, món gần đây.
- `GET /api/foods/search` trả kèm `portions`.

## Lệnh thường dùng
- Backend: `cd api-gateway && npm install && npm test` (cần PostgreSQL và file `.env`: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET; hoặc DATABASE_URL).
- Khởi tạo CSDL trống: `npm run db:setup` (ở thư mục gốc hoặc api-gateway).
- Frontend: `cd frontend && npm install && npm run dev`, `npm run build` (phải build không lỗi trước khi push).

## Deploy (Vercel + Neon)
- Biến môi trường trên Vercel: `DATABASE_URL` (Neon, tự có khi gắn Neon từ Vercel Marketplace), `JWT_SECRET` (chuỗi ngẫu nhiên dài).
- Không cần `VITE_API_BASE_URL` khi deploy chung (frontend tự gọi `/api`).
- CSDL tự tạo bảng và nạp 150 món ở request đầu tiên.

## Quy tắc bắt buộc
- KHÔNG push thẳng vào `main`, KHÔNG dùng `git push --force`. Làm trên nhánh riêng, mở Pull Request, chỉ merge khi CI xanh.
- KHÔNG commit `.env`, mật khẩu, token, `node_modules`, `dist`.
- Chỉ dùng dữ liệu tạo giả (synthetic). Tài liệu nộp chỉ ghi MSSV, không ghi họ tên đầy đủ.
- Mọi tính năng mới kèm ít nhất 2 test (1 ca đúng, 1 ca dữ liệu sai). Lỗi đầu vào trả 400 kèm thông báo tiếng Việt, không trả lỗi CSDL thô.
- Ngày tháng theo giờ Việt Nam, trả về dạng `YYYY-MM-DD`; số dinh dưỡng trả về kiểu number.
