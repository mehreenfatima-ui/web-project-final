import { useState } from "react";
import OptionCard from "./OptionCard.jsx";
import { units } from "../utils/units.js";

// `selected` is an id (choose one) or an array of ids (choose several).
// `filterable` adds All / Indoor / Outdoor buttons (used for activities).
export default function OptionSection({ title, help, items, selected, onSelect, filterable = false, highlight = [] }) {
  const [filter, setFilter] = useState("all");
  const isSelected = (id) => (Array.isArray(selected) ? selected.includes(id) : selected === id);
  const shown = filterable && filter !== "all" ? items.filter((i) => i.setting === filter) : items;

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-gray-500">{help}</p>
      </div>

      {filterable && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter activities">
          {[["all", "All"], ["indoor", "Indoor"], ["outdoor", "Outdoor"]].map(([key, label]) => (
            <button
              key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
              className={`px-3 py-1.5 rounded-full text-sm ${filter === key ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((item) => (
          <OptionCard key={item.id} item={item} unit={units[item.type]} selected={isSelected(item.id)} onSelect={() => onSelect(item.id)} matched={item.interests?.some((k) => highlight.includes(k)) ?? false} />
        ))}
      </div>
      {!shown.length && <p className="text-sm text-gray-500">No activities of this kind.</p>}
    </section>
  );
}
