import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import SmartImage from "../components/SmartImage.jsx";
import PlanMap from "../components/PlanMap.jsx";
import OptionSection from "../components/OptionSection.jsx";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { addDays, formatDate, todayISO } from "../utils/dates.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;

// Used in two places:  /packages/:id  (customize and save a NEW trip)
//                      /trips/:tripId/edit  (change a saved trip)
export default function PackageDetails() {
  const { id, tripId } = useParams();
  const isEdit = Boolean(tripId);
  const { user, token } = useAuth();
  const { selected: interests } = usePreferences();
  const navigate = useNavigate();
  const location = useLocation();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState(null);          // { hotel, restaurant, transport, activities[] }
  const [members, setMembers] = useState(2);     // default 2 members
  const [balance, setBalance] = useState(40000); // default balance PKR 40,000
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [quote, setQuote] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Load the package (and, when editing, the saved trip's choices)
  useEffect(() => {
    let active = true;
    setData(null); setError(""); setQuote(null); setSaveError("");
    (async () => {
      try {
        let trip = null;
        if (isEdit) {
          trip = await api(`/trips/${tripId}`, { token });
          if (!trip.trip.isOwner) throw new Error("Only the trip owner can change this trip.");
        }
        const d = await api(`/packages/${trip ? trip.package.id : id}`);
        if (!active) return;
        setData(d);
        if (trip) {
          setSel(trip.selection);
          setMembers(trip.trip.members);
          setBalance(trip.trip.budget);
          setTitle(trip.trip.title);
          setStartDate(trip.trip.startDate);
        } else {
          setSel(d.defaults); // cheapest options, all activities
          setTitle(d.package.title);
          setMembers(2);
          setBalance(40000);
          setStartDate("");
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    })();
    return () => { active = false; };
  }, [id, tripId, token]);

  const memberCount = Math.min(20, Math.max(1, Math.floor(Number(members)) || 1));

  // Ask the server for the price whenever a choice or the member count changes
  useEffect(() => {
    if (!sel || !data) return;
    let active = true;
    api(`/packages/${data.package.id}/quote`, { method: "POST", body: { members: memberCount, ...sel } })
      .then((q) => active && setQuote(q))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [data, sel, memberCount]);

  const save = async () => {
    setSaveError("");
    if (!startDate) { setSaveError("Please choose a start date."); return; }
    setSaving(true);
    try {
      const body = {
        packageId: data.package.id, title, startDate,
        members: memberCount, budget: Math.round(Number(balance)) || 0, ...sel,
      };
      const res = isEdit
        ? await api(`/trips/${tripId}`, { method: "PUT", body, token })
        : await api("/trips", { method: "POST", body, token });
      navigate(`/trips/${res.trip.id}`);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (error) {
    return (
      <div className="flex flex-col gap-3 items-start">
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>
        <Link to={isEdit ? "/trips" : "/explore"} className="btn-outline">{isEdit ? "Back to My Trips" : "Back to Explore"}</Link>
      </div>
    );
  }
  if (!data || !sel) return <p className="text-gray-500">Loading...</p>;

  const { package: pkg, places } = data;
  const dest = pkg.destination;
  const remaining = quote ? Number(balance) - quote.total : null;
  // What is on the map: the destination city and the places chosen so far (it updates as you choose)
  const chosen = [
    places.hotel.find((p) => p.id === sel.hotel), places.restaurant.find((p) => p.id === sel.restaurant),
    ...places.activity.filter((p) => sel.activities.includes(p.id)),
  ].filter(Boolean);
  const toggleActivity = (aid) =>
    setSel({ ...sel, activities: sel.activities.includes(aid) ? sel.activities.filter((x) => x !== aid) : [...sel.activities, aid] });

  return (
    <div className="flex flex-col gap-6">
      <Link to={isEdit ? `/trips/${tripId}` : `/destinations/${dest.slug}`} className="text-sm text-brand underline self-start">
        &larr; {isEdit ? "Back to trip" : dest.name}
      </Link>

      <section className="relative rounded-2xl overflow-hidden min-h-[220px] flex items-end">
        <SmartImage src={dest.image} query={dest.imageQuery || `${dest.name} Pakistan`} alt={dest.name} className="absolute inset-0 w-full h-full" fit="cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" aria-hidden="true" />
        <div className="relative z-10 p-6 sm:p-10 text-white">
          <h1 className="text-3xl sm:text-4xl font-bold">{isEdit ? "Edit trip: " : ""}{pkg.title}</h1>
          <p className="mt-1">{dest.name} · {pkg.days} days · {pkg.days - 1} nights</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] items-start">
        <div className="flex flex-col gap-8">
          <section className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Day-by-day outline</h2>
            <ol className="text-sm text-gray-700 flex flex-col gap-1">
              {pkg.itinerary.map((line, i) => <li key={i}><strong>Day {i + 1}:</strong> {line}</li>)}
            </ol>
          </section>

          <section className="card grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="members" className="text-sm font-medium">Members</label>
              <input id="members" type="number" min="1" max="20" className="input" value={members} onChange={(e) => setMembers(e.target.value)} />
            </div>
            <div>
              <label htmlFor="balance" className="text-sm font-medium">Your total balance (PKR)</label>
              <input id="balance" type="number" min="0" step="1000" className="input" value={balance} onChange={(e) => setBalance(e.target.value)} />
            </div>
            <p className="text-xs text-gray-500 sm:col-span-2">Defaults: 2 members and PKR 40,000.</p>
          </section>

          <OptionSection title="Choose a hotel" help="Pick one of 3. Two people share a room."
            items={places.hotel} selected={sel.hotel} onSelect={(v) => setSel({ ...sel, hotel: v })} />
          <OptionSection title="Choose a restaurant" help="Pick one of 3. Used for lunch and dinner every day; breakfast is at the hotel."
            items={places.restaurant} selected={sel.restaurant} onSelect={(v) => setSel({ ...sel, restaurant: v })} />
          <OptionSection title="Choose how to travel" help="Pick one of 3. One vehicle for the whole group, priced per day."
            items={places.transport} selected={sel.transport} onSelect={(v) => setSel({ ...sel, transport: v })} />
          <OptionSection title="Choose activities" filterable highlight={interests}
            help="Mix indoor and outdoor activities. Indoor ones are your rainy-day plans. 3 are included to start with; add or remove any."
            items={places.activity} selected={sel.activities} onSelect={toggleActivity} />

          <p className="text-xs text-gray-500">Prices are sample estimates and names are examples for development. Booking and payment come in a later step.</p>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
          <div className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Where you will stay and go</h2>
            <PlanMap destination={dest} chosen={chosen} options={[...places.hotel, ...places.restaurant, ...places.activity]} height={280} />
          </div>

          <div className="card flex flex-col gap-3" aria-live="polite">
            <h2 className="text-lg font-semibold">Package price</h2>
            {!quote ? <p className="text-sm text-gray-500">Calculating...</p> : (
              <>
                <p className="text-sm text-gray-600">{pkg.days} days · {quote.members} member(s)</p>
                {quote.lines.map((l) => (
                  <div key={l.label} className="flex justify-between gap-3 text-sm">
                    <div><p className="font-medium">{l.label}</p><p className="text-gray-500">{l.detail}</p></div>
                    <span className="font-medium whitespace-nowrap">{pkr(l.amount)}</span>
                  </div>
                ))}
                <hr className="border-gray-200" />
                <div className="flex justify-between"><span>Total</span><strong>{pkr(quote.total)}</strong></div>
                <p className="text-sm text-gray-600">About {pkr(quote.perPerson)} per person</p>
                <div className="flex justify-between"><span>Your balance</span><strong>{pkr(Number(balance) || 0)}</strong></div>
                {remaining < 0 ? (
                  <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-2 text-sm">
                    Over budget by {pkr(-remaining)}. Pick cheaper options or remove activities.
                  </p>
                ) : (
                  <div className="flex justify-between"><span>Remaining</span><strong>{pkr(remaining)}</strong></div>
                )}
              </>
            )}
          </div>

          <div className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{isEdit ? "Save your changes" : "Save as a trip"}</h2>
            <div>
              <label htmlFor="title" className="text-sm font-medium">Trip name</label>
              <input id="title" className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label htmlFor="startDate" className="text-sm font-medium">Start date</label>
              <input id="startDate" type="date" className="input" min={isEdit ? undefined : todayISO()} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              {startDate && (
                <p className="text-xs text-gray-600 mt-1">
                  {formatDate(startDate)} to {formatDate(addDays(startDate, pkg.days - 1))}
                </p>
              )}
            </div>

            {saveError && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-2 text-sm">{saveError}</p>}

            {user ? (
              <button className="btn" onClick={save} disabled={saving}>
                {saving ? "Saving..." : isEdit ? "Save changes" : "Save trip"}
              </button>
            ) : (
              <>
                <Link to="/login" state={{ from: location.pathname }} className="btn">Log in to save this trip</Link>
                <p className="text-xs text-gray-600">
                  New here? <Link to="/register" state={{ from: location.pathname }} className="text-brand underline">Create an account</Link>
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
