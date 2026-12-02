import { cardTypes, demoCardMetadata, today, vehicles } from "./data"
import { applyOperation } from "./operations-model"
import type { OperationState } from "./operations-model"
import {
  changeSubscriberState, directoryOf, managementParks, saveManagedCustomer, saveManagedService, saveManagedVehicle, saveSubscriberRegistration,
} from "./subscription-model"
import type { ManagedService, SubscriberInput } from "./subscription-model"
import { cardTechnologies, energyOptions, vehicleVariantLabel } from "./vehicle-energy"

/**
 * Demo records for the prototype screens (Danh sách thuê bao / xe / dịch vụ / khách hàng).
 * Every record is created through the same model functions the forms use, so it obeys every
 * current rule. Kept out of seedOperations() so model tests keep their fixed seed.
 */
const FACE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
const PARK = { s1: "A:0", s2: "A:1", out: "A:2" } as const

export function withDemoScenarios(seed: OperationState): OperationState {
  try {
    return addDemoScenarios(seed)
  } catch (error) {
    // Demo data must never block the app; the console names the rule that rejected it.
    console.warn("Không tạo được dữ liệu mẫu bổ sung:", error)
    return seed
  }
}

export function addDemoScenarios(seed: OperationState): OperationState {
  let state = seed
  // 1. Stock for the demo: Proximity/Mifare cards only (UHF tags are never stocked).
  const lots: [string, string, string, string[]][] = [
    ["PN-DEMO-OTO-TB", "Thuê bao tháng", "Ô tô", ["DM-OT-01", "DM-OT-02", "DM-OT-03", "DM-OT-04"]],
    ["PN-DEMO-OTO-VIP", "VIP", "Ô tô", ["DM-VIP-01", "DM-VIP-02", "DM-VIP-03"]],
    ["PN-DEMO-XM-VIP", "VIP", "Xe máy", ["DM-VIP-XM-01"]],
    ["PN-DEMO-XM-TB", "Thuê bao tháng", "Xe máy", ["DM-XM-01", "DM-XM-02", "DM-XM-03", "DM-XM-04", "DM-XM-05"]],
    ["PN-DEMO-XD-TB", "Thuê bao tháng", "Xe đạp", ["DM-XD-01", "DM-XD-02"]],
  ]
  let code = 0
  for (const [id, type, vehicle, ids] of lots)
    state = applyOperation(state, {
      kind: "import", type, vehicle,
      lot: { id, estate: "A", park: "Hầm B1 – S1", supplier: "Dữ liệu mẫu", date: today, ids },
      details: ids.map((cardId) => ({ id: cardId, frontCode: `DM${String(++code).padStart(4, "0")}F`, rearCode: `DM${String(code).padStart(4, "0")}R`, technology: code % 2 ? "Thẻ Mifare" : "Thẻ Proximity" })),
    })

  // 2. Share the complete demo service catalog across all nine parking lots.
  const base = directoryOf(state).services.find((s) => s.id === "DV-TB-1")!
  const all = managementParks.map(park => park.id)
  const service = (name: string, vehicle: string, control: string, extra: Partial<ManagedService> = {}) => {
    state = saveManagedService(state, { ...base, prices: undefined, id: "", name, vehicle, control, parkIds: all, note: "Dữ liệu mẫu", ...extra })
    return directoryOf(state).services[0].id
  }
  const svc = {
    vipFlex: service("Ô tô VIP – biển số hoặc thẻ", "Ô tô", "Biển số hoặc Thẻ", { price: 3000000 }),
    eBike: service("Xe đạp điện không biển – thẻ", "Xe đạp", "Thẻ", { energy: "Điện", price: 80000 }),
    eMotoNoPlate: service("Xe máy điện không biển – thẻ", "Xe máy", "Thẻ", { energy: "Điện", price: 100000 }),
    staffFace: service("Ô tô CBNV – khuôn mặt + biển số", "Ô tô", "Biển số và Khuôn mặt", { price: 0, pricing: "Miễn phí" }),
    staffBikeFace: service("Xe máy CBNV – khuôn mặt + biển số", "Xe máy", "Biển số và Khuôn mặt", { price: 0, pricing: "Miễn phí", note: "CBNV/bảo vệ đi xe máy, nhận diện bằng biển số và khuôn mặt" }),
    residentFace: service("Ô tô cư dân – khuôn mặt + biển số", "Ô tô", "Biển số và Khuôn mặt", { price: 1200000 }),
    uhfPlate: service("Ô tô – RFID + biển số", "Ô tô", "Biển số và Thẻ UHF", { price: 1300000 }),
    uhfOnly: service("Ô tô – chỉ RFID", "Ô tô", "UHF", { price: 1000000 }),
    bikeUhf: service("Xe máy – RFID hoặc biển số", "Xe máy", "UHF hoặc Biển số", { price: 150000 }),
    bikeFace: service("Xe máy – thẻ + khuôn mặt + biển số", "Xe máy", "Biển số và Thẻ và Khuôn mặt", { price: 130000 }),
    carFaceOrUhf: service("Ô tô – biển số + (khuôn mặt hoặc RFID)", "Ô tô", "(Biển số và Khuôn mặt) hoặc (Biển số và UHF)", { price: 1250000 }),
    carUhfOrFace: service("Ô tô – RFID, hoặc khuôn mặt + biển số", "Ô tô", "UHF hoặc (Biển số và Khuôn mặt)", { price: 1100000 }),
    carUhfFace: service("Ô tô – RFID + khuôn mặt", "Ô tô", "UHF và Khuôn mặt", { price: 1400000 }),
    bikeCardOrFace: service("Xe máy – biển số + (thẻ hoặc khuôn mặt)", "Xe máy", "(Biển số và Thẻ) hoặc (Biển số và Khuôn mặt)", { price: 140000 }),
    bikePlate: service("Xe máy – chỉ biển số", "Xe máy", "Biển số", { price: 100000 }),
    eventUhf: service("Ô tô sự kiện – RFID + biển số", "Ô tô", "Biển số và Thẻ UHF", { pricing: "Miễn phí", price: 0, note: "Quét tem UHF, đối chiếu biển số gắn với tem với biển số đã đăng ký" }),
    eventRfid: service("Ô tô sự kiện – chỉ RFID", "Ô tô", "UHF", { pricing: "Miễn phí", price: 0, note: "Xe sự kiện dán tem RFID, đăng ký trước; đầu đọc UHF quét đúng mã là cho qua" }),
    eventPlate: service("Ô tô sự kiện – chỉ biển số", "Ô tô", "Biển số", { pricing: "Miễn phí", price: 0, note: "Xe bus/xe khách phục vụ sự kiện, đăng ký trước biển số" }),
  }
  service("Xe đạp – chỉ khuôn mặt", "Xe đạp", "Khuôn mặt", { price: 50000 })
  service("Ô tô mở tay (sự cố đầu đọc)", "Ô tô", "Mở tay", { price: 0, pricing: "Miễn phí", active: false })
  service("Vãng lai QR + khuôn mặt", "Ô tô", "QRCODE và Khuôn mặt", { category: "Vãng lai", pricing: "Theo lượt", price: 30000 })
  service("Vãng lai xe máy biển số", "Xe máy", "Biển số", { category: "Vãng lai", pricing: "Theo lượt", price: 5000 })
  service("Xe đạp miễn kiểm soát", "Xe đạp", "Không", { category: "Vãng lai", pricing: "Miễn phí", price: 0 })

  // Keep the stopped-service example, plus an active manual-control package.
  service("Ô tô – bảo vệ mở tay", "Ô tô", "Mở tay", { price: 0, pricing: "Miễn phí" })
  // Specific normal/electric packages let every lot demonstrate separate vehicle pricing.
  for (const vehicle of ["Ô tô", "Xe máy", "Xe đạp"]) {
    for (const energy of energyOptions(vehicle)) {
      const label = vehicleVariantLabel(vehicle, energy).toLocaleLowerCase("vi")
      const electric = energy === "Điện"
      const monthlyPrice = vehicle === "Ô tô" ? (electric ? 1000000 : 1200000)
        : vehicle === "Xe máy" ? (electric ? 100000 : 120000) : (electric ? 80000 : 60000)
      const visitorPrice = vehicle === "Ô tô" ? (electric ? 20000 : 30000)
        : vehicle === "Xe máy" ? (electric ? 4000 : 5000) : (electric ? 3000 : 2000)
      service(`${vehicleVariantLabel(vehicle, energy).replace(/ \((.*)\)$/, " $1")} – ${vehicle === "Xe đạp" ? "biển số hoặc thẻ" : "thẻ + biển số"}`, vehicle, vehicle === "Xe đạp" ? "Biển số hoặc Thẻ" : "Biển số và Thẻ",
        { energy, price: monthlyPrice })
      service(`Vãng lai ${label}`, vehicle, "Biển số hoặc Thẻ",
        { energy, category: "Vãng lai", pricing: "Theo lượt", price: visitorPrice })
    }
  }

  // 3. Customers and vehicles.
  const customer = (name: string, apartment: string, phone: string, extra: Record<string, unknown> = {}) => {
    const resolvedApartment = typeof extra.apartment === "string" ? extra.apartment : apartment
    const resolvedBlock =
      typeof extra.block === "string"
        ? extra.block
        : resolvedApartment
          ? resolvedApartment.split("-")[0]
          : ""
    state = saveManagedCustomer(state, {
      id: "", estate: "A", name, group: "Cư dân", block: resolvedBlock, phone, email: "", identity: "", apartment: resolvedApartment, address: "",
      active: true, source: "Hệ thống", note: "Dữ liệu mẫu", ...extra,
    })
    return directoryOf(state).customers[0].id
  }
  const vehicle = (plate: string, kind: string, energy: string, brand: string, color: string, extra: Record<string, unknown> = {}) => {
    state = saveManagedVehicle(state, { id: "", estate: "A", plate, vehicle: kind, energy, brand, color, active: true, note: "Dữ liệu mẫu", ...extra })
    return directoryOf(state).vehicles[0].id
  }
  const face = [{ angle: "CENTER", src: FACE }]
  const c = {
    vip: customer("Nguyễn Văn An", "S1.01-2501", "0901000001"),
    vipSpouse: customer("Trịnh Mai Anh", "S1.01-2501", "0901000011"),
    vipAny: customer("Trần Thị Bích", "S1.02-1802", "0901000002"),
    eBike: customer("Lê Minh Châu", "S1.03-0903", "0901000003"),
    staff: customer("Phạm Quốc Dũng", "S1.05-0101", "0901000004", { faces: face, group: "CBNV BQL", note: "CBNV BQL tòa S1.05" }),
    twoCars: customer("Hoàng Thu Hà", "S1.06-1206", "0901000005"),
    bike: customer("Vũ Đức Em", "S1.07-0707", "0901000006"),
    uhf: customer("Đặng Văn Phúc", "S1.08-1508", "0901000007"),
    both: customer("Bùi Thị Giang", "S1.09-2009", "0901000008"),
    bikeUhf: customer("Ngô Thanh Hải", "S2.01-0611", "0901000009"),
    bikeFace: customer("Đỗ Thị Hương", "S2.02-1012", "0901000010", { faces: face }),
    residentFace: customer("Mai Thanh Tùng", "S1.1-1508", "0901000013", { faces: face }),
    eventOrganizer: customer("Công ty Sự kiện Ánh Dương", "S1.1", "0243999888", { apartment: "", group: "Nhà cung cấp dịch vụ", address: "Hà Nội", note: "Đơn vị tổ chức sự kiện" }),
    carAndMoto: customer("Đinh Công Minh", "S1.2-1212", "0935777888"),
    guard: customer("Trần Văn Bảo", "S1.01", "0901000099", { apartment: "", faces: face, group: "CBNV BQL", note: "Nhân viên bảo vệ tòa S1.01" }),
    shopStaff: customer("Lương Thị Thu", "S1.2", "0912333444", { apartment: "", group: "Gian hàng", contract: "HĐ-GH-S1.2-03", contractEnd: "2027-06-30", note: "Nhân viên gian hàng S1.2-SH03" }),
    eMoto: customer("Hồ Thị Phương", "S1.3-1103", "0988555666"),
    vipFamily: customer("Võ Hoàng Long", "S1.5-3001", "0903111999"),
    moved: customer("Lý Văn Khánh", "S2.03-0313", "0901000012", { active: false, note: "Đã chuyển đi" }),
  }
  const v = {
    vip1: vehicle("30A-246.80", "Ô tô", "Xăng/dầu", "Mercedes-Benz", "Đen"),
    vip2: vehicle("30A-678.90", "Ô tô", "Điện", "VinFast", "Trắng"),
    staff: vehicle("29A-456.78", "Ô tô", "Xăng/dầu", "Toyota", "Bạc"),
    car: vehicle("35A-147.86", "Ô tô", "Xăng/dầu", "Mazda", "Đỏ"),
    moto: vehicle("14B1-478.56", "Xe máy", "Xăng/dầu", "Honda", "Đen"),
    uhf: vehicle("30H-777.77", "Ô tô", "Xăng/dầu", "Toyota", "Trắng", { rfid: "E28011606000020777" }),
    both: vehicle("30K-888.88", "Ô tô", "Điện", "VinFast", "Xanh", { rfid: "E28011606000020888" }),
    bikeUhf: vehicle("29B1-234.56", "Xe máy", "Điện", "VinFast", "Xám", { rfid: "E28011606000023456" }),
    bikeFace: vehicle("29C1-345.67", "Xe máy", "Xăng/dầu", "Yamaha", "Xanh"),
    residentFace: vehicle("30G-246.13", "Ô tô", "Xăng/dầu", "Kia", "Xám"),
    bus1: vehicle("29B-123.45", "Ô tô", "Xăng/dầu", "Hyundai", "Trắng", { note: "Xe bus sự kiện, có dán tem UHF" }),
    bus2: vehicle("29B-123.46", "Ô tô", "Xăng/dầu", "Hyundai", "Trắng", { note: "Xe bus sự kiện, có dán tem UHF" }),
    bus3: vehicle("29B-123.47", "Ô tô", "Xăng/dầu", "Thaco", "Xanh", { note: "Xe bus sự kiện, có dán tem UHF" }),
    minhCar: vehicle("30L-135.79", "Ô tô", "Xăng/dầu", "Toyota", "Trắng"),
    minhMoto: vehicle("29H1-246.80", "Xe máy", "Xăng/dầu", "Honda", "Đen"),
    guardMoto: vehicle("29E1-135.79", "Xe máy", "Xăng/dầu", "Honda", "Đen"),
    shopMoto: vehicle("29K1-357.91", "Xe máy", "Xăng/dầu", "Yamaha", "Đỏ"),
    longCar1: vehicle("30A-888.01", "Ô tô", "Xăng/dầu", "Lexus", "Đen"),
    longCar2: vehicle("30A-888.02", "Ô tô", "Điện", "VinFast", "Trắng"),
    longCar3: vehicle("30A-888.03", "Ô tô", "Xăng/dầu", "Mercedes-Benz", "Bạc"),
    longMoto: vehicle("29B2-888.04", "Xe máy", "Xăng/dầu", "Honda", "Đỏ"),
    eventCar: vehicle("30H-999.88", "Ô tô", "Xăng/dầu", "Ford", "Đen", { rfid: "E28011606000029988", note: "Xe sự kiện, có dán tem UHF" }),
    moved: vehicle("30E-111.22", "Ô tô", "Xăng/dầu", "Hyundai", "Bạc", { note: "Xe thuộc thuê bao đã hủy" }),
    // Standalone vehicles (unlinked to subscriptions) covering extra Central types, voucher and deletion testing.
    voucherCar: vehicle("30M-555.88", "Ô tô", "Điện", "VinFast", "Xanh", { useVoucher: true, rfid: "E28011606000025588", note: "Ô tô điện VinFast áp dụng voucher" }),
    mixedTruck: vehicle("29C-555.01", "Hỗn hợp", "", "Hyundai", "Trắng", { note: "Xe tải nhỏ / phương tiện hỗn hợp" }),
    noPlateInternal: vehicle("KB_S1_001", "Không biển số", "", "Khác", "Xanh", { note: "Xe nội khu không biển số" }),
    otherSpecialized: vehicle("29LD-777.09", "Khác", "", "Khác", "Vàng", { note: "Phương tiện chuyên dụng khác" }),
  }

  // 4. Subscriptions, one per case.
  const reg = (input: Partial<SubscriberInput> & Pick<SubscriberInput, "customerId" | "vehicle" | "lots">) => {
    state = saveSubscriberRegistration(state, {
      id: "", estate: "A", members: [], vehicleIds: [], noPlate: false, anyPlate: false, status: "Đang hoạt động",
      type: "Thuê bao tháng", group: "Cư dân", contract: "", contractEnd: "", from: today, to: "2026-12-31", note: "Dữ liệu mẫu",
      cardId: "", cardParkId: PARK.s1, cardReason: "", ...input,
    })
    return state.subscriptions[0].id
  }
  const lot = (parkId: string, serviceId: string) => ({ parkId, serviceId, active: true })
  // VIP, two cars, three parks, a family member.
  reg({ customerId: c.vip, members: [c.vipSpouse], vehicle: "Ô tô", vehicleIds: [v.vip1, v.vip2], type: "VIP", to: "", contract: "HĐ-VIP-2026-01",
    lots: [lot(PARK.s1, svc.vipFlex), lot(PARK.s2, svc.vipFlex), lot(PARK.out, svc.vipFlex)], cardId: "DM-VIP-01" })
  // VIP without plate restriction: identified by the VIP card.
  reg({ customerId: c.vipAny, vehicle: "Ô tô", anyPlate: true, type: "VIP", to: "", lots: [lot(PARK.s1, svc.vipFlex), lot(PARK.s2, svc.vipFlex)], cardId: "DM-VIP-02" })
  // Electric bicycle without plate, monthly card.
  reg({ customerId: c.eBike, vehicle: "Xe đạp", noPlate: true, energy: "Điện", lots: [lot(PARK.s1, svc.eBike)], cardId: "DM-XD-01" })
  // Staff: plate + face, no card required.
  reg({ customerId: c.staff, vehicle: "Ô tô", vehicleIds: [v.staff], group: "CBNV BQL", lots: [lot(PARK.s1, svc.staffFace)] })
  // Resident: plate + owner's face, the package uses no card.
  reg({ customerId: c.residentFace, vehicle: "Ô tô", vehicleIds: [v.residentFace], lots: [lot(PARK.s1, svc.residentFace), lot(PARK.s2, svc.residentFace)] })
  // Event buses: plate only, one short subscription per bus, no card.
  for (const bus of [v.bus1, v.bus2, v.bus3])
    reg({ customerId: c.eventOrganizer, vehicle: "Ô tô", vehicleIds: [bus], from: "2026-11-05", to: "2026-11-06", note: "Dữ liệu mẫu", lots: [lot(PARK.out, svc.eventPlate)] })
  // Case 12: a resident with a plate-only car and a card + plate motorbike, two subscriptions.
  reg({ customerId: c.carAndMoto, vehicle: "Ô tô", vehicleIds: [v.minhCar], lots: [lot(PARK.s1, svc.eventPlate)] })
  reg({ customerId: c.carAndMoto, vehicle: "Xe máy", vehicleIds: [v.minhMoto], lots: [lot(PARK.s1, "DV-TB-2")], cardId: "DM-XM-03" })
  // Shop employee: motorbike with card + plate, the shop contract is required.
  // Security guard on a motorbike: plate + owner face, no card.
  reg({ customerId: c.guard, vehicle: "Xe máy", vehicleIds: [v.guardMoto], group: "CBNV BQL", lots: [lot(PARK.s1, svc.staffBikeFace)] })
  reg({ customerId: c.shopStaff, vehicle: "Xe máy", vehicleIds: [v.shopMoto], group: "Gian hàng",
    lots: [lot(PARK.s1, "DV-TB-2")], cardId: "DM-XM-04" })
  // Resident electric motorbike without a plate: identified by the card only.
  reg({ customerId: c.eMoto, vehicle: "Xe máy", noPlate: true, energy: "Điện", lots: [lot(PARK.s1, svc.eMotoNoPlate)], cardId: "DM-XM-05" })
  // VIP household: one VIP card for three cars, a separate VIP card for the motorbike.
  reg({ customerId: c.vipFamily, vehicle: "Ô tô", type: "VIP", to: "", vehicleIds: [v.longCar1, v.longCar2, v.longCar3],
    lots: [lot(PARK.s1, svc.vipFlex), lot(PARK.s2, svc.vipFlex)], cardId: "DM-VIP-03" })
  reg({ customerId: c.vipFamily, vehicle: "Xe máy", type: "VIP", to: "", vehicleIds: [v.longMoto], lots: [lot(PARK.s1, "DV-TB-2")], cardId: "DM-VIP-XM-01" })
  // Event car with an RFID sticker registered in advance: the gate only checks that the RFID code is registered.
  reg({ customerId: c.eventOrganizer, vehicle: "Ô tô", vehicleIds: [v.eventCar], from: "2026-11-05", to: "2026-11-06", lots: [lot(PARK.s1, svc.eventRfid)] })
  // One customer, a car and a motorbike: two separate subscriptions.
  reg({ customerId: c.twoCars, vehicle: "Ô tô", vehicleIds: [v.car], lots: [lot(PARK.s1, "DV-TB-1")], cardId: "DM-OT-01" })
  reg({ customerId: c.twoCars, vehicle: "Xe máy", vehicleIds: [v.moto], lots: [lot(PARK.s1, "DV-TB-2")], cardId: "DM-XM-01" })
  // Bicycle without plate, Mifare card.
  reg({ customerId: c.bike, vehicle: "Xe đạp", noPlate: true, energy: "Không động cơ", lots: [lot(PARK.s1, "DV-TB-3")], cardId: "DM-XD-02" })
  // Car with a UHF tag stuck on the windscreen.
  reg({ customerId: c.uhf, vehicle: "Ô tô", vehicleIds: [v.uhf], lots: [lot(PARK.s1, svc.uhfPlate), lot(PARK.s2, svc.uhfPlate)] })
  // Mifare card in B1-S1 plus UHF tag outdoors.
  reg({ customerId: c.both, vehicle: "Ô tô", vehicleIds: [v.both], lots: [lot(PARK.s1, "DV-TB-1"), lot(PARK.out, svc.uhfOnly)], cardId: "DM-OT-02" })
  // Motorbike: UHF or plate, the tag is optional.
  reg({ customerId: c.bikeUhf, vehicle: "Xe máy", vehicleIds: [v.bikeUhf], lots: [lot(PARK.s2, svc.bikeUhf)] })
  // Motorbike: plate + card + face.
  reg({ customerId: c.bikeFace, vehicle: "Xe máy", vehicleIds: [v.bikeFace], lots: [lot(PARK.s1, svc.bikeFace)], cardId: "DM-XM-02" })
  // Cancelled subscription of a customer who moved out (vehicle kept for history).
  state = saveManagedCustomer(state, { ...directoryOf(state).customers.find((x) => x.id === c.moved)!, active: true })
  const moved = reg({ customerId: c.moved, vehicle: "Ô tô", vehicleIds: [v.moved], lots: [lot(PARK.s1, "DV-TB-1")], cardId: "DM-OT-03" })
  state = applyOperation(state, { kind: "return", cardId: "DM-OT-03", checked: true, result: "pass", reason: "Khách chuyển đi, thu hồi thẻ" })
  state = changeSubscriberState(state, moved, "Đã hủy", "Khách chuyển đi, đã thu hồi thẻ")
  state = saveManagedCustomer(state, { ...directoryOf(state).customers.find((x) => x.id === c.moved)!, active: false })
  // 5. Reserve stock at every park, for every card kind and main vehicle group.
  // Two cards of each stock technology keep the demo usable after several allocations.
  const stockMetadata = new Map<string, ReturnType<typeof demoCardMetadata>>()
  let stockSerial = 200000
  const typeCodes: Record<string, string> = { "VIP": "VIP", "Thuê bao tháng": "TB", "Vãng lai": "VL" }
  const vehicleCodes: Record<string, string> = { "Ô tô": "OT", "Xe máy": "XM", "Xe đạp": "XD" }
  for (const park of managementParks) {
    for (const type of cardTypes) {
      for (const vehicle of vehicles) {
        const suffix = `${park.id.replace(":", "")}-${vehicleCodes[vehicle]}-${typeCodes[type]}`
        const details = Array.from({ length: cardTechnologies.length * 2 }, (_, index) => {
          const id = `DM-${suffix}-${String(index + 1).padStart(2, "0")}`
          const metadata = demoCardMetadata(id, park.estate, ++stockSerial, today, today, index % cardTechnologies.length)
          stockMetadata.set(id, metadata)
          return { id, frontCode: metadata.frontCode, rearCode: metadata.rearCode, technology: metadata.technology }
        })
        state = applyOperation(state, {
          kind: "import", type, vehicle, details,
          lot: { id: `PN-DEMO-${suffix}`, estate: park.estate, park: park.park, supplier: "Dữ liệu mẫu", date: today, ids: details.map(card => card.id) },
        })
      }
    }
  }
  // Enrich only the generated demo records; normal imports retain their own entered metadata.
  state = { ...state, cards: state.cards.map(card => stockMetadata.has(card.id) ? { ...card, ...stockMetadata.get(card.id) } : card) }

  return state
}
