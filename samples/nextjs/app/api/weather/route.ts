import type { NextRequest } from 'next/server';

const CONDITIONS = [
  'clear skies',
  'partly cloudy skies',
  'light rain',
  'strong wind',
  'a light breeze',
] as const;

function hashString(value: string): number {
  let hash = 0;
  for (const character of value) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash;
}

/**
 * Mock weather endpoint. Deterministic per city so repeated voice commands
 * return the same forecast. Swap the body for a real weather provider.
 */
export async function GET(request: NextRequest) {
  const city = request.nextUrl.searchParams.get('city')?.trim() || 'your area';
  const seed = hashString(city.toLowerCase());

  return Response.json({
    city,
    temperature: 12 + (seed % 17),
    condition: CONDITIONS[seed % CONDITIONS.length],
    humidity: 35 + (seed % 50),
    unit: 'C',
    mock: true,
  });
}
