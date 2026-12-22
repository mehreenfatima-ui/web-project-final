import { usePreferences } from "../context/PreferencesContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";

// The bar where a traveller picks what they love. The number is how many destinations offer it.
export default function PreferenceBar() {
  const { taxonomy, selected, toggle, clear } = usePreferences();
  const { user } = useAuth();

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="pref-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pref-heading" className="text-lg font-semibold">What do you love?</h2>
        {selected.length > 0 && (
          <button type="button" className="btn-outline text-sm" onClick={clear}>Clear ({selected.length})</button>
        )}
      </div>
      <p className="text-sm text-gray-600">
        Pick your interests and we suggest destinations that have them.
        {!user && " Log in to save your choices to your account."}
      </p>
      {taxonomy.length === 0 ? (
        <p className="text-sm text-gray-500">Loading interests...</p>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Your interests">
          {taxonomy.map((i) => (
            <button
              key={i.key} type="button" aria-pressed={selected.includes(i.key)} onClick={() => toggle(i.key)}
              className={`px-3 py-1.5 rounded-full text-sm ${selected.includes(i.key) ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
            >
              {i.label} <span className="opacity-75">({i.destinations})</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
