import { ImageResponse } from 'next/og';

export const alt =
  'FakeOut Labs - Pokémon VGC tools, teams, training, and metagame analysis';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          background: '#1A1C24',
          color: 'white',
          padding: 80,
          borderLeft: '20px solid #fa541c',
        }}
      >
        <div style={{ fontSize: 80, fontWeight: 700 }}>FakeOut Labs</div>
        <div style={{ fontSize: 44, marginTop: 24 }}>Pokémon VGC tools</div>
        <div style={{ fontSize: 30, color: '#d9d9d9', marginTop: 40 }}>
          Teams · Training · Tournament metagame analysis
        </div>
      </div>
    ),
    size,
  );
}
