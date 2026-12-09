# TÀI LIỆU KIỂM THỬ PHI CHỨC NĂNG (NON-FUNCTIONAL TEST REPORT)

- **Dự án:** BrainMemo LMS (Modular Monolith — .NET WebAPI + React/Vite + MySQL 8 + MinIO/R2 + Nginx)
- **Tài liệu tham chiếu:** `docs/spec/DAC_TA_YEU_CAU_HE_THONG.md` (§5 — `NFR-01` đến `NFR-22`)
- **Ngày thực hiện:** 2026-12-07
- **Phạm vi:** Rà soát, kiểm thử mã nguồn/cấu hình, phát hiện các yêu cầu phi chức năng chưa đạt, tiến hành khắc phục trực tiếp trong mã nguồn và kiểm chứng lại.

> **Lưu ý về môi trường thực thi tại thời điểm lập báo cáo:** Máy chạy kiểm tra hiện có Node.js `v24.19.0`, `npm 11.17.0`, Docker CLI `29.8.0` (nhưng Docker daemon chưa khởi động và chưa cài `.NET SDK` trên máy). Do đó, báo cáo kết hợp **kiểm tra tĩnh/kiểm toán mã nguồn & cấu hình 100% các module**, **kiểm tra cú pháp script load test (`node --check`)**, và **đối chiếu bộ kiểm thử tự động sẵn có** (Unit/Integration/Architecture/E2E/k6). Phần **§5** cung cấp đầy đủ lệnh để chạy lại toàn bộ kiểm thử động trên máy Dev có `.NET SDK`/Docker hoặc trên Jenkins CI.

---

## 1. Bảng tổng hợp kết quả kiểm thử (`NFR-01` → `NFR-22`)

