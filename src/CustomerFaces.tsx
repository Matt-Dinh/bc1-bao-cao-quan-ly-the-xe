import { useEffect, useRef, useState } from "react"
import { Camera, ImageOff, RefreshCw, ScanFace, Trash2, Upload, X } from "lucide-react"
import { Badge, Button, Field, Overlay, Select } from "./ui"
import {
  buildDemoCapturedFace,
  devicesForEstate,
  faceAngles,
  isFaceAngleLocked,
  validateFaceFile,
} from "./customer-faces"
import type { FaceAngle, FacePhoto } from "./customer-faces"

interface Props {
  value?: FacePhoto[]
  /** Already-saved faces from the customer record (to mark new edits as "Chờ lưu" and confirm deletions). */
  savedFaces?: FacePhoto[]
  /** PnL company id of the customer (loads active CAMERA_FACE devices of this company). */
  estate?: string
  /** True on Create form (device capture requires an existing saved customer id). */
  isNew?: boolean
  /** Read-only view (detail view or lacking UPDATE permission). */
  readOnly?: boolean
  registerId?: string
  registerIp?: string
  onRegisterDeviceChange?: (registerId: string, registerIp: string) => void
  onChange?: (photos: FacePhoto[]) => void
  /** Called when a photo is captured live from a device on Edit mode (so audit log / toast can fire). */
  onDeviceCaptured?: (angle: FaceAngle, deviceLabel: string) => void
  onBusyChange?: (busy: boolean) => void
}

