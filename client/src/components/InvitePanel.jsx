import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";

// Owner only: make a link, copy it, send it to friends
export default function InvitePanel({ tripId, token, capacity }) {
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    api(`/trips/${tripId}/invite`, { token })
      .then((d) => active && setCode(d.code))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [tripId, token]);

  const create = async () => {
    setBusy(true); setError(""); setCopied(false);
    try {
      const d = await api(`/trips/${tripId}/invite`, { method: "POST", token });
      setCode(d.code);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const link = code ? `${window.location.origin}/join/${code}` : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      inputRef.current?.select(); // clipboard blocked: select the text so it can be copied by hand
    }
  };

  const full = capacity.joined >= capacity.max;

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="invite-heading">
      <h2 id="invite-heading" className="text-lg font-semibold">Invite friends</h2>
      <p className="text-sm text-gray-600">
        {capacity.joined} of {capacity.max} travellers have joined.
        {full && " The trip is full. To invite more people, edit the trip and raise the number of members."}
      </p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {code ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="invite-link" className="text-sm font-medium">Send this link to your friends</label>
          <div className="flex flex-wrap gap-2">
            <input id="invite-link" ref={inputRef} readOnly className="input flex-1 min-w-[220px]" value={link} onFocus={(e) => e.target.select()} />
            <button className="btn" onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
          </div>
          <p className="text-xs text-gray-500">They need an account. A new link stops the old one from working.</p>
        </div>
      ) : (
        <p className="text-sm text-gray-600">No invite link yet.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn-outline text-sm" onClick={create} disabled={busy}>{code ? "Make a new link" : "Create invite link"}</button>
        {full && <Link to={`/trips/${tripId}/edit`} className="btn-outline text-sm">Edit trip</Link>}
      </div>
    </section>
  );
}