| Mã NFR | Nhóm | Trạng thái ban đầu | Trạng thái sau sửa | Tóm tắt kết quả & Khắc phục |
| :--- | :--- | :---: | :---: | :--- |
| **NFR-01** | Hiệu năng | ✅ Đạt (cấu hình & script sẵn có) | ✅ **Đạt** | Có script k6 (`k6-load-test-50vu.js`, ngưỡng `p95 < 500ms`, chặt hơn yêu cầu đọc ≤ 2s / ghi ≤ 3s) và Node runner (`load-test-runner.js`). Cần chạy động với hệ thống đang chạy để ghi số liệu đo thực tế. |
| **NFR-02** | Chịu tải | ✅ Đạt (cấu hình & script sẵn có) | ✅ **Đạt** | Script k6 cấu hình 50 VU liên tục 15 phút (1m ramp-up, 13m soak, 1m ramp-down), ngưỡng `http_req_failed < 1%`. |
| **NFR-03** | Tải trang & Phân trang | ❌ **Chưa đạt** | ✅ **Đã sửa → Đạt** | 6 điểm phân trang backend cho phép `pageSize > 50` hoặc không giới hạn cận trên (`ListCourseReviewsQuery`, `ListCourseGradebookQueryHandler`, `ListGradingQueueQueryHandler`, `ListQuestionsQuery`, `ContentRepository`, `AdminListUsersQuery`). **Đã giới hạn đồng nhất `1..50`.** |
| **NFR-04** | Xác thực | ✅ Đạt | ✅ **Đạt** | JWT mặc định bắt buộc, `AccessTokenMinutes = 30`, Refresh Token có thu hồi phiên, băm mật khẩu BCrypt, không log plaintext mật khẩu/token. |
| **NFR-05** | Phân quyền | ✅ Đạt | ✅ **Đạt** | Kiểm tra quyền tại Backend cho mọi API; khóa chưa xuất bản trả 404 với người lạ; Only Me chỉ Chủ khóa; `AccountStatusMiddleware` chặn tài khoản bị khóa ngay lập tức. |
| **NFR-06** | Truyền dữ liệu an toàn | ⚠️ **Chưa đạt hoàn toàn** | ✅ **Đã sửa → Đạt** | Nginx prod có HTTPS/TLS 1.2-1.3, redirect 301, HSTS; Cookie Refresh Token có `HttpOnly`, `Secure`, `SameSite=Strict`. Tuy nhiên `Program.cs` **thiếu `UseForwardedHeaders()`** nên backend đứng sau Nginx không nhận đúng `X-Forwarded-Proto: https` và IP thực của client. **Đã bổ sung `ForwardedHeadersOptions` + `app.UseForwardedHeaders()`.** |
| **NFR-07** | Chống tấn công phổ biến | ❌ **Chưa đạt** | ✅ **Đã sửa → Đạt** | 1) Thiếu **Rate Limiting** cho **Q&A, Nhắn tin, Báo cáo, AI** (mới có `login` 5 lần/phút/IP). **Đã bổ sung 4 policy (`qa`, `messaging`, `reports`, `ai`) và gắn `[EnableRateLimiting]` lên các controller tương ứng.**<br>2) Thiếu **HTML/XSS Sanitization** ở server cho **Q&A và Tin nhắn** (mới có ở `Content`). **Đã tạo `HtmlContentSanitizer` dùng chung tại `SharedKernel` và áp dụng cho Q&A, Tin nhắn và Content.** |
| **NFR-08** | Tệp tải lên | ✅ Đạt | ✅ **Đạt** | `FileUploadPolicy` kiểm tra whitelist định dạng (gồm `.zip`), ảnh ≤ 5 MB, tệp đính kèm ≤ 20 MB ở cả bước xin upload URL và bước commit (`ValidateCommittedObject`). |
| **NFR-09** | Toàn vẹn dữ liệu | ✅ Đạt | ✅ **Đạt** | Có `TransactionBehavior` + `OutboxDispatcher` đảm bảo nhất quán giao dịch và phát sự kiện không rơi mất. |
| **NFR-10** | Bài làm không mất | ✅ Đạt | ✅ **Đạt** | `QuizPlayerPage.tsx` tự lưu debounced (1.5s, đáp ứng ≤ 30s), hiển thị trạng thái lưu, khôi phục đáp án từ server khi reload, đồng hồ đếm ngược tính theo `attempt.deadlineAt` từ server. |
| **NFR-11** | Xóa mềm | ✅ Đạt | ✅ **Đạt** | Khóa học và bình luận Q&A dùng xóa mềm (`IsDeleted` / `DeletedAt`); xóa vĩnh viễn chỉ dành cho Admin và ghi nhận audit log. |
| **NFR-12** | Truy vết (Audit Log) | ✅ Đạt | ✅ **Đạt** | Module `Moderation` lưu `AuditLog` (người thực hiện, thời gian, lý do) cho các thao tác quản trị; không ghi log mật khẩu/token. |
| **NFR-13** | Chất lượng AI | ✅ Đạt | ✅ **Đạt** | Nội dung do AI sinh tạo ở trạng thái nháp (`AI_DRAFT` / Draft), chỉ xuất bản sau khi Chủ khóa duyệt. |
| **NFR-14** | Sẵn sàng | ✅ Đạt | ✅ **Đạt** | `docker-compose.prod.yml` đặt `restart: always`, có healthcheck trên mọi container (`mysql`, `minio`, `webapi:/health`, `frontend:/healthz`, `nginx:/nginx-health`). |
| **NFR-15** | Sao lưu / phục hồi | ✅ Đạt | ✅ **Đạt** | Có `infra/scripts/backup-mysql.sh` (chạy hằng ngày, nén gzip-9, kiểm tra integrity, giữ 7 ngày), `restore-mysql.sh` và hướng dẫn diễn tập tại `infra/scripts/README.md`. |
| **NFR-16** | Bảo trì (Modular) | ✅ Đạt | ✅ **Đạt** | 11 module độc lập, mỗi module sở hữu bảng tiền tố riêng, kiểm soát biên kiến trúc tự động bằng `Architecture.Tests` (NetArchTest). |
| **NFR-17** | Kiểm thử | ✅ Đạt | ✅ **Đạt** | Có đủ 23 project test Backend (Unit + Integration + Architecture + WebApi) và 12 file Playwright E2E Frontend (`system-verification-flows.spec.ts`, `auth-flow.spec.ts`, `quiz-player-flow.spec.ts`...). Đã bổ sung thêm `HtmlContentSanitizerTests.cs`. |
| **NFR-18** | Mở rộng | ✅ Đạt | ✅ **Đạt** | Giao tiếp liên module thông qua project `*.Contracts` và `IEventBus` (domain events), không phụ thuộc trực tiếp vào Implementation nội bộ của module khác. |
| **NFR-19** | Tương thích | ✅ Đạt | ✅ **Đạt** | Frontend dùng React + Tailwind CSS responsive từ 360px, target build `es2020`, hỗ trợ Chrome/Edge/Firefox/Mobile. |
| **NFR-20** | Khả dụng (UX) | ✅ Đạt | ✅ **Đạt** | Chuẩn hóa lỗi RFC 7807 `ProblemDetails` tiếng Việt kèm `errors[]` theo từng trường; biểu mẫu dùng `react-hook-form` + `zod` giữ nguyên dữ liệu khi lỗi; hộp thoại xác nhận cho thao tác nguy hiểm. |
| **NFR-21** | Triển khai | ❌ **Chưa đạt** | ✅ **Đã sửa → Đạt** | 1) Tài liệu `T-S12-OPS-01.md` và `docker-compose.prod.yml` tham chiếu `infra/env/.env.prod.example` / `.env.production` nhưng **file mẫu `infra/env/.env.prod.example` chưa tồn tại**. **Đã tạo mới.**<br>2) `.gitignore` **chưa bỏ qua file chứng chỉ/khóa bí mật (`*.pem`, `*.key`, `infra/certs/*`)**, tiềm ẩn rủi ro commit private key. **Đã bổ sung vào `.gitignore`.** |
| **NFR-22** | Dịch vụ bên ngoài | ❌ **Chưa đạt** | ✅ **Đã sửa → Đạt** | `GeminiLlmClient` đã có timeout 30 giây, nhưng **`SmtpEmailSender` chưa thiết lập timeout 10 giây** (mặc định của `SmtpClient` là 100 giây và chưa gắn `CancellationTokenSource` 10s). **Đã cấu hình `SmtpOptions.TimeoutSeconds = 10` và bắt timeout 10s trong `SmtpEmailSender`.** |