export default function CustomerFaces({
  value = [],
  savedFaces = [],
  estate = "",
  isNew = false,
  readOnly = false,
  registerId = "",
  registerIp = "",
  onRegisterDeviceChange,
  onChange,
  onDeviceCaptured,
  onBusyChange,
}: Props) {
  const editable = Boolean(onChange) && !readOnly
  const fileInputs = useRef<Partial<Record<FaceAngle, HTMLInputElement | null>>>({})
  const requestIds = useRef<Partial<Record<FaceAngle, number>>>({})
  const captureTimer = useRef<number | null>(null)
  const [busyAngles, setBusyAngles] = useState<Partial<Record<FaceAngle, boolean>>>({})
  const [capturingAngle, setCapturingAngle] = useState<FaceAngle | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [slotErrors, setSlotErrors] = useState<Partial<Record<FaceAngle, string>>>({})
  const [captureBanner, setCaptureBanner] = useState<{ tone: "info" | "error"; text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<FaceAngle | null>(null)

  const anyBusy = Boolean(capturingAngle) || Object.values(busyAngles).some(Boolean)
  useEffect(() => {
    onBusyChange?.(anyBusy)
  }, [anyBusy, onBusyChange])

  useEffect(() => {
    return () => {
      if (captureTimer.current) window.clearTimeout(captureTimer.current)
      onBusyChange?.(false)
    }
  }, [onBusyChange])

  const devices = devicesForEstate(estate)
  const selectedDevice = devices.find((d) => d.id === registerId)
  const effectiveIp = selectedDevice?.ip ?? registerIp
  const hasCenter = value.some((item) => item.angle === "CENTER")
  const canUseDevices = editable && !isNew && Boolean(estate)

  const devicePlaceholder = isNew
    ? "Chọn ở màn Sửa sau khi đã tạo khách hàng"
    : !estate
      ? "Chọn công ty PnL trước"
      : !devices.length
        ? "Công ty PnL chưa có camera khuôn mặt"
        : "Không chọn thiết bị"

  const deviceOptions = [
    { value: "", label: devicePlaceholder },
    ...devices.map((d) => ({
      value: d.id,
      label: d.ip ? `${d.code} (${d.ip}) · ${d.name}` : `${d.code} · ${d.name} (chưa có IP)`,
    })),
    ...(registerId && !selectedDevice
      ? [{ value: registerId, label: registerIp ? `${registerId} (${registerIp})` : registerId }]
      : []),
  ]

  function setSlotError(angle: FaceAngle, message?: string) {
    setSlotErrors((prev) => ({ ...prev, [angle]: message }))
  }

  async function upload(angle: FaceAngle, file?: File) {
    if (!file || !onChange) return
    setSlotError(angle, undefined)
    setCaptureBanner(null)
    const check = await validateFaceFile(file)
    if (!check.valid) {
      setSlotError(angle, check.error)
      return
    }
    const token = (requestIds.current[angle] ?? 0) + 1
    requestIds.current[angle] = token
    setBusyAngles((prev) => ({ ...prev, [angle]: true }))
    try {
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error("Không đọc được ảnh. Vui lòng chọn lại."))
        reader.readAsDataURL(file)
      })
      await new Promise<void>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve()
        image.onerror = () => reject(new Error("Tệp không phải ảnh hợp lệ. Vui lòng chọn lại."))
        image.src = src
      })
      if (requestIds.current[angle] === token) {
        const nextPhoto: FacePhoto = {
          angle,
          src,
          fileId: `up-${Date.now().toString(36)}`,
          origin: "upload",
        }
        onChange([nextPhoto, ...value.filter((photo) => photo.angle !== angle)])
      }
    } catch (cause) {
      if (requestIds.current[angle] === token) {
        setSlotError(angle, cause instanceof Error ? cause.message : "Không đọc được ảnh.")
      }
    } finally {
      if (requestIds.current[angle] === token) {
        setBusyAngles((prev) => ({ ...prev, [angle]: false }))
      }
    }
  }

  function handleCapture(angle: FaceAngle) {
    if (!editable || isNew || !onChange) return
    setSlotError(angle, undefined)
    if (!registerId) {
      setCaptureBanner({ tone: "error", text: "Vui lòng chọn thiết bị đăng ký trước khi chụp khuôn mặt." })
      return
    }
    if (!effectiveIp) {
      setCaptureBanner({
        tone: "error",
        text: "Thiết bị này chưa có địa chỉ IP nên không gửi được lệnh chụp.",
      })
      return
    }
    const label = faceAngles.find((a) => a.value === angle)?.label ?? angle
    const deviceLabel = selectedDevice ? `${selectedDevice.code} (${selectedDevice.ip})` : effectiveIp
    setCapturingAngle(angle)
    setCaptureBanner({
      tone: "info",
      text: `Đã gửi lệnh chụp ${label.toLocaleLowerCase("vi")} tới ${deviceLabel} — đang chờ ảnh từ thiết bị…`,
    })
    captureTimer.current = window.setTimeout(() => {
      const captured: FacePhoto = {
        angle,
        src: buildDemoCapturedFace(angle, `${selectedDevice?.code ?? "CAMERA"} · ${effectiveIp}`),
        fileId: `cam-${angle.toLowerCase()}-${Date.now().toString(36)}`,
        origin: "device",
      }
      onChange([captured, ...value.filter((photo) => photo.angle !== angle)])
      setCapturingAngle(null)
      setCaptureBanner({
        tone: "info",
        text: `Thiết bị ${deviceLabel} đã gửi về ${label.toLocaleLowerCase("vi")}. Bấm “Lưu thông tin” để hoàn tất.`,
      })
      onDeviceCaptured?.(angle, deviceLabel)
    }, 650)
  }

  function handleRefresh() {
    setRefreshing(true)
    setCaptureBanner({ tone: "info", text: "Đã đồng bộ lại ảnh khuôn mặt mới nhất từ máy chủ." })
    window.setTimeout(() => setRefreshing(false), 350)
  }

  function performDelete(angle: FaceAngle) {
    if (!onChange) return
    setSlotError(angle, undefined)
    // Removing CENTER clears dependent side angles so saved state stays valid.
    onChange(angle === "CENTER" ? [] : value.filter((item) => item.angle !== angle))
    setConfirmDelete(null)
  }

  function discardPending(angle: FaceAngle) {
    if (!onChange) return
    setSlotError(angle, undefined)
    const saved = savedFaces.find((item) => item.angle === angle)
    if (saved) {
      onChange([saved, ...value.filter((item) => item.angle !== angle)])
    } else {
      onChange(value.filter((item) => item.angle !== angle))
    }
  }

  const confirmAngleLabel = confirmDelete
    ? faceAngles.find((a) => a.value === confirmDelete)?.label ?? confirmDelete
    : ""

  return (
    <section className="sm-faces" aria-label="Đăng ký khuôn mặt">
      <div className="sm-faces-heading">
        <ScanFace size={19} />
        <div className="sm-faces-heading-copy">
          <h3>Khuôn mặt</h3>
          <p>
            Thiết bị đăng ký và ảnh khuôn mặt (tối đa 5 ảnh, mỗi góc chụp 1 ảnh) dùng để nhận diện khách hàng.
          </p>
        </div>
        {editable && !isNew && (
          <Button
            className="sm-faces-refresh"
            disabled={refreshing || anyBusy}
            onClick={handleRefresh}
          >
            <RefreshCw size={13} />
            {refreshing ? "Đang tải lại…" : "Tải lại ảnh"}
          </Button>
        )}
      </div>

      {editable && (
        <>
          <Field
            label="Thiết bị đăng ký"
            hint={
              isNew
                ? "Chụp từ thiết bị cần khách hàng đã được tạo — khả dụng ở màn Sửa sau khi lưu."
                : "Chọn camera khuôn mặt thuộc công ty PnL để gửi lệnh chụp trực tiếp."
            }
          >
            <Select
              aria-label="Thiết bị đăng ký khuôn mặt"
              disabled={!canUseDevices || !devices.length}
              value={registerId}
              onChange={(event) => {
                const nextId = event.target.value
                const dev = devices.find((d) => d.id === nextId)
                onRegisterDeviceChange?.(nextId, dev?.ip ?? "")
                setCaptureBanner(null)
              }}
              options={deviceOptions}
            />
          </Field>
          <p className="sm-face-hint">
            {isNew
              ? "Mỗi góc tải ảnh từ máy (JPG, PNG, tối đa 5 MB). Các góc còn lại cần có ảnh chính diện trước. Chụp từ thiết bị dùng được ở màn Sửa sau khi đã tạo khách hàng."
              : "Mỗi góc có thể tải ảnh từ máy (JPG, PNG, tối đa 5 MB) hoặc chụp từ thiết bị. Các góc còn lại cần có ảnh chính diện trước."}
          </p>
        </>
      )}

      {captureBanner && (
        <p
          className={captureBanner.tone === "error" ? "sm-face-error" : "sm-note"}
          role={captureBanner.tone === "error" ? "alert" : "status"}
        >
          {captureBanner.text}
        </p>
      )}

      <div className="sm-faces-count" aria-live="polite">
        Ảnh khuôn mặt ({value.length}/5)
        {capturingAngle && " · Đang chụp từ thiết bị…"}
      </div>

      <div className="sm-face-grid">
        {faceAngles.map((angle) => {
          const photo = value.find((item) => item.angle === angle.value)
          const saved = savedFaces.find((item) => item.angle === angle.value)
          const isPending = Boolean(photo && (!saved || saved.src !== photo.src))
          const isSavedUnchanged = Boolean(photo && saved && saved.src === photo.src)
          const lockedByCenter = isFaceAngleLocked(angle.value, hasCenter)
          const uploadLockReason = lockedByCenter ? "Cần có ảnh chính diện trước" : undefined
          const captureLockReason = isNew
            ? "Chụp từ thiết bị cần khách hàng đã được tạo — dùng ở màn Sửa sau khi lưu"
            : uploadLockReason
          const angleBusy = Boolean(busyAngles[angle.value]) || capturingAngle === angle.value
          const angleError = slotErrors[angle.value]

          return (
            <div className="sm-face-card" key={angle.value}>
              <div className="sm-face-card-head">
                <h4>{angle.label}</h4>
                {isPending && <Badge tone="amber">Chờ lưu</Badge>}
              </div>
              <div className="sm-face-preview">
                {photo ? (
                  <img src={photo.src} alt={angle.label} />
                ) : (
                  <span>
                    <ImageOff size={23} />
                    Chưa có ảnh
                  </span>
                )}
              </div>
              {editable && (
                <>
                  <input
                    ref={(node) => {
                      fileInputs.current[angle.value] = node
                    }}
                    type="file"
                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                    className="sm-face-file"
                    aria-label={`Chọn ảnh ${angle.label.toLocaleLowerCase("vi")}`}
                    disabled={angleBusy || Boolean(uploadLockReason)}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ""
                      void upload(angle.value, file)
                    }}
                  />
                  <div className="sm-face-actions">
                    <Button
                      disabled={angleBusy || Boolean(uploadLockReason)}
                      title={uploadLockReason}
                      onClick={() => fileInputs.current[angle.value]?.click()}
                    >
                      <Upload size={13} />
                      {photo ? "Đổi ảnh" : "Tải ảnh"}
                    </Button>
                    <Button
                      disabled={angleBusy || Boolean(captureLockReason)}
                      title={captureLockReason}
                      onClick={() => handleCapture(angle.value)}
                    >
                      <Camera size={13} />
                      {capturingAngle === angle.value ? "Đang chụp…" : "Chụp từ thiết bị"}
                    </Button>
                    {isPending && (
                      <Button
                        variant="ghost"
                        disabled={angleBusy}
                        onClick={() => discardPending(angle.value)}
                      >
                        <X size={13} />
                        Bỏ ảnh đã chọn
                      </Button>
                    )}
                    {isSavedUnchanged && (
                      <Button
                        variant="ghost"
                        disabled={angleBusy}
                        aria-label={`Xóa ${angle.label.toLocaleLowerCase("vi")}`}
                        onClick={() => setConfirmDelete(angle.value)}
                      >
                        <Trash2 size={13} />
                        {angle.value === "CENTER" && value.length > 1 ? "Xóa bộ ảnh" : "Xóa ảnh"}
                      </Button>
                    )}
                  </div>
                </>
              )}
              {angleError && (
                <p className="sm-face-slot-error" role="alert">
                  {angleError}
                </p>
              )}
            </div>
          )
        })}
      </div>

      {editable && (
        <p className="sm-face-hint">
          Ảnh mới chọn hoặc đánh dấu xóa chỉ được lưu chính thức khi bấm “Lưu thông tin”. Bấm “Hủy” để giữ nguyên ảnh đã lưu.
        </p>
      )}

      {confirmDelete && (
        <Overlay
          title={`Xóa ${confirmAngleLabel}?`}
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <Button onClick={() => setConfirmDelete(null)}>Hủy</Button>
              <Button variant="primary" onClick={() => performDelete(confirmDelete)}>
                Xác nhận xóa
              </Button>
            </>
          }
        >
          <p>
            {confirmDelete === "CENTER" && value.length > 1
              ? "Xóa ảnh chính diện sẽ xóa toàn bộ bộ ảnh khuôn mặt của khách hàng này. Ảnh chỉ bị xóa chính thức khi bạn bấm “Lưu thông tin”."
              : "Ảnh chỉ bị xóa chính thức khi bạn bấm “Lưu thông tin”. Bấm Hủy ở form chỉnh sửa để giữ nguyên."}
          </p>
        </Overlay>
      )}
    </section>
  )
}
