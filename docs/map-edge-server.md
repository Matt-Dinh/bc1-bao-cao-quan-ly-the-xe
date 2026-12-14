# Architecture Map — `vparking_edge_server-develop`

> **Mục đích:** Bản đồ điều hướng kiến trúc cho repo production **Edge Server** (xử lý làn vào/ra, tính phí, thu tiền/QR/ví/voucher, đồng bộ hai chiều với Central Server).
> **Cập nhật khi tải lại repo:** Repo hiện được tải thủ công (không có `.git`). Khi tải snapshot mới, cần quét lại và cập nhật file này.

## Thông tin Snapshot
- **Đường dẫn thực tế:** `c:\Users\LENOVO\Desktop\vparking_edge_server-develop\vparking_edge_server-develop\` *(lưu ý có 1 cấp thư mục lồng cùng tên)*
- **Loại snapshot:** Manual download (không có `.git`), timestamp file snapshot `2026-12-02 10:34`, quét ngày `2026-12-03`
- **Artifact / Version (`pom.xml`):** `tech.vinsmartfuture.parking:vparking-edge-server` `1.0.0`, `vparking-common-{sync,core,web,openapi}` `1.5.0`
- **Base API context path:** `/api/edge`

---

## 1. Tech Stack & Lệnh vận hành

| Thành phần | Công nghệ / Chi tiết |
| :--- | :--- |
| **Runtime & Framework** | Java 25, Spring Boot `4.1.0` (Spring `7.0.9`, Tomcat `11`, Jackson `3.1`, Virtual Threads enabled), MapStruct `1.6.3` (`unmappedTargetPolicy=ERROR`), Lombok |
| **Database & Locking** | PostgreSQL 17 (schema mặc định `edge`), Spring Data JPA (`ddl-auto: none`, `open-in-view: false`), Flyway (`V1__init_schema.sql`), HikariCP (`lock_timeout = 5s`), ShedLock + PostgreSQL advisory locks |
| **Sync & Realtime** | `vparking-common-sync` + Spring Kafka (`acks=all`, idempotent): Transactional Outbox/Inbox (`sync_outbox`, `sync_inbox`); đẩy lên Center qua Kafka, nhận từ Center/Edge qua HTTP LAN `/internal/sync`; SSE (`SseEmitter`) cho slot bản đồ (`/v0/parking/sse/slots`). *Không dùng MQTT/WebSocket/gRPC; thiết bị làn & PCApp gọi qua REST HTTP.* |
| **Auth & Security** | Tự làm Authorization + Resource Server (`nimbus-jose-jwt` RS256, `/v0/.well-known/jwks.json`), `@RequirePermission` + `AccessGuard` AOP, `EdgeApiKeyFilter` (`X-Api-Key`) |
| **Cache, Storage & Payment** | Caffeine cache, MinIO hoặc local disk (`storage`), VPaygate qua `RestClient` + SFTP CSV đối soát (`JSch` + `commons-csv`) |
| **Test & Architecture Guard** | JUnit 5, Mockito, AssertJ, `webmvc-test`, JaCoCo, **ArchUnit `1.4.1`** (`ArchitectureTest`, `PermissionCoverageTest`) |

**Lệnh chạy & build chính (tại thư mục lồng chứa `pom.xml`):**
- Hạ tầng local (Postgres 17, Kafka 3.9 KRaft, Kafka UI, MinIO): `docker compose -f .docker/docker-compose-infra.yml up -d`
- Build + test + ArchUnit + coverage: `./mvnw clean verify` *(cần kết nối JFrog `jfrog.vinsmartfuture.tech` nếu chưa có `vparking-common-*` trong local cache)*
- Chạy local (profile `local`, port `8080`, Swagger `/api/edge/swagger-ui.html`, seed `superroot` / `P@ssw0rd123`): `./mvnw spring-boot:run`

---

## 2. Cấu trúc thư mục & Quy tắc Hexagonal

Gốc mã nguồn nằm tại `vparking_edge_server-develop\vparking_edge_server-develop\`:

- `docs/` — `erd.md`, `access-component.md`, `domain/*.md` (8 tài liệu domain), `sync/*.md` (13 spec đồng bộ)
- `.docker/docker-compose-infra.yml` — Stack hạ tầng local
- `src/main/java/tech/vinsmartfuture/parking/edge/`:
  - `EdgeServerApplication.java` — Entrypoint
  - **11 business domains:** `access`, `payment`, `facility`, `reservation`, `iam`, `credential`, `subscriber`, `parkingmap`, `serviceplan`, `storage`, `vehicle`
  - **2 cross-cutting packages:** `infrastructure/` (`cache`, `client`, `config`, `messaging`, `metrics`, `oauth2`, `persistence`, `security`, `web`) và `shared/` (`application`, `domain`, `logging`, `security`)
- `src/main/resources/` — `application.yaml`, `application-local.yaml`, `db/migration/V1__init_schema.sql`, `db/seed/local/R__seed_*.sql`, `i18n/<domain>/messages*.properties`
- `src/test/java/.../architecture/ArchitectureTest.java` & `shared/security/PermissionCoverageTest.java`

**Ranh giới Hexagonal cứng (ép bằng ArchUnit):**
- `domain` phải là Java thuần (cấm Spring, JPA, Jackson, Kafka, `application`, `adapter`, `infrastructure`).
- Giao tiếp liên domain **chỉ** đi qua `<domain>.application.port.in` và trả về `*Result` record (không lộ domain entity, không FK JPA xuyên domain — chỉ tham chiếu bằng UUID).
- `@Transactional` chỉ đặt trong `..application.service..`; `..adapter.in.sync..` bị cấm gọi `SyncPublisher`.

---

## 3. Bản đồ 11 Domain Modules

| Domain | Đường dẫn (`edge/...`) | Trách nhiệm nghiệp vụ chính |
| :--- | :--- | :--- |
| **`access`** | `access/` | **Core vào/ra làn:** đánh giá xe qua làn (`POST /v0/vehicles/access`), đối khớp LPN/thẻ/mặt (`CredentialMatcher`), chọn gói, advisory lock phiên, blacklist, ngoại lệ từ Center, mất thẻ (`LostCard`), ReID, log in bill, cảnh báo/thao tác thủ công, dashboard vận hành, job tổng hợp dùng thẻ ngày `CardUsageDigestJob`, resync active sessions |
| **`payment`** | `payment/` | Thu phí, QR VPaygate (`VpaygatePaymentAdapter`) + callback trạng thái, ví theo biển số, sổ cái dòng tiền double-entry (`prk_cashflows`), lượt miễn phí đầu, áp dụng & đối soát voucher portal, đóng ca doanh thu (`RevenueShiftJob`), xuất CSV đối soát VPaygate qua SFTP (`VpgHistoryExportJob`) |
| **`facility`** | `facility/` | Đồng bộ `ParkingLot`, `ParkingFloor`, `Lane`; làm chủ bộ đếm chỗ trống `prk_parking_lot_summary` (`OccupancyRecountJob`, `ParkingLotSummarySyncService` đẩy lên Center), warm-up cache |
| **`credential`** | `credential/` | Đồng bộ & tra cứu thẻ (`SUBSCRIBER`, `HAUNT`) và chế độ kiểm soát (`CredentialRule`: OR của AND `LPN`/`CARD`/`FACE`) |
| **`subscriber`** | `subscriber/` | Đồng bộ & tra cứu thuê bao, biển số phụ (VIP), thẻ gắn kèm, thành viên & khuôn mặt, bãi áp dụng; trigger tải ảnh về từ Center storage |
| **`serviceplan`** | `serviceplan/` | Đồng bộ gói dịch vụ + bảng giá (`BLOCK_TIME`, `MONTHLY`, `PERIODIC`, `CUSTOM`); tính cước & breakdown (`ParkingFeeService`) |
| **`reservation`** | `reservation/` | Đồng bộ cấu hình đặt chỗ, báo giá/giữ chỗ/xác nhận/QR/vé, đối chiếu xe vào, job nhả chỗ hết hạn (`ReservationExpiryJob`) |
| **`parkingmap`** | `parkingmap/` | Đồng bộ bản đồ/slot/camera slot/nav-node, nhận event camera chiếm chỗ & gán/nhả tay, định vị xe, SSE `/v0/parking/sse/slots` |
| **`iam`** | `iam/` | Đồng bộ user/client/authority cục bộ; tự phát hành JWT RS256, refresh token rotation + reuse detection, revoke (`jti`/`sid`/`sat`), `AccessGuard` |
| **`storage`** | `storage/` | Upload/download ảnh làn (MinIO/local disk) và `CenterFileCopyJob` kéo ảnh thuê bao/khuôn mặt từ Center storage |
| **`vehicle`** | `vehicle/` | Tra cứu xe ưu tiên VinFast (`PriorityVehicleQueryService`). *(Đã có `SyncVinfastVehicleUseCase` nhưng chưa nối `SyncHandler`)* |

---

## 4. Bề mặt API (`/api/edge/...`), Sync & Jobs

### A. REST HTTP Endpoints chính
- **Auth & JWKS (`iam/adapter/in/web/`):** `/v0/login-with-local`, `/v0/client/token`, `/v0/oauth/token`, `/v0/refresh-token`, `/v0/logout`, `/v0/me/permissions`, `/v0/.well-known/jwks.json`.
- **Vào/ra, Lịch sử, Thẻ & Dashboard (`access/adapter/in/web/`):**
  - `POST /v0/vehicles/access`, `/v0/vehicles/access/getQrCode`
  - `/v0/histories` (+ `/{id}`, `/id/{id}`, `/card/{cardNumber}`, `/lpn/{lpnCmp}`, `/getByLpn`, `/search`, `/{id}/bill-print-logs`, `/{id}/reid`, `/reid`)
  - `/v0/alerts` (+ `/types`, `/{id}`), `GET /v0/lostcards`
  - `GET /v0/dashboard/{summary,manual-ops,manual-ops/{code}/detail}`
  - `POST /v0/card-usages/digest`, `POST /v0/parking-sessions/active/resync`, `POST /v0/exceptions/qr-code`
- **Thanh toán, Ví, Portal & Doanh thu (`payment/adapter/in/web/`):**
  - `/v0/payments/{qrcode,signature/generate,check-status,transaction/status}`
  - `/v0/portal/{fee,vouchers/lookup,vouchers/apply,pre-payment/qrcode}`
  - `/v0/wallet/transaction`, `GET /v0/wallet/{lpnCmp}`, `GET /v0/statistic/wallet-balance`
  - `POST /v0/revenue/shifts`, `/v0/revenue/shifts/recompute`, `GET /v0/histories/export/csv`
- **Danh mục, Đặt chỗ, Bản đồ & Ảnh:**
  - `/v0/pklots*`, `/v0/lanes*`, `/v0/cards`, `/v0/devtools/rules`, `/v0/services*` (kèm `/fee-quote`, `/fee-breakdown`), `/v0/subscribers*`
  - `/v0/reservations/{quote,confirm,qrcode,{id},{id}/ticket}`
  - `/v0/parking/{slot-events/camera,manual/assign-slot,manual/release-slot,vehicles/location,sse/slots,maps}`
  - `/v0/libraries/{upload,upload/multi,{id},gets,download/{id}}`
- **Sync & Infra:** `/internal/sync`, `/internal/auth/token`, `/v0/sync-config/refresh`, `/actuator/{health,info,prometheus}`, `/swagger-ui.html`.

### B. Đồng bộ hai chiều (`vparking-common-sync`)
- **Nhận từ Center / Edge khác (`adapter/in/sync`, qua `/internal/sync`):** `ACCESS_PARKING_SESSION`, `access.vehicle-blacklist`, `access.vehicle-exception`, `CREDENTIAL_CARD`, `CREDENTIAL_CREDENTIAL_RULE`, `FACILITY_PARKING_LOT`, `FACILITY_LANE`, `iam.{user,client,authority}`, `PARKINGMAP_CONFIG`, `RESERVATION_CONFIG`, `SERVICEPLAN_SERVICE_PLAN`, `SUBSCRIBER_SUBSCRIBER`, `VOUCHER_SOURCE`, `VOUCHER_VOUCHER`, và các bản ghi thanh toán (`PAYMENT_*`).
- **Đẩy lên Center (Kafka) / Edge khác (`adapter/out/sync`, qua `sync_outbox`):** `ACCESS_PARKING_SESSION`, `ACCESS_CARD_USAGE` (`CardUsageDigestSyncPublisher`), `ACCESS_LOST_CARD`, `access.vehicle-exception-result`, `PARKING_LOT_SUMMARY`, `PAYMENT_REVENUE_SHIFT_REPORT`, và các giao dịch thanh toán (`PAYMENT_*`).

### C. Scheduled Jobs chính
- `CardUsageDigestJob` (`00:05` hằng ngày) — tổng hợp lượt dùng thẻ đẩy về Central phục vụ báo cáo thẻ CMS114.
- `RevenueShiftJob` (`07:00, 15:00, 23:00`), `VpgHistoryExportJob` (`09:00`), `ReservationExpiryJob` (mỗi phút), `OccupancyRecountJob` (mỗi giờ), `CenterFileCopyJob` (mỗi 5 phút), `FacilityMetricsJob` & `SyncMetricsJob` (mỗi 30s).

---

## 5. Mô hình Dữ liệu (`src/main/resources/db/migration/V1__init_schema.sql`)

Gồm **56 bảng** hợp nhất trong `V1__init_schema.sql` (schema `edge`, không FK xuyên domain):
- **Sync/Infra (4):** `shedlock`, `sync_outbox`, `sync_inbox`, `sync_config_snapshot`.
- **Facility & Map (10):** `prk_parking_lots`, `prk_parking_lot_summary`, `prk_parking_floors`, `prk_lanes`, `prk_parking_map`, `prk_parking_slot_{camera,map,occupancies,events}`, `prk_parking_nav_node`.
- **Credential, ServicePlan, Subscriber, Vehicle (12):** `prk_cards`, `prk_credential_rules`, `prk_service_plans`, `prk_service_plan_parking_lots`, `prk_service_prices`, `prk_subscribers`, `prk_subscriber_{members,cards,parking_lots,faces,lpns}`, `prk_vinfast_vehicles`.
- **Access & Storage (8):** `prk_parking_sessions` (unique partial index khi `state = 'PARKED'` theo `lpn_normalized`, `card_number`, `customer_code`), `prk_manual_operations`, `prk_lost_cards`, `prk_vehicle_blacklists`, `prk_vehicle_exceptions`, `prk_session_reids`, `prk_bill_print_logs`, `prk_stored_files`.
- **Payment & Reservation (15):** `prk_free_turn_usages`, `prk_wallets`, `prk_wallet_transactions`, `prk_cashflows`, `prk_revenue_summary_reports`, `prk_revenue_summary_report_lines`, `prk_bank_payments`, `prk_qr_orders`, `prk_voucher_{applications,sources}`, `prk_vouchers`, `prk_reservation_{configs,events}`, `prk_reservations`, `prk_reservation_tickets`.
- **IAM (7):** `iam_users`, `iam_clients`, `iam_authorities`, `iam_authority_sync_state`, `iam_refresh_tokens`, `iam_revoked_tokens`, `iam_revoked_sessions`.

---

## 6. Cấu hình & Lưu ý quan trọng (Gotchas)

- **File cấu hình:** `src/main/resources/application.yaml`, `application-local.yaml` (không có `.env.example`).
- **Biến môi trường cốt lõi:** `EDGE_DB_URL` (`localhost:5432/vparking_edge`), `EDGE_DB_USERNAME`, `APP_DB_PASSWORD`, `EDGE_NAME`, `EDGE_SITE_CODE`, `CENTER_URL`, `SYNC_CLIENT_ID/SECRET`, `EDGE_JWT_RSA_PRIVATE_KEY_BASE64`, `EDGE_STORAGE_TYPE` (`local`|`minio`), `VPG_*` (VPaygate + SFTP).
- **Điểm lệch với `README.md` (đang ở trạng thái DRAFT):** `device` chưa tồn tại trong codebase; `wallet` nằm trong `payment` chứ không tách riêng; `iam` và `reservation` đã triển khai đầy đủ; thư mục `http/` chỉ có `http/iam/iam.http`.
- **Lưu ý bảo mật hiện tại trong snapshot:** `edge.api-key-filter.enabled` đang mặc định `false` (`EdgeApiKeyFilterToggleConfig.java`), và một số endpoint vẫn nằm trong `HANDLERS_TEMPORARILY_BYPASSED` của `PermissionCoverageTest`.