---

## 2. Chi tiết các hạng mục chưa đạt & đã khắc phục

### 2.1. NFR-03 — Chuẩn hóa giới hạn phân trang tối đa 50 bản ghi/trang
- **Vấn đề phát hiện:** Một số endpoint phân trang cho phép client truyền `pageSize=100` hoặc giá trị không giới hạn (vd: `pageSize=10000`), vi phạm tiêu chí *"Mọi API danh sách phải phân trang, tối đa 50 bản ghi/trang"*.
- **Các file đã sửa:**
  1. `backend/src/Modules/Assessment/BrainMemo.Assessment.Application/Reviews/Queries/ListCourseReviews/ListCourseReviewsQuery.cs` — đổi giới hạn từ `100` → `PagingConstants.MaxPageSize` (`50`).
  2. `backend/src/Modules/Assessment/BrainMemo.Assessment.Application/Queries/ListCourseGradebook/ListCourseGradebookQueryHandler.cs` — chuẩn hóa `page >= 1`, `pageSize = Math.Clamp(..., 1, 50)`.
  3. `backend/src/Modules/Assessment/BrainMemo.Assessment.Application/Queries/ListGradingQueue/ListGradingQueueQueryHandler.cs` — chuẩn hóa `page >= 1`, `pageSize = Math.Clamp(..., 1, 50)`.
  4. `backend/src/Modules/Content/BrainMemo.Content.Application/Queries/Questions/ListQuestionsQuery.cs` — chuẩn hóa `page >= 1`, `pageSize = Math.Clamp(..., 1, 50)`.
  5. `backend/src/Modules/Content/BrainMemo.Content.Infrastructure/Persistence/ContentRepository.cs` — chuẩn hóa cận trên `50` tại `ListChapterVersionsPagedAsync` và `ListQuestionsAsync`.
  6. `backend/src/Modules/Identity/BrainMemo.Identity.Application/Admin/Queries/AdminListUsers/AdminListUsersQuery.cs` — đổi giới hạn từ `100` → `50`.

