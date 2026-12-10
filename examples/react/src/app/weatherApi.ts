import "server-only";

export const WEATHER_API = "https://api.example.com";

function headers() {
  return { authorization: `Bearer ${process.env.WEATHER_API_KEY ?? ""}` };
}

export async function fetchPreferredCity() {
  const response = await fetch(`${WEATHER_API}/preferences`, { headers: headers() });
  if (!response.ok) throw new Error(`preferences: ${response.status}`);
  return ((await response.json()) as { city: string }).city;
}

export async function fetchWeather(city: string) {
  const response = await fetch(`${WEATHER_API}/weather?city=${encodeURIComponent(city)}`, {
    headers: headers(),
  });
  if (!response.ok) throw new Error(`weather: ${response.status}`);
  return (await response.json()) as { city: string; temperature: number };
}

export async function savePreferredCity(city: string) {
  const response = await fetch(`${WEATHER_API}/preferences`, {
    method: "PATCH",
    headers: { ...headers(), "content-type": "application/json" },
    body: JSON.stringify({ city }),
  });
  if (!response.ok) throw new Error(`preferences: ${response.status}`);
}
