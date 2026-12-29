# Bảng truy vết yêu cầu (RTM)

Cập nhật 30/12/2026 theo mã nguồn trên nhánh `main`. Trong 24 yêu cầu chức năng có 8 đạt, 10 làm được một phần, 6 chưa làm.

- Ưu tiên theo MoSCoW: Must (bắt buộc), Should (nên có), Could (có thì tốt).
- Mã `TC-...` là tên ca test trong `api-gateway/tests/`, chạy bằng `npm test`.
- Ca N, ca H là kiểm thử thủ công trên bản online ngày 13 và 14/12.

## Yêu cầu chức năng

| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận | Màn hình | API; bảng dữ liệu | Kiểm thử, minh chứng | Trạng thái |
|---|---|---|---|---|---|---|---|
| FR-01a | Đăng ký tài khoản | Must | Đăng ký bằng email hợp lệ thì tạo tài khoản; email trùng hoặc mật khẩu ngắn thì báo lỗi | /signup | POST /api/auth/register; users | TC-01-1, TC-01-5, TC-ACC-1, TC-ACC-2 | **Một phần**: chưa đăng ký bằng số điện thoại, chưa có OTP |
| FR-01b | Đăng nhập, giữ phiên | Must | Đúng mật khẩu thì có token 24 giờ, hoặc 7 ngày nếu ghi nhớ; sai thì báo lỗi chung | /signin | POST /api/auth/login; users | TC-01b-1, TC-01b-5, TC-01b-6, TC-ACC-3, TC-ACC-3b | **Một phần**: chưa cấp lại mật khẩu khi quên, chưa có OTP |
| FR-02 | Hồ sơ sức khỏe | Must | Lưu tuổi, giới tính, chiều cao, cân nặng, vận động, bệnh lý, dị ứng; giá trị vô lý thì báo lỗi | /start, /profile | PUT /api/health/plan, POST /api/profile; profiles | TC-H-1 đến TC-H-3, TC-PRO-1 đến TC-PRO-4 | **Đạt**: dị ứng mới chỉ lưu, chưa dùng để cảnh báo |
| FR-03 | Mục tiêu dinh dưỡng | Must | Tính calo và các chất từ hồ sơ, không dưới mức an toàn | /start, /plan | PUT /api/health/plan, POST /api/goals; goals | TC-H-4, TC-10-1, TC-PLAN-1 đến TC-PLAN-7 | **Đạt** |
| FR-04 | CSDL thực phẩm Việt | Must | Có món Việt kèm calo và các chất | /foods | GET /api/foods; foods, food_portions | 176 thực phẩm trong seed.sql, TC-FOOD-1, TC-PART-1 đến TC-PART-4 | **Một phần**: có 176 thực phẩm, chưa tới 500 |
| FR-05 | Tìm thực phẩm | Must | Gõ có dấu hoặc không dấu đều ra món | /foods, /diary | GET /api/foods/search; foods | TC-05-1, TC-05-2, TC-FOOD-2, TC-D-1 | **Một phần**: chưa quét mã vạch |
| FR-06 | Tự thêm món | Should | Nhập tay hoặc ghép từ thành phần; chỉ người tạo nhìn thấy | /foods | POST, DELETE /api/foods; foods | TC-CF-1 đến TC-CF-7 | **Đạt**: chưa thêm món từ ảnh nhãn |
| FR-07 | Xem dinh dưỡng của món | Must | Hiện calo, đạm, tinh bột, béo theo khẩu phần | /foods, /diary | GET /api/foods/:id; foods, food_components | TC-05-3, TC-FOOD-3, TC-PART-2 | **Đạt**: hiện dạng số, chưa có biểu đồ cho từng món |
| FR-08 | Ghi bữa ăn | Must | Chọn món, khẩu phần thì món vào đúng bữa; khối lượng vô lý thì báo lỗi | /diary | POST /api/diary/items; meals, meal_items | TC-D-3 đến TC-D-7, TC-PART-5, TC-08-10 đến TC-08-12 | **Đạt** |
| FR-09 | Tự tính tổng dinh dưỡng | Must | Thêm hoặc xóa món thì tổng bữa và ngày đổi theo | /, /diary | GET /api/diary; meals | TC-09-1, TC-09-2, TC-D-8 | **Một phần**: cộng calo, đạm, tinh bột, béo; chưa cộng vi chất, đường, natri |
| FR-10 | Tiến độ trong ngày | Must | Hiện đã ăn, còn lại so với mục tiêu | / | GET /api/diary, /api/health | Ảnh 01-tong-quan-hom-nay.png, kiểm thử thủ công ca N, H | **Đạt** |
| FR-11 | Cảnh báo vượt mục tiêu | Must | Tổng ngày vượt mục tiêu thì có một cảnh báo cho mỗi chất | /notifications | GET /api/alerts, PUT /api/alerts/:id/read; alerts | TC-11-1, TC-D-10, TC-ALT-1, TC-ALT-2 | **Một phần**: cảnh báo khi vượt 100%; chưa cảnh báo đường, natri, chưa có mức 80% cho người tiểu đường |
| FR-12 | Xem lịch sử | Must | Xem lại món đã ăn theo ngày, tuần, tháng | /diary, /calendar | GET /api/diary?date=, GET /api/meals; meals | TC-D-2, TC-D-11, ảnh 04-lich-theo-doi.png | **Đạt** |
| FR-13 | Biểu đồ xu hướng | Should | Thấy thay đổi dinh dưỡng theo thời gian | /reports, /plan | POST /api/reports/generate; meals | TC-12-1 | **Một phần**: báo cáo có biểu đồ tổng theo ngày, tuần, tháng; chưa có đường xu hướng từng ngày |
| FR-14 | Báo cáo PDF | Must | Tải được file PDF tiếng Việt theo khoảng ngày | /reports | GET /api/reports/:id/pdf; reports | TC-12-1 đến TC-12-3, TC-ISO-2 | **Một phần**: có tổng và mục tiêu; chưa có món ăn nhiều nhất, khuyến nghị |
| FR-15 | Chia sẻ báo cáo | Could | Gửi qua email hoặc QR | - | - | - | **Chưa làm**: người dùng tự tải PDF rồi gửi |
| FR-16 | Nhắc ghi bữa ăn | Should | Thông báo theo khung giờ | - | - | - | **Chưa làm** |
| FR-17 | Nhắc khi quên ghi bữa | Could | Nhắc sau 4 giờ chưa ghi | - | - | - | **Chưa làm** |
| FR-18 | Xác nhận hoặc bỏ qua bữa | Could | Một chạm | - | - | - | **Chưa làm**: món gần đây, chép bữa thay thế một phần |
| FR-19 | Ủy quyền cho người nhà | Could | Người nhà nhập hộ được | - | bảng delegations, chưa có API | - | **Chưa làm**: mới có bảng |
| FR-20 | Ghi rõ ai nhập liệu | Could | Phân biệt chủ tài khoản và người nhập hộ | - | - | - | **Chưa làm**: phụ thuộc FR-19 |
| FR-21 | Nhật ký thao tác | Should | Có thời gian, người dùng, hành động, kết quả | - | index.js, utils/audit.js; audit_logs | TC-SEC-14 | **Một phần**: ghi 6 thao tác tài khoản và kế hoạch; chưa ghi thao tác bữa ăn |
| FR-22 | Đồng ý điều khoản | Must | Chưa tích đồng ý thì không đăng ký được | /signup | - | kiểm thử thủ công | **Một phần**: chỉ kiểm tra ở giao diện, chưa lưu vào CSDL, chưa có trang nội dung điều khoản |
| FR-23 | Xóa tài khoản | Must | Nhập đúng mật khẩu thì xóa tài khoản và dữ liệu ngay | /profile | DELETE /api/auth/delete-account; users (ON DELETE CASCADE) | TC-ACC-6 | **Đạt** |

