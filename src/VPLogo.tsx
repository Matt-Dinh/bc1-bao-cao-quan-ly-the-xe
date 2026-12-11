import type { SVGProps } from "react"

export function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 60 32.2641"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <path
        d="M37.0138 15.0846H47.2241C49.0393 15.0846 50.6058 14.074 51.6708 12.6864L60 1.82678H44.1534L37.577 10.5409L37.0138 15.0885V15.0846Z"
        fill="#E91D2C"
      />
      <path
        d="M39.61 32.2641C42.0547 32.2641 44.1808 31.1253 45.6849 29.1702L55.4873 16.1456H40.5194L36.6364 18.5438L36.0731 23.4062L33.2552 20.6893L27.4949 23.8453L21.1398 32.2602H39.6175L39.61 32.2641Z"
        fill="#E91D2C"
      />
      <path
        d="M19.6009 20.2695H30.6239L31.8131 18.6293L27.6777 15.5355H33.815L35.4437 13.2617L25.2367 0H0L12.7136 16.7948C14.3422 18.9403 16.8493 20.2695 19.6051 20.2695H19.6009Z"
        fill="#E91D2C"
      />
    </svg>
  )
}

export default function VPLogo({
  showWordmark = true,
  className = "",
}: {
  showWordmark?: boolean
  className?: string
}) {
  return (
    <div className={`vp-logo ${className}`}>
      <LogoMark className="vp-logo-mark" />
      {showWordmark && (
        <div className="vp-logo-wordmark">
          <span className="vp-logo-sub">PARKING</span>
          <span className="vp-logo-title">CMS PORTAL</span>
        </div>
      )}
    </div>
  )
}
