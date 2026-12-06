import { ImageResponse } from 'next/og';

// Home-screen icon: gold "M" on black. Only 192 and 512 are used (see manifest.ts).
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = (await params).size === '192' ? 192 : 512;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0B0B0A' }}>
        <div style={{ fontSize: size * 0.55, fontWeight: 700, color: '#D9B26A', fontFamily: 'serif' }}>M</div>
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=604800, immutable' } },
  );
}
