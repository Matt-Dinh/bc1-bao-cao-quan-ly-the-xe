# Architecture Map — `vparking_central_server-develop`

> **Mục đích:** Bản đồ điều hướng kiến trúc cho repo production **CMS Central Server**. Dùng để định vị nhanh module, API, bảng DB và luồng đồng bộ trước khi đọc code thật.
> **Cập nhật khi tải lại repo:** Repo hiện được tải thủ công (không có `.git`). Khi tải snapshot mới, cần quét lại và cập nhật file này.

## Thông tin Snapshot
- **Đường dẫn thực tế:** `c:\Users\LENOVO\Desktop\vparking_central_server-develop\vparking_central_server-develop\` *(lưu ý có 1 cấp thư mục lồng cùng tên)*
- **Loại snapshot:** Manual download (không có `.git`), timestamp snapshot gần nhất `2026-12-02 10:07`, quét ngày `2026-12-03`
- **Artifact / Version (`pom.xml`):** `tech.vinsmartfuture.vparking:vparking-central-server` `1.0.0`, `vparking-common` `1.9.2`
- **Base API context path:** `/api/central`

---

## 1. Tech Stack & Lệnh vận hành

| Thành phần | Công nghệ / Chi tiết |
| :--- | :--- |
| **Runtime & Framework** | Java 25, Spring Boot `4.2.0` (`webmvc`, Virtual Threads enabled), MapStruct `1.6.3`, Lombok |
| **Database & Migration** | PostgreSQL 18 (schema mặc định `central`), Spring Data JPA (`ddl-auto: none`, `open-in-view: false`), Flyway `V1`–`V33` |
| **Auth & Cache** | OAuth2 Resource Server JWT (`IAM_BASE_URL/v0/.well-known/jwks.json`), `vparking-common-security` (`@RequirePermission`, `@RequireSystemAdmin`, `@PublicEndpoint`), Redis đọc quyền & revoked token từ IAM |
| **Sync & Scheduler** | `vparking-common-sync`, Kafka (Edge → Central: `parking.center.inbox.v1` / DLQ `parking.center.dlq.v1`), HTTP Push + Outbox `sync_outbox` (Central → Edge), ShedLock (`shedlock`) |
| **Export & Observability** | Apache POI `5.5.1` (Excel/CSV), OpenPDF `3.0.6` + ZXing `3.5.4` (PDF + QR), `vparking-common-audit`, Swagger UI (`springdoc`), Actuator + Prometheus + OpenTelemetry |

**Lệnh chạy & build chính (tại thư mục chứa `pom.xml`):**
- Khởi chạy hạ tầng local (Postgres `5434` + WireMock `8089`): `docker compose up -d --wait`
- Build JAR: `mvn -B -DskipTests package`
- Chạy test + JaCoCo: `mvn test`
- Chạy app local: `java -jar target/vparking-central-server-1.0.0-exec.jar --spring.profiles.active=local` *(thêm `--spring.kafka.listener.auto-startup=false` nếu chưa chạy Kafka)*

---

## 2. Cấu trúc thư mục chính

Gốc mã nguồn nằm tại `vparking_central_server-develop\vparking_central_server-develop\`:

- `docs/` — Spec nghiệp vụ & kỹ thuật có sẵn ngay trong repo (rất hữu ích khi đối chiếu):
  - `docs/card-report-cms114.md` — Spec chi tiết vòng đời thẻ & báo cáo CMS114
  - `docs/fe-quan-ly-the-v2.md`, `docs/fe-tra-cuu-the.md`, `docs/fe-quan-ly-edge.md` — Tài liệu tích hợp FE
  - `docs/erd.md` — ERD và quy ước phân tách dữ liệu `[T]` (company) / `[L]` (parking lot)
  - `docs/api-migration.md` — Mapping API từ parking 3.0 → 4.0
  - `docs/sync/*.md` — 11 tài liệu payload sync Central ↔ Edge
- `src/main/java/tech/vinsmartfuture/vparking/central/`:
  - `CentralApplication.java` — Entrypoint ứng dụng
  - `common/` — Thành phần dùng chung không phụ thuộc feature (`BaseEntity`, `VehicleType`, `excel/`, `security/Permissions.java`, `security/ParkingLotRights.java`, `sql/`, `client/{ac,coms,notification,storage}/`, `async/`, `AuditLogConfiguration.java`)
  - `feature/` — **25 feature packages** tổ chức theo package-by-feature (`controller/`, `service/`, `repository/`, `entity/`, `mapper/`, `dto/`, `sync/`, `exception/`)
- `src/main/resources/`:
  - `application.yml`, `application-local.yml`, `application-dev.yml`
  - `db/migration/V1__*.sql` .. `V33__*.sql`, `db/init/00-roles.sql`, `db/seed/`
  - `permissions/catalogue.json` (35 permission functions)
  - `i18n/central/messages*.properties`, `fonts/Times_New_Roman*.ttf`
- `src/test/java/tech/vinsmartfuture/vparking/central/` — Unit test & `@WebMvcTest`

---

## 3. Bản đồ 25 Feature Modules

### A. Trọng tâm Thẻ xe, Báo cáo thẻ & Thuê bao
- `feature/card` — Vòng đời thẻ (`IN_STOCK` → `ACTIVE` → `LOCKED` → `LOST_DAMAGED`), nhập kho lô thẻ (`CardBatchService`), bàn giao thẻ vãng lai (`CardHandoverService`), biên bản mất/hỏng (`CardIncidentService`), lịch sử bất biến `card_state_event` (`CardLifecycleService` là điểm duy nhất đổi trạng thái), async import/export (`CardTransferService`). Sync: `CardSyncPublisher` (`credential.card`), `CardUsageSyncHandler` (`access.card-usage`), `LostCardSyncHandler` (`access.lost-card`).
- `feature/cardreport` — Báo cáo thẻ CMS114 (`CardReportService`, `CardReportQueries`): biến động kho (`/movement`, kỳ ≤ 31 ngày), cơ cấu lưu hành (`/composition`), cảnh báo (`/alerts`), drill-down thẻ (`/cards/{id}`), job snapshot hằng ngày `CardReportJob` (`01:00`, recompute T-1/T-2, `lpn-window-days: 30`), tham số cảnh báo (`CardReportParamService`), tra cứu thẻ tổng hợp (`CardSearchService`).
- `feature/subscription` — Màn **Thuê bao & thẻ VIP** (`SubscriptionService`): đăng ký kèm cấp thẻ từ kho bãi trong 1 transaction, gắn tối đa 10 biển số VIP, đổi trạng thái, cấp lại thẻ (`card-reissue`).
- `feature/subscriber` — CRUD thuê bao (`/v0/subscribers`), import/export, đồng bộ COMS (`SubscriberComsSyncJobs`), đẩy xuống edge (`SubscriberSyncPublisher` — `subscriber.subscriber`).
- `feature/customer`, `feature/licenseplate`, `feature/vehiclebrand`, `feature/vinfastvehicle` — Danh mục dùng chung theo `companyId`: khách hàng + ảnh mặt AC (`AcResidentService`), biển số kèm mã `rfid` UHF, hãng xe, danh sách xe VinFast.

### B. Báo cáo Doanh thu & Voucher
- `feature/report` — Nhận báo cáo ca từ edge (`RevenueShiftReportSyncHandler` — `payment.revenue-shift-report`), tổng hợp báo cáo doanh thu kế toán (`RevenueAccountingFormService` ghép dữ liệu DB + ca đang chạy lấy trực tiếp từ edge qua `EdgeClient`).
- `feature/voucher` — Quản lý merchant, template, nguồn voucher (in PDF QR bằng `VoucherPrinter`), danh sách voucher, đồng bộ áp dụng voucher (`VoucherApplicationSyncHandler` — `payment.voucher-application`) và báo cáo voucher (`VoucherReportController`).

### C. Hạ tầng bãi xe, Masterdata & Thiết bị
- `feature/masterdata` — Khu đô thị/tòa/tầng/căn hộ/floc (`Area`, `Block`, `Floor`, `Unit`, `Floc`) + đồng bộ từ COMS (`MasterDataSyncService`).
- `feature/acconfig` — Cấu hình Access Control theo `areaId` (mã hóa AES-256 via `AcSecretConverter`).
- `feature/parkinglot`, `feature/parkingfloor`, `feature/parkingmap`, `feature/lane` — Bãi xe, quyền sở hữu, tổng hợp chỗ trống (`ParkingLotSummarySyncHandler` + public `/availabilities`), tầng, bản đồ slot/camera/nav-node, làn vào/ra (`facility.parking-lot`, `facility.lane`, `parkingmap.config`).
- `feature/device` — Catalog thiết bị, giám sát làn, cảnh báo thiết bị, đăng ký AI box (`DeviceMonitoringController`, `AiBoxRegistrationController`). *Lưu ý:* `DeviceSyncService` hiện mới có logic xử lý và unit test, chưa gắn `@Component SyncHandler` vào Kafka inbox.

### D. Chính sách, Đặt chỗ, Ngoại lệ & Giao tiếp Edge
- `feature/credentialrule` — Chế độ kiểm soát (`credential.credential-rule`).
- `feature/serviceplan` — Gói dịch vụ & bảng giá (`serviceplan.service-plan`).
- `feature/reservation` — Cấu hình & biểu phí đặt chỗ theo bãi + loại xe (`reservation.config`).
- `feature/blacklist` — Danh sách đen biển số + import/validate/export (`access.vehicle-blacklist`).
- `feature/vehicleexception` — Xử lý ngoại lệ vào/ra & QR (`VehicleExceptionEdgeClient`, `VehicleExceptionSyncPublisher`, `VehicleExceptionResultSyncHandler`, job gửi lại `VehicleExceptionRedispatchJob` sau `30m`).
- `feature/edge` — Quản lý `edge_node` (secret mã hóa AES-256-GCM), `edge_standby`, gán bãi (`parking_lot_assignment`), route rule, cấp sync-config, đẩy snapshot (`ParkingLotSnapshotService`), kiểm tra health (`EdgeHealthJob`), gateway proxy (`EdgeGateway`, `EdgeRouter`).
- `feature/parkingsession` — Proxy lịch sử vào/ra, ảnh làn, cảnh báo, dashboard thẳng tới edge của bãi (`ParkingSessionProxyController`, chọn bãi bằng `X-Parking-Lot-Id` hoặc query `parkingLotId`), đồng thời lưu phiên đang mở qua `ParkingSessionSyncHandler` (`access.parking-session`).
- `feature/portal` — Cổng tra cứu phí / voucher / QR thanh toán trước (`/v0/portal/parking/*`) và đặt chỗ (`/v0/portal/reservations/*`) gọi trực tiếp edge.

---

## 4. Bề mặt REST API (`/api/central/...`)

| Nhóm nghiệp vụ | Prefix | Controller (`feature/.../controller/`) | Nhóm endpoint chính |
| :--- | :--- | :--- | :--- |
| **Thẻ & Vòng đời** | `/v0/cards` | `card/controller/CardController.java`, `CardLifecycleController.java` | CRUD, `/{id}/block`, `/by-number/{cardNumber}/block`, `/{id}/events`, `/{id}/{lock,unlock,change-kind,recall}`, `/events/{eventId}/cancel`, `/import`, `/export` |
| **Lô nhập kho thẻ** | `/v0/card-batches` | `card/controller/CardBatchController.java` | List/detail/`/{id}/cards`, `/template`, `/check`, `/check/errors`, `/manual/check`, `/manual`, upload multipart, `/export` |
| **Bàn giao / Sự cố / Tồn kho** | `/v0/card-handovers`, `/v0/card-incidents`, `/v0/card-stocks` | `CardHandoverController.java`, `CardIncidentController.java`, `CardStockController.java` | Handover list/detail/check/create/export; Incident list/detail/prefill/create/export; Stock `/summary`, `/export` |
| **Báo cáo & Tra cứu thẻ** | `/v0/card-reports`, `/v0/card-report-params`, `/v0/cards/search` | `cardreport/controller/CardReportController.java`, `CardReportParamController.java`, `CardReportRunController.java`, `CardSearchController.java` | `/status`, `/movement`, `/composition`, `/alerts`, `/cards/{id}`, `/export`; params GET/POST/`/history`; runs GET/POST (SystemAdmin); search GET/`/export` |
| **Thuê bao & VIP** | `/v0/subscriptions`, `/v0/subscribers` | `subscription/controller/SubscriptionController.java`, `subscriber/controller/SubscriberController.java` | Subscription CRUD, `/{id}/state`, `/{id}/license-plates`, `/{id}/card-reissue`, `/export`; Subscriber CRUD, `/import`, `/export`, `/sync` |
| **Khách hàng & Xe** | `/v0/customers`, `/v0/license-plates`, `/v0/vehicle-brands`, `/v0/vinfast-vehicles` | `CustomerController.java`, `LicensePlateController.java`, `VehicleBrandController.java`, `VinfastVehicleController.java` | CRUD, import/export, face register & AC lookup (`/customers/ac*`), `/vinfast-vehicles/by-lpn/{lpn}` |
| **Báo cáo Doanh thu & Voucher** | `/v0/statistics/revenue`, `/v0/voucher-reports` | `report/controller/RevenueStatisticsController.java`, `voucher/controller/VoucherReportController.java` | `/all-accounting-form`; voucher `/overview`, `/by-merchant`, `/by-type` + export |
| **Voucher CRUD** | `/v0/voucher-merchants`, `/v0/voucher-sources`, `/v0/vouchers` | `voucher/controller/Voucher{Merchant,Template,Source,}Controller.java` | CRUD, template default, source status & `/print` (PDF), voucher `/cancel`, `/link-histories` |
| **Hạ tầng & Masterdata** | `/v0/parking-lots`, `/v0/parking-floors`, `/v0/lanes`, `/v0/masterdata`, `/v0/ac-configs` | `ParkingLotController.java`, `ParkingLotSummaryController.java`, `ParkingFloorController.java`, `ParkingMapController.java`, `LaneController.java`, `MasterDataController.java`, `AreaAcConfigController.java` | CRUD hạ tầng, public `/parking-lots/availabilities`, `/{floorId}/map`, `/lanes/tree`, masterdata CRUD + sync COMS |
| **Thiết bị & Giám sát** | `/v0/devices/catalog`, `/v0/device-monitor/lanes`, `/v0/device-alerts`, `/v0/ai-box-registrations` | `device/controller/DeviceMonitoringController.java`, `AiBoxRegistrationController.java` | Catalog, giám sát làn, cảnh báo thiết bị, AI box pending count/detail |
| **Luật, Giá, Đặt chỗ, Blacklist, Ngoại lệ** | `/v0/credential-rules`, `/v0/service-plans`, `/v0/reservations/configs`, `/v0/vehicle-blacklists`, `/v0/exceptions` | `CredentialRuleController.java`, `ServicePlanController.java`, `ReservationConfigController.java`, `VehicleBlacklistController.java`, `VehicleExceptionController.java` | CRUD + export; blacklist import/validate; exceptions CRUD + `/qr-code` + `/redispatch` + `/histories/getByLpnWithFee` |
| **Proxy Edge & Portal** | `/v0/histories/**`, `/v0/alerts/**`, `/v0/dashboard/**`, `/v0/libraries/download/{imageId}`, `/v0/portal/**` | `ParkingSessionProxyController.java`, `PortalParkingController.java`, `PortalReservationController.java` | Proxy trực tiếp tới edge của bãi; portal tra phí/voucher/QR & đặt chỗ |
| **Edge Topology & Audit** | `/v0/edges`, `/v0/edge-assignments`, `/v0/message-route-rules`, `/v0/audit-logs` | `edge/controller/*`, `vparking-common-audit` | Topology quản trị (`@RequireSystemAdmin`), `GET /v0/edges/{edgeName}/sync-config` (`@PermitAll`), audit logs |

---

## 5. Mô hình Dữ liệu & Migrations (`src/main/resources/db/migration/V1`–`V33`)

Schema mặc định `central` trên PostgreSQL 18:
- **Thẻ & Báo cáo thẻ (`V1`, `V10`, `V13`, `V23`):** `card`, `card_batch`, `card_handover`, `card_incident`, `card_state_event` (append-only guard trigger), `card_daily_snapshot` (partitioned), `card_report_param`, `card_report_run`, `card_usage` (partitioned), `card_last_usage`, `card_last_mismatch`.
- **Thuê bao, Khách hàng & Xe (`V1`, `V4`, `V8`, `V10`, `V24`, `V27`):** `subscriber`, `subscriber_parking_lot`, `subscriber_customer`, `subscriber_license_plate`, `customer`, `customer_face`, `license_plate` (có `rfid` từ `V23`), `vehicle_brand`, `vinfast_vehicle`.
- **Hạ tầng, Bản đồ, Thiết bị, Masterdata (`V1`, `V5`, `V12`, `V20`, `V22`, `V26`, `V30`–`V33`):** `parking_lot`, `parking_lot_ownership`, `parking_lot_summary`, `parking_floor`, `lane`, `parking_map`, `parking_slot_camera`, `parking_slot_map`, `parking_nav_node`, `device`, `device_lane`, `device_alert`, `device_alert_lane`, `masterdata_{area,block,floor,unit,floc}`, `area_ac_config`.
- **Nghiệp vụ kiểm soát, Giá, Voucher, Ngoại lệ (`V1`, `V6`, `V11`, `V14`–`V19`, `V25`, `V29`):** `credential_rule`, `service`, `service_price`, `reservation_config`, `reservation_fee_schedule`, `reservation_event`, `vehicle_blacklist`, `vehicle_exception`, `vehicle_exception_qr`, `voucher_merchant`, `voucher_template`, `voucher_source`, `voucher`, `voucher_application`.
- **Doanh thu, Phiên đỗ & Đồng bộ (`V2`, `V15`, `V21`, `V28`):** `revenue_shift_report`, `parking_session`, `edge_node`, `edge_node_health`, `edge_standby`, `parking_lot_assignment`, `message_route_rule`, `sync_outbox`, `sync_inbox`, `shedlock`, `audit_log`. *(Bảng `menu`, `menu_hidden_module` đã bị drop ở `V28`).*

---

## 6. Cấu hình & Lưu ý quan trọng (Gotchas)

- **File cấu hình:** `src/main/resources/application.yml`, `application-local.yml`, `application-dev.yml` (không có `.env.example`; tham chiếu biến môi trường trong `application.yml` & `compose.yaml`).
- **Biến môi trường cốt lõi:** `CENTRAL_DB_URL` (default `localhost:5434/central`), `CENTRAL_DB_USERNAME`, `APP_DB_PASSWORD`, `IAM_BASE_URL`, `REDIS_HOST`, `REDIS_PORT`, `KAFKA_BOOTSTRAP_SERVERS`, `CENTRAL_AC_ENCRYPTION_KEY`, `CENTRAL_EDGE_ENCRYPTION_KEY` (AES-256 base64 32 bytes), `CENTRAL_COMS_*`, `CENTRAL_STORAGE_URI`, `CENTRAL_NOTIFICATION_URI`.
- **Điểm lệch với `README.md` trong repo (luôn tin code/manifest thực tế):**
  - `README.md` ghi local port `8081`, thực tế `application-local.yml` chạy app ở **`8080`**, còn **`8081`** là `management.server.port` (Actuator loopback).
  - `README.md` ghi tạm tắt auth, thực tế JWT Resource Server + `@RequirePermission` đã bật đầy đủ trên các controller.
  - `README.md` ghi `vparking-common` `0.6.2`, thực tế `pom.xml` đang dùng `1.9.2`.
