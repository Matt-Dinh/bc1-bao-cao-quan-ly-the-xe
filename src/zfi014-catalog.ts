export type Zfi014MallStatus = "uploaded" | "missing_bcqt" | "free"

export interface VcrCatalogMall {
  stt: number
  mall: string
  name: string
  company: "1141" | "1142"
  branch: string
  assignment: string
  sampleT1: number | null
  sampleT2: number
  vat: number
}

export interface Zfi014MallEntry {
  stt: number
  day: string
  mall: string
  name: string
  company: string
  branch: string
  assignment: string
  vat: number
  t1Cash?: number
  t1Qr?: number
  t1Amount: number | null
  t2Amount: number
  status: Zfi014MallStatus
  estateId?: string
  fromCms?: boolean
}

/**
 * Danh mục chuẩn 71 TTTM Vincom Retail (24 TTTM công ty 1141 + 47 TTTM công ty 1142)
 * đối chiếu theo sheet "DS assignmnet" và "1.so lieu" của file chuẩn ZFI014.
 */
export const VCR_71_CATALOG: readonly VcrCatalogMall[] = [
  { stt: 1, mall: "421003", name: "Vincom Mega Mall Royal City", company: "1142", branch: "B000", assignment: "0000300000001", sampleT1: 54642000, sampleT2: 53760000, vat: 10 },
  { stt: 2, mall: "421004", name: "Vincom Mega Mall Times City", company: "1142", branch: "B000", assignment: "0000300000003", sampleT1: null, sampleT2: 55221000, vat: 10 },
  { stt: 3, mall: "421020", name: "Vincom Mega Mall Ocean Park", company: "1142", branch: "B000", assignment: "0000300000092", sampleT1: 11909000, sampleT2: 8828000, vat: 10 },
  { stt: 4, mall: "421021", name: "Vincom Mega Mall Smart City, Hà Nội", company: "1142", branch: "B000", assignment: "0000300001279", sampleT1: 13227000, sampleT2: 13039000, vat: 10 },
  { stt: 5, mall: "421029", name: "Vincom Mega Mall Thảo Điền", company: "1142", branch: "B013", assignment: "0000300001246", sampleT1: 22633000, sampleT2: 26118000, vat: 10 },
  { stt: 6, mall: "421060", name: "Vincom Mega Mall Grand Park", company: "1142", branch: "B013", assignment: "0000300001411", sampleT1: 16082000, sampleT2: 15197000, vat: 10 },
  { stt: 7, mall: "421001", name: "Vincom Center Bà Triệu, Hà Nội", company: "1142", branch: "B000", assignment: "0000300000002", sampleT1: 135319000, sampleT2: 30877000, vat: 10 },
  { stt: 8, mall: "421009", name: "Vincom Center Phạm Ngọc Thạch, Hà Nội", company: "1142", branch: "B000", assignment: "0000300000037", sampleT1: 34059000, sampleT2: 35305000, vat: 10 },
  { stt: 9, mall: "421019", name: "Vincom Center Trần Duy Hưng", company: "1142", branch: "B000", assignment: "0000300000091", sampleT1: 15342000, sampleT2: 17018000, vat: 10 },
  { stt: 10, mall: "421023", name: "Vincom Center Đồng Khởi, Tp. HCM", company: "1142", branch: "B013", assignment: "0000300001237", sampleT1: null, sampleT2: 79210000, vat: 10 },
  { stt: 11, mall: "411002", name: "Vincom Plaza Thanh Hóa", company: "1141", branch: "B001", assignment: "TGX-VCP T.HOA", sampleT1: 5740000, sampleT2: 7181000, vat: 10 },
  { stt: 12, mall: "411003", name: "Vincom Plaza Tân An, Long An", company: "1141", branch: "B003", assignment: "TGX-VCP T.AN LA", sampleT1: 1220000, sampleT2: 1404000, vat: 10 },
  { stt: 13, mall: "411004", name: "Vincom Plaza Huế", company: "1141", branch: "B002", assignment: "TGX-VCP HUE", sampleT1: 3944000, sampleT2: 2960000, vat: 10 },
  { stt: 14, mall: "411005", name: "Vincom Plaza Đồng Hới, Quảng Bình", company: "1141", branch: "B004", assignment: "TGX-VCP Q.BINH", sampleT1: null, sampleT2: 1020000, vat: 10 },
  { stt: 15, mall: "411006", name: "Vincom Plaza Sơn La", company: "1141", branch: "B005", assignment: "TGX-VCP S.LA", sampleT1: 885000, sampleT2: 1006000, vat: 10 },
  { stt: 16, mall: "411008", name: "Vincom Plaza Thái Nguyên", company: "1141", branch: "B010", assignment: "TGX-VCP T.NGUYEN", sampleT1: 3571000, sampleT2: 4210000, vat: 10 },
  { stt: 17, mall: "411009", name: "Vincom Plaza Trần Phú, Nha Trang", company: "1141", branch: "B009", assignment: "TGX-VCP T.PHU NTR", sampleT1: 3308000, sampleT2: 4008000, vat: 10 },
  { stt: 18, mall: "411010", name: "Vincom Plaza Lạng Sơn", company: "1141", branch: "B008", assignment: "TGX-VCP L.SON", sampleT1: null, sampleT2: 1347000, vat: 10 },
  { stt: 19, mall: "411011", name: "Vincom Plaza Phủ Lý, Hà Nam", company: "1141", branch: "B011", assignment: "TGX-VCP H.NAM", sampleT1: 1755000, sampleT2: 1831000, vat: 10 },
  { stt: 20, mall: "411014", name: "Vincom Plaza Tây Ninh", company: "1141", branch: "B015", assignment: "TGX-VCP T.NINH", sampleT1: 1839000, sampleT2: 2325000, vat: 10 },
  { stt: 21, mall: "411015", name: "Vincom Plaza Cà Mau", company: "1141", branch: "B013", assignment: "TGX-VCP C.MAU", sampleT1: 2044000, sampleT2: 2106000, vat: 10 },
  { stt: 22, mall: "411016", name: "Vincom Plaza Imperia Hải Phòng", company: "1141", branch: "B016", assignment: "TGX-VCP IMPERIA", sampleT1: 4339000, sampleT2: 4752000, vat: 10 },
  { stt: 23, mall: "421082", name: "Vincom Plaza Quảng Ngãi", company: "1142", branch: "B032", assignment: "TGX-VCP Q.NGAI", sampleT1: 2206000, sampleT2: 2179000, vat: 10 },
  { stt: 24, mall: "411019", name: "Vincom Plaza Móng Cái", company: "1141", branch: "B017", assignment: "TGX-VCP M.CAI QN", sampleT1: 1271000, sampleT2: 1086000, vat: 10 },
  { stt: 25, mall: "411020", name: "Vincom Plaza Hòa Bình", company: "1141", branch: "B018", assignment: "TGX-VCP H.BINH", sampleT1: 536000, sampleT2: 750000, vat: 10 },
  { stt: 26, mall: "411021", name: "Vincom Plaza Cao Lãnh, Đồng Tháp", company: "1141", branch: "B012", assignment: "TGX-VCP C.LANH DT", sampleT1: 3572000, sampleT2: 3300000, vat: 10 },
  { stt: 27, mall: "411022", name: "Vincom Plaza Dĩ An, Bình Dương", company: "1141", branch: "B019", assignment: "TGX-VCP D.AN", sampleT1: 2063000, sampleT2: 2138000, vat: 10 },
  { stt: 28, mall: "411023", name: "Vincom Plaza Cẩm Phả, Quảng Ninh", company: "1141", branch: "B017", assignment: "TGX-VCP C.PHA QN", sampleT1: 1424000, sampleT2: 1568000, vat: 10 },
  { stt: 29, mall: "411026", name: "Vincom Plaza Sóc Trăng", company: "1141", branch: "B020", assignment: "TGX-VCP S.TRANG", sampleT1: 1825000, sampleT2: 2078000, vat: 10 },
  { stt: 30, mall: "411027", name: "Vincom Plaza Bắc Kạn", company: "1141", branch: "B021", assignment: "TGX-VCP B.KAN", sampleT1: 354000, sampleT2: 318000, vat: 10 },
  { stt: 31, mall: "411028", name: "Vincom Plaza Kon Tum", company: "1141", branch: "B022", assignment: "TGX-VCP K.TUM", sampleT1: 594000, sampleT2: 690000, vat: 10 },
  { stt: 32, mall: "411029", name: "Vincom Plaza Mỹ Tho", company: "1141", branch: "B026", assignment: "TGX-VCP M.THO", sampleT1: null, sampleT2: 2839000, vat: 10 },
  { stt: 33, mall: "411030", name: "Vincom Plaza Trần Huỳnh, Bạc Liêu", company: "1141", branch: "B027", assignment: "TGX-VCP T.HUYNH BL", sampleT1: 1148000, sampleT2: 1283000, vat: 10 },
  { stt: 34, mall: "421002", name: "Vincom Plaza Long Biên, Hà Nội", company: "1142", branch: "B000", assignment: "0000300000004", sampleT1: 4853000, sampleT2: 6022000, vat: 10 },
  { stt: 35, mall: "421005", name: "Vincom Plaza Hạ Long, Quảng Ninh", company: "1142", branch: "B003", assignment: "0000300000005", sampleT1: 11633000, sampleT2: 12956000, vat: 10 },
  { stt: 36, mall: "421006", name: "Vincom Plaza Lê Thánh Tông, Hải Phòng", company: "1142", branch: "B002", assignment: "0000300000006", sampleT1: 2993000, sampleT2: 2644000, vat: 10 },
  { stt: 37, mall: "421007", name: "Vincom Plaza Việt Trì, Phú Thọ", company: "1142", branch: "B001", assignment: "0000300000008", sampleT1: 2209000, sampleT2: 2886000, vat: 10 },
  { stt: 38, mall: "421008", name: "Vincom Plaza Lý Bôn, Thái Bình", company: "1142", branch: "B004", assignment: "0000300000035", sampleT1: 2260000, sampleT2: 2174000, vat: 10 },
  { stt: 39, mall: "421010", name: "Vincom Plaza Bắc Từ Liêm, Hà Nội", company: "1142", branch: "B000", assignment: "0000300000064", sampleT1: 3434000, sampleT2: 3624000, vat: 10 },
  { stt: 40, mall: "421012", name: "Vincom Plaza Yên Bái", company: "1142", branch: "B007", assignment: "0000300000066", sampleT1: null, sampleT2: 796000, vat: 10 },
  { stt: 41, mall: "421013", name: "Vincom Plaza Tuyên Quang", company: "1142", branch: "B010", assignment: "0000300000067", sampleT1: 1726000, sampleT2: 1995000, vat: 10 },
  { stt: 42, mall: "421014", name: "Vincom Plaza Hà Tĩnh", company: "1142", branch: "B009", assignment: "0000300000068", sampleT1: 3152000, sampleT2: 3810000, vat: 10 },
  { stt: 43, mall: "421022", name: "Vincom Plaza Hà Giang", company: "1142", branch: "B012", assignment: "0000300001415", sampleT1: 543000, sampleT2: 585000, vat: 10 },
  { stt: 44, mall: "421024", name: "Vincom Plaza Thủ Đức, Tp. HCM", company: "1142", branch: "B013", assignment: "0000300001238", sampleT1: 9244000, sampleT2: 9074000, vat: 10 },
  { stt: 45, mall: "421025", name: "Vincom Plaza Ngô Quyền, Đà Nẵng", company: "1142", branch: "B019", assignment: "0000300001247", sampleT1: 12385000, sampleT2: 3449000, vat: 10 },
  { stt: 46, mall: "421026", name: "Vincom Plaza Hùng Vương, Cần Thơ", company: "1142", branch: "B018", assignment: "0000300001245", sampleT1: 2429000, sampleT2: 2409000, vat: 10 },
  { stt: 47, mall: "421027", name: "Vincom Plaza Biên Hòa, Đồng Nai", company: "1142", branch: "B017", assignment: "0000300001243", sampleT1: 3651000, sampleT2: 4820000, vat: 10 },
  { stt: 48, mall: "421028", name: "Vincom Plaza Quang Trung, Tp.HCM", company: "1142", branch: "B013", assignment: "0000300001244", sampleT1: null, sampleT2: 4135000, vat: 10 },
  { stt: 49, mall: "421030", name: "Vincom Plaza Long Xuyên, An Giang", company: "1142", branch: "B014", assignment: "0000300001239", sampleT1: 4794000, sampleT2: 5328000, vat: 10 },
  { stt: 50, mall: "421033", name: "Vincom Plaza Thái Nguyên, Nha Trang", company: "1142", branch: "B021", assignment: "0000300001251", sampleT1: 1780000, sampleT2: 2283000, vat: 10 },
  { stt: 51, mall: "421036", name: "Vincom Plaza Phan Văn Trị, Tp.HCM", company: "1142", branch: "B013", assignment: "0000300001250", sampleT1: null, sampleT2: 10482000, vat: 10 },
  { stt: 52, mall: "421037", name: "Vincom Plaza Buôn Ma Thuột, Đắk Lắk", company: "1142", branch: "B016", assignment: "0000300001240", sampleT1: 5342000, sampleT2: 5260000, vat: 10 },
  { stt: 53, mall: "421038", name: "Vincom Plaza Lê Văn Việt, Tp.HCM", company: "1142", branch: "B013", assignment: "0000300001241", sampleT1: 13222000, sampleT2: 14963000, vat: 10 },
  { stt: 54, mall: "421039", name: "Vincom Plaza Xuân Khánh, Cần Thơ", company: "1142", branch: "B018", assignment: "0000300001248", sampleT1: 6118000, sampleT2: 6535000, vat: 10 },
  { stt: 55, mall: "421040", name: "Vincom Plaza Trần Phú, Bạc Liêu", company: "1142", branch: "B015", assignment: "0000300001249", sampleT1: 354000, sampleT2: 270000, vat: 10 },
  { stt: 56, mall: "421043", name: "Vincom Plaza Trà Vinh", company: "1142", branch: "B022", assignment: "0000300001252", sampleT1: 1197000, sampleT2: 1700000, vat: 10 },
  { stt: 57, mall: "421044", name: "Vincom Plaza Rạch Giá, Kiên Giang", company: "1142", branch: "B024", assignment: "0000300001254", sampleT1: 2720000, sampleT2: 2536000, vat: 10 },
  { stt: 58, mall: "421045", name: "Vincom Plaza Vĩnh Long", company: "1142", branch: "B023", assignment: "0000300001253", sampleT1: 2416000, sampleT2: 3119000, vat: 10 },
  { stt: 59, mall: "421047", name: "Vincom Plaza Hậu Giang", company: "1142", branch: "B025", assignment: "0000300001255", sampleT1: 906000, sampleT2: 1147000, vat: 10 },
  { stt: 60, mall: "421049", name: "Vincom Plaza Tuy Hòa, Phú Yên", company: "1142", branch: "B026", assignment: "0000300001258", sampleT1: 1922000, sampleT2: 2053000, vat: 10 },
  { stt: 61, mall: "421050", name: "Vincom Plaza Lê Thánh Tôn, Nha Trang", company: "1142", branch: "B021", assignment: "0000300001259", sampleT1: 3182000, sampleT2: 3247000, vat: 10 },
  { stt: 62, mall: "421051", name: "Vincom Plaza Bảo Lộc, Lâm Đồng", company: "1142", branch: "B027", assignment: "0000300001260", sampleT1: null, sampleT2: 948000, vat: 10 },
  { stt: 63, mall: "421057", name: "Vincom Plaza Điện Biên Phủ", company: "1142", branch: "B029", assignment: "0000300001416", sampleT1: 457000, sampleT2: 476000, vat: 10 },
  { stt: 64, mall: "421058", name: "Vincom Plaza Đông Hà - Quảng Trị", company: "1142", branch: "B028", assignment: "TGX-VCP QTRI", sampleT1: 530000, sampleT2: 674000, vat: 10 },
  { stt: 65, mall: "421083", name: "Vincom Plaza Lý Thái Tổ, Bắc Ninh", company: "1142", branch: "B033", assignment: "0000300000000", sampleT1: null, sampleT2: 15987000, vat: 10 },
  { stt: 66, mall: "411024", name: "Vincom+ Phú Thọ", company: "1141", branch: "B023", assignment: "TGX-VC+ P.THO PT", sampleT1: 115000, sampleT2: 116000, vat: 10 },
  { stt: 67, mall: "411025", name: "Vincom+ Thái Hòa, Nghệ An", company: "1141", branch: "B024", assignment: "TGX-VC+ T.HOA NA", sampleT1: 101000, sampleT2: 148000, vat: 10 },
  { stt: 68, mall: "421054", name: "Vincom+ Ninh Hòa, Khánh Hòa", company: "1142", branch: "B021", assignment: "0000300001261", sampleT1: 1421000, sampleT2: 690000, vat: 10 },
  { stt: 69, mall: "421078", name: "Vincom Mega Mall Royal Islands, Vũ Yên", company: "1142", branch: "B002", assignment: "TGX Vũ Yên", sampleT1: 170000, sampleT2: 60000, vat: 10 },
  { stt: 70, mall: "421062", name: "Vincom Plaza Vinh, Nghệ An", company: "1142", branch: "B011", assignment: "0000300001578", sampleT1: null, sampleT2: 3221364, vat: 10 },
  { stt: 71, mall: "421084", name: "Vincom Plaza Đan Phượng", company: "1142", branch: "B000", assignment: "TGX Đan Phượng", sampleT1: 6196000, sampleT2: 5941000, vat: 10 },
]

export const vcrCatalogByMall = new Map(VCR_71_CATALOG.map((item) => [item.mall, item]))
