import { useEffect, useState } from "react"
import { ContactRound, DatabaseZap, UserRound, X } from "lucide-react"
import { Button, Field, Input, Overlay, Select, Textarea } from "./ui"
import { customerGroups, estates, today } from "./data"
import {
  blocksForArea,
  customerAreas,
  findCustomerArea,
  shouldShowCustomerLocation,
  unitsForBlock,
} from "./customer-location"
import {
  AC_FILL_FIELD_LABELS,
  applyAcResidentFill,
  planAcResidentFill,
} from "./customer-ac"
import type { AcFillPlan, AcFillValues, AcResidentRecord } from "./customer-ac"
import type { FaceAngle, FacePhoto } from "./customer-faces"
import type { ManagedCustomer } from "./subscription-model"
import { customerSubscriptionGroup } from "./subscription-model"
import CustomerFaces from "./CustomerFaces"
import CustomerAcLookupModal from "./CustomerAcLookupModal"

const estateOptions = estates.map((estate) => ({
  value: estate.id,
  label: estate.name,
}))

interface PendingAcConflict {
  residentName: string
  fill: AcFillValues
  plan: AcFillPlan
}

interface Props {
  value: ManagedCustomer
  savedFaces?: FacePhoto[]
  existingApartments?: string[]
  isNew: boolean
  readOnly?: boolean
  lockedEstate?: string
  acAutoOpen?: boolean
  onAcAutoOpenConsumed?: () => void
  onAcFilled?: (residentName: string) => void
  onChange: (patch: Partial<ManagedCustomer>) => void
  onDeviceCaptured?: (angle: FaceAngle, deviceLabel: string) => void
  onFaceBusyChange?: (busy: boolean) => void
  notify: (message: string) => void
}

