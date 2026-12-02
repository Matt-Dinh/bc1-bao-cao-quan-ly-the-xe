export const faceAngles = [
  { value: "CENTER", label: "Ảnh chính diện" },
  { value: "LEFT", label: "Ảnh góc trái" },
  { value: "RIGHT", label: "Ảnh góc phải" },
  { value: "UP", label: "Ảnh góc trên" },
  { value: "DOWN", label: "Ảnh góc dưới" },
] as const

export type FaceAngle = typeof faceAngles[number]["value"]

export type FacePhoto = {
  angle: FaceAngle
  src: string
  /** Optional file/device reference id (for audit diff when replacing the same angle). */
  fileId?: string
  /** Optional capture source marker ("upload" | "device" | "ac"). */
  origin?: "upload" | "device" | "ac"
}

export interface CustomerFaceDevice {
  id: string
  estate: string
  code: string
  name: string
  ip: string
  active: boolean
}

export const customerFaceDevices: CustomerFaceDevice[] = [
  { id: "CAM-VH-01", estate: "A", code: "CAM-FACE-VH-01", name: "Camera quầy thẻ S1.01", ip: "10.148.10.21", active: true },
  { id: "CAM-VH-02", estate: "A", code: "CAM-FACE-VH-02", name: "Camera quầy thẻ S2.01", ip: "10.148.10.22", active: true },
  { id: "CAM-VH-03", estate: "A", code: "CAM-FACE-VH-03", name: "Camera lễ tân Smart City", ip: "10.148.10.35", active: true },
  { id: "CAM-VCR-01", estate: "B", code: "CAM-FACE-VCR-01", name: "Camera BQL Vincom Ocean Park", ip: "10.148.20.11", active: true },
  { id: "CAM-VCR-02", estate: "B", code: "CAM-FACE-VCR-02", name: "Camera BQL Vincom Smart City", ip: "10.148.20.12", active: true },
  { id: "CAM-VEC-01", estate: "C", code: "CAM-FACE-VEC-01", name: "Camera quầy thẻ VEC Cổng chính", ip: "10.148.30.11", active: true },
  { id: "CAM-VEC-02", estate: "C", code: "CAM-FACE-VEC-02", name: "Camera dự phòng (chưa cấu hình IP)", ip: "", active: true },
]

export function devicesForEstate(estateId?: string): CustomerFaceDevice[] {
  if (!estateId) return []
  return customerFaceDevices.filter((d) => d.estate === estateId && d.active)
}

export function faceAngleLabel(angle: string): string {
  return faceAngles.find((item) => item.value === angle)?.label ?? angle
}

export const maxFaceBytes = 5 * 1024 * 1024

const SIGNATURE_BY_MIME: Record<string, readonly number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
}

export function hasValidFaceSignature(bytes: Uint8Array, mime: string): boolean {
  const sig = SIGNATURE_BY_MIME[mime]
  if (!sig || bytes.length < sig.length) return false
  return sig.every((byte, idx) => bytes[idx] === byte)
}

export async function validateFaceFile(file: File): Promise<{ valid: true } | { valid: false; error: string }> {
  const lower = file.name.toLowerCase()
  const extOk = lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png")
  if (!["image/jpeg", "image/png"].includes(file.type) || !extOk) {
    return { valid: false, error: "Ảnh chỉ nhận định dạng JPG hoặc PNG." }
  }
  if (!file.size) {
    return { valid: false, error: "File ảnh trống (0 byte)." }
  }
  if (file.size > maxFaceBytes) {
    const mb = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(file.size / (1024 * 1024))
    return { valid: false, error: `Ảnh quá lớn (${mb} MB). Dung lượng tối đa là 5 MB.` }
  }
  try {
    const buffer = await file.slice(0, 8).arrayBuffer()
    if (!hasValidFaceSignature(new Uint8Array(buffer), file.type)) {
      return { valid: false, error: "Nội dung file không phải ảnh JPG hoặc PNG hợp lệ." }
    }
  } catch {
    return { valid: false, error: "Không đọc được nội dung ảnh. Vui lòng chọn lại." }
  }
  return { valid: true }
}

export function isFaceAngleLocked(angle: FaceAngle, hasCenter: boolean): boolean {
  return angle !== "CENTER" && !hasCenter
}

export function validateFacePhotos(photos: FacePhoto[]) {
  if (photos.length > 5 || new Set(photos.map((photo) => photo.angle)).size !== photos.length)
    throw new Error("Mỗi góc khuôn mặt chỉ được có một ảnh, tối đa 5 ảnh.")
  if (photos.length && !photos.some((photo) => photo.angle === "CENTER"))
    throw new Error("Cần có ảnh chính diện trước các góc khuôn mặt khác.")
  for (const photo of photos) {
    const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo.src)
    if (!faceAngles.some((angle) => angle.value === photo.angle) || !match)
      throw new Error("Ảnh khuôn mặt phải là ảnh JPG hoặc PNG hợp lệ.")
    const bytes = match[2].length * 3 / 4 - (match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0)
    if (bytes > maxFaceBytes)
      throw new Error("Mỗi ảnh khuôn mặt không được vượt quá 5 MB.")
  }
}

/**
 * Valid tiny PNG data URLs (distinct tones per angle/seed) for simulated device capture & AC resident lookup.
 * Always passes `validateFacePhotos` and works identically in Node tests and browsers.
 */
const DEMO_FACE_PNG_BY_ANGLE: Record<FaceAngle, string> = {
  CENTER: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVR42mP4z8DwH4kBAL7fB/0s1y4bAAAAAElFTkSuQmCC",
  LEFT: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVR42mNg+M/A8B8JABiKA/0pY38cAAAAAElFTkSuQmCC",
  RIGHT: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVR42mNgeMDA8B8JAAvGAv2G0C2SAAAAAElFTkSuQmCC",
  UP: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVR42mP4z4AC/hMDAwA7iAP/3tN87AAAAABJRU5ErkJggg==",
  DOWN: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVR42mNgYGD4z8DAwAAABgEA/4qC0lYAAAAASUVORK5CYII=",
}

/** Build a clean preview PNG on canvas in the browser (falls back to valid static PNG in Node). */
export function buildDemoCapturedFace(angle: FaceAngle, subtitle: string): string {
  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas")
      canvas.width = 240
      canvas.height = 240
      const ctx = canvas.getContext("2d")
      if (ctx) {
        const bg: Record<FaceAngle, string> = {
          CENTER: "#eef4fb",
          LEFT: "#f0f7f4",
          RIGHT: "#f6f2fb",
          UP: "#fdf6ec",
          DOWN: "#f3f4f8",
        }
        ctx.fillStyle = bg[angle]
        ctx.fillRect(0, 0, 240, 240)
        // Simple stylized portrait silhouette
        ctx.fillStyle = "#5b7699"
        ctx.beginPath()
        ctx.arc(120, 92, 38, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(120, 188, 62, 46, 0, Math.PI, Math.PI * 2)
        ctx.fill()
        // Direction marker
        ctx.fillStyle = "#1f2d3d"
        ctx.font = "600 13px sans-serif"
        ctx.textAlign = "center"
        ctx.fillText(faceAngleLabel(angle), 120, 212)
        ctx.fillStyle = "#5d6e82"
        ctx.font = "11px sans-serif"
        ctx.fillText(subtitle.slice(0, 26), 120, 229)
        const url = canvas.toDataURL("image/png")
        if (/^data:image\/png;base64,/.test(url)) return url
      }
    } catch {
      // Fallback below
    }
  }
  return DEMO_FACE_PNG_BY_ANGLE[angle]
}
