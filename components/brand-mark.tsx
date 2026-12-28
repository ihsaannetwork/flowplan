import { useId } from "react";
import { BRAND_BADGE_D, BRAND_MARK_TRANSFORM, BRAND_MARK_VIEWBOX, BRAND_MOUNTAIN_D } from "@/lib/brand-mark-path";

// IHSAAN's mountain mark (docs/IHSAAN-DESIGN.md §4, lib/brand-mark-path.ts):
// the badge in IHSAAN Blue with the mountain in white on a light ground;
// in the dark theme the white badge with a blue mountain (app/globals.css
// .brand-mark). A workspace's accent (#277) recolours the badge and the
// mountain through --logo-* (app/globals.css .brand-mark); without one the
// attributes below are what shows in the light theme. Keep in sync with
// public/icon.svg (logoSvg in lib/workspace-theme.ts).
//
// As a loading animation (#851, app/brand-mark.css) only the mountain
// moves, at constant opacity, as the brand rules require (no opacity
// changes on the logo):
//   flow:  the mountain rises and settles again and again
//   stack, the mountain rises into place, rests, and sinks back
// The system's "reduce motion" and "Animationen: Reduziert/Aus" show the
// still mark. The mark stays aria-hidden: the loading text around it is
// the accessible status.
export type BrandMarkAnimation = "flow" | "stack";

export function BrandMark({ size = 32, animation }: { size?: number; animation?: BrandMarkAnimation }) {
  const id = useId();
  return (
    <svg
      className={animation ? `brand-mark brand-mark-${animation}` : "brand-mark"}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop className="brand-mark-from" offset="0" stopColor="#0a3463" />
          <stop className="brand-mark-to" offset="1" stopColor="#0a3463" />
        </linearGradient>
      </defs>
      <svg x="0" y="0" width="32" height="32" viewBox={BRAND_MARK_VIEWBOX}>
        <path d={BRAND_BADGE_D} fill={`url(#${id})`} transform={BRAND_MARK_TRANSFORM} />
        <path className="brand-mark-ink brand-mark-mountain" d={BRAND_MOUNTAIN_D} fill="#fff" transform={BRAND_MARK_TRANSFORM} />
      </svg>
    </svg>
  );
}

// The IHSAAN wordmark as artwork (docs/IHSAAN-DESIGN.md §4: custom
// letterforms, not text in another font): the blue wordmark on a light
// ground, the white one in the dark theme (app/brand-mark.css switches
// them). `dark`: always the white wordmark, for the dark sign-in panel
// (components/auth-layout.tsx), whose ground stays dark in both themes.
// The mountain is part of the wordmark (the second A); lockups that show
// the mark beside it keep the mark at the same height as before.
export function BrandWordmark({ height = 20, dark = false }: { height?: number; dark?: boolean }) {
  const style = { height, width: "auto" } as const;
  if (dark) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="brand-wordmark-img" style={style} src="/brand/ihsaan-wordmark-white.webp" alt="IHSAAN" />;
  }
  // Both carry the name: the theme's CSS shows one and takes the other
  // out of the accessibility tree with display:none.
  return (
    <span className="brand-wordmark">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-wordmark-img bw-blue" style={style} src="/brand/ihsaan-wordmark-blue.webp" alt="IHSAAN" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-wordmark-img bw-white" style={style} src="/brand/ihsaan-wordmark-white.webp" alt="IHSAAN" />
    </span>
  );
}
