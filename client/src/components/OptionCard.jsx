import SmartImage from "./SmartImage.jsx";
import SettingBadge from "./SettingBadge.jsx";

// One selectable hotel / restaurant / transport / activity
export default function OptionCard({ item, unit, selected, onSelect, matched = false }) {
  return (
    <div className={`card flex flex-col gap-2 ${selected ? "border-brand border-2 bg-brand-light" : ""}`}>
      <SmartImage src={item.image} query={item.imageQuery} alt={item.name} className="h-28 rounded-lg" />
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{item.name}</h3>
        <SettingBadge setting={item.setting} />
      </div>
      {matched && <p className="text-xs font-medium text-pink-900 bg-pink-100 rounded-full px-2 py-0.5 self-start">Matches your interests</p>}
      <p className="text-sm text-gray-500">{item.location}</p>
      <p className="text-sm text-gray-700">PKR {item.price.toLocaleString()} {unit}</p>
      <button type="button" aria-pressed={selected} onClick={onSelect} className={selected ? "btn" : "btn-outline"}>
        {selected ? "Selected" : "Select"}
      </button>
    </div>
  );
}
