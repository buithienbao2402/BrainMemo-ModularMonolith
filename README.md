# BrainMemo — Nền tảng học tập & đánh giá trực tuyến

🌐 **Website chính thức:** [https://brainmemo.id.vn](https://brainmemo.id.vn)

## Giới thiệu

**BrainMemo** là nền tảng quản lý học tập trực tuyến (LMS) theo kiến trúc **Modular Monolith**, cho phép giảng viên và người dùng tự do xây dựng khóa học, biên tập học liệu đa phương tiện, tạo ngân hàng câu hỏi đa dạng, tổ chức kiểm tra đánh giá theo chuẩn đầu ra và học tập chủ động với Flashcard.

## Tính năng nổi bật

- **Trình soạn thảo chương hiện đại (Block Editor):** Hỗ trợ Rich Text, Markdown, Hình ảnh, Video, Âm thanh, Tệp đính kèm, Bộ thẻ nhớ (**Flashcard** có chế độ Chỉnh sửa/Xem trước & nhập CSV), **Câu hỏi thực hành** (7 dạng: Trắc nghiệm 1/nhiều đáp án, Đúng/Sai, Điền khuyết `{{...}}`, Ghép cặp + Distractors, Tự luận ngắn, Tự luận dài), **Bài tập** (rich text, preset hạn nộp, liên kết CLO) và **Bài kiểm tra** (cấu hình toàn màn hình 3 tab: Thông tin, Câu hỏi, Chuẩn đầu ra & ngoại lệ).
- **Trình học tập & Thi trực tuyến (Learning & Quiz Player):** Đọc chương liền mạch, kiểm tra đáp án câu hỏi thực hành tức thì, theo dõi lịch sử & điểm hiện tại của bài kiểm tra; phòng thi tập trung toàn màn hình với đồng hồ đếm ngược có thể ẩn/hiện ở góc màn hình, điều hướng câu hỏi, lưu nháp cục bộ (`localStorage`) khi mất mạng và 3 hộp thoại nghiệp vụ (Xác nhận nộp bài, Hết giờ tự động nộp, Cảnh báo mất kết nối).
- **Đánh giá năng lực theo chuẩn đầu ra (CLO/PLO — AUN-QA):** Ánh xạ trọng số bài tập và bài kiểm tra vào chuẩn đầu ra của khóa học và chương trình đào tạo.
- **Tạo nội dung bằng AI:** Giao diện 2 cột cho phép chọn nhiều chương làm ngữ cảnh đầu vào kết hợp prompt tùy chỉnh để sinh tự động câu hỏi (đủ dạng) hoặc Flashcard, xem trước kết quả và chèn thẳng vào chương hoặc Ngân hàng câu hỏi.
- **Kiểm duyệt & Cộng đồng:** Quản lý khóa học công khai/riêng tư/passcode, bình luận, đánh giá, đề cử khóa học và hệ thống xử lý báo cáo vi phạm.

## Kiến trúc & Công nghệ sử dụng

- **Kiến trúc:** Modular Monolith + Layered Architecture (`Identity`, `Profile`, `Course`, `Content`, `Learning`, `Assessment`, `Discovery`, `Notification`, `Messaging`, `Moderation`, `AI`) giao tiếp liên module qua Project Contracts & Outbox/MediatR.

| Thành phần | Công nghệ |
|---|---|
| Backend | C# .NET 9 (ASP.NET Core, Entity Framework Core, MediatR) |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, shadcn/ui |
| Database | MySQL 8 |
| Storage | MinIO / Cloudflare R2 (S3-compatible) |
| Testing | xUnit (.NET), Vitest + React Testing Library + MSW (Frontend), Playwright |
| Infra / Deploy | Docker Compose, Nginx, Cloudflare DNS & SSL |

---

## Cấu trúc Monorepo

Chi tiết quy ước cây thư mục và luật phụ thuộc xem tại [docs/REPO_STRUCTURE.md](docs/REPO_STRUCTURE.md).

```text
BrainMemo-ModularMonolith/
├─ AGENT.md               # Quy ước phát triển cho repo
├─ .editorconfig          # Quy chuẩn format code
├─ backend/               # Solution .NET 9 Modular Monolith + Unit/Integration/Architecture Tests
│  ├─ src/
│  │  ├─ BuildingBlocks/  # SharedKernel, Abstractions, Infrastructure
│  │  ├─ Host/            # BrainMemo.WebApi
│  │  └─ Modules/         # Identity, Profile, Course, Content, Learning, Assessment, AI, ...
│  └─ tests/              # UnitTests, IntegrationTests, Architecture.Tests
├─ frontend/              # React + TypeScript + Vite + Vitest + Playwright
├─ db/                    # schema.sql, migrations/ (SQL idempotent) và seed/
├─ openapi/               # Hợp đồng OpenAPI theo module & openapi.yaml
├─ contracts/             # Đặc tả Contract C# & Integration Events
├─ docs/                  # Tài liệu thiết kế, đặc tả & quyết định kiến trúc
├─ infra/                 # Docker Compose, Nginx, cấu hình môi trường
└─ tools/                 # Script tiện ích (bundle/lint OpenAPI)
```

---

## Hướng dẫn chạy (Local Development)

### 1. Yêu cầu môi trường

- [.NET SDK 9](https://dotnet.microsoft.com/)
- [Node.js](https://nodejs.org/) ≥ 20 và `pnpm`
- [Docker](https://www.docker.com/) & Docker Compose

### 2. Khởi chạy hạ tầng dịch vụ (MySQL, MinIO, Mailpit)

```bash
docker compose -f infra/docker-compose.dev.yml up -d
```

- Nạp schema khởi tạo từ `db/schema.sql` (nếu tạo mới DB từ đầu) và dữ liệu mẫu trong `db/seed/`.
- Nếu nâng cấp DB đã có sẵn, chạy các script SQL idempotent trong `db/migrations/`.

### 3. Chạy Backend (.NET WebApi)

```bash
dotnet restore backend/BrainMemo.sln
dotnet build backend/BrainMemo.sln
dotnet run --project backend/src/Host/BrainMemo.WebApi/BrainMemo.WebApi.csproj
```

- Health check: `GET /health`
- Swagger UI (Development): `/swagger`

### 4. Chạy Frontend (React + Vite)

```bash
pnpm install
pnpm --filter frontend dev
```

*(Tùy chọn)* Nếu muốn chạy frontend ở chế độ mock không cần backend, cấu hình trong `frontend/.env.local`:

```env
VITE_API_BASE_URL=/api/v1
VITE_USE_MOCK=true
```

---

## Kiểm thử

- **Backend:**
  ```bash
  dotnet test backend/BrainMemo.sln
  ```
- **Frontend (Typecheck & Vitest):**
  ```bash
  pnpm --filter frontend exec tsc -b --noEmit
  pnpm --filter frontend exec vitest run src/features/<tên-feature>
  ```

---

## Tài liệu tham khảo

- Quy ước làm việc: [AGENT.md](AGENT.md)
- Quyết định kiến trúc: [docs/DECISIONS.md](docs/DECISIONS.md)
- Đặc tả gốc: [docs/spec/](docs/spec/)
- Website triển khai: [https://brainmemo.id.vn](https://brainmemo.id.vn)
