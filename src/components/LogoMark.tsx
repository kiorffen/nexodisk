import type { DiskTheme } from "../themes/presets";

interface LogoMarkProps {
  theme: DiskTheme;
  size?: number;
}

/**
 * NexoDisk 方案 1：扇区切片 (Sector Slice) 极简矢量 Logo
 * 随主题动态适配哑光底色与强调色
 */
export function LogoMark({ theme, size = 20 }: LogoMarkProps) {
  const bg = theme.isDark ? "#0F172A" : "#1E293B";
  const track = theme.isDark ? "#1E293B" : "#334155";
  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <rect width="256" height="256" rx="58" fill={bg} />
      <rect x="6" y="6" width="244" height="244" rx="52" fill="none" stroke="#334155" strokeWidth="3" />
      <circle cx="122" cy="134" r="68" fill="none" stroke={track} strokeWidth="30" />
      <circle
        cx="122"
        cy="134"
        r="68"
        fill="none"
        stroke={theme.ui.accent}
        strokeWidth="30"
        strokeDasharray="210 428"
        strokeDashoffset="-15"
        strokeLinecap="round"
        transform="rotate(105 122 134)"
      />
      <circle
        cx="122"
        cy="134"
        r="68"
        fill="none"
        stroke={theme.ui.purple}
        strokeWidth="30"
        strokeDasharray="78 428"
        strokeDashoffset="-248"
        strokeLinecap="round"
        transform="rotate(105 122 134)"
      />
      <g transform="translate(14, -14)">
        <path
          d="M134 56 A76 76 0 0 1 196 118"
          fill="none"
          stroke={theme.ui.safe}
          strokeWidth="28"
          strokeLinecap="round"
        />
      </g>
      <circle cx="122" cy="134" r="16" fill={track} stroke="#334155" strokeWidth="4" />
      <circle cx="122" cy="134" r="6" fill={theme.ui.safe} />
    </svg>
  );
}
