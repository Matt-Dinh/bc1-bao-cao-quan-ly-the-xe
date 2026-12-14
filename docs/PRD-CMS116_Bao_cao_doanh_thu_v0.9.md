# PRD – TÀI LIỆU YÊU CẦU SẢN PHẨM
## BÁO CÁO DOANH THU
**HỆ THỐNG CMS PARKING – VCR**  
`PRD-CMS116` · Version 0.9 (bản rút gọn – cập nhật theo giao diện & mã nguồn mới)  
VSF – KHỐI QTVH SMART CITY  
Technopark, Vinhomes Ocean Park, Gia Lâm, Hà Nội  
26/11/2026

---

## MỤC LỤC
1. THÔNG TIN TÀI LIỆU
2. BUSINESS CONTEXT
   - 2.1 Vấn đề hiện tại
   - 2.2 Mục tiêu nghiệp vụ và nhu cầu thông tin
   - 2.3 Thuật ngữ
3. PHẠM VI
   - 3.1 Phụ thuộc – dữ liệu nguồn cần có trước
4. DESCRIPTION
   - 4.1 Hiện trạng ghi nhận doanh thu
   - 4.2 Doanh thu của một lượt
   - 4.3 Vòng đời lượt gửi xe
   - 4.4 Ngày doanh thu, tự động chốt số và điều chỉnh sau chốt
   - 4.5 Phân cấp đơn vị
   - 4.6 Trang Báo cáo doanh thu và bố cục menu mới
5. PRE-CONDITION
6. POST-CONDITION
7. USE CASE
   - 7.0 Quy tắc dùng chung
   - 7.1 Khối Dòng tiền & Nguồn thu (M1: biểu đồ 02; popup P7/P8 hợp nhất 2 tab)
   - 7.2 Khối Thu tiền theo ngày (M2: biểu đồ 01; popup P9)
   - 7.3 Khối Miễn / giảm (M3: biểu đồ 03; popup P10)
   - 7.4 Khối Công nợ voucher (M4: biểu đồ 04; popup P12)
   - 7.5 Khối Thuê bao (M5: biểu đồ 05; popup P13)
   - 7.6 Đối soát doanh thu (M6, D1 – gồm tab Phiếu thu cấp thẻ và Điều chỉnh sau chốt)
   - 7.7 Xuất Excel và file số liệu SAP (ZFI014)
   - 7.8 Doanh thu tổng hợp (M8)
   - 7.9 Công nợ voucher (M9, P1, P2)
8. BUSINESS RULES
9. FUNCTIONAL REQUIREMENTS
10. CHỈ TIÊU VÀ THAM SỐ
    - 10.1 Chỉ tiêu và cách tính
    - 10.2 Tham số

---

## 1. THÔNG TIN TÀI LIỆU

| Hạng mục | Nội dung |
| :--- | :--- |
| **Tên tài liệu** | PRD-CMS116 – Báo cáo doanh thu (bản rút gọn) |
| **Khách hàng** | VCR |
| **Phạm vi** | Bộ báo cáo trên CMS Parking về doanh thu khai thác bãi xe của các khu đô thị: doanh thu theo nguồn thu, tiền thu theo ngày và phương thức, miễn / giảm theo chính sách, công nợ và thất thu, doanh thu thuê bao; đối soát giao dịch chi tiết (gồm tab *Danh sách giao dịch*, *Phiếu thu cấp thẻ* và *Điều chỉnh sau chốt*); màn *Doanh thu tổng hợp* tự động chốt theo ngày doanh thu và tự động khóa sổ cuối kỳ kế toán; xuất Excel theo mẫu 4.3, báo cáo tổng hợp và file số liệu chuẩn SAP (**ZFI014** 65 cột); quản lý *Công nợ voucher* thuộc nhóm menu *Voucher*; sắp xếp lại menu CMS. |
| **Ngoài phạm vi** | Tính lại phí gửi xe theo bảng giá; đề xuất – phê duyệt đơn giá; xuất hóa đơn, hạch toán; quản lý hợp đồng và đơn giá thuê bao (thuộc SAP); nhập file Excel vé giấy thủ công (vé giấy đồng bộ từ SOS App); chốt ca / chốt kỳ thủ công; công suất, doanh thu tối đa, kế hoạch doanh thu; số liệu cập nhật tức thời trong ngày. |
| **Nguồn yêu cầu** | File *"Phân tích báo cáo TGX"* của VCR (sheet 4.3 BC Doanh thu, Master Data, danh sách tính năng B4); biên bản họp VSF – VCR 21/09/2026 và góp ý vòng 1; phản hồi của VCR ngày 08/10, 10/2026 và 12/11/2026; file **ZFI014** của Kế toán VCR (KT-18); chốt của lead ngày 13/11/2026; cập nhật giao diện, cơ chế tự động chốt, gộp phương thức và chuẩn hóa xuất ZFI014 tháng 11/2026. |

---

## 2. BUSINESS CONTEXT

### 2.1 Vấn đề hiện tại
- Doanh thu ngày đang được tổng hợp thủ công theo mốc 07:00; Kế toán phải ghép tay số liệu từ bãi xe để lập file **ZFI014** đưa doanh thu lên SAP. Ban quản lý (BQL), Bộ phận An ninh (BPAN) và Kế toán chưa có chung một nguồn số liệu đã chốt trên hệ thống.
- Báo cáo doanh thu cũ trên CMS chỉ cộng tiền theo dịch vụ, phương thức thanh toán hoặc cổng ra; chưa tách nguồn thu, giá trị miễn / giảm, voucher và tiền chưa thu.
- Chưa biết mỗi chính sách miễn / giảm (VinFast miễn 5 giờ đầu, giảm giá khối văn phòng, khách VIP, mã giảm giá VCR) làm bãi không thu bao nhiêu tiền và ai chịu khoản đó.
- Tiền chưa thu bị gộp: cột *"Còn phải thu"* của mẫu 4.3 gộp khoản sẽ có người trả (gian hàng, khối văn phòng trả vé âm; đối tác trả voucher thu lại tiền) với khoản không ai trả (xe ra không thu tiền, thu thiếu).
- Doanh thu thuê bao nằm trên SAP; muốn có tổng doanh thu của bãi, Kế toán phải ghép tay với doanh thu vãng lai trên Parking.

### 2.2 Mục tiêu nghiệp vụ và nhu cầu thông tin

| Nhu cầu | Câu hỏi nghiệp vụ | Người dùng | Màn hình |
| :--- | :--- | :--- | :--- |
| **Doanh thu theo nguồn thu** | Trong kỳ, mỗi khu đô thị thu được bao nhiêu, từ nguồn nào, loại xe nào? VAT bao nhiêu? Đã thu, công nợ, thất thu bao nhiêu? | BQL, Kế toán, Ban Vận hành VCR | M1 (Trang Báo cáo doanh thu) |
| **Thu tiền theo ngày và tổng hợp lên SAP** | Mỗi ngày, mỗi ca thu tiền mặt, QR, ví, VinClub, voucher bao nhiêu để đối chiếu sổ chốt ca và cổng thanh toán? Số liệu đã tự động chốt nào đưa lên SAP theo mẫu ZFI014? | BPAN, Kế toán | M2, M8 (*Doanh thu tổng hợp*) |
| **Miễn / giảm** | Nhóm chính sách / nguồn voucher nào miễn / giảm bao nhiêu lượt, bao nhiêu tiền, ai chịu? Lượt nào áp chính sách VinFast có dấu hiệu sai? | Ban Vận hành VCR, Kế toán | M3 |
| **Công nợ và thất thu** | Gian hàng, khối văn phòng, đối tác nào còn nợ tiền voucher, nợ bao lâu? Bao nhiêu tiền không thu được, vì sao? | BQL, Kế toán | M4, M9 (*Công nợ voucher*) |
| **Thuê bao** | Doanh thu thuê bao từng nhóm trong tháng, đã thu bao nhiêu? Tổng doanh thu của bãi là bao nhiêu? | Kế toán, BQL | M5 |
| **Đối soát chi tiết, phiếu thu & điều chỉnh** | Những giao dịch nào tạo nên một con số? Phiếu thu cấp thẻ nào đã lập? Khoản chênh lệch nào phát sinh sau khi đã chốt, thuộc kỳ nào? | Kế toán, BPAN, BQL, CSKH | M6 (*Đối soát doanh thu*), D1 |
| **Cấu hình** | Khai báo chính sách miễn / giảm, giờ bắt đầu ngày doanh thu, VAT, ngưỡng quá hạn công nợ, mã SAP (TTTM, Công ty, Chi nhánh, Hợp đồng). | Ban Vận hành, IT VCR, Kế toán | M12, M13 (*Cấu hình*) |
| **Báo cáo cấp trên** | Xuất báo cáo tổng hợp theo mẫu 4.3 VCR và bộ file doanh thu tổng hợp / ZFI014. | Kế toán, Ban Vận hành VCR | M1, M8 |

Kế toán dùng số liệu đã tự động chốt để đối soát và tải file **ZFI014** đưa lên SAP; BQL theo dõi bãi của mình và ghi nhận thanh toán công nợ voucher; BPAN đối chiếu số liệu theo ca; CSKH lập phiếu thu cấp thẻ thuê bao và bổ sung/sửa lượt xe.

### 2.3 Thuật ngữ

**Ký hiệu:** `M1 – M5` (5 khối biểu đồ trên trang Báo cáo doanh thu), `M6, M8, M9` (màn nghiệp vụ), `M12, M13` (màn cấu hình), `D1` (trang Chi tiết giao dịch), `P1, P2, P6, P7 – P13` (popup) (§4) · `BR` (quy tắc nghiệp vụ, §8) · `FR` (yêu cầu chức năng, §9) · `C-xx` (chỉ tiêu), `P-xx` (tham số) (§10) · `D-xx` (dữ liệu nguồn, §3.1) · `AC, EX` (nghiệm thu, ngoại lệ, §7) · `OI` (câu hỏi mở), `A-xx` (giả định đã xác nhận), `R-xx` (ràng buộc).

| Thuật ngữ | Định nghĩa |
| :--- | :--- |
| **Khu đô thị** | Cấp đơn vị quản lý trên CMS, là cấp trên của bãi xe (*Khu đô thị → Bãi xe*) (§4.5). |
| **Ngày doanh thu, ca** | **Ngày doanh thu:** khoảng 24 giờ bắt đầu lúc `07:00` (tham số P-01), gọi theo ngày bắt đầu. Ngày doanh thu `14/10` gồm các lượt ra từ `07:00:00` ngày `14/10` đến `06:59:59` ngày `15/10` (A-08). **Ca:** khung giờ trực của bãi trong ngày doanh thu, khai báo ở Báo cáo chỗ đỗ (D-09). |
| **Kỳ kế toán** | Tháng, gồm các ngày doanh thu từ ngày `01` đến ngày cuối tháng. |
| **Tự động chốt ngày, tự động chốt kỳ** | Hệ thống tự động chốt số liệu đến hết ngày doanh thu gần nhất đã kết thúc (`T-1`, tức `cutoff`) mỗi sáng; kỳ kế toán tự động chuyển trạng thái **Đã tự động chốt kỳ** khi ngày cuối tháng `≤ cutoff` (§4.4). |
| **Điều chỉnh sau chốt** | Khoản thay đổi số liệu của một ca/ngày đã chốt. Không sửa số đã chốt mà ghi thành một dòng riêng, liên kết giao dịch gốc, ghi ngày/kỳ phát sinh, ngày/kỳ điều chỉnh và số chênh của 10 lớp tiền. |
| **Lượt, khoản thu ngoài lượt** | **Lượt:** một lần vào và một lần ra của cùng một xe tại một bãi. **Khoản thu ngoài lượt:** phí mất / hỏng thẻ, vé theo biên bản (BB) và phí cấp thẻ thuê bao theo phiếu thu. |
| **Nguồn ghi nhận, lượt bổ sung** | Nguồn ghi nhận của lần vào/ra: làn tự động hoặc CSKH bổ sung trên CMS (SOS App khi mất điện từ 03/2027 – A-06). Lượt bổ sung là lượt có giờ vào hoặc giờ ra do CSKH tạo trên CMS (A-20). |
| **Giá niêm yết, Doanh thu** | **Giá niêm yết:** phí gửi xe theo bảng giá, trước miễn / giảm, do phần mềm tại làn tính khi xe ra. **Doanh thu:** `Giá niêm yết − Miễn / giảm` (mẫu 4.3 gọi là *"DT thuần – phải thu"*). Cả hai đã gồm VAT. |
| **Phương thức thanh toán** | Gồm **4 phương thức:** `Tiền mặt`, `QR` (đã gộp *Chuyển khoản* vào *QR*), `Ví`, `VinClub`; ngoài ra có `Voucher` ghi nhận vào công nợ. |
| **Voucher, vé âm** | Phiếu / mã trừ phí gửi xe, quản lý tại nhóm menu **Voucher**. Gồm 3 loại nghiệp vụ: **vé âm** (`NEGATIVE_TICKET`) – BQL cấp cho gian hàng, khối văn phòng để miễn phí gửi xe cho khách, đơn vị nhận trả lại tiền theo phí thực tế; **voucher thu lại tiền** (`REIMBURSABLE`) – đối tác trả lại tiền cho VCR; **mã giảm giá** (`VCR_DISCOUNT`) – VCR chịu (A-10, A-14). |
| **Công nợ, Thất thu, Còn phải thu** | **Công nợ:** phần doanh thu được trả bằng vé âm hoặc voucher thu lại tiền, đơn vị nhận voucher sẽ trả sau. **Thất thu:** phần doanh thu không ai trả (xe ra không thu tiền, thu thiếu). **Còn phải thu** = `Công nợ + Thất thu`. |
| **Thu thừa** | `Đã thu + Công nợ − Doanh thu` khi lớn hơn 0. Không tính vào doanh thu, chỉ dùng để đối soát. |
| **Miễn phí toàn bộ** | Lượt được miễn 100% giá niêm yết theo một chính sách; được đếm nhưng không tính vào doanh thu. |

---

## 3. PHẠM VI

**Trong phạm vi:**
- Trang **Báo cáo › Báo cáo doanh thu** gồm 5 khối M1 – M5 (6 thẻ KPI tóm tắt, **5 biểu đồ** bố cục `1 full + 2 + 2`, popup chi tiết P7/P8, P9, P10, P12, P13); xuất Excel theo mẫu 4.3 (7.7).
- Nhóm menu **Quản lý doanh thu** gồm 2 màn hình:
  - **Đối soát doanh thu (M6)** với 3 tab tích hợp: *Danh sách giao dịch* (kèm trang *Chi tiết giao dịch* D1), *Phiếu thu cấp thẻ* (kèm popup lập phiếu P6 và hủy P2), và *Điều chỉnh sau chốt*.
  - **Doanh thu tổng hợp (M8)**: tổng hợp số liệu đã tự động chốt theo ngày/ca, tải *Báo cáo doanh thu tổng hợp* và tải file số liệu chuẩn SAP **ZFI014** (65 cột, kèm sheet đối chiếu và điều chỉnh `X2`).
- Nhóm menu **Voucher** gồm các màn quản lý voucher sẵn có (*Quản lý voucher hóa đơn*, *Quản lý gian hàng*, *Lịch sử voucher*, *Báo cáo Voucher*) và màn **Công nợ voucher (M9)** (ghi nhận thanh toán P1, hủy thanh toán P2, xuất file đối soát voucher theo đơn vị).
- Nhóm menu **Cấu hình**: *Chính sách miễn / giảm* (M12), *Cấu hình doanh thu* (M13).
- 6 nguồn thu tính doanh thu theo lượt/khoản thu cùng doanh thu thuê bao (§4.2); 4 phương thức thanh toán (`Tiền mặt`, `QR`, `Ví`, `VinClub`) và `Voucher`; tự động chốt ngày/kỳ và ghi nhận điều chỉnh sau chốt; công nợ theo đơn vị nhận voucher, thất thu theo 5 lý do; drill-down từ mọi chỉ số, biểu đồ, bảng sang màn đối soát tương ứng.

**Ngoài phạm vi:** tính lại phí theo bảng giá (R-03); đề xuất – phê duyệt đơn giá, xuất hóa đơn, hạch toán (R-02); quản lý hợp đồng, đơn giá thuê bao (SAP); nhập tay Excel vé giấy (đã chuyển sang đồng bộ tự động từ SOS App); chốt ca / mở chốt / chốt kỳ thủ công; công suất, doanh thu tối đa, kế hoạch doanh thu; số liệu tức thời trong ngày. Tự động đẩy số liệu lên SAP thực hiện ở giai đoạn sau (FR19).

### 3.1 Phụ thuộc – dữ liệu nguồn cần có trước