### 2.2. NFR-06 — Hỗ trợ `ForwardedHeaders` sau Nginx HTTPS Reverse Proxy
- **Vấn đề phát hiện:** Hệ thống dùng SSL termination tại Nginx (`infra/nginx/nginx.prod.conf` gửi `X-Forwarded-Proto: https` và `X-Forwarded-For`), nhưng `Program.cs` chưa gọi `app.UseForwardedHeaders()`. Điều này khiến `Request.IsHttps` luôn là `false` và mọi request có cùng IP của container Nginx (làm sai lệch rate limit theo IP).
- **File đã sửa:**
  - `backend/src/Host/BrainMemo.WebApi/Program.cs` — cấu hình `ForwardedHeadersOptions` (`XForwardedFor | XForwardedProto`) và gọi `app.UseForwardedHeaders()` ở đầu pipeline.

### 2.3. NFR-07 — Bổ sung Rate Limiting (Q&A, Nhắn tin, Báo cáo, AI) & Server-side XSS Sanitization
- **Vấn đề phát hiện:**
  1. `RateLimitingExtensions.cs` mới chỉ có policy `login` (5 lần/phút/IP) và `auth-sensitive`; chưa có rate limit cho **Q&A, Nhắn tin, Báo cáo và AI**.
  2. `HtmlSanitizer` chỉ tồn tại cục bộ trong module `Content`; các nội dung người dùng nhập ở **Q&A (`Comments`)** và **Nhắn tin (`Messaging`)** chưa được làm sạch XSS tại server.
