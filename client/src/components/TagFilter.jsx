export default function TagFilter({ tags, active, onChange }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
      {["All", ...tags].map((t) => (
        <button
          key={t} onClick={() => onChange(t)} aria-pressed={active === t}
          className={`px-3 py-1.5 rounded-full text-sm ${active === t ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
