# Architecture Map — `vparking-cms-frontend-develop`

> **Mục đích:** Bản đồ điều hướng kiến trúc cho repo production **CMS Frontend**. Dùng để đối chiếu triển khai của đội dev với wireframe/prototype và chạy kiểm thử giao diện (Vitest / local demo / UI flow).
> **Cập nhật khi tải lại repo:** Repo hiện được tải thủ công (không có `.git`). Khi tải snapshot mới, cần quét lại và cập nhật file này.

## Thông tin Snapshot
- **Đường dẫn thực tế:** `c:\Users\LENOVO\Desktop\vparking-cms-frontend-develop\vparking-cms-frontend-develop\` *(lưu ý có 1 cấp thư mục lồng cùng tên)*
- **Loại snapshot:** Manual download (không có `.git`), timestamp snapshot `2026-12-07 09:57` (bổ sung **Sửa/Xoá lô & thẻ nhập nhầm** theo `feature/card-stock-correction` và màn **Báo mất thẻ tại làn** `/lane-lost-cards`), quét ngày `2026-12-07`
- **Package / Version (`package.json`):** `vparking-cms-frontend` `0.1.0`, Node `>=24`, Package manager **Yarn v1** (`yarn.lock`)

---

## 1. Tech Stack & Lệnh vận hành

| Thành phần | Công nghệ / Chi tiết |
| :--- | :--- |
| **Core & Build** | React `18.3`, TypeScript `5.9` (`strict: true`, alias `@/* -> ./src/*`), Vite `5.4` (SWC, `vite-tsconfig-paths`, `vite-plugin-svgr`) |
| **Routing** | `react-router-dom` `7.18` (`createBrowserRouter` + `RouterProvider`) |
| **UI & Styling** | Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui (`new-york`) + Radix UI, `lucide-react`, `sonner` (bọc qua `vpToast`), `cmdk`, `react-day-picker`, `@dnd-kit/*`, `react-qr-code` |
| **State & Data** | `@tanstack/react-query` `5.103`, `zustand` `4.5` (có `persist`), `@tanstack/react-table` `8.21`, `@tanstack/react-virtual` `3.13` |
| **HTTP & Realtime** | `axios` `1.20`, `@stomp/stompjs` + `sockjs-client` (thông báo tiến trình import/export nền) |
| **Form & i18n** | `react-hook-form` `7.88` + `zod` `3.25`, `i18next` + `react-i18next`, `dayjs`, `lodash` |
| **Test & Lint** | Vitest `3.2` + Testing Library (`jsdom`, **492** test files), ESLint `8.57`, Prettier `3.9`, Husky + lint-staged. *(Chưa có Playwright/Cypress trong repo)* |

**Lệnh chạy chính (chạy trong thư mục lồng chứa `package.json`):**
- Dev server (port `8686`): `yarn dev` (`--mode dev`), `yarn dev:uat`, `yarn dev:prod`
- Build & Preview: `yarn build` (`tsc -b && vite build`), `yarn build:uat`, `yarn build:prod`, `yarn preview`
- Kiểm thử & chất lượng: `yarn test` (`vitest run`), `yarn test:watch`, `yarn typecheck`, `yarn lint`, `yarn format:check`, `yarn validate`

---

## 2. Cấu trúc thư mục chính

Gốc mã nguồn nằm tại `vparking-cms-frontend-develop\vparking-cms-frontend-develop\`:

- `.claude/` & `docs/common-rules.md` — Bộ tài liệu chuẩn kỹ thuật FE của đội dev (`01-tong-quan-stack.md` .. `19-bai-hoc-sua-loi-component-dung-chung.md`)
- `public/config.js` — Runtime config (`window.__APP_CONFIG__`) sinh tự động qua `docker-entrypoint.sh` khi deploy container (Nginx port `8080`)
- `src/routes/` — `index.tsx` (router chính), `app-navigation.ts` (**nguồn sự thật duy nhất** cho route, breadcrumb và `functionCode`), `routes-params.ts`, `sidebar-menu.ts`, `lazy-page.tsx`
- `src/layouts/` — Chuỗi guard: `AuthLayout.tsx` → `LotAccessLayout.tsx` → `RouteAccessLayout.tsx` → `AppLayout.tsx` (`AppSidebar.tsx`, `AppBreadcrumb.tsx`)
- `src/pages/` — **85 thư mục page** lazy-loaded
- `src/features/` — Module UI & logic domain dùng chéo page (`Card/` gồm `CardBatchEdit/`, `CardDelete/`, `CardIntake/`, `CardStockPicker/`, `CardStatTiles/`, `CardLifecycleActions/`, `CardReport/`, `CardSubscription/`, `Dashboard/`, `Vehicle/`, `VehicleException/`, `VehicleHistory/`, `Voucher/`, `Transfer/`, `Profile/`, `NoLotAccess/`)
- `src/services/` — **44 thư mục service** theo quy ước `<domain>_{types,endpoints,api,queries}.ts`, cùng `api_config.ts`, `{central,edge,iam}_helpers.ts`, `{central,iam}_error_codes.ts`
- `src/components/` — `ui/` (shadcn/Radix primitives) và bộ Design System `VP*` (`VPTable`, `VPGroupedTable`, `VPFilterSheet`, `VPFormPage`, `VPFormModal`, `VPReportBlock`, `VPStatCards`, `VP{Bar,Donut,Line}Chart`, `VPStatusBadge`, `VPAuditHistory`, `VPForm*`)
- `src/stores/` — `auth.store.ts` (`localStorage: 'vparking-auth'`), `theme.store.ts` (`'vparking-theme'`), `transfer.store.ts`
- `src/config/`, `src/constants/`, `src/hooks/`, `src/locales/{vi,en}/`, `src/styles/app.css`, `src/test/`, `src/utils/` *(Lưu ý: thư mục `src/demo/` của snapshot cũ không có trong bản tải ngày `2026-12-04`)*

---

## 3. Bản đồ Routes & Màn hình (`src/routes/app-navigation.ts`)

> Sidebar hiển thị/thứ tự/nhãn lấy động từ `GET /iam/v0/me/menu`, nhưng định tuyến và quyền kiểm soát màn hình đối chiếu tại `src/routes/app-navigation.ts`.

### A. Trọng tâm Quản lý Thẻ xe & Báo cáo Thẻ (`group.cms_card`, `group.cms_report`)
| Route | Function Code | Page (`src/pages/...`) | Ghi chú nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `/card-reports` | `parking.card_reports` | `CardReportPage` | **Báo cáo quản lý thẻ CMS114** (4 summary tiles, Biến động / Cơ cấu / Cảnh báo, xuất Excel, link sang `/card-lookup`) |
| `/card-reports/cards/:id` | `parking.card_reports` | `CardReportCardDetailPage` | Chi tiết snapshot thẻ tại mốc `?at=` |
| `/cards` (+ `/create`, `/:id`) | `parking.cards` | `CardPage`, `CardCreatePage`, `CardEditPage` | Quản lý danh sách thẻ xe; hỗ trợ sửa số thẻ & xoá thẻ nhập nhầm khi ở trạng thái `IN_STOCK` (`feature/card-stock-correction`), hỗ trợ `returnTo` từ chi tiết lô và tra cứu thẻ |
| `/card-stocks` | `parking.card_stocks` | `CardStockPage` | Tồn kho thẻ theo bãi |
| `/card-batches` (+ `/:id`) | `parking.card_batches` | `CardBatchPage`, `CardBatchDetailPage` | **Nhập & giao thẻ (`PARKING-3383`) — Tab "Lô nhập kho"**: gộp menu với `parking.card_handovers` qua `MENU_MERGED_INTO` (`sidebar-menu.ts`) & `CardIntakeTabs`; nhập Excel 5 cột / nhập trực tiếp nhiều kho bãi (`allocations`), hiển thị 4 cột `counts`, bổ sung **Sửa lô (`PUT /card-batches/{id}`)** và **Xoá lô nhập nhầm (`DELETE /card-batches/{id}`)** khi thẻ còn `IN_STOCK`; chi tiết lô có nút sửa/xoá từng thẻ, lọc trạng thái, `Phiếu giao của lô` và `Giao thẻ vãng lai` |
| `/card-handovers` (+ `/create`, `/:id`) | `parking.card_handovers` | `CardHandoverPage`, `CardHandoverCreatePage`, `CardHandoverDetailPage` | **Nhập & giao thẻ (`PARKING-3383`) — Tab "Phiếu giao bàn thẻ"**: ẩn khỏi sidebar khi user có cả `card_batches`, hỗ trợ mở từ lô (`?batchId=`) khóa bãi + điền sẵn thẻ Trong kho của lô (`Chọn hết N thẻ của lô`, `Bỏ hết` xác nhận khi ≥10 thẻ), bỏ trần 1.000 mã |
| `/card-lookup` (+ `/:id`) | `parking.card_lookup` | `CardLookupPage`, `CardLookupDetailPage` | Tra cứu thẻ (`CURRENT`/`DAY`/`MOVEMENT`) + modal khóa/mở/thu hồi + nút Sửa thẻ (`/cards/:id`) & Xoá thẻ nhập nhầm (`DELETE /cards/{id}`) khi thẻ còn `IN_STOCK` |
| `/lost-cards` | `parking.lost_cards` | `LostCardPage` | Biên bản mất / hỏng thẻ |
| `/card-report-params` | `parking.card_report_params` | `CardReportParamPage` | Cấu hình ngưỡng báo cáo thẻ + lịch sử thay đổi |
| `/lane-lost-cards` | `parking.lane_lost_cards` | `LaneLostCardPage` | **Mới (`06/12`):** Báo mất thẻ tại làn (Central `GET /v0/lostcards` proxy xuống edge từng bãi) — màn một bãi, chỉ xem, liên kết sang chi tiết lượt gửi `/vehicle-histories/:id` |

*(Lưu ý: `src/pages/CardReportCardsPage` đã bị gỡ khỏi repo, thay bằng `/card-lookup` và `/card-reports/cards/:id`; `ParkingLotTransferPage` ẩn/hiện theo cờ `PARKING_LOT_TRANSFER_ENABLED`.)*

### B. Báo cáo khác, Thuê bao, Khách hàng, Voucher & Vận hành
| Nhóm | Routes chính | Pages (`src/pages/...`) |
| :--- | :--- | :--- |
| **Auth & Profile** | `/login`, `/sso/callback`, `/account-info` | `LoginPage`, `SsoCallbackPage`, `ProfilePage` |
| **Tổng quan & VinFast** | `/`, `/manual-ops/:code`, `/vinfast-vehicles` | `DashboardPage`, `ManualOpsDetailPage`, `VinfastVehiclePage` |
| **Báo cáo & Giám sát** | `/revenue-summary`, `/vehicle-histories` (+ `/:id`), `/alerts` (+ `/:id`), `/vehicle-exceptions` (+ `/create`, `/:id`) | `RevenueSummaryPage`, `VehicleHistory*Page`, `VehicleAlert*Page`, `VehicleException*Page` |
| **Thuê bao & VIP** | `/subscribers` (+ `/create`, `/:id`), `/subscriptions` (+ `/create`, `/:id`) | `Subscriber*Page`, `CardSubscription*Page` |
| **Khách hàng & Xe** | `/customers` (+ `/create`, `/:id`), `/vehicle-companies`, `/vehicles`, `/blacklists` (+ `/create`, `/:id`) | `Customer*Page`, `VehicleCompanyPage`, `VehiclePage`, `Blacklist*Page` |
| **Voucher** | `/voucher-sources` (+ `/create`, `/:id`), `/voucher-merchants` (+ `/create`, `/:id`), `/voucher-histories`, `/voucher-reports` | `VoucherSource*Page`, `VoucherMerchant*Page`, `VoucherHistoryPage`, `VoucherReportPage` |
| **Dịch vụ & Thiết bị** | `/services` (+ `/create`, `/:id`), `/device-catalog`, `/device-monitor`, `/device-alerts` | `Service*Page`, `DeviceCatalogPage`, `DeviceMonitorPage`, `DeviceAlertPage` |
| **Cấu hình & Hạ tầng** | `/roles`, `/accounts`, `/account-groups`, `/auth-rules`, `/companies`, `/parking-lots` (+ `/floors/*`), `/lanes`, `/edges` (`?tab=`), `/reservation-configs`, `/locations` | `Role*`, `Account*`, `AuthRulePage`, `Company*`, `ParkingLot*`, `Lane*`, `EdgeManagementPage`, `ReservationConfig*`, `LocationPage` |

**Redirects kế thừa (`APP_REDIRECTS`):** `/card-subscriptions` → `/subscriptions`, `/card-subscriptions/create` → `/subscriptions/create`, `/message-route-rules` → `/edges?tab=routeRules`.
**Chưa có route/page (placeholder):** `parking.guests`, `parking.audit_logs`.

---

## 4. Tầng API, State & Phân quyền

- **HTTP Client (`src/utils/http.ts`):** Singleton Axios (`baseURL: APP_CONFIG.apiHost`, `timeout: 30_000`), tự gắn `Authorization: Bearer` và `Accept-Language`. Khi gặp `401`, dùng khóa đa tab `navigator.locks('vparking-refresh-token')` + `POST /iam/v0/auth/refresh`, chỉ logout khi nhận `400/401/403`.
- **API Prefixes (`src/services/api_config.ts`, mặc định `v0`):**
  - `/iam/v0` — Auth, profile/menu/scopes (`/me`), account, role, company
  - `/central/v0` — Toàn bộ API Central (envelope `{ code, message, data, errors }`, phân trang 1-based, array params `indexes: null`) và các API proxy sang Edge (`/dashboard/**`, `/histories/**`, `/alerts/**`, `/libraries/download/{id}` kèm `?parkingLotId=...`)
  - `/storage/v0` & `/notification/v0` — Tải file export/import bất đồng bộ + WebSocket STOMP `/notification/v0/websocket` (topic `/topic/notification`, state lưu tại `transfer.store.ts`)
  - `/parking-api/v0` — Prefix cũ còn dùng ở `organization_endpoints.ts`
- **Services nhóm Thẻ & Báo cáo (`src/services/`):**
  - `card-report/` → `/central/v0/card-reports/{status,movement,composition,alerts,cards/:id,export}`
  - `card-report-param/` → `/central/v0/card-report-params`, `/history`
  - `card-lifecycle/` → `/central/v0/cards/search`, `/events`, `/{lock,unlock,recall,change-kind}`, `/card-stocks/summary`
  - `card/`, `card-batch/` (có thêm `PUT`/`DELETE /{id}`), `card-handover/`, `card-incident/`, `card-subscription/`, `lane-lost-card/` (`/central/v0/lostcards` proxy edge)
- **Chuỗi bảo vệ route (`src/layouts/`):** `AuthLayout` (token) → `LotAccessLayout` (`meQueries.profile` + `meQueries.scopes`, trống bãi sẽ hiện `NoLotAccessScreen`) → `RouteAccessLayout` (`meQueries.menu` + `meQueries.permissions`, thiếu quyền hiện `VPForbiddenPage` 403 hoặc fallback từ `/` về trang đầu tiên được cấp).

---

## 5. Kiểm thử UI, Local Demo & Quy ước cần biết

- **Vitest (`vite.config.ts`):** 492 file `src/**/*.test.{ts,tsx}`, setup tại `src/test/setup.ts`, helper render/router/permission tại `src/test/`.
- **Chạy kiểm thử UI cục bộ không cần backend thật:** Vì snapshot không còn `src/demo/`, có thể chạy Vite với `API_TARGET` trỏ sang mock HTTP server cục bộ (không chỉnh sửa mã nguồn repo production).
- **Cấu hình runtime vs local (`src/config/app.config.ts` & `vite.config.ts`):**
  - Production build (`yarn build`) **chỉ** đọc `window.__APP_CONFIG__` (`public/config.js`), không fallback về `VITE_*`.
  - Local dev proxy `/api` (WebSocket enabled) chỉ bật khi khai báo biến môi trường `API_TARGET`; nếu không, request gọi thẳng `VITE_API_HOST`.
- **Quy ước cứng của repo FE:** Dùng `vpToast` (không dùng trực tiếp `sonner`), dùng `useFormDirty` + `useUnsavedChangesGuard` (không đọc trực tiếp RHF `formState.isDirty`), sort mặc định `updatedAt,desc`, không import barrel `@/components` hay `@/hooks` trong `routes/index.tsx` và layouts.
