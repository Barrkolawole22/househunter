/** GoodNeighbour mark — rendered from the brand logo asset (public/brand/logo-mark.png),
 *  sized for the side-rail wordmark lockup. */
export function BrandMark({ size = 28 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/logo-mark.png" alt="" width={size} height={size} style={{ objectFit: "contain" }} />;
}
