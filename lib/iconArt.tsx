/** App icon artwork used by ImageResponse (favicon, apple icon, PWA icons). */
export function IconArt({ size, padded = false }: { size: number; padded?: boolean }) {
  const inner = padded ? size * 0.62 : size * 0.82;
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #1e1048 0%, #07060f 100%)",
        borderRadius: padded ? 0 : size * 0.22,
      }}
    >
      <div
        style={{
          width: inner,
          height: inner,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: inner * 0.26,
          background: "linear-gradient(135deg, #a78bfa 0%, #7c3aed 45%, #ec4899 100%)",
          boxShadow: `0 ${inner * 0.08}px 0 #4c1d95`,
          color: "white",
          fontSize: inner * 0.62,
          fontWeight: 900,
        }}
      >
        ↓
      </div>
    </div>
  );
}
