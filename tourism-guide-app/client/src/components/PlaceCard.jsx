import SmartImage from "./SmartImage.jsx";
import SettingBadge from "./SettingBadge.jsx";
import { units } from "../utils/units.js";

// Card for a hotel, restaurant, transport option or activity
export default function PlaceCard({ place, matched = false }) {
  return (
    <div className="card flex flex-col gap-2">
      <SmartImage src={place.image} query={place.imageQuery} alt={place.name} className="h-32 rounded-lg" />
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{place.name}</h3>
        <SettingBadge setting={place.setting} />
      </div>
      {matched && <p className="text-xs font-medium text-pink-900 bg-pink-100 rounded-full px-2 py-0.5 self-start">Matches your interests</p>}
      <p className="text-sm text-gray-500">{place.location}</p>
      <p className="text-sm text-gray-700">PKR {place.price.toLocaleString()} {units[place.type]}</p>
    </div>
  );
}
