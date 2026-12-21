export default function SearchBar({ value, onChange, placeholder = "Search destinations" }) {
  return (
    <input
      className="input" type="search" value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder} aria-label={placeholder}
    />
  );
}
