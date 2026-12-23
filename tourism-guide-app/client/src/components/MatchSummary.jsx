import SettingBadge from "./SettingBadge.jsx";

// "Matches 2 of your 3 interests" with the activities behind each match. Used on a destination card.
export default function MatchSummary({ rec }) {
  if (!rec.fit.total) return null;
  return (
    <div className="bg-gray-50 rounded-lg p-3 flex flex-col gap-2 text-sm">
      <p className="font-semibold">
        Matches {rec.fit.matched} of your {rec.fit.total} interest{rec.fit.total === 1 ? "" : "s"}
      </p>
      <ul className="flex flex-col gap-2">
        {rec.interests.map((i) => (
          <li key={i.key}>
            <span className={i.covered ? "font-medium" : "text-gray-500"}>{i.label}:</span>{" "}
            {!i.covered && <span className="text-gray-500">not here</span>}
            {i.covered && i.viaTag && <span>this destination is known for it</span>}
            {i.activities.map((a) => (
              <span key={a.id} className="block ml-3 mt-0.5">
                {a.name} <SettingBadge setting={a.setting} />
                <span className="block text-xs text-gray-500">{a.location}</span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
