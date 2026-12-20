import SmartImage from "./SmartImage.jsx";
import SettingBadge from "./SettingBadge.jsx";
import { units } from "../utils/units.js";

// One option the group can vote for
export default function VoteCard({ option, memberCount, leading, disabled, onVote }) {
  const percent = memberCount ? Math.round((option.votes / memberCount) * 100) : 0;
  return (
    <div className={`card flex flex-col gap-2 ${leading ? "border-brand border-2" : ""}`}>
      <SmartImage src={option.image} query={option.imageQuery} alt={option.name} className="h-28 rounded-lg" />
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{option.name}</h3>
        <div className="flex flex-col items-end gap-1">
          <SettingBadge setting={option.setting} />
          {leading && <span className="text-xs bg-brand-light text-brand-dark px-2 py-0.5 rounded-full whitespace-nowrap">Leading</span>}
        </div>
      </div>
      <p className="text-sm text-gray-500">{option.location}</p>
      <p className="text-sm text-gray-700">PKR {option.price.toLocaleString()} {units[option.type]}</p>
      <p className="text-xs text-gray-500">Adds PKR {option.tripCost.toLocaleString()} to this trip</p>
      <div className="h-2 rounded bg-brand-light" aria-hidden="true">
        <div className="h-2 rounded bg-brand" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm text-gray-600">
        {option.votes} of {memberCount} vote{memberCount === 1 ? "" : "s"}
        {option.voters.length > 0 && `: ${option.voters.join(", ")}`}
      </p>
      <button type="button" aria-pressed={option.mine} disabled={disabled} onClick={onVote} className={option.mine ? "btn" : "btn-outline"}>
        {option.mine ? "Your vote" : "Vote"}
      </button>
    </div>
  );
}
