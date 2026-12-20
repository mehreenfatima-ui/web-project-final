import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { siteConfig } from "../config/site.js";
import Field from "../components/Field.jsx";

const subjects = ["General question", "Problem with my account", "Trip planning help", "Feedback or suggestion"];

export default function Contact() {
  const { user } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    subject: subjects[0],
    message: "",
  });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: "", text: "" }); // type: "success" | "error"
  const [sending, setSending] = useState(false);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = "Enter a valid email address.";
    if (form.message.trim().length < 10) e.message = "Please write at least 10 characters.";
    if (form.message.length > 2000) e.message = "Message must be 2000 characters or fewer.";
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setStatus({ type: "", text: "" });
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    setSending(true);
    try {
      const data = await api("/contact", { method: "POST", body: form });
      setStatus({ type: "success", text: data.message });
      setForm({ ...form, message: "" });
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">Contact us</h1>
        <p className="text-gray-600 mt-1">Questions or trouble with your trip? Send us a message and we will get back to you.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] items-start">
        <form onSubmit={submit} noValidate className="card flex flex-col gap-4">
          {status.text && (
            <p
              role={status.type === "error" ? "alert" : "status"}
              className={`rounded-lg p-3 text-sm border ${
                status.type === "error"
                  ? "bg-red-50 border-red-300 text-red-800"
                  : "bg-green-50 border-green-300 text-green-900"
              }`}
            >
              {status.text}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Your name" autoComplete="name" value={form.name} onChange={update} error={errors.name} />
            <Field id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={update} error={errors.email} />
          </div>

          <Field id="subject" label="Subject" as="select" value={form.subject} onChange={update}>
            {subjects.map((s) => <option key={s}>{s}</option>)}
          </Field>

          <Field
            id="message" label="Message" as="textarea" rows={6} maxLength={2000}
            value={form.message} onChange={update} error={errors.message}
          />
          <p className="text-xs text-gray-500 -mt-2">{form.message.length}/2000</p>

          <button className="btn" type="submit" disabled={sending}>{sending ? "Sending..." : "Send message"}</button>
        </form>

        <aside className="card flex flex-col gap-3 text-sm">
          <h2 className="text-lg font-semibold">Other ways to reach us</h2>
          <p><strong>Email</strong><br /><a className="text-brand underline" href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a></p>
          <p><strong>Phone</strong><br /><a className="text-brand underline" href={`tel:${siteConfig.phone.replace(/\s/g, "")}`}>{siteConfig.phone}</a></p>
          <p><strong>Support hours</strong><br />{siteConfig.hours}</p>
          <p><strong>Address</strong><br />{siteConfig.address}</p>
        </aside>
      </div>
    </section>
  );
}
