import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate } from "../utils/dates.js";

// Opened from an invite link: /join/<code>
export default function JoinTrip() {
  const { code } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [joinError, setJoinError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api(`/invites/${code}`, { token })
      .then((d) => active && setInfo(d))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [code, token]);

  const join = async () => {
    setBusy(true); setJoinError("");
    try {
      const res = await api(`/invites/${code}/join`, { method: "POST", token });
      navigate(`/trips/${res.tripId}/voting`);
    } catch (err) {
      setJoinError(err.message);
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="max-w-md mx-auto flex flex-col gap-3 items-start">
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>
        <Link to="/trips" className="btn-outline">Go to My Trips</Link>
      </div>
    );
  }
  if (!info) return <p className="text-gray-500">Checking the invite...</p>;

  const t = info.trip;
  return (
    <div className="max-w-md mx-auto card flex flex-col gap-3">
      <h1 className="text-2xl font-bold">You are invited</h1>
      <p><strong>{t.owner}</strong> invited you to plan a trip together.</p>
      <div className="bg-gray-50 rounded-lg p-3 text-sm flex flex-col gap-1">
        <p className="font-semibold text-base">{t.title}</p>
        <p>{t.destination} · {t.days} days</p>
        <p>{formatDate(t.startDate)} to {formatDate(t.endDate)}</p>
        <p>{t.joined} of {t.max} travellers have joined</p>
      </div>
      {joinError && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-2 text-sm">{joinError}</p>}
      {info.alreadyMember ? (
        <>
          <p className="text-sm text-gray-700">You are already on this trip.</p>
          <Link to="/trips" className="btn">Open My Trips</Link>
        </>
      ) : info.full ? (
        <p role="alert" className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-sm">
          This trip is full. Ask {t.owner} to raise the number of members.
        </p>
      ) : (
        <button className="btn" onClick={join} disabled={busy}>{busy ? "Joining..." : "Join this trip and vote"}</button>
      )}
    </div>
  );
}