| Mã | Dữ liệu cần có | Hiện trạng → cách xử lý |
| :--- | :--- | :--- |
| **D-01** | Lượt gửi xe dùng chung với Báo cáo chỗ đỗ (giờ vào/ra, bãi, làn, thẻ/vé QR, biển số, loại xe, nhóm khách, nguồn ghi nhận); thêm cho doanh thu: giá niêm yết, các dòng miễn / giảm (chính sách, giá trị, thứ tự), doanh thu, lý do ra không thu đủ. | Bổ sung ở phần mềm tại làn và CMS (OI-27). |
| **D-02** | Giao dịch thu tiền: phương thức (`Tiền mặt`, `QR` — đã gộp chuyển khoản, `Ví`, `VinClub`), số tiền, thời điểm, trạng thái, mã giao dịch, lượt hoặc khoản thu liên quan; hoàn tiền gắn giao dịch gốc. | Bổ sung ghi nhận đủ 4 phương thức (OI-28). |
| **D-03** | Danh mục chính sách miễn / giảm: mã, tên, cách tính, giá trị, thứ tự, bên chịu chi phí, phạm vi bãi/phương tiện, hiệu lực. | Khai báo ở *Cấu hình › Chính sách miễn / giảm* (M12); mã giảm giá lấy từ tính năng Voucher (D-04). |
| **D-04** | Voucher: loại nghiệp vụ (`NEGATIVE_TICKET`, `REIMBURSABLE`, `VCR_DISCOUNT`), đơn vị nhận (gian hàng, khối văn phòng, đối tác), giá trị, hiệu lực; lịch sử áp dụng voucher cho từng lượt. | Dùng chung dữ liệu từ nhóm menu *Voucher* (A-14). |
| **D-05** | Biên bản mất / hỏng thẻ, vé vãng lai: loại, số tiền, phương thức, kể cả biên bản ngoài lượt gửi xe. | Dùng chung từ Báo cáo quản lý thẻ xe (PRD-CMS114). |
| **D-06** | Phiếu thu phí cấp thẻ thuê bao (cấp lần đầu và cấp lại). | Quản lý tại tab *Phiếu thu cấp thẻ* trong màn *Đối soát doanh thu* (M6). |
| **D-07** | Tiền thuê bao theo tháng của từng hợp đồng: tháng dịch vụ, chưa VAT, VAT, trạng thái thanh toán, nhóm thuê bao. | Đồng bộ từ SAP (A-13, OI-31). |
| **D-08** | Loại xe của lượt: lượt dùng thẻ lấy loại phương tiện của thẻ; lượt dùng vé giấy QR ở làn ô tô là ô tô; thẻ chưa khai báo loại phương tiện → *Chưa xác định*. | Dùng chung với PRD-CMS115. |
| **D-09** | Ca trực của từng bãi: tên ca, giờ bắt đầu, giờ kết thúc, ngày hiệu lực. | Dùng chung từ màn khai báo ca trực của PRD-CMS115. |
| **D-10** | Mã SAP của khu đô thị: mã TTTM (`Profit Center`), mã công ty (`Company Code`), chi nhánh (`Business Place`), số hợp đồng/khách hàng (`Assignment` / `Contract Number`) dùng cho file ZFI014. | Khai báo ở *Cấu hình › Cấu hình doanh thu* (M13). |
| **D-11** | Dữ liệu vé giấy ghi nhận trên **SOS App** (số series, ngày doanh thu, ca, bãi xe, loại xe, thành tiền, phương thức). | Đồng bộ tự động từ SOS App vào nguồn `Vé giấy (SOS App)` (`VG`). |

Nếu chưa có trước go-live: thiếu D-01 thì M3 không có số theo chính sách và thất thu chỉ có lý do *"Không xác định"*; thiếu D-02 thì không tách được tiền theo phương thức; thiếu D-05, D-06 thì dòng *Mất / hỏng* và *Cấp thẻ* hiện 0 hoặc *"Chưa có dữ liệu"*; thiếu D-07 thì không hiển thị được số liệu M5; thiếu D-09 thì mỗi bãi chỉ có một ca *"Cả ngày"*; thiếu D-10 thì file ZFI014 cảnh báo thiếu mã SAP và bỏ qua KĐT đó khi sinh dòng `TEMP DO`. Trước khi SOS App khi mất điện phát hành (03/2027 – A-06), dòng `SOS App (khi mất điện)` hiện *"Chưa có dữ liệu · dự kiến 03/2027"*.

---

## 4. DESCRIPTION

CMS Parking bổ sung 1 trang báo cáo trực quan và các màn nghiệp vụ, cấu hình được tổ chức lại gọn theo 4 nhóm menu (§4.6):
- **Báo cáo › Báo cáo doanh thu** – trang biểu đồ chỉ xem gồm 6 thẻ KPI và 5 khối biểu đồ: M2 Thu tiền theo ngày (7.2), M1 Dòng tiền & Nguồn thu (7.1), M3 Miễn / giảm (7.3), M4 Công nợ voucher (7.4), M5 Thuê bao (7.5); mỗi biểu đồ có popup *Số liệu chi tiết* P7/P8, P9, P10, P12, P13; nút *Xuất báo cáo (mẫu 4.3)* (7.7).
- **Quản lý doanh thu** – 2 màn nghiệp vụ hằng ngày:
  - **Đối soát doanh thu (M6)** (7.6): 3 tab (*Danh sách giao dịch* kèm trang *Chi tiết giao dịch* D1, *Phiếu thu cấp thẻ* kèm popup P6/P2, và *Điều chỉnh sau chốt*).
  - **Doanh thu tổng hợp (M8)** (7.8): bảng tổng hợp số liệu đã tự động chốt theo ngày/ca, tải *Báo cáo doanh thu tổng hợp* và tải file **ZFI014** chuẩn SAP.
- **Voucher** – nhóm menu riêng gồm các màn quản lý voucher sẵn có và màn **Công nợ voucher (M9)** (7.9) cho ghi nhận/hủy thanh toán công nợ (P1, P2) và xuất file đối soát voucher theo đơn vị.
- **Cấu hình** – danh mục và tham số: *Chính sách miễn / giảm* (M12), *Cấu hình doanh thu* (M13).

Trang báo cáo hoàn toàn chỉ xem. Thao tác ghi nằm ở các màn nghiệp vụ (*Phiếu thu cấp thẻ* trong M6, *Công nợ voucher* M9, bổ sung/sửa lượt ở *Tra cứu lượt xe* BC2, và *Cấu hình* M12–M13), ghi vào dữ liệu nguồn chứ không sửa trực tiếp số trên báo cáo (R-01).

### 4.1 Hiện trạng ghi nhận doanh thu
- Làn xe máy bán tự động dùng thẻ từ, phân màu theo loại phương tiện; làn ô tô dùng vé giấy QR tại trụ thông minh (A-07). Phí gửi xe do phần mềm tại làn tính khi xe ra, theo bảng giá có khung giờ và phí bồi hoàn qua đêm `02:00 – 04:59` (A-05). Báo cáo đọc phí đã tính, không tính lại (R-03).
- Khi xe vào mà lượt cũ còn mở, hoặc xe ra không có lượt vào, CSKH tạo bổ sung giờ ra hoặc giờ vào trên CMS (*Tra cứu lượt xe*). An ninh bãi xe (ANBV) chỉ làm công tác vận hành tại bãi (A-20). *SOS App khi mất điện* dự kiến phát hành 03/2027 (A-06); vé giấy thu tại bãi được đồng bộ từ SOS App.
- Khách thanh toán bằng **4 phương thức:** `Tiền mặt`, `QR` (gộp chuyển khoản ngân hàng vào QR), `Ví`, `VinClub`, hoặc dùng `Voucher`; một lượt có thể kết hợp nhiều phương thức (ví dụ dùng voucher rồi trả QR phần còn lại).
- Voucher (gồm vé âm, voucher thu lại tiền, mã giảm giá VCR) được quản lý tại nhóm menu **Voucher**; BQL đối soát định kỳ số voucher đã dùng và ghi nhận thanh toán tại màn **Công nợ voucher (M9)**.
- Phí mất / hỏng: thẻ từ `50.000 đ`, vé giấy `30.000 đ`, đã gồm VAT (A-01). Phí cấp thẻ thuê bao: mặc định `50.000 đ` (cấp lần đầu) và `100.000 đ` (cấp lại). Tiền thuê bao hằng tháng đồng bộ từ SAP.
- Kế toán đưa doanh thu lên SAP bằng file upload **ZFI014** (sheet `TEMP DO` 65 cột): mỗi TTTM, mỗi ngày doanh thu một chứng từ `X1` gồm 3 dòng hạch toán (Khách hàng, Doanh thu chưa VAT, Thuế VAT) tính trên **Tổng tiền mặt + QR**.

### 4.2 Doanh thu của một lượt
Mỗi lượt đã ra và mỗi khoản thu ngoài lượt thuộc đúng một nguồn thu, đảm bảo cộng các nguồn không bị đếm trùng:

| Mã | Nguồn thu | Gồm | Đơn vị đếm | Bên trả |
| :--- | :--- | :--- | :--- | :--- |
| **VL** | **Tại làn** | Lượt vãng lai ra qua làn (thẻ từ, vé giấy QR, biển số hoặc trả trước trên web); gồm phí bồi hoàn qua đêm. | Lượt | Khách; đối tác với phần voucher thu lại tiền |
| **APP** | **SOS App (khi mất điện)** | Lượt NVAN ghi trên SOS App khi làn mất điện; có từ 03/2027 (A-06). | Lượt | Khách |
| **VG** | **Vé giấy (SOS App)** | Vé giấy theo số series đồng bộ từ SOS App khi không ghi được tại làn; không gồm vé giấy QR ở làn ô tô (thuộc Tại làn). | Lượt (số series) | Khách |
| **MT** | **Mất / hỏng thẻ, vé** | Phí theo biên bản mất hoặc hỏng thẻ vãng lai, vé giấy. | Biên bản | Khách |
| **CT** | **Cấp thẻ thuê bao** | Phí cấp thẻ thuê bao, cả cấp lần đầu và cấp lại (kể cả cấp lại khi mất thẻ) (A-16). | Phiếu thu | Khách thuê bao |
| **VA** | **Công nợ voucher** | Lượt dùng voucher vé âm do BQL cấp cho gian hàng, khối văn phòng (A-14). | Lượt | Gian hàng, khối văn phòng |
| **TB** | **Thuê bao** | Tiền hợp đồng thuê bao theo tháng, lấy từ SAP (xem ở khối M5). | Thuê bao – tháng | Khách thuê bao |

**Thứ tự ưu tiên xếp nguồn thu (BR04):** Mỗi lượt Đã ra được xét lần lượt theo thứ tự sau và xếp vào nguồn của điều kiện đầu tiên đúng (phí mất thẻ thu cùng lượt tách thành khoản `MT` riêng):
1. Thẻ thuê bao còn hiệu lực và lượt không phát sinh phí → `SUB` (*Lượt thuê bao*, chỉ đếm, không tính doanh thu).
2. Được miễn 100% giá niêm yết theo một chính sách → `FREE` (*Miễn phí toàn bộ*, chỉ đếm, không tính doanh thu).
3. Khách dùng voucher vé âm → `VA` (*Công nợ voucher*).
4. Lượt ghi trên SOS App khi mất điện (từ 03/2027) → `APP` (*SOS App (khi mất điện)*).
5. Vé giấy theo series đồng bộ từ SOS App → `VG` (*Vé giấy (SOS App)*).
6. Các lượt còn lại → `VL` (*Tại làn*).

**10 lớp tiền của mỗi giao dịch (BR05):**
- `Doanh thu = Giá niêm yết − Miễn / giảm = Chưa VAT + VAT = Đã thu + Công nợ + Thất thu`
- `Tiền thực nhận = Tổng 4 phương thức (Tiền mặt + QR + Ví + VinClub)`
- `Đã thu = Tiền thực nhận − Thu thừa` (nên `Doanh thu = Tiền thực nhận + Công nợ + Thất thu − Thu thừa`)
- Một lượt chỉ có *Thất thu* hoặc *Thu thừa*, không có cả hai. Mã giảm giá VCR nằm trong *Miễn / giảm*; vé âm và voucher thu lại tiền nằm trong *Công nợ*.

### 4.3 Vòng đời lượt gửi xe
Báo cáo dùng chung vòng đời 2 trạng thái với *Báo cáo chỗ đỗ và xe ra vào* (PRD-CMS115): `Đang trong bãi` và `Đã ra`.

```mermaid
flowchart LR
    S(( )) --> A["Xe qua làn vào<br/>(làn tự động; CSKH bổ sung trên CMS)"]
    A --> B["Đang trong bãi"]
    B --> C["Xe qua làn ra<br/>(làn tự động; CSKH bổ sung trên CMS)"]
    C --> D["Đã ra"]
    D --> E((( )))
```
*Hình 1. Vòng đời lượt gửi xe (SOS App khi mất điện ghi nhận vào/ra từ 03/2027)*

| Trạng thái | Lượt vào trạng thái này khi | Chuyển sang | Trong báo cáo doanh thu |
| :--- | :--- | :--- | :--- |
| **Đang trong bãi** | Có lần vào ghi tại làn, hoặc do CSKH tạo bổ sung trên CMS khi xe ra mà không có lượt vào. | Đã ra | Chưa ghi nhận doanh thu. |
| **Đã ra** | Có lần ra ghi tại làn, hoặc do CSKH tạo bổ sung khi xe vào lại mà lượt trước chưa ra. | Không chuyển tiếp | Ghi nhận doanh thu theo ngày doanh thu và ca của giờ ra (§4.4). |

- **Cờ `Ra không thu đủ`:** lượt Đã ra có `Thất thu > 0` (`Đã thu + Công nợ < Doanh thu`). Lý do gồm 5 loại: *Mở barrier thủ công*, *Lỗi thanh toán*, *Thu thiếu*, *Chờ xác nhận thanh toán*, *Không xác định*.
- **Không có trạng thái Hủy:** mọi chỉnh sửa sai sót trên dữ liệu đã chốt được thực hiện qua hoàn tiền hoặc thao tác nghiệp vụ nguồn và ghi thành dòng *Điều chỉnh sau chốt* (§4.4).
- **Trạng thái giao dịch thu tiền:** `Thành công`, `Chờ xác nhận`, `Thất bại`, `Đã hoàn` (chỉ giao dịch `Thành công` và khoản hoàn tiền âm `Đã hoàn` được cộng trừ vào *Tiền thực nhận*).

### 4.4 Ngày doanh thu, tự động chốt số và điều chỉnh sau chốt
- **Ngày doanh thu:** bắt đầu lúc `07:00` (tham số `P-01` theo khu đô thị, có ngày hiệu lực, khai báo tại M13), gọi theo ngày bắt đầu (A-08). Lượt ghi theo giờ xe ra (kể cả khi trả trước trên web – A-09); biên bản theo giờ lập; phiếu thu theo giờ lập phiếu; vé giấy theo ngày và ca đồng bộ từ SOS App; thuê bao theo tháng dịch vụ.
- **Ca trực:** mỗi lượt/khoản thu thuộc ca chứa giờ ra/giờ lập theo lịch ca của bãi (D-09). Bãi chưa khai báo ca thì cả ngày là một ca *"Cả ngày"*.
- **Cơ chế tự động chốt số:**
  - Mỗi sáng sau khi ngày doanh thu hôm trước (`T-1`) kết thúc, hệ thống tự động tổng hợp và **tự động chốt số liệu theo ngày doanh thu** đến hết `T-1` (`cutoff`). Người dùng xem được số liệu đến hết ngày doanh thu `T-1`.
  - **Tự động chốt kỳ:** khi kỳ kế toán (tháng) đã kết thúc (ngày cuối tháng `≤ cutoff`), hệ thống tự động chuyển trạng thái kỳ sang **Đã tự động chốt kỳ** (`Đã chốt kỳ`) mà không cần thao tác chốt ca / chốt kỳ thủ công.
- **Điều chỉnh sau chốt:** mọi khoản làm thay đổi số liệu của ca/ngày đã chốt (ví dụ cổng thanh toán báo kết quả QR muộn, hoàn tiền, CSKH bổ sung/sửa lượt, lập/hủy phiếu thu sau chốt) **không sửa đè vào số liệu đã chốt** mà được hệ thống ghi thành một bản ghi trong danh sách **Điều chỉnh sau chốt** (tab của M6), gồm: ngày ghi nhận, kỳ điều chỉnh, ngày doanh thu gốc, kỳ phát sinh, khu đô thị, mã giao dịch gốc, lý do, số chênh của 10 lớp tiền và người thực hiện. Các khoản điều chỉnh làm thay đổi *Tiền mặt + QR* được tự động tách thành sheet `DieuChinh_X2` khi Kế toán xuất file **ZFI014** tại M8.

### 4.5 Phân cấp đơn vị
- Dùng phân cấp sẵn có **Khu đô thị → Bãi xe** (không thêm cấp TTTM).
- Các cấu hình gắn với cấp khu đô thị (M13): giờ bắt đầu ngày doanh thu (`P-01`), thuế suất VAT (`P-02`), ngưỡng quá hạn công nợ (`P-03`), và 4 mã SAP (`Mã TTTM / Profit Center`, `Mã công ty`, `Mã chi nhánh`, `Số hợp đồng / Assignment`) phục vụ xuất **ZFI014**.
- Phân quyền xem và thao tác áp dụng theo Khu đô thị; đơn vị nhận voucher và hợp đồng thuê bao từ SAP gắn với Khu đô thị tương ứng.

### 4.6 Trang Báo cáo doanh thu và bố cục menu mới

**Cấu trúc menu liên quan đến doanh thu trên CMS:**

