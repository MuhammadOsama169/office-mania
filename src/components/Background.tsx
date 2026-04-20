export function Background() {
  return (
    <div className="fixed inset-0 bg-deep -z-10 overflow-hidden">
      {/* Scanlines - arcade CRT feel */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.3) 2px, rgba(0,0,0,0.3) 4px)',
        }}
      />

      {/* Subtle vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at 50% 50%, transparent 50%, rgba(0,0,0,0.4) 100%)',
        }}
      />

      {/* Very subtle warm center glow */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at 50% 60%, rgba(255, 95, 31, 0.03) 0%, transparent 50%)',
        }}
      />
    </div>
  );
}
