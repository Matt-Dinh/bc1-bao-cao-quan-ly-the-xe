import { useEffect, useState } from "react"
import { Moon, Sun } from "lucide-react"

export type ThemeMode = "light" | "dark"

const THEME_STORAGE_KEY = "vparking-theme"

function readStoredTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    if (!raw) return "light"
    const parsed = JSON.parse(raw) as { state?: { theme?: string } }
    return parsed?.state?.theme === "dark" ? "dark" : "light"
  } catch {
    return "light"
  }
}

function applyTheme(theme: ThemeMode) {
  if (typeof document === "undefined" || !document.documentElement?.classList) return
  const isDark = theme === "dark"
  document.documentElement.classList.toggle("dark", isDark)
  if (document.documentElement.style) {
    document.documentElement.style.colorScheme = isDark ? "dark" : "light"
  }
}

export default function ThemeSwitcher() {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme)

  useEffect(() => {
    applyTheme(theme)
    try {
      localStorage.setItem(
        THEME_STORAGE_KEY,
        JSON.stringify({ state: { theme }, version: 0 }),
      )
    } catch {
      /* Storage may be unavailable in restricted contexts. */
    }
  }, [theme])

  useEffect(() => {
    if (typeof window === "undefined" || !window.addEventListener) return
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        const next = readStoredTheme()
        setTheme(next)
        applyTheme(next)
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  return (
    <div className="vp-segmented" role="group" aria-label="Giao diện">
      <button
        type="button"
        className={`vp-segmented-item ${theme === "light" ? "is-active" : ""}`}
        aria-pressed={theme === "light"}
        aria-label="Giao diện sáng"
        title="Giao diện sáng"
        onClick={() => setTheme("light")}
      >
        <Sun size={14} />
      </button>
      <button
        type="button"
        className={`vp-segmented-item ${theme === "dark" ? "is-active" : ""}`}
        aria-pressed={theme === "dark"}
        aria-label="Giao diện tối"
        title="Giao diện tối"
        onClick={() => setTheme("dark")}
      >
        <Moon size={14} />
      </button>
    </div>
  )
}
