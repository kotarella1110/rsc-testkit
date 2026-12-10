import { changeCity } from "./actions.ts";
import { fetchPreferredCity, fetchWeather } from "./weatherApi.ts";

export async function WeatherCard() {
  const weather = await fetchWeather(await fetchPreferredCity());
  return (
    <section>
      <p>
        {weather.city}: {weather.temperature}°C
      </p>
      <form action={changeCity}>
        <label>
          City
          <input name="city" />
        </label>
        <button>Change city</button>
      </form>
    </section>
  );
}