## Yêu cầu phi chức năng

| Mã | Yêu cầu | Ưu tiên | Kiểm thử, minh chứng | Trạng thái |
|---|---|---|---|---|
| NFR-01 | Tìm món không quá 200 ms | Should | đo online 29/12, N = 30: trung vị 99 ms, p95 134 ms; máy cục bộ 7,6 ms | **Đạt** |
| NFR-02 | Tải trang không quá 2 giây | Should | đo online 29/12, N = 30: tệp HTML trung vị 44 ms | **Một phần**: chưa đo tải trọn trang; lần mở đầu khoảng 2,7 giây |
| NFR-03 | 10.000 người dùng đồng thời | Could | - | **Chưa làm**: chưa đo ở mức này |
| NFR-04, 05 | Sẵn sàng 99,9%, sao lưu hằng ngày | Could | - | **Chưa làm**: gói miễn phí, chưa theo dõi uptime, chưa đặt lịch sao lưu |
| NFR-07 | Băm mật khẩu bằng bcrypt, chi phí từ 12 | Must | TC-01b-6 | **Một phần**: đang dùng 10 vòng để đăng nhập nhanh trên gói miễn phí |
| NFR-08 | Kết nối HTTPS | Must | Vercel cấp chứng chỉ; vercel.json | **Đạt**: chưa kiểm tra riêng phiên bản TLS |
| NFR-10 | Mã hóa dữ liệu lưu trữ | Should | - | **Một phần**: dựa vào mã hóa ổ đĩa của Neon, ứng dụng không tự mã hóa |
| NFR-11, 13 | Giao diện tiếng Việt, chữ lớn, tương phản cao | Should | Ảnh chụp mục 6.7 | **Một phần**: có tiếng Việt, nền tối; chưa có nút chỉnh cỡ chữ |
| NFR-14 | Ghi một bữa tối đa 5 bước | Must | Ca H-22 (kiểm thử thủ công) | **Đạt**: món quen 3 lần chạm |
| NFR-15 | Độ phủ test tối thiểu 70% | Must | npm test, mục 7.3 | **Đạt**: backend; giao diện chưa có test tự động |
| NFR-17 | Tài liệu API khớp code | Should | api/openapi.yaml, 39 API | **Đạt** |
| NFR-18, 19 | Trình duyệt phổ biến, điện thoại | Should | Kiểm thử thủ công ca H | **Một phần**: dùng PWA thay ứng dụng di động |
| NFR-21 | Đóng gói Docker | Could | docker-compose.yml | **Một phần**: Docker cho CSDL, chưa đóng gói ứng dụng |