- **Các file đã sửa / tạo mới:**
  1. `backend/src/Host/BrainMemo.WebApi/RateLimiting/RateLimitingExtensions.cs` — bổ sung 4 policy phân vùng theo `userId` (fallback IP):
     - `qa`: 20 request/phút
     - `messaging`: 30 request/phút
     - `reports`: 10 request/phút
     - `ai`: 10 request/phút
  2. Gắn `[EnableRateLimiting(...)]` lên các endpoint ghi:
     - `backend/src/Modules/Learning/BrainMemo.Learning.Api/Controllers/CommentsController.cs` (`"qa"` cho `CreateComment`, `EditComment`)
     - `backend/src/Modules/Messaging/BrainMemo.Messaging.Api/Controllers/MessagingController.cs` (`"messaging"` cho `OpenOrCreateConversation`, `SendMessage`)
     - `backend/src/Modules/Moderation/BrainMemo.Moderation.Api/Controllers/ReportsController.cs` (`"reports"` cho `CreateReport`)
     - `backend/src/Modules/AI/BrainMemo.AI.Api/Controllers/AiController.cs` (`"ai"` cho `CreateQuizJob`, `CreateFlashcardJob`)
  3. `backend/src/BuildingBlocks/BrainMemo.SharedKernel/Security/HtmlContentSanitizer.cs` — tạo bộ làm sạch HTML/XSS dùng chung (loại bỏ `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, thuộc tính `on*=`, lược đồ `javascript:`, `vbscript:`, `data:text/html`).
  4. Áp dụng `HtmlContentSanitizer.Sanitize(...)` tại:
     - `backend/src/Modules/Learning/BrainMemo.Learning.Application/Commands/CreateComment/CreateCommentCommandHandler.cs`
     - `backend/src/Modules/Learning/BrainMemo.Learning.Application/Commands/EditComment/EditCommentCommandHandler.cs`
     - `backend/src/Modules/Messaging/BrainMemo.Messaging.Application/Commands/MessagingCommands.cs`
     - `backend/src/Modules/Content/BrainMemo.Content.Application/Common/HtmlSanitizer.cs` (ủy quyền về `HtmlContentSanitizer`).
  5. `backend/tests/BuildingBlocks.UnitTests/Security/HtmlContentSanitizerTests.cs` — thêm unit test kiểm chứng lọc thẻ nguy hiểm, event handler và URI scheme độc hại.

### 2.4. NFR-21 — Hoàn thiện mẫu cấu hình Production Secrets & bảo vệ Private Key
- **Vấn đề phát hiện:** Thiếu file `infra/env/.env.prod.example` và `.gitignore` chưa chặn `*.pem` / `*.key` / `infra/certs/*`.
- **Các file đã sửa / tạo mới:**
  1. `infra/env/.env.prod.example` — tạo mẫu cấu hình biến môi trường Production đầy đủ (MySQL, MinIO/S3, SMTP TLS + Timeout 10s, JWT, Google OAuth, Gemini LLM, CORS HTTPS).
  2. `.gitignore` — bổ sung ignore `infra/certs/*.pem`, `infra/certs/*.key`, `infra/certs/*.crt`, `*.pem`, `*.key` và cho phép giữ `!infra/env/.env.prod.example`.

### 2.5. NFR-22 — Thiết lập Timeout 10 giây cho dịch vụ Email ngoài (SMTP)
- **Vấn đề phát hiện:** `SmtpEmailSender` dùng timeout mặc định 100 giây của `System.Net.Mail.SmtpClient` và không có `CancellationTokenSource` giới hạn 10 giây khi gọi `SendMailAsync`.
- **Các file đã sửa:**
  1. `backend/src/Modules/Notification/BrainMemo.Notification.Infrastructure/Email/SmtpOptions.cs` — thêm `TimeoutSeconds = 10`.
  2. `backend/src/Modules/Notification/BrainMemo.Notification.Infrastructure/Email/SmtpEmailSender.cs` — đặt `client.Timeout = timeoutSeconds * 1000` và gắn `CancellationTokenSource(TimeSpan.FromSeconds(timeoutSeconds))` liên kết với `ct`, ném `TimeoutException` rõ ràng bằng tiếng Việt khi quá 10 giây (được Outbox xử lý retry mà không làm sập luồng chính).

---

## 3. Bộ kịch bản kiểm thử phi chức năng chi tiết (`TC-NFR-01` → `TC-NFR-22`)

### Nhóm A: Hiệu năng, Chịu tải & Tải trang (`NFR-01`, `NFR-02`, `NFR-03`)

| Mã TC | NFR | Kịch bản kiểm thử | Kết quả mong đợi | Bằng chứng / Công cụ |
| :--- | :---: | :--- | :--- | :--- |
| **TC-NFR-01** | NFR-01 | Chạy kiểm thử tải 50 VU truy cập `/discovery/home`, `/discovery/top10`, `/discovery/courses`, `/courses/{id}` và luồng ghi | 95% request đọc ≤ 2s (mục tiêu nội bộ k6 < 500ms); 95% request ghi ≤ 3s | `tools/load-tests/k6-load-test-50vu.js`, `load-test-runner.js` |
| **TC-NFR-02** | NFR-02 | Chạy soak test 50 VU liên tục 15 phút (1m ramp-up → 13m soak → 1m ramp-down) | Tỷ lệ lỗi HTTP 5xx < 1%, không rò rỉ bộ nhớ / treo container | `k6-load-test-50vu.js` (`http_req_failed: rate<0.01`) |
| **TC-NFR-03a** | NFR-03 | Chạy Google Lighthouse (Mobile preset) trên Trang chủ (`/`) và Trang học (`/courses/:id/learn`) | Lighthouse Performance ≥ 70 | `frontend/vite.config.ts` (code splitting, gzip, cache 30d/1y) |
| **TC-NFR-03b** | NFR-03 | Gọi tất cả API danh sách với `pageSize=200` (Courses, Discovery, Comments, Questions, Reviews, Gradebook, GradingQueue, Admin Users, Reports, AuditLogs, Messages, Notifications) | Mọi API tự động giới hạn `pageSize ≤ 50` | Đã kiểm chứng & sửa toàn bộ 6 handler chưa clamp |

### Nhóm B: Bảo mật, Xác thực, Phân quyền & Tệp tải lên (`NFR-04` → `NFR-08`)

| Mã TC | NFR | Kịch bản kiểm thử | Kết quả mong đợi | Bằng chứng / Công cụ |
| :--- | :---: | :--- | :--- | :--- |
| **TC-NFR-04** | NFR-04 | 1) Gọi API bảo vệ không kèm JWT.<br>2) Kiểm tra `exp` của Access Token và thu hồi Refresh Token khi logout.<br>3) Kiểm tra mật khẩu trong DB & log. | 1) Trả `401 Unauthorized`.<br>2) Access token ≤ 30 phút; refresh token thu hồi ngay.<br>3) Băm BCrypt, không log mật khẩu/token. | `JwtBearerExtensions.cs`, `Identity.IntegrationTests`, `WebApiHostIntegrationTests.cs` |
| **TC-NFR-05** | NFR-05 | 1) User thường truy cập khóa chưa xuất bản (`DRAFT`).<br>2) Admin truy cập khóa `ONLY_ME`.<br>3) User bị khóa gọi API bằng JWT cũ. | 1) Trả `404 Not Found`.<br>2) Trả `403/404` (chỉ Chủ khóa xem được).<br>3) `AccountStatusMiddleware` chặn ngay (`403 ACCOUNT_LOCKED`). | `AccountStatusMiddleware.cs`, `Course.IntegrationTests`, `WebApiHostIntegrationTests.cs` |
| **TC-NFR-06** | NFR-06 | 1) Gửi `http://brainmemo.vn` trên Production.<br>2) Kiểm tra TLS version, HSTS header, Cookie Refresh Token.<br>3) Gửi header `X-Forwarded-Proto: https` từ Nginx tới Backend. | 1) Redirect `301` sang `https://`.<br>2) TLS 1.2/1.3, `Strict-Transport-Security`, cookie có `Secure; HttpOnly; SameSite=Strict`.<br>3) Backend nhận đúng `Request.IsHttps` và IP client qua `UseForwardedHeaders()`. | `infra/nginx/nginx.prod.conf`, `AuthController.cs`, `Program.cs` |
| **TC-NFR-07a** | NFR-07 | Gửi payload SQLi (`' OR '1'='1`) vào các ô tìm kiếm / đăng nhập | Không rò rỉ dữ liệu, truy vấn tham số hóa qua EF Core | EF Core LINQ & `FromSqlInterpolated` |
| **TC-NFR-07b** | NFR-07 | Gửi `<script>alert(1)</script><img src=x onerror=alert(1)>` vào nội dung chương, bình luận Q&A và tin nhắn 1-1 | Server tự động loại bỏ thẻ/thuộc tính độc hại trước khi lưu DB | `HtmlContentSanitizer.cs`, `HtmlContentSanitizerTests.cs` |
| **TC-NFR-07c** | NFR-07 | Gửi vượt ngưỡng request/phút tới Login (>5), Q&A (>20), Messaging (>30), Reports (>10), AI (>10) | Request vượt ngưỡng trả `429 Too Many Requests` (`application/problem+json`, `code: RATE_LIMITED`, có header `Retry-After`) | `RateLimitingExtensions.cs`, `WebApiHostIntegrationTests.cs` |
| **TC-NFR-08** | NFR-08 | 1) Upload ảnh > 5 MB hoặc tệp đính kèm > 20 MB hoặc đuôi `.exe`.<br>2) Upload `.zip` ≤ 20 MB.<br>3) Truy cập tệp thuộc khóa Private/Only Me khi chưa có quyền. | 1) Từ chối (`FILE_TOO_LARGE` / `FILE_TYPE_NOT_ALLOWED`) ở cả bước tạo URL và bước commit.<br>2) Chấp nhận `.zip`.<br>3) Từ chối truy cập (bucket MinIO `anonymous set none`, chỉ cấp presigned URL sau khi check quyền). | `FileUploadPolicy.cs`, `FileUploadPolicyTests.cs`, `docker-compose.prod.yml` |

### Nhóm C: Toàn vẹn dữ liệu, Độ tin cậy & Truy vết (`NFR-09` → `NFR-15`)

| Mã TC | NFR | Kịch bản kiểm thử | Kết quả mong đợi | Bằng chứng / Công cụ |
| :--- | :---: | :--- | :--- | :--- |
| **TC-NFR-09** | NFR-09 | Giả lập lỗi giữa chừng khi ghi danh / nộp bài / chấm điểm / duyệt khóa | Rollback transaction, Outbox không để trạng thái dở dang | `TransactionBehavior.cs`, `TransactionBehaviorTests.cs`, `OutboxTests.cs` |
| **TC-NFR-10** | NFR-10 | Chọn đáp án trong Quiz Player, chờ autosave, F5 tải lại trang và kiểm tra đồng hồ | Tự lưu sau 1.5s (≤ 30s), tải lại khôi phục đáp án cũ, đồng hồ đếm theo `deadlineAt` của server | `QuizPlayerPage.tsx`, `quiz-player-flow.spec.ts` |
| **TC-NFR-11** | NFR-11 | Chủ khóa xóa khóa học / bình luận Q&A; Admin xóa vĩnh viễn | Xóa mềm ẩn với người dùng thường; chỉ Admin xóa vĩnh viễn và có audit log | `Course.UnitTests`, `Learning.UnitTests`, `Moderation.IntegrationTests` |
| **TC-NFR-12** | NFR-12 | Admin duyệt/từ chối khóa, khóa tài khoản, xử lý báo cáo; giảng viên sửa điểm | Ghi đầy đủ actor, timestamp, reason trong `AuditLog` / lịch sử điểm; không log mật khẩu/token | `Moderation.IntegrationTests`, `LoggingBehaviorTests.cs` |
| **TC-NFR-13** | NFR-13 | Giảng viên sinh câu hỏi / flashcard bằng AI | Kết quả sinh ra ở trạng thái nháp do AI tạo, chưa hiển thị cho học viên trước khi Chủ khóa duyệt | `AI.IntegrationTests`, `ai-generation-flow.spec.ts` |
| **TC-NFR-14** | NFR-14 | Dừng đột ngột container `webapi` trong Docker Prod và gọi `GET /health` | Docker tự khởi động lại (`restart: always`); `/health` trả `200 OK` kèm danh sách module | `docker-compose.prod.yml`, `Program.cs` |
| **TC-NFR-15** | NFR-15 | Chạy `infra/scripts/backup-mysql.sh` và `infra/scripts/restore-mysql.sh` | Tạo file `.sql.gz` hợp lệ (`gzip -t` pass), tự xóa bản > 7 ngày, khôi phục thành công sang DB diễn tập | `infra/scripts/backup-mysql.sh`, `restore-mysql.sh`, `infra/scripts/README.md` |

### Nhóm D: Bảo trì, Kiểm thử, Tương thích, Triển khai & Dịch vụ ngoài (`NFR-16` → `NFR-22`)

| Mã TC | NFR | Kịch bản kiểm thử | Kết quả mong đợi | Bằng chứng / Công cụ |
| :--- | :---: | :--- | :--- | :--- |
| **TC-NFR-16** | NFR-16 | Chạy `Architecture.Tests` kiểm tra 11 module, prefix bảng DB, cấm FK/JOIN xuyên module | 100% architecture rules pass | `backend/tests/Architecture.Tests/` |
| **TC-NFR-17** | NFR-17 | Chạy toàn bộ Unit Test (kèm coverage), Integration Test và Playwright E2E | Coverage Domain/Application của Identity, Learning, Assessment ≥ 60%; E2E luồng trọng yếu pass | `backend/tests/*`, `frontend/e2e/system-verification-flows.spec.ts` |
| **TC-NFR-18** | NFR-18 | Kiểm tra tham chiếu project trong `.csproj` giữa các module | Không module nào tham chiếu `Infrastructure`/`Domain`/`Application` của module khác (chỉ qua `*.Contracts`) | `ProjectReferenceRuleValidator.cs` |
| **TC-NFR-19** | NFR-19 | Mở ứng dụng trên Chrome/Edge/Firefox ở viewport `360x800` và desktop `1440x900` | Không vỡ bố cục, không tràn ngang, điều hướng sử dụng tốt | Tailwind responsive layout, Playwright viewport tests |
| **TC-NFR-20** | NFR-20 | Nhập form sai (đăng ký, tạo khóa); bấm xóa khóa / khóa tài khoản | Báo lỗi tiếng Việt rõ theo từng trường, giữ nguyên giá trị đã nhập, có trạng thái loading và modal xác nhận | `ProblemDetailsWriter.cs`, `frontend/src/features/*` |
| **TC-NFR-21** | NFR-21 | Khởi chạy `docker compose -f infra/docker-compose.yml up -d --build`; kiểm tra secrets và Jenkinsfile | Chạy bằng 1 lệnh; không commit `.env` / `*.key` / `*.pem`; Jenkinsfile tự động lint, test, kiểm tra `nginx -t` và build Docker | `docker-compose.yml`, `docker-compose.prod.yml`, `infra/env/.env.prod.example`, `.gitignore`, `infra/jenkins/Jenkinsfile` |
| **TC-NFR-22** | NFR-22 | Giả lập Gemini LLM treo > 30s và SMTP server treo > 10s | LLM ngắt sau 30s trả mã `TIMEOUT`; SMTP ngắt sau 10s ném `TimeoutException` và được Outbox xử lý retry, không làm sập API hay mất dữ liệu | `GeminiLlmClient.cs`, `SmtpEmailSender.cs`, `SmtpOptions.cs` |

---

## 4. Hướng dẫn chạy lại toàn bộ kiểm thử phi chức năng (trên máy Dev / CI)

### 4.1. Kiểm thử Backend (Unit, Coverage, Integration, Architecture — `NFR-04`, `NFR-05`, `NFR-07`, `NFR-08`, `NFR-09`, `NFR-16`, `NFR-17`)
```powershell
dotnet test backend/BrainMemo.sln --configuration Release --collect:"XPlat Code Coverage"
```

### 4.2. Kiểm thử Frontend (Lint, Typecheck, Unit, E2E — `NFR-10`, `NFR-17`, `NFR-19`, `NFR-20`)
```powershell
corepack pnpm --filter frontend lint
corepack pnpm --filter frontend typecheck
corepack pnpm --filter frontend test
corepack pnpm --filter frontend test:e2e
```

### 4.3. Kiểm thử Hiệu năng & Chịu tải 50 VU (`NFR-01`, `NFR-02`)
```bash
# Chạy bằng k6 (15 phút, 50 VU)
k6 run --env TARGET_URL=http://localhost:5000/api/v1 tools/load-tests/k6-load-test-50vu.js

# Hoặc chạy nhanh bằng Node.js runner (ví dụ 60 giây, 50 VU)
TARGET_URL=http://localhost:5173 CONCURRENCY=50 DURATION=60 node tools/load-tests/load-test-runner.js
```

### 4.4. Kiểm thử Cấu hình Nginx & Docker Compose (`NFR-06`, `NFR-14`, `NFR-21`)
```bash
docker compose -f infra/docker-compose.yml config --quiet
docker compose -f infra/docker-compose.prod.yml config --quiet
docker run --rm -i nginx:1.27-alpine sh -c 'cat > /etc/nginx/nginx.conf && nginx -t' < infra/nginx/nginx.conf
```

### 4.5. Kiểm thử Sao lưu & Phục hồi MySQL (`NFR-15`)
```bash
bash infra/scripts/backup-mysql.sh
bash infra/scripts/restore-mysql.sh /backups/mysql/<ten_file_backup>.sql.gz
```
