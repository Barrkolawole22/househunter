import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number; active?: boolean };

function base({ size = 22, active, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: active ? 2 : 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...props,
  };
}

export function HomeNavIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 11.2L12 4l8 7.2" />
      <path d="M6 10v9.5a.5.5 0 00.5.5H10v-5h4v5h3.5a.5.5 0 00.5-.5V10" />
    </svg>
  );
}

export function PostNavIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="4" width="16" height="16" rx="4.5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

export function MessagesNavIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 5.5h16v10.5H9l-4 4v-4H4V5.5z" />
    </svg>
  );
}

export function ActivityNavIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
    </svg>
  );
}

export function ProfileNavIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5" />
    </svg>
  );
}

const BY_HREF: Record<string, (p: IconProps) => React.ReactElement> = {
  "/": HomeNavIcon,
  "/post/consent": PostNavIcon,
  "/messages": MessagesNavIcon,
  "/watchlist": ActivityNavIcon,
  "/profile": ProfileNavIcon,
};

/** Icon for a nav item, chosen by its href. Falls back to the home icon. */
export function NavIcon({ href, ...props }: IconProps & { href: string }) {
  const Icon = BY_HREF[href] ?? HomeNavIcon;
  return <Icon {...props} />;
}
