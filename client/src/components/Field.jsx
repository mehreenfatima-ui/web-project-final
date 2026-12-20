// Labelled form field with an error message. as = "input" | "textarea" | "select"
export default function Field({ id, label, error, as: Tag = "input", children, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Tag
        id={id}
        name={id}
        className="input"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      >
        {children}
      </Tag>
      {error && <p id={`${id}-error`} className="text-sm text-red-700 mt-1">{error}</p>}
    </div>
  );
}
