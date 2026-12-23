import { useState } from "react";
import SettingBadge from "./SettingBadge.jsx";
import DayMap from "./DayMap.jsx";
import { formatDay, formatHours } from "../utils/dates.js";

const kinds = {
  meal: { label: "Food", cls: "bg-amber-100 text-amber-900" },
  activity: { label: "Activity", cls: "bg-brand-light text-brand-dark" },
  fun: { label: "Fun", cls: "bg-purple-100 text-purple-900" },
  free: { label: "Rest", cls: "bg-gray-100 text-gray-700" },
  stay: { label: "Hotel", cls: "bg-gray-200 text-gray-800" },
};
const weatherOptions = [["sunny", "Sunny"], ["cloudy", "Cloudy"], ["rain", "Rain"]];
const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;

// All the plans of ONE day, with weather and swap controls for the trip owner
export default function ItineraryDay({ day, canEdit, alternatives, busy, run, destination, mapOpen = true, headingLevel = 2 }) {
  const [swapOpen, setSwapOpen] = useState(null); // id of the item whose swap list is open
  const Heading = `h${headingLevel}`;
  const rainy = day.weather === "rain";

  return (
    <section className="flex flex-col gap-4" aria-labelledby={`day-${day.day}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Heading id={`day-${day.day}`} className="text-xl font-semibold">Day {day.day}: {day.theme}</Heading>
          <p className="text-sm text-gray-600">
            {formatDay(day.date)} · {day.items[0].start} to {day.items[day.items.length - 1].end} · {formatHours(day.funMinutes)} of activities and fun
          </p>
          {day.forecast && (
            <p className="text-xs text-gray-600 mt-0.5">
              Forecast: {day.forecast.text}{day.forecast.tempMax != null && ` · ${Math.round(day.forecast.tempMax)}°/${Math.round(day.forecast.tempMin)}°C`}
              {day.forecast.rainChance != null && ` · ${day.forecast.rainChance}% chance of rain`}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={`weather-${day.day}`} className="text-sm font-medium">Weather</label>
          {canEdit ? (
            <select
              id={`weather-${day.day}`} className="input w-auto" value={day.weather} disabled={busy}
              onChange={(e) => run(`/days/${day.day}`, "PUT", { weather: e.target.value })}
            >
              {weatherOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : (
            <span className="text-sm bg-gray-100 rounded-full px-3 py-1 capitalize">{day.weather}</span>
          )}
        </div>
      </div>

      {rainy && day.affectedCount > 0 && (
        <div role="alert" className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3 text-sm flex flex-wrap items-center justify-between gap-3">
          <p><strong>Rain is expected on Day {day.day}.</strong> {day.affectedCount} outdoor plan{day.affectedCount === 1 ? " is" : "s are"} affected.</p>
          {canEdit && (
            <button className="btn text-sm" disabled={busy} onClick={() => run(`/days/${day.day}/adjust`, "POST")}>
              Switch to indoor plans
            </button>
          )}
        </div>
      )}
      {rainy && day.affectedCount === 0 && day.adjustedCount > 0 && (
        <p className="bg-green-50 border border-green-300 text-green-900 rounded-xl p-3 text-sm">
          Day {day.day} is planned for the rain: {day.adjustedCount} plan{day.adjustedCount === 1 ? " was" : "s were"} switched to indoor options.
        </p>
      )}
      {!rainy && day.adjustedCount > 0 && (
        <div className="bg-sky-50 border border-sky-300 text-sky-900 rounded-xl p-3 text-sm flex flex-wrap items-center justify-between gap-3">
          <p>The weather is no longer rainy. {day.adjustedCount} plan{day.adjustedCount === 1 ? " is" : "s are"} still on the indoor version.</p>
          {canEdit && (
            <button className="btn-outline text-sm" disabled={busy} onClick={() => run(`/days/${day.day}/restore`, "POST")}>
              Restore the original plans
            </button>
          )}
        </div>
      )}

      {destination?.lat != null && destination?.lng != null && (
        <details open={mapOpen} className="group">
          <summary className="cursor-pointer text-sm font-medium text-brand mb-2">Map and route for Day {day.day}</summary>
          <DayMap day={day} destination={destination} />
        </details>
      )}

      <ol className="flex flex-col gap-3">
        {day.items.map((item) => {
          const k = kinds[item.kind];
          const canSwap = canEdit && item.kind === "activity" && item.placeId;
          return (
            <li key={item.id} className={`card flex flex-col gap-3 ${item.affected ? "border-amber-400 border-2" : ""}`}>
              <div className="flex gap-4">
                <div className="w-28 shrink-0 text-sm font-semibold text-brand-dark">{item.start} – {item.end}</div>
                <div className="flex flex-col gap-1 min-w-0">
                  <h3 className="font-semibold">{item.title}</h3>
                  {item.location && <p className="text-sm text-gray-500">{item.location}</p>}
                  <div className="flex flex-wrap gap-1">
                    <span className={`text-xs rounded-full px-2 py-0.5 ${k.cls}`}>{k.label}</span>
                    <SettingBadge setting={item.setting} />
                    {item.bonus && <span className="text-xs rounded-full px-2 py-0.5 bg-pink-100 text-pink-900">Bonus fun</span>}
                    {item.affected && <span className="text-xs rounded-full px-2 py-0.5 bg-amber-100 text-amber-900">Affected by rain</span>}
                    {item.adjusted && <span className="text-xs rounded-full px-2 py-0.5 bg-teal-100 text-teal-900">Changed</span>}
                  </div>
                  {item.adjusted && <p className="text-xs text-gray-600">Originally: {item.originalTitle}</p>}
                </div>
              </div>

              {canEdit && (item.adjusted || canSwap) && (
                <div className="flex flex-wrap gap-2">
                  {canSwap && (
                    <button className="btn-outline text-sm" aria-expanded={swapOpen === item.id} disabled={busy}
                      onClick={() => setSwapOpen(swapOpen === item.id ? null : item.id)}>
                      {swapOpen === item.id ? "Close" : "Swap activity"}
                    </button>
                  )}
                  {item.adjusted && (
                    <button className="btn-outline text-sm" disabled={busy} onClick={() => run(`/items/${item.id}/restore`, "POST")}>
                      Restore original
                    </button>
                  )}
                </div>
              )}

              {canSwap && swapOpen === item.id && (
                <div className="bg-gray-50 rounded-lg p-3 flex flex-col gap-2">
                  <p className="text-sm font-medium">Choose a replacement</p>
                  {alternatives.length === 0 && <p className="text-sm text-gray-500">Every activity of this destination is already in your trip.</p>}
                  {alternatives.map((a) => {
                    const diff = (a.price - (item.placePrice ?? 0)) * 1; // per person
                    return (
                      <button
                        key={a.id} disabled={busy}
                        className="text-left bg-white border border-gray-200 rounded-lg p-2 hover:border-brand flex flex-wrap items-center justify-between gap-2"
                        onClick={() => { setSwapOpen(null); run(`/items/${item.id}/swap`, "POST", { placeId: a.id }); }}
                      >
                        <span>
                          <span className="font-medium">{a.name}</span>
                          <span className="block text-xs text-gray-500">{a.location}</span>
                        </span>
                        <span className="flex items-center gap-2 text-sm">
                          <SettingBadge setting={a.setting} />
                          <span className={diff > 0 ? "text-red-700" : "text-gray-700"}>
                            {diff === 0 ? "same price" : `${diff > 0 ? "+" : "-"}${pkr(Math.abs(diff))} per person`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