export default function CustomerFormFields({
  value,
  savedFaces = [],
  existingApartments = [],
  isNew,
  readOnly = false,
  lockedEstate = "",
  acAutoOpen = false,
  onAcAutoOpenConsumed,
  onAcFilled,
  onChange,
  onDeviceCaptured,
  onFaceBusyChange,
  notify,
}: Props) {
  const [acOpen, setAcOpen] = useState(Boolean(acAutoOpen && isNew && !readOnly))
  const [pendingAc, setPendingAc] = useState<PendingAcConflict | null>(null)
  const [unitSearch, setUnitSearch] = useState("")

  useEffect(() => {
    if (acAutoOpen) onAcAutoOpenConsumed?.()
  }, [acAutoOpen, onAcAutoOpenConsumed])

  const group = value.group ?? customerSubscriptionGroup(value)
  const isResident = group === "Cư dân"
  const isTenant = group === "Gian hàng"
  const showLocation = shouldShowCustomerLocation({
    group,
    areaId: value.areaId,
    block: value.block,
    apartment: value.apartment,
  })
  const hasApartment = Boolean(value.apartment.trim())

  const blockOptions = blocksForArea(value.areaId)
  const unitOptions = unitsForBlock(value.block, [
    ...existingApartments,
    value.apartment,
  ])
  const filteredUnits = unitSearch.trim()
    ? unitOptions.filter(
        (u) =>
          u.code.toLowerCase().includes(unitSearch.trim().toLowerCase()) ||
          u.name.toLowerCase().includes(unitSearch.trim().toLowerCase()) ||
          u.code === value.apartment,
      )
    : unitOptions

  function applyAcChoice(
    residentName: string,
    fill: AcFillValues,
    plan: AcFillPlan,
    overwrite: boolean,
  ) {
    const { patch, filledLabels } = applyAcResidentFill(value, fill, plan, overwrite)
    if (Object.keys(patch).length) {
      onChange(patch)
      onAcFilled?.(residentName)
    }
    notify(
      filledLabels.length
        ? `Đã điền thông tin cư dân ${residentName} từ AC: ${filledLabels.join(", ")}.`
        : `Không có ô nào được điền mới từ thông tin cư dân ${residentName} trên AC.`,
    )
  }

  function handleSelectAcResident(resident: AcResidentRecord) {
    setAcOpen(false)
    const { fill, plan } = planAcResidentFill(value, resident)
    const residentName = resident.fullName || resident.userId
    if (plan.conflicts.length || plan.faceConflict) {
      setPendingAc({ residentName, fill, plan })
      return
    }
    applyAcChoice(residentName, fill, plan, false)
  }

  const conflictLabels = pendingAc
    ? [
        ...pendingAc.plan.conflicts.map((field) => AC_FILL_FIELD_LABELS[field]),
        ...(pendingAc.plan.faceConflict ? ["Ảnh chính diện"] : []),
      ]
    : []

  const companyDisabled = readOnly || !isNew || Boolean(lockedEstate)
  const savedArea = findCustomerArea(value.areaId)

  return (
    <div className="cm-form-sections">
      <section className="cm-form-section">
        <div className="cm-form-section-head">
          <UserRound size={17} />
          <div>
            <h3>Thông tin chính</h3>
            <p>
              Nhóm thuê bao, vị trí cư dân (tùy chọn), tên, số điện thoại, công ty PnL
              {!isNew ? " và trạng thái khách hàng." : "."}
            </p>
          </div>
        </div>

        <div className="sm-form-grid">
          <Field
            label="Nhóm thuê bao"
            required
            hint="Dùng chung cho các thuê bao của khách hàng. Thay đổi nhóm sẽ cập nhật các thuê bao đã có."
          >
            <Select
              aria-label="Nhóm thuê bao khách hàng"
              disabled={readOnly}
              value={group}
              onChange={(event) => onChange({ group: event.target.value })}
              options={customerGroups}
            />
          </Field>

          {isTenant && (
            <>
              <Field
                label="Số hợp đồng"
                required
                hint="Hợp đồng gian hàng dùng chung cho các thuê bao tháng của khách hàng."
              >
                <Input
                  aria-label="Số hợp đồng khách hàng"
                  disabled={readOnly}
                  maxLength={255}
                  placeholder="VD: HD-2026-015"
                  value={value.contract ?? ""}
                  onChange={(event) => onChange({ contract: event.target.value })}
                />
              </Field>
              <Field label="Hợp đồng đến" required>
                <Input
                  type="date"
                  aria-label="Hợp đồng khách hàng đến"
                  disabled={readOnly}
                  min={today}
                  value={value.contractEnd ?? ""}
                  onChange={(event) => onChange({ contractEnd: event.target.value })}
                />
              </Field>
            </>
          )}
        </div>

        {showLocation && (
          <div className="cm-location-box">
            <div className="cm-location-head">
              <div>
                <strong>Vị trí cư dân (Khu đô thị → Tòa → Căn hộ)</strong>
                <span>
                  Cả 3 trường đều tùy chọn. Chỉ hiện với nhóm Cư dân hoặc hồ sơ cũ đã có thông tin vị trí.
                </span>
              </div>
              {!readOnly && (value.areaId || value.block || value.apartment) && (
                <Button
                  variant="ghost"
                  className="cm-location-clear"
                  onClick={() => {
                    setUnitSearch("")
                    onChange({ areaId: "", block: "", apartment: "" })
                  }}
                >
                  <X size={13} />
                  Xóa vị trí
                </Button>
              )}
            </div>
            <div className="cm-location-grid">
              <Field
                label="Khu đô thị"
                hint={!value.areaId && (value.block || value.apartment) ? "Chọn khu đô thị nếu muốn đổi Tòa / Căn hộ." : undefined}
              >
                <Select
                  aria-label="Khu đô thị khách hàng"
                  disabled={readOnly}
                  value={value.areaId || ""}
                  onChange={(event) => {
                    setUnitSearch("")
                    onChange({
                      areaId: event.target.value,
                      block: "",
                      apartment: "",
                    })
                  }}
                  options={[
                    { value: "", label: "Chọn khu đô thị" },
                    ...customerAreas.map((area) => ({
                      value: area.id,
                      label: `${area.name} (${area.code})`,
                    })),
                  ]}
                />
              </Field>

              <Field label="Tòa">
                <Select
                  aria-label="Tòa khách hàng"
                  disabled={readOnly || !value.areaId}
                  value={value.block || ""}
                  onChange={(event) => {
                    setUnitSearch("")
                    onChange({ block: event.target.value, apartment: "" })
                  }}
                  options={[
                    {
                      value: "",
                      label: value.areaId ? "Chọn tòa" : "Chọn khu đô thị trước",
                    },
                    ...blockOptions.map((block) => ({
                      value: block.code,
                      label: `${block.name} (${block.code})`,
                    })),
                    ...(value.block && !blockOptions.some((b) => b.code === value.block)
                      ? [{ value: value.block, label: value.block }]
                      : []),
                  ]}
                />
              </Field>

              <Field label="Căn hộ">
                <div className="cm-unit-picker">
                  {value.block && !readOnly && (
                    <Input
                      type="search"
                      aria-label="Tìm căn hộ trong tòa"
                      placeholder="Lọc nhanh mã căn hộ…"
                      value={unitSearch}
                      onChange={(event) => setUnitSearch(event.target.value)}
                    />
                  )}
                  <Select
                    aria-label="Căn hộ khách hàng"
                    disabled={readOnly || !value.block}
                    value={value.apartment || ""}
                    onChange={(event) => onChange({ apartment: event.target.value })}
                    options={[
                      {
                        value: "",
                        label: value.block ? "Chọn căn hộ" : "Chọn tòa trước",
                      },
                      ...filteredUnits.map((u) => ({
                        value: u.code,
                        label: `${u.name} (${u.code})`,
                      })),
                      ...(value.apartment &&
                      !filteredUnits.some((u) => u.code === value.apartment)
                        ? [{ value: value.apartment, label: value.apartment }]
                        : []),
                    ]}
                  />
                </div>
              </Field>
            </div>
            {savedArea && value.block && value.apartment && (
              <p className="cm-location-summary">
                Vị trí đã chọn: <strong>{savedArea.name}</strong> → <strong>{value.block}</strong> →{" "}
                <strong>{value.apartment}</strong>
              </p>
            )}
          </div>
        )}

        {isNew && isResident && !readOnly && (
          <div className="cm-ac-banner">
            <p>
              Có thể lấy thông tin cư dân từ hệ thống kiểm soát ra vào (AC) để điền sẵn form.
            </p>
            <Button onClick={() => setAcOpen(true)}>
              <DatabaseZap size={14} />
              Lấy từ AC
            </Button>
          </div>
        )}

        <div className="sm-form-grid">
          <Field label="Tên khách hàng" required>
            <Input
              aria-label="Tên khách hàng"
              disabled={readOnly}
              maxLength={255}
              placeholder="VD: Nguyễn Văn A"
              value={value.name}
              onChange={(event) => onChange({ name: event.target.value })}
            />
          </Field>

          <Field
            label="Số điện thoại"
            required={hasApartment}
            hint={
              hasApartment
                ? "Bắt buộc khi đã chọn Căn hộ (10 chữ số, bắt đầu bằng 0)."
                : "Không bắt buộc khi chưa chọn Căn hộ (10 chữ số, bắt đầu bằng 0)."
            }
          >
            <Input
              aria-label="Số điện thoại khách hàng"
              type="tel"
              disabled={readOnly}
              maxLength={10}
              placeholder="VD: 0901234567"
              value={value.phone}
              onChange={(event) => onChange({ phone: event.target.value })}
            />
          </Field>

          <Field label="Công ty PnL" required>
            <Select
              aria-label="Công ty PnL khách hàng"
              disabled={companyDisabled}
              value={value.estate}
              onChange={(event) => onChange({ estate: event.target.value })}
              options={[
                { value: "", label: "Chọn công ty PnL" },
                ...estateOptions,
              ]}
            />
          </Field>

          {!isNew && (
            <Field label="Trạng thái khách hàng" required>
              <Select
                aria-label="Trạng thái khách hàng"
                disabled={readOnly}
                value={String(value.active)}
                onChange={(event) => onChange({ active: event.target.value === "true" })}
                options={[
                  { value: "true", label: "Đang hoạt động" },
                  { value: "false", label: "Ngừng hoạt động" },
                ]}
              />
            </Field>
          )}
        </div>
      </section>

      <section className="cm-form-section">
        <div className="cm-form-section-head">
          <ContactRound size={17} />
          <div>
            <h3>Thông tin bổ sung</h3>
            <p>Email, CCCD, địa chỉ và mô tả thêm — không bắt buộc.</p>
          </div>
        </div>
        <div className="sm-form-grid">
          <Field label="Email">
            <Input
              aria-label="Email khách hàng"
              type="email"
              disabled={readOnly}
              maxLength={255}
              placeholder="VD: ten@congty.vn"
              value={value.email}
              onChange={(event) => onChange({ email: event.target.value })}
            />
          </Field>
          <Field label="CCCD" hint="Chỉ gồm chữ số, tối đa 20 ký tự.">
            <Input
              aria-label="CCCD"
              inputMode="numeric"
              disabled={readOnly}
              maxLength={20}
              placeholder="VD: 001090012345"
              value={value.identity}
              onChange={(event) => onChange({ identity: event.target.value })}
            />
          </Field>
          <div className="cm-span-full">
            <Field label="Địa chỉ">
              <Input
                aria-label="Địa chỉ khách hàng"
                disabled={readOnly}
                maxLength={1000}
                placeholder="Địa chỉ liên hệ (nếu có)"
                value={value.address}
                onChange={(event) => onChange({ address: event.target.value })}
              />
            </Field>
          </div>
          <div className="cm-span-full">
            <Field label="Mô tả">
              <Textarea
                aria-label="Mô tả khách hàng"
                disabled={readOnly}
                maxLength={2000}
                placeholder="Ghi chú thêm về khách hàng (nếu có)"
                value={value.note}
                onChange={(event) => onChange({ note: event.target.value })}
              />
            </Field>
          </div>
        </div>
      </section>

      <CustomerFaces
        value={value.faces}
        savedFaces={savedFaces}
        estate={value.estate}
        isNew={isNew}
        readOnly={readOnly}
        registerId={value.registerId || ""}
        registerIp={value.registerIp || ""}
        onRegisterDeviceChange={(registerId, registerIp) =>
          onChange({ registerId, registerIp })
        }
        onChange={readOnly ? undefined : (faces) => onChange({ faces })}
        onDeviceCaptured={onDeviceCaptured}
        onBusyChange={onFaceBusyChange}
      />

      {acOpen && (
        <CustomerAcLookupModal
          initialAreaId={value.areaId}
          initialKeyword={value.apartment}
          onSelect={handleSelectAcResident}
          onClose={() => setAcOpen(false)}
        />
      )}

      {pendingAc && (
        <Overlay
          title="Ghi đè thông tin đã nhập?"
          onClose={() => setPendingAc(null)}
          footer={
            <>
              <Button onClick={() => setPendingAc(null)}>Hủy</Button>
              <Button
                onClick={() => {
                  applyAcChoice(pendingAc.residentName, pendingAc.fill, pendingAc.plan, false)
                  setPendingAc(null)
                }}
              >
                Chỉ điền ô trống
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  applyAcChoice(pendingAc.residentName, pendingAc.fill, pendingAc.plan, true)
                  setPendingAc(null)
                }}
              >
                Ghi đè
              </Button>
            </>
          }
        >
          <p>
            Các ô sau đã có giá trị khác với AC:{" "}
            <strong>{conflictLabels.join(", ")}</strong>. Bạn muốn ghi đè bằng thông tin từ AC hay chỉ điền các ô còn trống?
          </p>
        </Overlay>
      )}
    </div>
  )
}
