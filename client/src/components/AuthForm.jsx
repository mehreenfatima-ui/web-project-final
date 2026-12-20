import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { validateAuth } from "../utils/validate.js";

function Field({ id, label, error, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input
        id={id}
        name={id}
        className="input"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      {error && <p id={`${id}-error`} className="text-sm text-red-700 mt-1">{error}</p>}
    </div>
  );
}

// Used by both the Login and Register pages
export default function AuthForm({ mode }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setServerError("");
    const found = validateAuth(form, isRegister);
    setErrors(found);
    if (Object.keys(found).length) return;

    setLoading(true);
    try {
      if (isRegister) await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      else await login({ email: form.email.trim(), password: form.password });
      // On success the page sees the new user and redirects to Home
    } catch (err) {
      setServerError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="card w-full max-w-sm flex flex-col gap-4 mx-auto">
      <h1 className="text-2xl font-bold">{isRegister ? "Create your account" : "Welcome back"}</h1>

      {serverError && (
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-2 text-sm">{serverError}</p>
      )}

      {isRegister && (
        <Field id="name" label="Full name" autoComplete="name" value={form.name} onChange={update} error={errors.name} />
      )}
      <Field id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={update} error={errors.email} />
      <Field
        id="password" label="Password" type="password"
        autoComplete={isRegister ? "new-password" : "current-password"}
        value={form.password} onChange={update} error={errors.password}
      />
      {isRegister && (
        <Field id="confirm" label="Confirm password" type="password" autoComplete="new-password" value={form.confirm} onChange={update} error={errors.confirm} />
      )}

      <button className="btn" type="submit" disabled={loading}>
        {loading ? "Please wait..." : isRegister ? "Sign up" : "Log in"}
      </button>

      <p className="text-sm text-gray-600">
        {isRegister ? "Already have an account? " : "New here? "}
        <Link className="text-brand font-semibold underline" to={isRegister ? "/login" : "/register"} state={location.state}>
          {isRegister ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
