export const tripLookupScopeKeys = ["estate", "region", "site", "vehicle"] as const
export const tripLookupOptionKeys = [
  ...tripLookupScopeKeys,
  "state",
  "group",
  "lane",
  "laneIn",
  "laneOut",
  "openModeIn",
  "openModeOut",
  "service",
  "blacklisted",
  "alert",
  "dayKind",
] as const

/** Accept legacy single-value links and repeated params as well as multi-select JSON. */
export function tripLookupValues(params: URLSearchParams, key: string): string[] {
  const isScope = (tripLookupScopeKeys as readonly string[]).includes(key)
  return [...new Set(params.getAll(key).flatMap((raw) => {
    if (!raw) return []
    if (raw.startsWith("[")) {
      try {
        const values: unknown = JSON.parse(raw)
        if (Array.isArray(values) && values.every((value) => typeof value === "string")) return values.filter(Boolean)
      } catch { /* Invalid selections must not silently broaden the scope. */ }
    }
    if (isScope && raw.includes("|")) return raw.split("|").filter(Boolean)
    return [raw]
  }))]
}
export function tripLookupValue(values: readonly string[]): string | null {
  const unique = [...new Set(values.filter(Boolean))]
  return unique.length > 1 ? JSON.stringify(unique) : unique[0] ?? null
}
