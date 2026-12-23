import { useEffect, useState } from "react";
import ErrorMessage from "./ErrorMessage.jsx";
import { api } from "../services/api.js";
import { formatDay } from "../utils/dates.js";

const label = { sunny: "Sunny", cloudy: "Cloudy", rain: "Rain" };

// The live weather forecast for the trip dates (free Open-Meteo service). The owner can copy it into the itinerary in one click.
export default function ForecastPanel({ tripId, token, canEdit, busy, run, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [adjust, setAdjust] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    api(`/trips/${tripId}/itinerary/forecast`, { token })
      .then((d) => active && setData(d))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [tripId, token, refreshKey, attempt]);

  const usable = data?.days.some((d) => d.status === "available");
  const differs = data?.days.some((d) => d.status === "available" && d.suggested !== d.current);

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="forecast-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="forecast-heading" className="font-semibold text-lg">Weather forecast</h2>
        <button type="button" className="btn-outline text-sm" disabled={loading} onClick={() => setAttempt((a) => a + 1)}>Refresh</button>
      </div>

      {loading && !data && <p className="text-sm text-gray-500" role="status">Checking the forecast...</p>}
      {error && <ErrorMessage message={error} onRetry={() => setAttempt((a) => a + 1)} />}

      {data && (
        <>
          <ul className="flex flex-col gap-2">
            {data.days.map((d) => (
              <li key={d.day} className="text-sm flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-gray-50 rounded-lg p-3">
                <span className="font-medium">Day {d.day} <span className="font-normal text-gray-500">· {formatDay(d.date)}</span></span>
                {d.status === "available" && (
                  <span className="flex-1 min-w-[12rem]">
                    {d.forecast.text}{d.forecast.tempMax != null && `, ${Math.round(d.forecast.tempMax)}°/${Math.round(d.forecast.tempMin)}°C`}
                    {d.forecast.rainChance != null && `, ${d.forecast.rainChance}% chance of rain`}
                    {d.suggested !== d.current
                      ? <span className="ml-2 text-xs rounded-full px-2 py-0.5 bg-amber-100 text-amber-900">Forecast says {label[d.suggested]}, itinerary says {label[d.current]}</span>
                      : <span className="ml-2 text-xs rounded-full px-2 py-0.5 bg-green-100 text-green-900">Matches the itinerary</span>}
                  </span>
                )}
                {d.status === "too_far" && <span className="flex-1 min-w-[12rem] text-gray-600">Too far ahead for a forecast. It opens on {formatDay(d.opensOn)}.</span>}
                {d.status === "past" && <span className="flex-1 min-w-[12rem] text-gray-600">This date has already passed.</span>}
              </li>
            ))}
          </ul>

          {usable && canEdit && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn text-sm" disabled={busy} onClick={() => run("/forecast/apply", "POST", { adjust })}>
                Use the forecast for my trip
              </button>
              <label className="text-sm flex items-center gap-2">
                <input type="checkbox" checked={adjust} onChange={(e) => setAdjust(e.target.checked)} />
                Also switch outdoor plans to indoor ones on rainy days
              </label>
            </div>
          )}
          {usable && !canEdit && <p className="text-sm text-gray-600">Only the trip owner can copy the forecast into the itinerary.</p>}
          {usable && canEdit && !differs && <p className="text-xs text-gray-500">The itinerary already matches the forecast.</p>}

          <p className="text-xs text-gray-500">
            {data.stale && "The weather service could not be reached, so the last saved forecast is shown. "}
            Forecasts reach about two weeks ahead and can change. They do not know about road closures or landslides, so check the road
            before you travel. <a className="underline" href={data.attributionUrl} target="_blank" rel="noopener noreferrer">{data.attribution}</a>.
          </p>
        </>
      )}
    </section>
  );
}