| Nhóm menu | Màn hình | Mã | Vai trò chính |
| :--- | :--- | :--- | :--- |
| **Báo cáo** | **Báo cáo doanh thu** | M1 – M5 | Trang tổng quan biểu đồ, chỉ xem; 6 thẻ KPI, **5 biểu đồ** (bố cục `1 full + 2 + 2`), popup P7/P8, P9, P10, P12, P13, xuất mẫu 4.3. |
| **Quản lý doanh thu** | **Đối soát doanh thu** | M6, D1 | 3 tab: *Danh sách giao dịch* (kèm trang chi tiết D1), *Phiếu thu cấp thẻ* (P6, P2), *Điều chỉnh sau chốt*. |
| **Quản lý doanh thu** | **Doanh thu tổng hợp** | M8 | Tổng hợp số liệu đã tự động chốt theo ngày/ca; tải *Báo cáo doanh thu tổng hợp* và *ZFI014*. |
| **Voucher** | **Quản lý voucher hóa đơn**, **Quản lý gian hàng**, **Lịch sử voucher**, **Báo cáo Voucher**, **Công nợ voucher** | M9 | Quản lý voucher sẵn có và theo dõi, đối soát, ghi nhận/hủy thanh toán công nợ voucher (P1, P2). |
| **Cấu hình** | **Chính sách miễn / giảm**, **Cấu hình doanh thu** | M12, M13 | Khai báo danh mục chính sách miễn / giảm và tham số doanh thu + mã SAP theo khu đô thị. |

> *(Hình 2. Ảnh chụp giao diện trang Báo cáo doanh thu – bố cục tinh gọn 5 biểu đồ: Hàng 1 Tiền thu theo ngày full-width, Hàng 2 Dòng tiền & Nguồn thu + Miễn/giảm Donut, Hàng 3 Công nợ voucher + Doanh thu thuê bao)*

**Thành phần của trang Báo cáo › Báo cáo doanh thu:**

| Thành phần | Mô tả |
| :--- | :--- |
| **Tiêu đề & Nút xuất** | Đường dẫn `Báo cáo › Báo cáo doanh thu`, tiêu đề, mô tả *"Số liệu đến hết ngày doanh thu dd/mm/yyyy · GMT+7"*; góc phải có nút **Xuất báo cáo (mẫu 4.3)**. |
| **Panel Điều kiện báo cáo** | Bộ lọc chọn nhiều (*Multi-select*): **Công ty PnL / Khu đô thị**, **Bãi xe**, **Phương tiện**; **Kỳ báo cáo** (`Từ ngày` – `Đến ngày`, chọn nhanh *Tháng này*, *Tháng trước*, *7 ngày trước*); nút **Xóa bộ lọc** và nút **Áp dụng** (hiện nhãn `Chưa áp dụng` khi đang sửa). Bên dưới hiện dòng trạng thái kỳ: `Kỳ MM/YYYY · Đã tự động chốt kỳ` (hoặc `X/Y khu đã chốt kỳ` / `Đang mở`). |
| **Hàng chỉ số tóm tắt (6 thẻ KPI)** | (1) **Doanh thu (₫)** (`X lượt tính doanh thu`), (2) **Đã thu (₫)** (`X% doanh thu`), (3) **Còn nợ voucher (₫)** (`Quá hạn X ₫`), (4) **Thất thu (₫)** (`X% doanh thu`, tô cảnh báo khi > 0; bấm để lọc theo *Lý do thất thu* ở màn tra cứu — không tách chart riêng do trường hợp hiếm gặp), (5) **Miễn / giảm (₫)** (`X lượt · Y nhóm chính sách`), (6) **Doanh thu thuê bao (₫)** (`Tháng MM/YYYY · X thuê bao`). |
| **Thẻ biểu đồ (5 biểu đồ – bố cục `1 full + 2 + 2`)** | Tiêu đề, dòng tóm tắt, nút công cụ (nếu có), vùng vẽ (mỗi biểu đồ có ErrorBoundary và trạng thái tải riêng), ghi chú cách đọc, chân thẻ có nút **Xem số liệu chi tiết ↗** mở popup lớn chỉ xem kèm nút **Xuất dữ liệu**. |

| Biểu đồ | Khối | Dạng hiển thị | Popup chi tiết |
| :--- | :--- | :--- | :--- |
| **01. Tiền thu theo ngày và phương thức** *(Full-width – Hàng 1)* | M2 | **Biểu đồ xu hướng Area/Line (70% trái)** (đường cong mượt `Tổng tiền thu & voucher` có nền gradient, trục Y phân vạch gọn, đường nét đứt `Trung bình ngày`, dải nền cuối tuần `T7/CN`, tooltip đầy đủ 5 kênh khi di chuột) kết hợp **Bảng Cơ cấu theo phương thức (30% phải)** (5 phương thức sắp giảm dần kèm thanh tỷ trọng, số tiền, `%` và dòng tổng hợp `%` *Không tiền mặt*; bấm tên phương thức để lọc xu hướng riêng trên biểu đồ trái) | **P9** – theo ngày doanh thu (mở rộng theo ca), kèm link Điều chỉnh sau chốt |
| **02. Dòng tiền & Doanh thu theo nguồn thu** *(Hàng 2 – Trái)* | M1 | **Dải cầu nối dòng tiền thu gọn (Revenue Bridge Strip)** (`Giá niêm yết − Miễn/giảm = Doanh thu` + thanh 100% `Đã thu / Công nợ / Thất thu`) + **Danh sách 6 nguồn thu sắp giảm dần** (thanh tỷ trọng, số lượt/BB/phiếu, số tiền & `%`) | **P7/P8 hợp nhất (2 tab):** *Theo nguồn thu* (mở rộng Loại xe) \| *Theo công ty PnL* (mở rộng Bãi xe) |
| **03. Miễn / giảm theo chính sách** *(Hàng 2 – Phải)* | M3 | **Donut Chart** gộp theo nhóm chính sách / đợt voucher (**Top 4 + Khác**) + chú giải chi tiết & link *lượt VinFast cần kiểm tra* | **P10** – theo từng mã chính sách / voucher, có công tắc *Tách theo công ty PnL* |
| **04. Công nợ voucher theo loại đơn vị** *(Hàng 3 – Trái)* | M4 | **Horizontal Stacked Bar** sắp giảm dần (`Đã trả`, `Trong hạn`, `Quá hạn`) + **Top 3 đơn vị còn nợ nhiều nhất** (kèm nhãn đỏ **Quá hạn**) | **P12** – theo từng đơn vị nhận voucher, có lọc *Loại đơn vị* |
| **05. Doanh thu thuê bao** *(Hàng 3 – Phải)* | M5 | **Hộp Tổng doanh thu bãi xe tháng** (thanh tỷ trọng 100% `Theo lượt` vs `Thuê bao SAP` + nhãn `% Đã thu TB`) + **Biểu đồ Dumbbell / Dot-Range** (8 nhóm sắp giảm dần, chấm xanh `Đã thu` nối vòng cam `Doanh thu` thể hiện khoảng hở `Chưa thu`, chấm xanh lá `Thu đủ 100%`, trục X chia mốc & tooltip chi tiết) | **P13** – theo nhóm thuê bao, chọn *Tháng dịch vụ*, công tắc *Tách theo công ty PnL* |

> **Lưu ý về Thất thu theo lý do:** Sau khi rà soát với BO, trường hợp thất thu rất hiếm xảy ra nên **bỏ biểu đồ "Thất thu theo lý do"** trên trang Báo cáo doanh thu; người dùng theo dõi tổng thất thu qua thẻ KPI **`Thất thu (₫)`** và bấm vào để lọc chi tiết theo *Lý do thất thu* trên màn tra cứu. File Excel mẫu 4.3 xuất từ trang vẫn giữ sheet `5-ThatThu` để phục vụ đối chiếu định kỳ.

**Quy tắc tương tác của trang:**
- Bấm vào bất kỳ cột, đoạn màu, lát cắt Donut, điểm trên đường xu hướng hoặc con số màu xanh trong popup đều chuyển sang **Đối soát doanh thu (M6)** (hoặc **Công nợ voucher M9** với chỉ tiêu công nợ voucher) lọc sẵn đúng điều kiện tạo nên con số đó, kèm nút **Quay lại báo cáo** để khôi phục nguyên ngữ cảnh trước đó.
- Mỗi biểu đồ tải độc lập và có vùng bắt lỗi riêng (*Không tải được dữ liệu* kèm nút *Thử lại*); lỗi ở một biểu đồ không ảnh hưởng biểu đồ khác.
- Khối Thuê bao (biểu đồ 05 và thẻ KPI thứ 6) dùng tháng chứa ngày kết thúc kỳ báo cáo; P13 cho phép chọn tháng dịch vụ khác.
- Bảng màu thống nhất: xanh dương (`#397ac5`) = *Đã thu / Tiền mặt / Đã trả*; cam (`#e68446`) = *Công nợ / QR / Trong hạn / Chưa thu*; xanh lá (`#34a283`) = *Ví*; hồng (`#ca729b`) = *VinClub*; tím (`#8468be`) = *Voucher*; đỏ (`#d94753`) = *Thất thu / Quá hạn*.

---

## 5. PRE-CONDITION
1. Người dùng đã đăng nhập CMS và được cấp quyền truy cập màn hình tương ứng cho ít nhất một khu đô thị (FR10).
2. Khu đô thị, bãi xe, ca trực đã được khai báo; tham số ngày doanh thu (`P-01`), thuế suất VAT (`P-02`), ngưỡng quá hạn (`P-03`) và mã SAP (`D-10`) đã được khai báo tại M13.
3. Lượt đã ra có đủ giá niêm yết, miễn / giảm, doanh thu, loại xe, voucher đã dùng; giao dịch thu tiền có phương thức (4 phương thức) và trạng thái (`D-01, D-02, D-04, D-08`).
4. Danh mục chính sách miễn / giảm đã được khai báo ở M12; dữ liệu voucher có loại nghiệp vụ và đơn vị nhận (`D-03, D-04`).

---

## 6. POST-CONDITION
1. Người dùng chỉ thấy số liệu của các khu đô thị mình được phân quyền và khớp đúng bộ lọc đã áp dụng.
2. Mọi màn hình báo cáo/tổng hợp ghi rõ mốc số liệu (`Số liệu đến hết ngày doanh thu dd/mm/yyyy · GMT+7`) và trạng thái tự động chốt kỳ.
3. Mọi con số trên trang Báo cáo doanh thu khi bấm mở sang M6 hoặc M9 đều cho dòng tổng khớp chính xác với con số vừa bấm; file Excel xuất ra khớp số liệu trên màn hình tại thời điểm xuất.
4. Số liệu các ngày/kỳ đã tự động chốt không bị sửa đè; mọi thay đổi phát sinh sau chốt được lưu thành dòng *Điều chỉnh sau chốt*. Trang Báo cáo doanh thu và *Doanh thu tổng hợp* ở chế độ chỉ đọc; mọi thao tác ghi ở M6 (tab *Phiếu thu cấp thẻ*), M9 (*Công nợ voucher*) và Cấu hình đều được ghi nhật ký đầy đủ.

---

## 7. USE CASE

### 7.0 Quy tắc dùng chung

| Quy tắc | Áp dụng trong tài liệu này |
| :--- | :--- |
| **Bố cục màn hình** | Đường dẫn (breadcrumb) trên cùng; tiêu đề màn và mô tả mốc số liệu; nút thao tác chính ở góc phải (nút đỏ cho thao tác chính như *Tải số liệu ZFI014*, *Ghi nhận thanh toán*, *Lập phiếu thu*; nút viền cho *Xuất báo cáo*, *Xuất dữ liệu*, *Tải báo cáo doanh thu*, *Quay lại báo cáo*). |
| **Bộ lọc chuẩn** | Đặt trong panel *Điều kiện báo cáo* / *Bộ lọc tra cứu*: hỗ trợ chọn nhiều (*Multi-select*) cho Khu đô thị, Bãi xe, Phương tiện và các chiều đặc thù (trong cùng một bộ lọc: khớp một trong các lựa chọn; giữa các bộ lọc: đáp ứng đồng thời). Khi thay đổi bộ lọc chưa bấm **Áp dụng** sẽ hiện nhãn `Chưa áp dụng`. Nút **Xóa bộ lọc** đặt lại toàn bộ bộ lọc. Ngăn kéo bên phải **Bộ lọc nâng cao** dùng cho M6 (*Đối soát doanh thu*). |
| **Khoảng thời gian** | Tối đa **31 ngày**, không vượt quá ngày đã có số liệu (`cutoff` = `T-1`, riêng tab *Phiếu thu cấp thẻ* và *Điều chỉnh sau chốt* lấy đến hôm nay). Chọn nhanh: **Tháng này**, **Tháng trước**, **7 ngày trước** (riêng M8 có thêm **Ngày gần nhất (T-1)**). Mặc định **7 ngày gần nhất đến `cutoff`**. |
| **URL, Phân trang & Cột** | Bộ lọc lưu trên URL; bấm *Quay lại* giữ nguyên vị trí cuộn và trạng thái danh sách; phân trang `20 / 50 / 100` dòng (mặc định 20); M6 có ngăn kéo **Tùy chỉnh cột** lưu theo vai trò & khu đô thị. |
| **Popup & Xác nhận** | Popup lớn chỉ xem cho bảng số liệu chi tiết (**P7 – P13**); popup vừa cho form tạo mới (**P1** Ghi nhận thanh toán, **P6** Lập phiếu thu); popup nhập lý do bắt buộc tối đa 500 ký tự kèm bộ đếm `x/500` (**P2** – dùng cho *Hủy thanh toán* ở M9 và *Hủy phiếu thu* ở M6), nút xác nhận chỉ bật khi đã nhập lý do. |
| **Định dạng hiển thị** | Ô trống hiện `"—"`; ngày `dd/mm/yyyy`, giờ 24h (`GMT+7`); số tiền phân cách hàng nghìn bằng dấu chấm, đơn vị ghi ở tiêu đề cột `(₫)`. Tỷ lệ ở dòng tổng tính từ `Tổng tử số ÷ Tổng mẫu số`, mẫu số = 0 hiện `"—"`. Người chỉ có quyền một số KĐT thì dòng tổng ghi *"Tổng trong phạm vi quyền"*. |
| **Phân quyền** | Ẩn menu/nút không có quyền; truy cập trực tiếp URL ngoài phạm vi quyền hoặc KĐT/bãi ngoài phạm vi sẽ hiển thị màn hình **403 – Bạn không có quyền truy cập**. |

#### Ngoại lệ dùng chung cho M1 – M6, M8, M9

| ID | Tình huống | Xử lý |
| :--- | :--- | :--- |
| **EX-BC3-7.0-01** | Kỳ không hợp lệ: thiếu ngày, ngày bắt đầu sau ngày kết thúc, ngày kết thúc vượt quá ngày chốt `cutoff`, hoặc kỳ dài hơn 31 ngày. | Hiển thị thông báo lỗi ngay dưới ô *Kỳ báo cáo*, vô hiệu hóa nút **Áp dụng**, không chạy báo cáo. |
| **EX-BC3-7.0-02** | Người dùng không có quyền với màn hình, khu đô thị, bãi xe hoặc bản ghi chi tiết đang truy cập. | Không hiển thị dữ liệu; hiển thị màn hình **403** kèm nút *Về trang chủ*. |
| **EX-BC3-7.0-03** | Số liệu ngày hôm qua chưa tổng hợp xong. | Dùng ngày chốt gần nhất đã có (`cutoff`); ghi rõ mốc ngày trên tiêu đề mô tả. |
| **EX-BC3-7.0-04** | Nguồn thu chưa có dữ liệu nguồn (`SOS App (khi mất điện)` trước 03/2027). | Hiện chữ nghiêng *"Chưa có dữ liệu · dự kiến 03/2027"* trên biểu đồ 02 và *"Chưa có dữ liệu"* trong bảng P8; nguồn đã có dữ liệu nhưng không phát sinh hiện `0`. |
| **EX-BC3-7.0-05** | Có lượt không cân bằng (`Doanh thu ≠ Tiền thực nhận + Công nợ + Thất thu − Thu thừa` hoặc `Doanh thu ≠ Chưa VAT + VAT`). | Vẫn hiển thị số liệu; hiện banner cảnh báo đỏ trên cùng nêu số lượt không cân bằng và các khu đô thị bị ảnh hưởng. |
| **EX-BC3-7.0-06** | (a) Lượt thiếu dữ liệu giá niêm yết/miễn giảm; (b) lượt chưa xác định loại xe; (c) bãi đã ngừng hoạt động. | (a) Coi giá niêm yết = doanh thu, miễn giảm = 0, gắn cờ *"Thiếu dữ liệu miễn / giảm"*; (b) xếp vào *"Chưa xác định"*, không bỏ khỏi tổng; (c) lượt cũ vẫn tính cho KĐT. |
| **EX-BC3-7.0-07** | Hệ thống lỗi khi tải dữ liệu hoặc lỗi vẽ một biểu đồ. | Hiện thông báo *"Không tải được dữ liệu"* kèm nút **Thử lại**, giữ nguyên bộ lọc đang chọn; lỗi từng biểu đồ cô lập trong thẻ đó. |

---

### 7.1 Khối Dòng tiền & Nguồn thu (M1: biểu đồ 02; popup P7/P8 hợp nhất 2 tab)

