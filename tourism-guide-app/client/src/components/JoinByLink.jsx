import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { extractInviteCode } from "../utils/invite.js";

// A friend sent you a link? Paste it here to land on the trip's page and vote with the group.
export default function JoinByLink() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const code = extractInviteCode(text);
    if (!code) {
      setError("That does not look like an invite link. Paste the whole link your friend sent you.");
      return;
    }
    setError("");
    navigate(`/join/${code}`); // logged-out visitors are asked to log in first, then come straight back
  };

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="join-heading">
      <h2 id="join-heading" className="text-lg font-semibold">Got an invite link from a friend?</h2>
      <p className="text-sm text-gray-600">
        Paste it here to join their trip and vote together.
        {!user && " You need an account first: after you sign up or log in, you come back to the trip."}
      </p>
      <form onSubmit={submit} noValidate className="flex flex-wrap gap-2">
        <label htmlFor="invite-input" className="sr-only">Invite link</label>
        <input
          id="invite-input" className="input flex-1 min-w-[220px]" placeholder="Paste the invite link here"
          value={text} onChange={(e) => { setText(e.target.value); setError(""); }}
          aria-invalid={Boolean(error)} aria-describedby={error ? "invite-error" : undefined}
        />
        <button className="btn" type="submit">Join trip</button>
      </form>
      {error && <p id="invite-error" role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
