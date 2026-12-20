// "Indoor" / "Outdoor" label for activities
export default function SettingBadge({ setting }) {
  if (!setting) return null;
  const indoor = setting === "indoor";
  return (
    <span className={`text-xs rounded-full px-2 py-0.5 whitespace-nowrap ${indoor ? "bg-sky-100 text-sky-900" : "bg-green-100 text-green-900"}`}>
      {indoor ? "Indoor" : "Outdoor"}
    </span>
  );
}