#### 7.1.1 Business Flow
1. Người dùng (BQL, Kế toán, Ban Vận hành VCR) mở **Báo cáo › Báo cáo doanh thu**; trang tự chạy với bộ lọc mặc định (tất cả đơn vị trong quyền, tất cả bãi, tất cả phương tiện, 7 ngày gần nhất đến `cutoff`).
2. Người dùng thay đổi Công ty PnL / Bãi xe / Phương tiện / Kỳ báo cáo rồi bấm **Áp dụng** để cập nhật 6 thẻ KPI và 5 biểu đồ.
3. Thẻ **Dòng tiền & Doanh thu theo nguồn thu** gộp gọn 2 góc nhìn tài chính trong cùng một khối:
   - **Dải cầu nối dòng tiền thu gọn (Revenue Bridge Strip)** ở phần đầu: hiển thị phương trình `Giá niêm yết − Miễn / giảm = Doanh thu` kèm thanh tỷ trọng 100% chia 3 phần `Đã thu`, `Công nợ`, `Thất thu` (mọi số và đoạn màu đều bấm để tra cứu).
   - **Danh sách 6 nguồn thu sắp giảm dần** ở phần chính: hiển thị rõ số lượt / biên bản / phiếu thu, thanh tỷ trọng, số tiền `(₫)` và `%` đóng góp trên tổng doanh thu; nguồn `SOS App (khi mất điện)` chưa phát hành hiển thị chữ nghiêng ở cuối.
4. Người dùng bấm **Xem số liệu chi tiết ↗** để mở popup hợp nhất **2 tab**:
   - **Tab 1 – Theo nguồn thu (P8):** 6 nguồn thu tính doanh thu (bấm mở rộng theo **Loại xe**) + 2 dòng không tính doanh thu (*Miễn phí toàn bộ*, *Lượt thuê bao*).
   - **Tab 2 – Theo công ty PnL (P7):** đầy đủ các lớp tiền theo từng **Công ty PnL** (bấm mở rộng theo **Bãi xe**).
5. Bấm bất kỳ thành phần nào trên thẻ hoặc con số màu xanh trong popup sẽ chuyển sang màn tra cứu lọc sẵn đúng tập giao dịch tạo nên số đó.

#### 7.1.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Mở Báo cáo › Báo cáo doanh thu
    UI->>BE: Tổng hợp sổ doanh thu theo bộ lọc mặc định (7 ngày đến T-1)
    BE-->>UI: 6 KPI + 5 biểu đồ (tải độc lập từng thẻ)
    UI-->>User: Hiển thị Dashboard Báo cáo doanh thu (1 full + 2 + 2)
    User->>UI: Chọn nhiều Công ty PnL / Bãi / Phương tiện / Kỳ và bấm Áp dụng
    alt Kỳ không hợp lệ (>31 ngày hoặc > cutoff)
        UI-->>User: Báo lỗi dưới ô Kỳ, khóa nút Áp dụng
    else Bộ lọc hợp lệ
        UI->>BE: Cập nhật URL và tính lại số liệu
        BE-->>UI: Số liệu mới cho 6 KPI và 5 biểu đồ
    end
    User->>UI: Bấm "Xem số liệu chi tiết" ở thẻ Dòng tiền & Doanh thu theo nguồn thu
    UI-->>User: Mở popup 2 tab (Theo nguồn thu | Theo công ty PnL) kèm nút Xuất dữ liệu
    User->>UI: Bấm nguồn thu / đoạn cầu nối / con số màu xanh
    UI-->>User: Mở màn tra cứu lọc sẵn đúng giao dịch tạo nên số đó
```

#### 7.1.3 Màn hình

> *(Hình 3. Thẻ Dòng tiền & Doanh thu theo nguồn thu hợp nhất cùng Popup 2 tab Theo nguồn thu / Theo công ty PnL — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Dải cầu nối dòng tiền (Bridge Strip)** | Dòng công thức bấm được: `Giá niêm yết − Miễn / giảm = Doanh thu`, bên dưới là thanh 100% chia 3 đoạn màu `Đã thu`, `Công nợ`, `Thất thu` kèm tỷ lệ `%`. Ghi chú cuối thẻ theo dõi riêng *Thu thừa*. |
| **Danh sách 6 nguồn thu** | Sắp giảm dần theo doanh thu: `Tại làn (VL)`, `Công nợ voucher (VA)`, `Vé giấy (SOS App) (VG)`, `Cấp thẻ thuê bao (CT)`, `Mất / hỏng thẻ, vé (MT)`, và `SOS App (khi mất điện) (APP)` (chưa có dữ liệu ở cuối). Mỗi dòng có tên nguồn, số lượt/biên bản/phiếu, thanh tỷ trọng, số tiền `(₫)` và `%` đóng góp. |
| **Popup chi tiết (2 tab P8 / P7)** | Tab **Theo nguồn thu** (6 nguồn mở rộng theo *Loại xe* + `Miễn phí toàn bộ (FREE)` + `Lượt thuê bao (SUB)`) và Tab **Theo công ty PnL** (mở rộng theo *Bãi xe*). Cả hai tab có đủ 10 lớp tiền, 4 phương thức thanh toán, *Tiền thực nhận*, *Còn phải thu* và nút **Xuất dữ liệu**. |

**Quy tắc và trường hợp biên:**
- Mọi dòng thỏa `Doanh thu = Đã thu + Công nợ + Thất thu` (trong đó `Đã thu = Tiền thực nhận − Thu thừa`).
- Biên bản mất / hỏng (`MT`) và phiếu thu cấp thẻ (`CT`) đếm ở cột `Số biên bản / phiếu`, không cộng vào `Số lượt` của dòng Tổng cộng.
- Lượt giảm một phần vẫn thuộc nguồn của lượt (phần giảm ở cột *Miễn / giảm*); lượt miễn 100% nằm ở dòng `Miễn phí toàn bộ (FREE)`. Vì vậy tổng *Miễn / giảm* trên KPI và M3 bằng `Miễn / giảm` của các nguồn thu cộng giá trị `Miễn phí toàn bộ`.
- Giá niêm yết, Chưa VAT, VAT không phải liên kết bấm được trong bảng chi tiết; các con số còn lại (khác 0) bấm để tra cứu.

#### 7.1.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.1-01** | Khi mở *Báo cáo doanh thu*, hệ thống tự chạy kỳ 7 ngày gần nhất đến `cutoff`; 6 thẻ KPI và **5 biểu đồ** hiển thị cân đối (`1 full + 2 + 2`); dòng `SOS App (khi mất điện) (APP)` hiển thị *"Chưa có dữ liệu · dự kiến 03/2027"* nếu kỳ trước 03/2027 và chưa có lượt. |
| **AC-BC3-7.1-02** | Dải cầu nối dòng tiền và mọi dòng trong 2 tab popup P7/P8 luôn thỏa `Doanh thu = Đã thu + Công nợ + Thất thu` và `Doanh thu = Chưa VAT + VAT`; khoản *Thu thừa* không cộng vào *Đã thu*. |
| **AC-BC3-7.1-03** | Khi khách mất thẻ vãng lai khi ra, phí gửi xe nằm ở `Tại làn (VL)` (tăng 1 lượt), phí mất thẻ nằm ở `Mất / hỏng thẻ, vé (MT)` (tăng 1 biên bản, không cộng vào tổng lượt). |
| **AC-BC3-7.1-04** | Bấm vào thanh `Tại làn (VL)` hoặc chip `Đã thu` trên dải cầu nối sẽ mở màn tra cứu lọc sẵn đúng điều kiện tương ứng, dòng tổng đối chiếu khớp đúng con số hiển thị. |
| **AC-BC3-7.1-05** | Khi một biểu đồ gặp lỗi render, chỉ thẻ biểu đồ đó hiện *"Không tải được dữ liệu"* kèm nút **Thử lại**; 4 biểu đồ còn lại vẫn hoạt động bình thường. |

---

### 7.2 Khối Thu tiền theo ngày (M2: biểu đồ 01; popup P9)

#### 7.2.1 Business Flow
1. BPAN, Kế toán mở **Báo cáo › Báo cáo doanh thu**. **Biểu đồ 01** đặt ở vị trí hàng đầu tiên (full-width ngay dưới 6 thẻ KPI), kết hợp 2 vùng song song trong cùng một thẻ (tính trên tất cả loại xe):
   - **Vùng trái (~70%) – Biểu đồ xu hướng Area/Line:** đường cong mượt thể hiện **Tổng tiền thu & voucher** theo từng ngày doanh thu kèm nền gradient nhẹ, trục tung chia mốc tròn tự động, **đường nét đứt `Trung bình ngày (TB)`**, dải nền nhấn cuối tuần (`T7`, `CN`) và tooltip hiển thị chi tiết đủ 5 kênh khi di chuột vào bất kỳ ngày nào.
   - **Vùng phải (~30%) – Bảng Cơ cấu theo phương thức trong kỳ:** liệt kê 5 kênh (`QR`, `Tiền mặt`, `VinClub`, `Ví`, `Voucher`) sắp giảm dần theo giá trị kèm thanh tỷ trọng, số tiền `(₫)`, tỷ lệ `%`, và dòng tóm tắt **Không tiền mặt (`QR, Ví, VinClub`)** ở cuối.
2. Người dùng bấm vào **tên hoặc thanh tỷ trọng của một phương thức** ở bảng bên phải (ví dụ `QR`) để lọc biểu đồ Area/Line bên trái sang **xu hướng ngày riêng của phương thức đó** (trục Y và đường `Trung bình ngày` tự động co giãn theo phương thức đang chọn; bấm **`× Xem tổng`** hoặc bấm lại phương thức để quay về tổng).
3. Bấm vào **điểm/ngày trên biểu đồ xu hướng** để mở màn tra cứu lọc sẵn đúng ngày doanh thu đó (kèm phương thức nếu đang lọc riêng một phương thức); bấm vào **số tiền của một phương thức** ở bảng bên phải để mở màn tra cứu lọc sẵn phương thức đó cho toàn kỳ; bấm **Xem số liệu chi tiết ↗** để mở **P9** (mở rộng từng ca của từng bãi + banner điều chỉnh sau chốt).

#### 7.2.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Xem Biểu đồ 01 (full-width) trên Báo cáo doanh thu
    UI-->>User: Area/Line Tổng thu theo ngày (70%) + Bảng Cơ cấu 5 phương thức & % không tiền mặt (30%)
    alt Chọn phương thức ở bảng bên phải (vd: QR)
        User->>UI: Bấm tên phương thức QR
        UI-->>User: Biểu đồ trái chuyển sang Area/Line riêng của QR, co giãn trục Y và TB ngày (nút "× Xem tổng")
    else Di chuột vào một ngày trên biểu đồ xu hướng
        User->>UI: Hover ngày dd/mm
        UI-->>User: Hiện tooltip chi tiết 4 phương thức + Voucher của ngày dd/mm
    else Bấm điểm/nhãn ngày hoặc số tiền phương thức
        User->>UI: Bấm ngày dd/mm hoặc số tiền phương thức
        UI-->>User: Mở màn tra cứu lọc sẵn đúng ngày và/hoặc phương thức tương ứng
    else Bấm "Xem số liệu chi tiết"
        User->>UI: Bấm "Xem số liệu chi tiết"
        UI->>BE: Tổng hợp theo từng ngày doanh thu và từng ca
        BE-->>UI: Dữ liệu ngày, ca, trạng thái chốt, số khoản điều chỉnh sau chốt
        UI-->>User: Hiển thị Popup P9 (mở rộng theo ca, có nút Xuất dữ liệu)
    end
```

#### 7.2.3 Màn hình

> *(Hình 4. Biểu đồ 01 Tiền thu theo ngày dạng Area/Line kết hợp Cơ cấu phương thức, trạng thái lọc riêng xu hướng QR và Popup P9 chi tiết theo ngày/ca — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Biểu đồ 01 – Vùng trái (Area/Line ~70%)** | Đường cong mượt (monotone spline) kèm nền gradient và điểm tròn cho từng ngày doanh thu; trục Y chia mốc tự động (`tr` / `k`), đường nét đứt `Trung bình ngày (TB)`, dải nền hồng nhạt cho cuối tuần (`T7`, `CN`), tooltip chi tiết 5 kênh khi di chuột. Hỗ trợ lọc nhanh từng phương thức kèm nút **`× Xem tổng`**. Không áp dụng lọc Loại xe. |
| **Biểu đồ 01 – Vùng phải (Cơ cấu phương thức ~30%)** | Danh sách 5 kênh (`Tiền mặt`, `QR`, `Ví`, `VinClub`, `Voucher`) sắp giảm dần theo tổng tiền trong kỳ, mỗi dòng gồm tên phương thức (bấm để xem xu hướng ngày riêng ở vùng trái), thanh tỷ trọng màu tương ứng, số tiền `(₫)` (bấm để tra cứu toàn kỳ) và tỷ lệ `%`. Cuối bảng có thẻ tổng hợp **Không tiền mặt (`QR, Ví, VinClub`)** kèm `%` và giá trị. |
| **P9 – Dòng** | Dòng *Tổng cộng* trên cùng; mỗi ngày doanh thu một dòng (mới nhất trên cùng), bấm `▸`/`▾` mở rộng ra các dòng `Bãi xe · Tên ca` (bãi chưa khai báo ca hiển thị *"Cả ngày"*). |
| **P9 – Cột tiền** | `Doanh thu (₫)`, `Tiền mặt (₫)`, `QR (₫)`, `Ví (₫)`, `VinClub (₫)`, `Voucher (₫)`, `Thất thu (₫)`, `Thu thừa (₫)`. Mã giảm giá VCR nằm trong *Miễn / giảm* (khối M3), không tính vào cột *Voucher*. |
| **P9 – Trạng thái chốt** | Chỉ xem: `Đã chốt kỳ`, `Đã chốt`, hoặc `Tạm tính · X/Y ca` (ở dòng ngày); `Đã chốt · <Người chốt>` hoặc `Chưa chốt` (ở dòng ca). Không có thao tác chốt trên trang báo cáo. |
| **P9 – Điều chỉnh sau chốt** | Khi có phát sinh trong kỳ, hiển thị banner cuối bảng: *"X khoản điều chỉnh sau chốt · Xem lịch sử ghi nhận"*. |

**Quy tắc và trường hợp biên:**
- Mỗi dòng thỏa: `Doanh thu = Tiền mặt + QR + Ví + VinClub + Voucher + Thất thu − Thu thừa`.
- Giao dịch có phương thức cũ là *Chuyển khoản* được tự động chuẩn hóa gộp vào cột `QR`.
- Tiền trả trước trên web và tiền trả bù khi lấy xe đều ghi nhận vào ngày doanh thu và ca của giờ xe ra (A-09).
- Dòng điều chỉnh sau chốt không cộng vào dòng *Tổng cộng* của P9.

#### 7.2.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.2-01** | Biểu đồ 01 hiển thị biểu đồ Area/Line tổng tiền thu & voucher theo ngày (kèm trục Y, đường `Trung bình ngày` khi kỳ > 1 ngày và dải nền `T7/CN`) song song bảng *Cơ cấu theo phương thức* (5 kênh sắp giảm dần + tỷ lệ không tiền mặt); khi lọc *Phương tiện*, số liệu biểu đồ và P9 vẫn tính trên tất cả loại xe. |
| **AC-BC3-7.2-02** | Bấm vào tên một phương thức ở bảng bên phải (ví dụ `QR`) chuyển biểu đồ Area/Line sang xu hướng ngày riêng của `QR`, tự động co giãn trục Y và tính lại đường `Trung bình ngày`; bấm `× Xem tổng` trở lại tổng ban đầu. |
| **AC-BC3-7.2-03** | Bấm vào nhãn/điểm của một ngày trên biểu đồ (hoặc số tiền phương thức ở bảng phải) sẽ mở màn tra cứu lọc sẵn đúng ngày doanh thu và/hoặc phương thức tương ứng với dòng tổng đối chiếu khớp chính xác con số hiển thị. |
| **AC-BC3-7.2-04** | Mở P9 không hiển thị nút chốt/mở chốt; khi có điều chỉnh sau chốt trong kỳ, bấm *Xem lịch sử ghi nhận* mở đúng danh sách điều chỉnh sau chốt cùng phạm vi lọc. |

---

### 7.3 Khối Miễn / giảm (M3: biểu đồ 03; popup P10)

#### 7.3.1 Business Flow
1. Ban Vận hành VCR, Kế toán xem **Biểu đồ 03** trên trang *Báo cáo doanh thu*: biểu đồ vòng tròn (**Donut**) hiển thị tỷ trọng và giá trị miễn / giảm theo từng **nhóm chính sách / nguồn voucher** (gộp các mã cùng đợt phát hành; giới hạn tối đa **Top 4 nhóm + `Khác`** để các lát cắt rõ nét).
2. Nếu có lượt áp chính sách VinFast (`CS-01`) có dấu hiệu sai, ghi chú dưới biểu đồ hiển thị liên kết **`X lượt VinFast cần kiểm tra`** — bấm để mở màn tra cứu lọc sẵn các lượt đó.
3. Bấm vào tâm vòng tròn, lát cắt hoặc dòng chú giải để mở màn tra cứu lọc sẵn các lượt áp chính sách/nhóm mã tương ứng.
4. Bấm **Xem số liệu chi tiết ↗** để mở **P10**: bảng chi tiết đến từng mã chính sách và từng mã voucher giảm giá VCR, sắp giảm dần theo giá trị miễn / giảm; có công tắc **Tách theo công ty PnL** và nút **Xuất dữ liệu**.

#### 7.3.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Xem Biểu đồ 03 (Donut) trên Báo cáo doanh thu
    UI-->>User: Biểu đồ Donut (Top 4 nhóm + Khác), tổng tiền ở tâm, link lượt VinFast cần kiểm tra
    alt Bấm lát cắt Donut / chú giải / link VinFast cần kiểm tra
        UI-->>User: Mở màn tra cứu lọc sẵn mã chính sách / cờ cần kiểm tra
    else Bấm "Xem số liệu chi tiết"
        UI->>BE: Tổng hợp chi tiết theo từng mã chính sách / voucher
        BE-->>UI: Bảng mã chính sách, bên chịu chi phí, số lượt, miễn toàn bộ, giá niêm yết, miễn/giảm, cần kiểm tra, hiệu lực đến
        UI-->>User: Hiển thị Popup P10 (có công tắc Tách theo công ty PnL & Xuất dữ liệu)
    end
```

#### 7.3.3 Màn hình

> *(Hình 5. Biểu đồ 03 dạng Donut Top 4 + Khác kèm chú giải và Popup P10 chi tiết theo mã chính sách — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Biểu đồ 03 (Donut)** | Vòng tròn tỷ trọng giá trị miễn / giảm theo nhóm chính sách (`CS-01` – `CS-04`...) và nguồn đợt phát hành voucher giảm giá VCR (`VCR_DISCOUNT`). Hiển thị tối đa **4 nhóm lớn nhất + lát cắt `Khác (N nhóm)`** khi vượt quá 5 nhóm. Tâm vòng tròn hiện tổng tiền miễn / giảm (bấm được). Bên cạnh là bảng chú giải gồm tên nhóm, số lượt / số mã, số tiền và tỷ lệ `%`. Dưới biểu đồ có liên kết `X lượt VinFast cần kiểm tra` khi phát sinh. |
| **Popup P10** | Có công tắc **Tách theo công ty PnL**. Cột: `Mã chính sách`, `Chính sách`, (`Công ty PnL` khi bật tách), `Bên chịu chi phí`, `Số lượt`, `Miễn toàn bộ`, `Giá niêm yết (₫)`, `Miễn / giảm (₫)`, `Cần kiểm tra`, `Hiệu lực đến`. |

**Quy tắc và trường hợp biên:**
- Một lượt có thể áp nhiều chính sách (BR06): dòng *Tổng cộng* đếm số lượt không trùng (có thể nhỏ hơn tổng cột *Số lượt* của các dòng con).
- Tổng *Miễn / giảm* của P10 và Biểu đồ 03 luôn bằng `Miễn / giảm` của các nguồn thu (M1) cộng giá trị `Miễn phí toàn bộ (FREE)`.
- Vé âm (`NEGATIVE_TICKET`) và voucher thu lại tiền (`REIMBURSABLE`) thuộc **Công nợ** (M4), không xuất hiện tại M3.
- Lượt có miễn / giảm nhưng mã không nằm trong danh mục chính sách hoặc đợt voucher hiện ở dòng *"Chưa xác định chính sách"*.

#### 7.3.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.3-01** | Biểu đồ 03 hiển thị dạng Donut, gộp các mã voucher cùng đợt phát hành vào một nhóm; khi có trên 5 nhóm, **4 nhóm lớn nhất** hiện riêng và các nhóm còn lại gộp vào lát cắt `Khác (N nhóm)`. |
| **AC-BC3-7.3-02** | Tổng giá trị *Miễn / giảm* ở tâm biểu đồ 03 và dòng Tổng cộng P10 bằng `Miễn / giảm` của các nguồn tính doanh thu cộng giá trị *Miễn phí toàn bộ* ở P8 cùng bộ lọc. |
| **AC-BC3-7.3-03** | Bật công tắc *Tách theo công ty PnL* trong P10 sẽ tách từng chính sách theo từng đơn vị phát sinh và bổ sung cột `Công ty PnL`. |
| **AC-BC3-7.3-04** | Bấm liên kết `X lượt VinFast cần kiểm tra` dưới Biểu đồ 03 hoặc con số ở cột *Cần kiểm tra* trong P10 sẽ mở màn tra cứu lọc sẵn `policy=CS-01` và `review=1`. |

---

### 7.4 Khối Công nợ voucher (M4: biểu đồ 04; popup P12)

#### 7.4.1 Business Flow
1. BQL, Kế toán xem **Biểu đồ 04** (*Công nợ voucher theo loại đơn vị*): thanh ngang xếp chồng (`Đã trả`, `Trong hạn`, `Quá hạn`) sắp giảm dần theo phát sinh cho 3 loại đơn vị chính (*Gian hàng*, *Khối văn phòng*, *Đối tác*); khoản chưa xác định đơn vị nhận (nếu có) tách gọn thành ghi chú bấm được ở chân thẻ.
2. Ngay dưới biểu đồ là danh sách **Đơn vị còn nợ nhiều nhất (Top 3)** hiển thị tên đơn vị, số **Còn nợ** và nhãn đỏ **Quá hạn** (nếu > 0).
3. Bấm vào thanh/đoạn màu, tên/số tiền Top 3, hoặc số tiền công nợ trong **P12**, hệ thống mở thẳng màn **Công nợ voucher (M9)** ở chế độ đối chiếu theo đúng kỳ phát sinh và mốc `cutoff` (nếu có quyền M9).
4. **Thất thu theo lý do** không hiển thị thành chart riêng (do phát sinh hy hữu); người dùng theo dõi tổng thất thu trên thẻ KPI **`Thất thu (₫)`** đầu trang và bấm vào để lọc theo 5 *Lý do thất thu* ở màn tra cứu.

#### 7.4.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Xem Biểu đồ 04 (Công nợ voucher) trên Báo cáo doanh thu
    UI-->>User: Thanh xếp chồng theo loại đơn vị + Top 3 đơn vị còn nợ nhiều nhất (kèm Quá hạn)
    alt Bấm thanh loại đơn vị / Top 3 nợ nhiều nhất / nhãn Quá hạn
        UI-->>User: Mở Công nợ voucher (M9) ở chế độ đối chiếu theo kỳ & mốc cutoff
    else Bấm "Xem số liệu chi tiết"
        UI->>BE: Tổng hợp công nợ phát sinh, đã trả, còn nợ, quá hạn theo đơn vị
        BE-->>UI: Danh sách công nợ theo từng đơn vị nhận voucher
        UI-->>User: Hiển thị Popup P12 (chỉ xem, có lọc Loại đơn vị & Xuất dữ liệu)
    end
```

#### 7.4.3 Màn hình

> *(Hình 6. Biểu đồ 04 Công nợ voucher theo loại đơn vị + Top 3 đơn vị nợ nhiều nhất và Popup P12 — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Biểu đồ 04 (Công nợ voucher)** | Thanh ngang xếp chồng (`Đã trả`, `Trong hạn`, `Quá hạn`) sắp giảm dần theo loại đơn vị (`Gian hàng`, `Khối văn phòng`, `Đối tác`); khoản *Chưa xác định đơn vị* tách thành dòng ghi chú bấm được ở chân thẻ. Bên dưới là **Top 3 đơn vị còn nợ > 0 nhiều nhất** hiển thị rõ số *Còn nợ* và nhãn đỏ `QH ...` (khi có nợ quá hạn). |
| **Popup P12** | Có ô lọc **Loại đơn vị**. Cột: `Đơn vị`, `Công ty PnL`, `Loại đơn vị`, `Hợp đồng`, `Loại voucher` (`Vé âm` / `Thu lại tiền`), `Số lượt`, `Phát sinh (₫)`, `Đã trả (₫)`, `Còn nợ (₫)`, `Quá hạn (₫)`, `Lần trả gần nhất`. Chỉ xem, không có nút ghi nhận thanh toán. |

**Quy tắc và trường hợp biên:**
- Vé âm trả toàn bộ phí thực tế sau miễn / giảm của lượt, không có mức trần (A-14).
- Tuổi nợ tính từ ngày doanh thu của lượt đến mốc `cutoff` (trên báo cáo) hoặc đến hôm nay (trên M9 chế độ hiện tại); vượt quá tham số `P-03` (mặc định 30 ngày) thì tính vào *Quá hạn*.
- Không vẽ biểu đồ *Thất thu theo lý do* trên dashboard; khi có thất thu, thẻ KPI **`Thất thu (₫)`** tô cảnh báo đỏ và bấm vào để tra cứu + lọc theo *Lý do thất thu*.

#### 7.4.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.4-01** | Tổng *Phát sinh* của Biểu đồ 04 và P12 khớp với cột *Công nợ* ở M1; trang *Báo cáo doanh thu* không hiển thị thẻ biểu đồ *Thất thu theo lý do*. |
| **AC-BC3-7.4-02** | Bấm thẻ KPI **`Thất thu (₫)`** mở màn tra cứu lọc sẵn các giao dịch có thất thu, cho phép lọc sâu theo 5 *Lý do thất thu*. |
| **AC-BC3-7.4-03** | Bấm vào tên đơn vị hoặc nhãn đỏ `QH` trong Top 3 trên Biểu đồ 04 (hoặc thẻ KPI *Còn nợ voucher*) khi có quyền M9 sẽ mở màn **Công nợ voucher (M9)** lọc sẵn đúng đơn vị, kỳ phát sinh và mốc đối chiếu `cutoff`. |
| **AC-BC3-7.4-04** | Khoản công nợ voucher chưa xác định đơn vị nhận được tách gọn thành ghi chú bấm được ở chân thẻ thay vì vẽ thành thanh siêu mảnh trên cùng trục. |

---

### 7.5 Khối Thuê bao (M5: biểu đồ 05; popup P13)

#### 7.5.1 Business Flow
1. Kế toán, BQL xem **Biểu đồ 05** (*Doanh thu thuê bao*) trên trang *Báo cáo doanh thu*:
   - Phần đầu thẻ hiển thị **Hộp Tổng doanh thu bãi xe tháng `MM/YYYY`** gồm thanh tỷ trọng 100% so sánh `Theo lượt & khoản thu` vs `Thuê bao (SAP)` kèm nhãn tỷ lệ **`Đã thu TB XX,XX%`**.
   - Phần chính hiển thị **Biểu đồ Dumbbell / Dot-Range** cho 8 nhóm thuê bao sắp giảm dần theo doanh thu tháng trên trục ngang chia mốc tự động: mỗi dòng nối từ `0` đến chấm xanh **Đã thu** và vòng cam **Doanh thu** (đoạn cam nằm giữa 2 chấm biểu thị trực quan khoản **Chưa thu**; nhóm thu đủ 100% hiển thị chấm xanh lá), bên phải là số tiền `(₫)` và tỷ lệ `%` đã thu. Di chuột lên từng dòng hiện tooltip chi tiết số hợp đồng (`HĐ`), doanh thu, đã thu và chưa thu.
2. Bấm vào tên nhóm, số tiền, chấm *Đã thu* hoặc đoạn/vòng *Chưa thu* để mở danh sách hợp đồng thuê bao lọc sẵn tháng, nhóm và trạng thái thu.
3. Bấm **Xem số liệu chi tiết ↗** để mở **P13**: cho phép đổi **Tháng dịch vụ** (tối đa đến tháng của `cutoff`), bật công tắc **Tách theo công ty PnL**, xem bảng 8 nhóm thuê bao và banner *Tổng doanh thu bãi xe*.

#### 7.5.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Xem Biểu đồ 05 trên Báo cáo doanh thu
    UI-->>User: Hộp Tổng doanh thu bãi xe + Biểu đồ Dumbbell 8 nhóm thuê bao (Đã thu -> Doanh thu)
    User->>UI: Bấm "Xem số liệu chi tiết" (đổi tháng hoặc bật Tách theo công ty PnL nếu cần)
    UI->>BE: Lấy dữ liệu thuê bao SAP của tháng dịch vụ đã chọn
    BE-->>UI: Bảng theo nhóm thuê bao + Tổng doanh thu bãi xe
    UI-->>User: Hiển thị Popup P13 (banner "Tháng chưa kết thúc" nếu là tháng hiện tại)
    User->>UI: Bấm chấm/đoạn Dumbbell hoặc con số màu xanh
    UI-->>User: Mở danh sách hợp đồng thuê bao lọc sẵn đúng nhóm, tháng & trạng thái thu
```

#### 7.5.3 Màn hình

> *(Hình 7. Biểu đồ 05 Doanh thu thuê bao gồm hộp Tổng doanh thu bãi xe + Biểu đồ Dumbbell / Dot-Range 8 nhóm và Popup P13 — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Hộp Tổng doanh thu bãi xe** | Đặt ngay đầu thẻ: hiện tiêu đề *"Tổng doanh thu bãi xe tháng MM/YYYY"*, tổng số tiền toàn bãi, thanh ngang 100% chia 2 phần `Theo lượt & khoản thu` vs `Thuê bao (SAP)` kèm số tiền rút gọn, `%` và nhãn tổng hợp **`Đã thu TB XX,XX%`**. |
| **Biểu đồ Dumbbell / Dot-Range** | 8 nhóm thuê bao (`Đơn vị cung cấp dịch vụ`, `CBNV BQL`, `Gian hàng`, `Khối văn phòng`, `Cư dân`, `Nội bộ`, `Xe kích cầu`, `Chưa phân nhóm`) sắp giảm dần theo doanh thu trên trục ngang có lưới dọc chia mốc tròn. Mỗi dòng gồm chấm xanh `Đã thu`, vòng cam `Doanh thu`, đoạn cam `Chưa thu` (hoặc chấm xanh lá khi `Thu đủ 100%`), cột phải hiển thị số tiền `(₫)` và `%` đã thu; hover hiện tooltip chi tiết số HĐ, Đã thu, Chưa thu. |
| **Popup P13** | Ô chọn **Tháng dịch vụ** (`input[type=month]`, tối đa tháng của `cutoff`), công tắc **Tách theo công ty PnL**. Banner cảnh báo vàng *"Tháng chưa kết thúc"* khi chọn tháng chứa `cutoff`. Bảng cột: `Nhóm thuê bao`, (`Công ty PnL` khi bật tách), `Số thuê bao`, `Chưa VAT (₫)`, `VAT (₫)`, `Doanh thu (₫)`, `Đã thu (₫)`, `Chưa thu (₫)`. |

**Quy tắc và trường hợp biên:**
- Một thuê bao đăng ký nhiều bãi trong cùng đơn vị chỉ được tính 1 lần (cả số hợp đồng và tiền) ở cấp đơn vị (BR14).
- Hợp đồng trả trước nhiều tháng được chia đều theo từng tháng dịch vụ từ SAP (A-13).
- Tháng chưa có dữ liệu SAP: bảng hiện *"Chưa có dữ liệu SAP của tháng"*, tổng doanh thu bãi xe ghi rõ *"chưa gồm thuê bao"*.

#### 7.5.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.5-01** | Biểu đồ 05 hiển thị hộp *Tổng doanh thu bãi xe* (`Theo lượt + Thuê bao` kèm `% Đã thu TB`) và biểu đồ Dumbbell 8 nhóm thuê bao sắp giảm dần theo doanh thu tháng trên trục ngang, làm rõ khoảng hở `Chưa thu` và nhóm `Thu đủ 100%`. |
| **AC-BC3-7.5-02** | Một thuê bao đăng ký nhiều bãi trong cùng đơn vị chỉ được đếm 1 lần và cộng tiền 1 lần khi xem ở cấp đơn vị. |
| **AC-BC3-7.5-03** | Chọn tháng chưa có dữ liệu SAP trong P13 sẽ hiển thị *"Chưa có dữ liệu SAP của tháng"* và banner cuối ghi *"chưa gồm thuê bao"*. |
| **AC-BC3-7.5-04** | Bấm đoạn cam *Chưa thu* trên biểu đồ Dumbbell của nhóm `Cư dân` (hoặc số tiền *Chưa thu* trong P13) sẽ mở danh sách hợp đồng thuê bao lọc sẵn tháng, nhóm `Cư dân` và chỉ tiêu *Thuê bao chưa thu*. |

---

### 7.6 Đối soát doanh thu (M6, D1 – gồm tab Phiếu thu cấp thẻ và Điều chỉnh sau chốt)

#### 7.6.1 Business Flow
1. Người dùng mở **Quản lý doanh thu › Đối soát doanh thu**, hoặc được chuyển sang từ một thẻ KPI, biểu đồ, popup trên trang *Báo cáo doanh thu* (khi chuyển từ báo cáo, góc phải có nút **Quay lại báo cáo** và các điều kiện lọc hiển thị thành nhãn/chip có thể gỡ từng nhãn).
2. Màn hình gồm **3 tab tích hợp**:
   - **Tab 1 – Danh sách giao dịch:** Sổ chi tiết mọi giao dịch theo *Ngày doanh thu* và *Trạng thái chốt* (lượt tại làn, vé giấy đồng bộ từ SOS App, công nợ voucher, phiếu thu cấp thẻ, biên bản mất/hỏng thẻ, và chế độ tra cứu hợp đồng thuê bao). Người dùng lọc bằng panel *Bộ lọc tra cứu* (ô tìm kiếm, Khu đô thị, Bãi xe, Phương tiện, Nguồn thu, Tình trạng thu tiền, Khoảng ngày) và ngăn kéo **Bộ lọc nâng cao** (Dữ liệu tra cứu, Tháng dịch vụ, Sắp xếp kết quả, Ca trực, Trạng thái chốt, Chính sách miễn/giảm, Đơn vị nhận voucher, Lý do thất thu, Kiểm tra miễn/giảm). Bấm **Tùy chỉnh cột** để chọn các cột hiển thị (lưu theo tài khoản/vai trò).
   - **Tab 2 – Phiếu thu cấp thẻ** *(chỉ hiển thị với người có quyền `revenue-receipt`, ví dụ CSKH / Admin)*: Liệt kê các phiếu thu phí cấp thẻ thuê bao (cấp lần đầu và cấp lại); cho phép bấm **Lập phiếu thu** (mở popup **P6**), xem chi tiết phiếu, **Hủy phiếu thu** (mở popup lý do **P2**), và **Xuất dữ liệu**.
   - **Tab 3 – Điều chỉnh sau chốt:** Bảng kê các khoản chênh lệch phát sinh sau chốt phục vụ đối chiếu và hạch toán điều chỉnh trên SAP. Lọc theo Khu đô thị, Bãi xe, **Tra cứu theo** (*Ngày ghi nhận* hoặc *Ngày doanh thu gốc*), Khoảng ngày, ô tìm kiếm; bấm mã *Giao dịch gốc* để mở trang Chi tiết giao dịch **D1**.
3. Tại tab *Danh sách giao dịch*, người dùng bấm vào *Mã lượt / khoản thu* để mở trang **Chi tiết giao dịch (D1)** xem đủ 10 lớp tiền, thông tin lượt/khoản thu, chính sách miễn/giảm, giao dịch thu tiền & voucher, lịch sử tính số liệu & chốt; có thể bấm **Mở ở Tra cứu lượt xe** (BC2) hoặc **Xem phiếu thu gốc** (với nguồn `CT`).

#### 7.6.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Mở Quản lý doanh thu › Đối soát doanh thu (hoặc drill-down từ Báo cáo)
    UI->>BE: Truy vấn giao dịch theo bộ lọc / điều kiện đối chiếu
    BE-->>UI: Danh sách phân trang + Dòng tổng đối chiếu
    UI-->>User: Hiển thị 3 tab (Danh sách giao dịch | Phiếu thu cấp thẻ | Điều chỉnh sau chốt)
    alt Tab Danh sách giao dịch -> Bấm mã giao dịch
        User->>UI: Bấm Mã lượt / khoản thu
        UI-->>User: Mở trang Chi tiết giao dịch (D1) với 5 khối thông tin + nút Quay lại
    else Tab Phiếu thu cấp thẻ -> Lập / Hủy phiếu thu
        User->>UI: Bấm Lập phiếu thu (P6) hoặc Hủy phiếu thu (P2)
        UI->>BE: Lưu phiếu thu / Cập nhật trạng thái thẻ & ghi điều chỉnh nếu sau chốt
        BE-->>UI: Cập nhật danh sách và thông báo thành công
    else Tab Điều chỉnh sau chốt
        User->>UI: Lọc theo Ngày ghi nhận hoặc Ngày doanh thu gốc, bấm mã Giao dịch gốc
        UI-->>User: Mở trang Chi tiết giao dịch (D1) tương ứng
    end
```

#### 7.6.3 Màn hình

> *(Hình 8. M6 – Đối soát doanh thu với 3 tab, 12 cột mặc định, ngăn kéo Bộ lọc nâng cao, ngăn kéo Tùy chỉnh cột, và Trang D1 Chi tiết giao dịch — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **3 Tab đầu trang** | `Danh sách giao dịch` · `Phiếu thu cấp thẻ` (theo quyền) · `Điều chỉnh sau chốt`. *(Bỏ tab Giao dịch không gắn lượt; màn Nhập vé giấy M7 không còn tách riêng vì vé giấy đồng bộ từ SOS App).* |
| **Bộ lọc (Tab Danh sách giao dịch)** | Ô tìm kiếm (`mã lượt, biển số, thẻ, vé, giao dịch, voucher` – biển số chuẩn hóa bỏ dấu chấm, gạch ngang, khoảng trắng); Multi-select `Khu đô thị`, `Bãi xe`, `Phương tiện`, `Nguồn thu`; chọn `Tình trạng thu tiền` (*Đã thu đủ*, *Chưa thu đủ*, *Có công nợ voucher*, *Có thất thu*, *Có thu thừa*, *Miễn phí toàn bộ*); `Khoảng ngày tra cứu`; ngăn kéo **Bộ lọc nâng cao** (`Dữ liệu tra cứu`, `Tháng dịch vụ`, `Sắp xếp kết quả`, `Ca trực` có ô tìm khi > 10 ca, `Trạng thái chốt`, `Chính sách miễn / giảm`, `Đơn vị nhận voucher`, `Lý do thất thu`, `Kiểm tra miễn / giảm`). |
| **12 Cột mặc định (Tab Danh sách giao dịch)** | `Mã lượt / khoản thu` · `Ngày doanh thu` · `Ca` · `Bãi xe` · `Nguồn thu` · `Giá niêm yết (₫)` · `Miễn / giảm (₫)` · `Doanh thu (₫)` · `Đã thu (₫)` · `Công nợ (₫)` · `Thất thu (₫)` · `Trạng thái chốt` (Badge: *Tạm tính* vàng, *Đã chốt* / *Đã chốt kỳ* xanh lá). Khi drill-down từ báo cáo có thêm cột `<Chỉ tiêu> đối chiếu (₫)`. |
| **Cột thêm (Tùy chỉnh cột)** | `Giờ ra / lập`, `Khu đô thị`, `Làn ra`, `Loại xe`, `Biển số`, `Số lượt`, `Giờ vào`, `Nhóm khách`, `Mã thẻ / vé`, `Nguồn ghi nhận`, `Chưa VAT (₫)`, `VAT (₫)`, 4 cột phương thức (`Tiền mặt`, `QR`, `Ví`, `VinClub`), `Tiền thực nhận (₫)`, `Còn phải thu (₫)`, `Thu thừa (₫)`, `Loại / lý do`, `Mã voucher`, `Mã giao dịch`, `Cờ`. |
| **Thanh tổng hợp** | Cộng toàn bộ tập kết quả lọc (không chỉ trang hiện tại): hiện `Tổng <Chỉ tiêu> đối chiếu · X ₫` (khi drill-down) hoặc `Tổng danh sách · Doanh thu · Đã thu · Công nợ · Thất thu`. |
| **Tab Phiếu thu cấp thẻ (P6, P2)** | Bảng: `Số phiếu`, `Ngày lập`, `Khu đô thị`, `Khách thuê bao`, `Biển số`, `Mã thẻ mới`, `Mã thẻ cũ`, `Loại cấp` (*Cấp lần đầu* / *Cấp lại*), `Lý do cấp lại` (*Mất thẻ* / *Hỏng thẻ* / *Đổi thẻ*), `Số tiền (₫)` (mặc định `50.000` / `100.000`), `Phương thức` (4 phương thức), `Trạng thái` (*Hiệu lực* / *Đã hủy*), `Ghi chú`, `Lý do hủy`, `Thao tác` (*Hủy phiếu thu* mở P2). Popup **P6** (*Lập phiếu thu cấp thẻ*): tìm thuê bao, chọn hợp đồng thuê bao đang hiệu lực, chọn bãi xe, loại cấp, lý do cấp lại (nếu cấp lại, tự hiện mã thẻ cũ sẽ khóa), chọn mã thẻ mới trong kho, số tiền, phương thức, ghi chú. |
| **Tab Điều chỉnh sau chốt** | Bộ lọc có chọn **Tra cứu theo** (`Ngày ghi nhận` / `Ngày doanh thu gốc`). Cột: `Ngày ghi nhận`, `Kỳ điều chỉnh`, `Ngày doanh thu gốc`, `Kỳ phát sinh`, `Khu đô thị`, `Giao dịch gốc` (link mở D1), `Lý do`, 10 cột chênh lệch lớp tiền, `Người thực hiện`. Nút **Xuất dữ liệu** ở góc phải. |
| **Trang D1 – Chi tiết giao dịch** | Trang riêng, chỉ xem; nút góc phải: **Quay lại** (khôi phục vị trí cuộn), **Mở ở Tra cứu lượt xe** (với lượt xe), **Xem phiếu thu gốc** (với nguồn `CT` khi có quyền), **Xuất dữ liệu**. Gồm 5 khối: (1) *Các lớp tiền* (đủ 10 lớp), (2) *Thông tin lượt xe / khoản thu*, (3) *Chính sách miễn / giảm*, (4) *Giao dịch thu tiền và voucher*, (5) *Lịch sử tính số liệu và chốt*. |

#### 7.6.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.6-01** | Mở *Đối soát doanh thu* thấy đúng 3 tab (`Danh sách giao dịch`, `Phiếu thu cấp thẻ` khi có quyền, `Điều chỉnh sau chốt`); bảng *Danh sách giao dịch* mặc định hiển thị 12 cột mới với badge *Trạng thái chốt*. |
| **AC-BC3-7.6-02** | Tìm biển số `"30a51208"`, `"30A-512"` hoặc `" 30A 512 "` đều tìm ra lượt có biển số `30A-512.08`. |
| **AC-BC3-7.6-03** | Bấm *Mã lượt / khoản thu* mở trang D1 hiển thị đủ 10 lớp tiền, chính sách miễn giảm, giao dịch thu tiền/voucher và lịch sử chốt; bấm **Quay lại** giữ nguyên bộ lọc, trang và vị trí cuộn của danh sách. |
| **AC-BC3-7.6-04** | Tại tab *Phiếu thu cấp thẻ*, CSKH lập phiếu thu *Cấp lại* (mặc định `100.000 ₫`), hệ thống ghi nhận khoản thu nguồn `CT`, kích hoạt thẻ mới trong kho và khóa thẻ cũ; nếu thuộc ca đã chốt thì tự động sinh dòng *Điều chỉnh sau chốt*. |
| **AC-BC3-7.6-05** | Tại tab *Điều chỉnh sau chốt*, lọc theo *Ngày ghi nhận* hoặc *Ngày doanh thu gốc* trả đúng danh sách; bấm mã *Giao dịch gốc* mở đúng trang D1 của giao dịch đó. |

---

### 7.7 Xuất Excel và file số liệu SAP (ZFI014)

#### 7.7.1 Business Flow
Người dùng bấm **Xuất báo cáo (mẫu 4.3)** (tại M1), **Tải báo cáo doanh thu** hoặc **Tải số liệu ZFI014** (tại M8), hoặc **Xuất dữ liệu** (tại popup P7–P13, M6, M9). Hệ thống tạo file `.xlsx` theo đúng bộ lọc đang áp dụng với số liệu khớp màn hình tại thời điểm bấm và ghi nhật ký xuất file. Giới hạn số dòng: đến `10.000` dòng tải ngay; từ `10.001` đến `1.000.000` dòng tạo ngầm (giữ 7 ngày, tối đa 3 file tạo đồng thời/người); trên `1.000.000` dòng báo vượt giới hạn.

#### 7.7.2 Nội dung các file xuất

| Màn hình & Nút | Nội dung file Excel (`.xlsx`) |
| :--- | :--- |
| **M1 – Xuất báo cáo (mẫu 4.3)** (`BaoCaoDoanhThu`) | • `Thông tin`: bộ lọc, kỳ, ngày chốt, người xuất, giờ xuất, danh sách từng ngày doanh thu kèm trạng thái chốt và giờ bắt đầu ngày doanh thu.<br>• `1-TongHop`: 6 nguồn thu (mở rộng loại xe) + 2 nhóm không tính DT với đủ cột: số lượt, số biên bản/phiếu, giá niêm yết, miễn/giảm, doanh thu, chưa VAT, VAT, đã thu, công nợ, thất thu, thu thừa, **4 phương thức (`Tiền mặt`, `QR`, `Ví`, `VinClub`)**, tiền thực nhận, còn phải thu.<br>• `2-ThuTienTheoNgay` (như P9) · `3-MienGiam` (như P10) · `4-CongNo` (như P12) · `5-ThatThu` (như P11).<br>• `6-ThueBao` (như P13, chỉ có khi kỳ là trọn một tháng).<br>• `7-ChiTiet` (đủ cột M6, chỉ có khi người xuất có quyền M6).<br>• `Điều chỉnh sau chốt` (chỉ có khi có phát sinh trong kỳ). |
| **M8 – Tải báo cáo doanh thu** (`BaoCaoDoanhThuTongHop`) | • `ThongTin`: phạm vi ngày doanh thu, ngày tự động chốt, khu đô thị, bãi xe, người xuất, thời điểm xuất.<br>• `1-TongHopTTTM`: dòng *Tổng cộng* + từng KĐT × ngày doanh thu (mã TTTM, số hợp đồng, số lượt, giá niêm yết, miễn/giảm, doanh thu, chưa VAT & VAT theo ZFI014, vé âm/voucher, tiền thừa, mất/hỏng thẻ, 4 phương thức, **Tổng tiền mặt + QR**, tiền thực nhận, thất thu, tỷ lệ thất thu).<br>• `2-ChiTietTheoCa`: chi tiết từng ca của từng bãi (đủ cột như bảng M8).<br>• `3-TheoLoaiXe`: tổng hợp theo KĐT × loại phương tiện.<br>• `4-CongNoVoucher`: phát sinh và đã thanh toán công nợ voucher trong kỳ.<br>• `5-DieuChinhSauChot`: danh sách điều chỉnh sau chốt trong kỳ (nếu có). |
| **M8 – Tải số liệu ZFI014** (`ZFI014`) | File chuẩn upload SAP của Kế toán VCR (KT-18), hỗ trợ xuất gộp nhiều KĐT trong 1 file:<br>• **`TEMP DO`** *(65 cột, 5 dòng tiêu đề chuẩn SAP)*: mỗi KĐT × ngày doanh thu có `Tổng tiền mặt + QR > 0` và đã khai báo đủ 4 mã SAP sinh 1 chứng từ loại `X1` gồm **3 dòng hạch toán**:<br>&nbsp;&nbsp;1. Khách hàng: `Posting Key = 01`, `Account = 300001749`, `Recon = 1310900000`, `Amount = Tổng tiền mặt + QR`.<br>&nbsp;&nbsp;2. Doanh thu: `Posting Key = 50`, `Account = 5117502702`, `Tax Code = O4`, `Amount = Chưa VAT`.<br>&nbsp;&nbsp;3. Thuế VAT: `Posting Key = 50`, `Account = 3331100000`, `Tax Code = O4`, `Tax Base = Chưa VAT`, `Amount = VAT`.<br>&nbsp;&nbsp;*Quy tắc tách VAT trên ZFI014:* `Chưa VAT = ROUNDUP((Tiền mặt + QR) / (1 + VAT%))` trên tổng từng TTTM; `VAT = (Tiền mặt + QR) − Chưa VAT`. `Assignment` đệm đủ 13 ký tự số 0 đầu; `Contract Number` bỏ số 0 đầu; `Contract Type = 9`; `Profit Center = Mã TTTM`.<br>• **`1.so lieu`**: bảng đối chiếu từng KĐT × ngày: STT, ngày doanh thu, mã TTTM, tên TTTM/KĐT, mã công ty, chi nhánh, Assignment, Tổng tiền mặt, Tổng QR Code, **Tổng tiền mặt + Tổng QR Code**, Dthu chưa VAT, VAT, cột kiểm tra `C = D + E` (`OK` / `Lệch`), số ngày trước `T-2`, chênh lệch % so với `T-2`, **Ghi chú / Cảnh báo** (tự cảnh báo khi thiếu mã SAP, doanh thu = 0, hoặc **chênh lệch > 30% so với T-2**).<br>• **`DanhMuc_TTTM`**: danh mục mã SAP và thuế suất VAT của các KĐT.<br>• **`ThongTin`**: thông tin kỳ xuất, số chứng từ `TEMP DO`, số dòng hạch toán, tổng tiền mặt + QR, quy tắc VAT.<br>• **`DieuChinh_X2`** *(khi có điều chỉnh sau chốt làm thay đổi Tiền mặt + QR)*: sinh chứng từ 3 dòng chuẩn 65 cột loại `X2` (khi giảm, Posting Key `11`/`40`) hoặc `X1` (khi tăng) với diễn giải `Dieu chinh TGX DDMMYYYY`. |
| **M6, M9, Popup P7–P13** | Xuất bảng đang xem với đủ cột; riêng M9 có thêm nút tải file đối soát voucher riêng từng đơn vị (`DoiSoatVoucher` gồm mã voucher, mã lượt, ngày doanh thu, số tiền, đã trả, còn nợ). |

#### 7.7.3 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.7-01** | Xuất **ZFI014** cho 2 KĐT trong 1 ngày (cả hai đủ mã SAP và có Tiền mặt + QR > 0) tạo đúng 2 chứng từ `X1` (6 dòng dữ liệu sau 5 dòng tiêu đề 65 cột) trên sheet `TEMP DO`, mỗi chứng từ thỏa `Dòng Khách hàng = Dòng Doanh thu + Dòng VAT`. |
| **AC-BC3-7.7-02** | Trên sheet `1.so lieu` của **ZFI014**, nếu `Tổng tiền mặt + QR` chênh lệch trên 30% so với ngày trước đó (`T-2`), cột *Ghi chú / Cảnh báo* tự động ghi *"Chênh lệch > 30% so với T-2 · cần BQL rà soát"*. |
| **AC-BC3-7.7-03** | Nếu KĐT chưa khai báo đủ 4 mã SAP, KĐT đó vẫn có dòng cảnh báo *"Chưa khai báo đủ mã SAP"* trên sheet `1.so lieu` và không sinh dòng lỗi trên `TEMP DO`. |
| **AC-BC3-7.7-04** | Khi có điều chỉnh sau chốt làm giảm `Tiền mặt + QR`, file **ZFI014** có thêm sheet `DieuChinh_X2` với `DocType = X2`, `Posting Key = 11` (khách hàng) và `40` (doanh thu, VAT). |

---

### 7.8 Doanh thu tổng hợp (M8)

#### 7.8.1 Business Flow
1. BPAN, BQL, Kế toán mở **Quản lý doanh thu › Doanh thu tổng hợp** (thay thế màn *Chốt số liệu* thủ công trước đây).
2. Người dùng lọc theo Multi-select **Khu đô thị** (có thể chọn nhiều khu đô thị cùng lúc để xuất gộp 1 file ZFI014), Multi-select **Bãi xe**, và **Khoảng ngày doanh thu** (mặc định 7 ngày gần nhất đến `cutoff`; có nút chọn nhanh **Ngày gần nhất (T-1)**, *Tháng này*, *Tháng trước*, *7 ngày trước*) rồi bấm **Áp dụng**.
3. Hệ thống hiển thị banner xác nhận cơ chế **tự động chốt theo ngày doanh thu** đến hết `cutoff` (và tự động khóa sổ khi kết thúc tháng), kèm liên kết số khoản *Điều chỉnh sau chốt* (nếu có) dẫn về tab *Điều chỉnh sau chốt* của M6. Nếu có KĐT chưa khai báo đủ mã SAP, hiển thị banner cảnh báo vàng.
4. Người dùng xem thanh tổng hợp phạm vi đang xem (`Doanh thu`, `Tiền mặt`, `QR`, `Tiền mặt + QR (ZFI014)`, `Voucher`, `Thất thu`) và bảng chi tiết phân trang từng ca của từng bãi xe.
5. Ở góc phải tiêu đề trang, người dùng bấm **Tải báo cáo doanh thu** để xuất bộ báo cáo tổng hợp 5–6 sheet, hoặc Kế toán (có quyền `period`) bấm nút đỏ **Tải số liệu ZFI014** để tải file chuẩn upload SAP (7.7).

#### 7.8.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Mở Quản lý doanh thu › Doanh thu tổng hợp
    UI->>BE: Tải số liệu đã tự động chốt theo ngày/ca (mặc định 7 ngày đến T-1)
    BE-->>UI: Danh sách ca, tổng hợp phạm vi, trạng thái mã SAP, số điều chỉnh sau chốt
    UI-->>User: Hiển thị Bộ lọc, Banner tự động chốt, Cảnh báo mã SAP (nếu thiếu), Bảng theo ca
    User->>UI: Chọn 1 hoặc nhiều KĐT, Bãi xe, khoảng ngày (hoặc bấm Ngày gần nhất T-1) -> Áp dụng
    UI->>BE: Cập nhật bảng tổng hợp theo ca
    alt Bấm Tải báo cáo doanh thu
        UI->>BE: Tạo file BaoCaoDoanhThuTongHop (5-6 sheet)
        BE-->>User: Tải file .xlsx
    else Kế toán bấm Tải số liệu ZFI014
        UI->>BE: Tạo file ZFI014 (TEMP DO 65 cột, 1.so lieu, DanhMuc_TTTM, ThongTin, DieuChinh_X2)
        BE-->>User: Tải file ZFI014 .xlsx
    end
```

#### 7.8.3 Màn hình

> *(Hình 9. M8 – Doanh thu tổng hợp với bộ lọc chọn nhiều KĐT/Bãi, nút chọn nhanh Ngày gần nhất T-1, banner tự động chốt, thanh tổng hợp ZFI014 và bảng chi tiết theo ca — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Nút thao tác góc phải** | **Tải báo cáo doanh thu** (nút viền); **Tải số liệu ZFI014** (nút đỏ chính, chỉ hiện với vai trò Kế toán / Admin có quyền `period`). |
| **Bộ lọc (`RevenueSummaryFilters`)** | Multi-select `Khu đô thị`, Multi-select `Bãi xe`, `Khoảng ngày doanh thu` kèm 4 nút chọn nhanh: **Ngày gần nhất (T-1)**, **Tháng này**, **Tháng trước**, **7 ngày trước**; nút *Xóa bộ lọc*, nút *Áp dụng*. *(Không còn bộ lọc Chưa chốt / Đã chốt do hệ thống tự động chốt).* |
| **Banner trạng thái & cảnh báo** | • Banner thông tin: *"Tự động chốt theo ngày doanh thu đến hết dd/mm/yyyy · Kỳ kế toán tự động khóa sổ khi kết thúc tháng"* (hoặc *"Kỳ MM/YYYY · Đã tự động chốt kỳ"* khi chọn trọn tháng đã kết thúc), kèm liên kết `X khoản điều chỉnh sau chốt`.<br>• Banner cảnh báo vàng *(khi thiếu mã SAP)*: *"Chưa khai báo đủ mã SAP cho ZFI014: <Danh sách KĐT>."* |
| **Thanh tổng hợp phạm vi** | `Doanh thu · Tiền mặt · QR · Tiền mặt + QR (ZFI014) · Voucher · Thất thu`. |
| **Bảng chi tiết theo ca** | Sắp xếp theo ngày doanh thu mới nhất → KĐT → Bãi → Ca. Cột: `Ngày doanh thu`, (`Khu đô thị` khi chọn > 1 KĐT), `Bãi xe`, `Ca`, `Số lượt`, `Doanh thu (₫)`, `Chưa VAT (₫)`, `VAT (₫)`, `Tiền mặt (₫)`, `QR (₫)`, `Ví (₫)`, `VinClub (₫)`, **`Tiền mặt + QR (₫)`**, `Voucher (₫)`, `Thất thu (₫)`, `Thu thừa (₫)`. *(Bỏ hoàn toàn thao tác Chốt ca / Mở chốt / Chốt kỳ thủ công và popup P3, P4).* |

#### 7.8.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.8-01** | Mở *Doanh thu tổng hợp*, bấm nút chọn nhanh **Ngày gần nhất (T-1)** và **Áp dụng** sẽ lọc đúng ngày `cutoff`; không hiển thị các nút *Chốt ca*, *Mở chốt*, *Chốt kỳ*. |
| **AC-BC3-7.8-02** | Chọn từ 2 khu đô thị trở lên, bảng tự động hiện thêm cột `Khu đô thị` và nút **Tải số liệu ZFI014** xuất gộp tất cả các khu đô thị đã chọn vào chung 1 file. |
| **AC-BC3-7.8-03** | Nếu có ít nhất 1 khu đô thị đang chọn bị thiếu một trong 4 mã SAP (`Mã TTTM`, `Mã công ty`, `Chi nhánh`, `Số hợp đồng`), banner cảnh báo vàng hiển thị đúng tên các khu đô thị thiếu. |
| **AC-BC3-7.8-04** | Người dùng không có quyền `period` (ví dụ BPAN, BQL) vẫn xem được bảng và bấm **Tải báo cáo doanh thu**, nhưng không thấy nút **Tải số liệu ZFI014**. |

---

### 7.9 Công nợ voucher (M9, P1, P2)

#### 7.9.1 Business Flow
1. BQL, Kế toán mở **Voucher › Công nợ voucher** (chuyển sang nhóm menu *Voucher* để đồng bộ với các màn quản lý voucher), hoặc được điều hướng từ thẻ KPI *Còn nợ voucher*, Biểu đồ 04 hay Popup P12 trên trang *Báo cáo doanh thu*.
2. **Chế độ đối chiếu lịch sử (khi mở từ Báo cáo):** hệ thống tự động bật lọc *Theo kỳ phát sinh* và tính số liệu thanh toán/tuổi nợ tại mốc `cutoff`, hiện banner *"<Chỉ tiêu> đối chiếu: X ₫ · Thanh toán và tuổi nợ tính đến dd/mm/yyyy"* kèm nút **Xem công nợ hiện tại**; các nút ghi nhận/hủy thanh toán tạm ẩn để tránh thao tác nhầm trên số liệu lịch sử.
3. Ở chế độ hiện tại, tab **Công nợ theo đơn vị** liệt kê từng đơn vị nhận voucher: phát sinh, đã trả, còn nợ, quá hạn, lần trả gần nhất. Định kỳ, BQL bấm biểu tượng tải ở dòng đơn vị để lấy file đối soát danh sách lượt dùng voucher (A-14).
4. Khi đơn vị thanh toán, BQL bấm **Ghi nhận** (ở dòng đơn vị) hoặc nút **+ Ghi nhận thanh toán**, điền thông tin trên popup **P1** và lưu.
5. Tab **Lịch sử thanh toán** liệt kê các lần ghi nhận thanh toán; BQL có thể bấm **Hủy thanh toán** và nhập lý do bắt buộc trên popup **P2** nếu ghi nhận nhầm.

#### 7.9.2 User Flow

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant UI as Giao diện CMS
    participant BE as Máy chủ CMS

    User->>UI: Mở Voucher › Công nợ voucher (hoặc drill-down từ Báo cáo)
    UI->>BE: Tính công nợ, đã trả, còn nợ, quá hạn theo đơn vị
    BE-->>UI: Tab Công nợ theo đơn vị & Tab Lịch sử thanh toán
    alt Bấm tải đối soát ở dòng đơn vị
        UI->>BE: Xuất file DoiSoatVoucher (mã voucher, mã lượt, ngày, số tiền, đã trả, còn nợ)
    else BQL bấm Ghi nhận thanh toán (P1)
        User->>UI: Nhập Đơn vị, Số tiền, Ngày thanh toán, Số chứng từ, Kỳ được trả, Ghi chú -> Lưu
        alt Số tiền > còn nợ hoặc trùng số chứng từ
            UI-->>User: Báo lỗi ngay dưới ô và giữ nguyên popup
        else Hợp lệ
            UI->>BE: Lưu thanh toán, cập nhật công nợ & ghi nhật ký
            BE-->>User: Toast "Ghi nhận thanh toán thành công."
        end
    else BQL hủy lần thanh toán (P2)
        User->>UI: Vào tab Lịch sử thanh toán -> Hủy thanh toán -> Nhập lý do (P2)
        UI->>BE: Đánh dấu Đã hủy, cộng lại số còn nợ cho đơn vị
    end
```

#### 7.9.3 Màn hình

> *(Hình 10. M9 – Công nợ voucher thuộc nhóm menu Voucher, banner đối chiếu lịch sử, Popup P1 Ghi nhận thanh toán và Popup P2 Hủy thanh toán — cập nhật ảnh chụp theo giao diện mới)*

| Thành phần | Mô tả |
| :--- | :--- |
| **Bộ lọc (`RevenueFilters`)** | Ô tìm kiếm (`đơn vị hoặc số chứng từ`); Multi-select `Khu đô thị`, `Bãi xe`, `Phương tiện`, `Loại đơn vị`, `Đơn vị nhận voucher`, `Tình trạng công nợ` (*Còn nợ*, *Quá hạn*, *Đã trả hết*); checkbox **Theo kỳ phát sinh** để bật/tắt lọc theo khoảng ngày phát sinh (mặc định tính trên toàn bộ công nợ). |
| **Tab Công nợ theo đơn vị** | Cột: `Đơn vị`, `Khu đô thị`, `Loại đơn vị`, `Hợp đồng`, `Loại voucher`, `Số lượt`, `Phát sinh (₫)`, `Đã trả (₫)`, `Còn nợ (₫)`, `Quá hạn (₫)`, `Lần trả gần nhất`, `Thao tác` (*Tải đối soát*, *Lịch sử*, *Ghi nhận*). |
| **Tab Lịch sử thanh toán** | Cột: `Ngày thanh toán`, `Đơn vị`, `Số tiền (₫)`, `Số chứng từ`, `Kỳ được trả`, `Người ghi nhận`, `Thời điểm`, `Trạng thái` (Badge `Hiệu lực` / `Đã hủy`), `Lý do hủy`, `Thao tác` (*Hủy thanh toán* mở P2). |
| **Popup P1 – Ghi nhận thanh toán** | • `Đơn vị*`: danh sách đơn vị còn nợ > 0 trong phạm vi quyền (điền sẵn khi mở từ dòng).<br>• `Số tiền (₫)*`: số nguyên dương, không vượt quá số còn nợ của đơn vị (hoặc kỳ chọn); hiện gợi ý `Còn nợ X ₫`.<br>• `Ngày thanh toán*`: không sau hôm nay.<br>• `Số chứng từ*`: tối đa 255 ký tự, không trùng với lần thanh toán còn hiệu lực của cùng đơn vị.<br>• `Kỳ công nợ được trả`: tùy chọn (`YYYY-MM`); bỏ trống sẽ tự trừ vào kỳ cũ nhất còn nợ.<br>• `Ghi chú`: tối đa 500 ký tự kèm bộ đếm `x/500`. |
| **Popup P2 – Hủy thanh toán** | Ô `Lý do*` bắt buộc (tối đa 500 ký tự, có bộ đếm `x/500`); nút *Hủy thanh toán* chỉ bấm được khi đã nhập lý do. |

Ghi nhận thanh toán không làm thay đổi doanh thu của kỳ phát sinh. Các lần thanh toán công nợ được đưa vào sheet `4-CongNoVoucher` của *Báo cáo doanh thu tổng hợp* tại M8.

#### 7.9.4 Acceptance Case

| ID | Acceptance Case |
| :--- | :--- |
| **AC-BC3-7.9-01** | Khi BQL ghi nhận thanh toán hợp lệ cho đơn vị (không chọn kỳ), số tiền được trừ vào kỳ còn nợ cũ nhất; cột *Đã trả* tăng, *Còn nợ* giảm tương ứng; doanh thu kỳ phát sinh không đổi. |
| **AC-BC3-7.9-02** | Nhập số tiền lớn hơn số còn nợ hiện tại hoặc trùng số chứng từ đang hiệu lực của cùng đơn vị → hệ thống báo lỗi và không lưu. |
| **AC-BC3-7.9-03** | Hủy một lần thanh toán tại tab *Lịch sử thanh toán* bắt buộc nhập lý do (P2); sau khi hủy, trạng thái chuyển `Đã hủy` và số *Còn nợ* của đơn vị tăng lại đúng bằng số tiền đã hủy. |
| **AC-BC3-7.9-04** | Khi mở M9 từ Biểu đồ 04 hoặc KPI *Còn nợ voucher*, banner đối chiếu lịch sử hiển thị rõ mốc `cutoff` và ẩn nút *Ghi nhận thanh toán*; bấm **Xem công nợ hiện tại** sẽ trở về chế độ quản lý hiện tại. |

---

## 8. BUSINESS RULES

| ID | Quy tắc |
| :--- | :--- |
| **BR01** | Phân cấp `Khu đô thị → Bãi xe`. Người dùng chỉ xem, xuất, thao tác dữ liệu của khu đô thị được phân quyền; kiểm tra ở mọi màn hình, chi tiết và file xuất. |
| **BR02** | Ngày doanh thu bắt đầu theo `P-01` của khu đô thị, gọi theo ngày bắt đầu (A-08). Lượt ghi theo giờ xe ra (kể cả trả trước trên web – A-09); biên bản theo giờ lập; phiếu thu theo giờ lập phiếu; vé giấy theo ngày/ca đồng bộ từ SOS App; thuê bao theo tháng dịch vụ. Ca theo ca trực của bãi (D-09). |
| **BR03** | 2 trạng thái lượt dùng chung với Báo cáo chỗ đỗ: `Đang trong bãi`, `Đã ra` (§4.3); không có trạng thái Hủy. Chỉ lượt `Đã ra` được ghi nhận doanh thu. `Ra không thu đủ` là cờ: lượt `Đã ra` có `Thất thu > 0`. |
| **BR04** | Xếp nguồn thu theo thứ tự ưu tiên ở §4.2 (`SUB` → `FREE` → `VA` → `APP` → `VG` → `VL`), dừng ở điều kiện đầu tiên đúng. Phí mất thẻ thu cùng lượt tách thành khoản `MT` riêng. |
| **BR05** | 10 lớp tiền: `Doanh thu = Giá niêm yết − Miễn / giảm = Chưa VAT + VAT = Đã thu + Công nợ + Thất thu`; `Tiền thực nhận = Tổng 4 phương thức`; `Đã thu = Tiền thực nhận − Thu thừa`. Thất thu và thu thừa không cùng xuất hiện trên một lượt. |
| **BR06** | Một lượt có thể áp nhiều chính sách miễn / giảm theo thứ tự đã lưu; tổng không vượt quá giá niêm yết. Lượt miễn 100% là `Miễn phí toàn bộ (FREE)`, không tính doanh thu; lượt giảm một phần giữ nguồn của lượt. |
| **BR07** | Voucher (D-04): voucher thu lại tiền (`REIMBURSABLE`) ghi vào công nợ của đơn vị nhận voucher; mã giảm giá VCR (`VCR_DISCOUNT`) ghi vào miễn / giảm (A-10). |
| **BR08** | Vé âm (`NEGATIVE_TICKET`): lượt dùng voucher vé âm do BQL cấp ghi vào nguồn `Công nợ voucher (VA)` của gian hàng / khối văn phòng nhận voucher, bằng phí thực tế sau miễn giảm của lượt, không có mức trần (A-14). |
| **BR09** | Phần doanh thu chưa thu và không có bên trả là *Thất thu*, kèm 1 trong 5 lý do; thất thu vẫn nằm trong doanh thu. |
| **BR10** | **VAT:** Trên báo cáo/đối soát theo lượt, `Chưa VAT = làm tròn đến đồng (Doanh thu ÷ (1 + VAT%))`, `VAT = Doanh thu − Chưa VAT`. Riêng khi xuất file **ZFI014** (KT-18), `Chưa VAT = ROUNDUP((Tiền mặt + QR) ÷ (1 + VAT%))` tính trên tổng từng TTTM theo ngày, `VAT = (Tiền mặt + QR) − Chưa VAT`. Phí mất thẻ có VAT; lượt miễn phí toàn bộ không tách VAT (A-11). |
| **BR11** | Tiền thực nhận tính theo từng giao dịch `Thành công` (trừ hoàn tiền âm `Đã hoàn`), theo **4 phương thức:** `Tiền mặt`, `QR` (đã gộp chuyển khoản), `Ví`, `VinClub`. |
| **BR12** | **Tự động chốt số:** Mỗi sáng hệ thống tự động tổng hợp và tự động chốt số liệu đến hết ngày doanh thu hôm qua (`T-1`). Kỳ kế toán (tháng) tự động chuyển trạng thái **Đã tự động chốt kỳ** khi ngày cuối tháng `≤ cutoff`. Số liệu đã chốt không bị sửa đè. |
| **BR13** | `Số lượt` chỉ đếm lượt xe; biên bản mất/hỏng (`MT`) và phiếu thu cấp thẻ (`CT`) đếm riêng ở cột *Số biên bản / phiếu*, không cộng vào tổng lượt. |
| **BR14** | Doanh thu thuê bao lấy từ SAP theo tháng dịch vụ, hợp đồng trả trước chia đều từng tháng; Parking không tự tính; một thuê bao đăng ký nhiều bãi trong cùng KĐT chỉ tính 1 lần ở cấp KĐT (A-13). |
| **BR15** | Công nợ: `Còn nợ = Phát sinh − Đã trả` theo đơn vị và kỳ phát sinh; BQL ghi nhận thanh toán tại M9; khoản trả không chọn kỳ tự trừ vào kỳ cũ nhất còn nợ; thanh toán không làm đổi doanh thu; hủy thanh toán bắt buộc lý do (P2). |
| **BR16** | Mọi dòng tổng bằng cộng các dòng con; mọi con số báo cáo khớp dòng tổng danh sách đối soát tương ứng; tỷ lệ dòng tổng tính lại từ `Tổng tử số ÷ Tổng mẫu số`; người chỉ có quyền một số KĐT thì dòng tổng ghi *"Tổng trong phạm vi quyền"*. |
| **BR17** | Vé giấy đồng bộ từ SOS App theo dải series; mỗi số series chỉ ghi nhận một lần trong một khu đô thị. |
| **BR18** | Dùng giờ Việt Nam (`GMT+7`); kỳ báo cáo tối đa 31 ngày doanh thu, đến hết `cutoff`, mặc định 7 ngày gần nhất. |
| **BR19** | **Điều chỉnh sau chốt:** Mọi thay đổi phát sinh trên dữ liệu của ca/ngày đã chốt được ghi thành dòng điều chỉnh riêng (liên kết giao dịch gốc, ngày/kỳ phát sinh, ngày/kỳ điều chỉnh, chênh lệch 10 lớp tiền, lý do, người thực hiện). Thay đổi làm biến động `Tiền mặt + QR` tự động xuất vào sheet `DieuChinh_X2` của file **ZFI014**. |
| **BR20** | Phí cấp thẻ thuê bao thu cả cấp lần đầu và cấp lại (lập phiếu tại tab *Phiếu thu cấp thẻ* của M6). Thuê bao mất thẻ thu phí cấp lại (nguồn `CT`), khóa thẻ cũ trên hệ thống, không thu thêm phí mất thẻ vãng lai (A-16). |
| **BR21** | Lượt bổ sung giờ vào/ra và sửa biển số chỉ do CSKH thực hiện trên CMS (*Tra cứu lượt xe* – A-20); thao tác trên lượt thuộc ca đã chốt ghi nhận điều chỉnh sau chốt. |

---

## 9. FUNCTIONAL REQUIREMENTS

| ID | Yêu cầu | Thực hiện ở | Ưu tiên |
| :--- | :--- | :--- | :--- |
| **FR01** | Trang *Báo cáo doanh thu* (§4.6): bộ lọc chọn nhiều (*Điều kiện báo cáo*), 6 thẻ KPI, **5 biểu đồ độc lập** (bố cục `1 full + 2 + 2`), popup chi tiết hợp nhất; khối M1 gộp cầu nối dòng tiền & 6 nguồn thu (popup 2 tab P7/P8) khớp BR05 (7.1). | Báo cáo | Must |
| **FR02** | Khối M2: biểu đồ 01 (full-width) gồm Area/Line xu hướng ngày (70%, có trục Y, đường `Trung bình ngày`, dải `T7/CN`, tooltip 5 kênh) kết hợp bảng *Cơ cấu theo phương thức* (30%, 5 kênh sắp giảm dần, `%` không tiền mặt, lọc xu hướng riêng từng phương thức) và popup P9 theo ngày/ca (7.2). | Báo cáo | Must |
| **FR03** | Khối M3: biểu đồ 03 dạng Donut (gộp theo nhóm chính sách / đợt voucher, **Top 4 + Khác**) và popup P10 có tách Công ty PnL, kèm liên kết lượt VinFast cần kiểm tra (7.3). | Báo cáo | Must |
| **FR04** | Khối M4: biểu đồ 04 công nợ voucher theo loại đơn vị + Top 3 đơn vị nợ nhiều nhất (kèm nhãn Quá hạn) và popup P12; bỏ biểu đồ *Thất thu theo lý do* (theo dõi qua KPI Thất thu & bộ lọc màn tra cứu) (7.4). | Báo cáo | Must |
| **FR05** | Khối M5: biểu đồ 05 gồm hộp tỷ trọng *Tổng doanh thu bãi xe* (kèm `% Đã thu TB`) + biểu đồ Dumbbell / Dot-Range 8 nhóm thuê bao sắp giảm dần (`Đã thu → Doanh thu`, đoạn cam `Chưa thu`, trục ngang & tooltip) và popup P13 (chọn tháng, tách Công ty PnL) (7.5). | Báo cáo | Must |
| **FR06** | Màn *Đối soát doanh thu (M6)* gồm 3 tab (*Danh sách giao dịch*, *Phiếu thu cấp thẻ*, *Điều chỉnh sau chốt*), bộ lọc nâng cao, tùy chỉnh cột và trang *Chi tiết giao dịch (D1)* (7.6). | Quản lý doanh thu | Must |
| **FR07** | Drill-down từ mọi thẻ KPI, phần tử biểu đồ và con số trong popup sang *Đối soát doanh thu (M6)* hoặc *Công nợ voucher (M9)* lọc sẵn đúng điều kiện kèm nút *Quay lại báo cáo*. | Báo cáo | Must |
| **FR08** | Xuất Excel: mẫu 4.3 từ M1; *Báo cáo doanh thu tổng hợp* và file **ZFI014** chuẩn SAP 65 cột (kèm `1.so lieu`, `DanhMuc_TTTM`, `ThongTin`, `DieuChinh_X2`) từ M8; file danh sách từ popup và các màn nghiệp vụ (7.7). | Báo cáo, Quản lý doanh thu | Must |
| **FR09** | Đồng bộ dữ liệu vé giấy từ SOS App vào nguồn `Vé giấy (SOS App) (VG)`, kiểm tra trùng series theo khu đô thị. | Tích hợp SOS App | Must |
| **FR10** | Phân quyền theo vai trò và giới hạn khu đô thị; tách riêng quyền xem báo cáo, đối soát, tải ZFI014 (`period`), ghi nhận/hủy công nợ (`payment`), lập/hủy phiếu thu (`receipt`), cấu hình chính sách (`policy`), cấu hình doanh thu (`settings`). | Toàn hệ thống | Must |
| **FR11** | Tổng hợp số liệu định kỳ mỗi sáng, tự động chốt theo ngày doanh thu (`T-1`), tự động chốt kỳ khi kết thúc tháng, kiểm tra cân bằng từng giao dịch, ghi *Điều chỉnh sau chốt*. | Báo cáo / Backend | Must |
| **FR12** | Ghi nhật ký mọi thao tác xuất file, ghi nhận/hủy thanh toán công nợ, lập/hủy phiếu thu, điều chỉnh sau chốt, thay đổi chính sách và cấu hình doanh thu. | Toàn hệ thống | Must |
| **FR13** | Lượt lưu giá niêm yết, các dòng miễn / giảm theo chính sách và lý do ra không thu đủ (D-01); dùng chung loại xe và nguồn ghi nhận với PRD-CMS115 (D-08). | Làn, CMS | Must |
| **FR14** | Ghi nhận đủ giao dịch thu tiền theo **4 phương thức** (`Tiền mặt`, `QR` đã gộp chuyển khoản, `Ví`, `VinClub`), có lượt liên quan; hoàn tiền gắn giao dịch gốc (D-02). | Thanh toán | Must |
| **FR15** | Màn *Chính sách miễn / giảm (M12)* cho danh mục D-03; đồng bộ loại nghiệp vụ và đơn vị nhận voucher từ nhóm menu *Voucher* (D-04). | Cấu hình, Voucher | Must |
| **FR16** | Tab *Phiếu thu cấp thẻ* trong M6 (popup P6, P2 – cấp lần đầu và cấp lại, cập nhật trạng thái thẻ kho/khóa thẻ cũ); đồng bộ tiền thuê bao theo tháng từ SAP (D-07). | Quản lý doanh thu, Tích hợp SAP | Must |
| **FR17** | Cảnh báo chênh lệch `Tiền mặt + QR` vượt quá 30% so với ngày trước đó (`T-2`) trên sheet `1.so lieu` của file **ZFI014**. | Quản lý doanh thu (M8) | Must |
| **FR18** | Trên màn *Tra cứu lượt xe* (PRD-CMS115): CSKH bổ sung giờ vào/ra, sửa biển số; thao tác trên lượt thuộc ca đã chốt ghi nhận điều chỉnh sau chốt. | Quản lý chỗ đỗ | Must |
| **FR19** | Tự động đẩy số liệu đã chốt, thanh toán công nợ và điều chỉnh sau chốt lên SAP thay cho upload thủ công ZFI014. | Tích hợp SAP | Should – giai đoạn sau |
| **FR20** | Màn *Doanh thu tổng hợp (M8)*: lọc nhiều KĐT/bãi, chọn nhanh *Ngày gần nhất (T-1)*, bảng chi tiết theo ca, tải *Báo cáo doanh thu tổng hợp* và *ZFI014* (7.8). | Quản lý doanh thu | Must |
| **FR21** | Màn *Công nợ voucher (M9)* thuộc nhóm menu *Voucher*: chế độ đối chiếu lịch sử, ghi nhận (P1), hủy (P2), lịch sử thanh toán, file đối soát voucher theo đơn vị (7.9). | Voucher | Must |
| **FR22** | Màn *Cấu hình doanh thu (M13)*: giờ bắt đầu ngày doanh thu, VAT, ngưỡng quá hạn, 4 mã SAP theo KĐT, có ngày hiệu lực và lịch sử thay đổi. | Cấu hình | Must |
| **FR23** | Sắp xếp lại menu CMS theo §4.6: *Báo cáo* (Báo cáo doanh thu); *Quản lý doanh thu* (Đối soát doanh thu, Doanh thu tổng hợp); *Voucher* (các màn voucher + Công nợ voucher); *Cấu hình* (Chính sách miễn/giảm, Cấu hình doanh thu). | Toàn hệ thống | Must |
| **FR24** | Mọi màn hình tuân theo Design System và quy tắc nhập liệu dùng chung của VParking 2.0 CMS (§7.0). | Toàn hệ thống | Must |

---

## 10. CHỈ TIÊU VÀ THAM SỐ

### 10.1 Chỉ tiêu và cách tính

| Mã | Chỉ tiêu | Cách tính |
| :--- | :--- | :--- |
| **C-01** | **Số lượt** | Số lượt Đã ra có ngày doanh thu trong kỳ; không gồm biên bản mất/hỏng thẻ (`MT`) và phiếu thu cấp thẻ (`CT`). |
| **C-02 – C-04** | **Giá niêm yết, Miễn / giảm, Doanh thu** | Tổng giá niêm yết; tổng giá trị miễn / giảm (gồm mã giảm giá VCR); `Doanh thu = C-02 − C-03`. |
| **C-05, C-06** | **Chưa VAT, VAT** | Trên báo cáo/đối soát: cộng theo từng giao dịch (`Chưa VAT = ROUND(Doanh thu / (1 + VAT%))`, `VAT = Doanh thu − Chưa VAT`). Trên file ZFI014: `Chưa VAT = ROUNDUP((Tiền mặt + QR) / (1 + VAT%))` theo tổng từng TTTM/ngày (BR10). |
| **C-07** | **Tiền thực nhận & Đã thu** | `Tiền thực nhận` = tổng giao dịch `Thành công` trừ hoàn tiền âm theo **4 phương thức** (`Tiền mặt`, `QR`, `Ví`, `VinClub`). `Đã thu = Tiền thực nhận − Thu thừa` (không gồm thu thừa). |
| **C-08 – C-10** | **Công nợ (Voucher), Thất thu, Thu thừa** | `Công nợ`: phần doanh thu trả bằng vé âm hoặc voucher thu lại tiền. `Thất thu = max(0, Doanh thu − Tiền thực nhận − Công nợ)`. `Thu thừa = max(0, Tiền thực nhận + Công nợ − Doanh thu)`. |
| **C-11, C-12** | **Còn phải thu, Tỷ lệ thất thu** | `Còn phải thu = C-08 + C-09`; `Tỷ lệ thất thu = C-09 ÷ C-04`. |
| **C-13, C-14** | **Còn nợ, Quá hạn** | `Còn nợ = Công nợ phát sinh − Phần đã trả` tính đến mốc đối chiếu; `Quá hạn` = phần còn nợ có tuổi nợ (từ ngày doanh thu đến mốc đối chiếu) lớn hơn `P-03`. |
| **C-15, C-16** | **Doanh thu thuê bao, Tổng doanh thu bãi xe** | Tiền tháng dịch vụ của các hợp đồng từ SAP (gồm VAT); `Tổng doanh thu bãi xe = C-04 (trọn tháng) + C-15`. |
| **C-17** | **Điều chỉnh sau chốt của kỳ** | Tổng số chênh 10 lớp tiền của các dòng điều chỉnh có ngày ghi nhận trong kỳ; không cộng vào `C-01 – C-12` của kỳ. |
| **C-18** | **Tổng tiền mặt + QR (ZFI014)** | `Tiền mặt + QR` của từng KĐT theo ngày doanh thu, dùng làm cơ sở hạch toán chứng từ `X1` trên file **ZFI014**. |

**Công thức đối chiếu tự động:** Với mọi giao dịch, `Doanh thu = Tiền thực nhận + Công nợ + Thất thu − Thu thừa = Đã thu + Công nợ + Thất thu` và `Doanh thu = Chưa VAT + VAT`.

### 10.2 Tham số

| Mã | Tham số | Mặc định | Ai đặt | Dùng cho |
| :--- | :--- | :--- | :--- | :--- |
| **P-01** | Giờ bắt đầu ngày doanh thu | `07:00` | IT VCR, Kế toán trên M13 (theo KĐT, có ngày hiệu lực) | BR02 (A-08) |
| **P-02** | Thuế suất VAT | `10%` | IT VCR, Kế toán trên M13 (có ngày hiệu lực) | BR10 (A-11) |
| **P-03** | Ngưỡng quá hạn công nợ | `30 ngày` | IT VCR, Kế toán trên M13 | C-14 |
| **P-04** | Kỳ kế toán | `Tháng` | Cố định | BR12 |

Tham số `P-01 – P-03` và 4 mã SAP (`Mã TTTM`, `Mã công ty`, `Mã chi nhánh`, `Số hợp đồng / Assignment`) được khai báo tại **Cấu hình › Cấu hình doanh thu (M13)**; giá trị mới chỉ áp dụng từ ngày hiệu lực, không tính lại các ngày đã chốt; mọi thay đổi đều lưu lịch sử.
