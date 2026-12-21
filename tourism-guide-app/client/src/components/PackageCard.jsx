import { Link } from "react-router-dom";

// Package summary shown on a destination page
export default function PackageCard({ pkg }) {
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-lg">{pkg.title}</h3>
        <span className="text-xs bg-brand-light text-brand-dark rounded-full px-2 py-1 whitespace-nowrap">{pkg.days} days</span>
      </div>
      <p className="text-sm text-gray-700">{pkg.description}</p>
      <ol className="text-sm text-gray-700 flex flex-col gap-1">
        {pkg.itinerary.map((line, i) => (
          <li key={i}><strong>Day {i + 1}:</strong> {line}</li>
        ))}
      </ol>
      <div className="flex items-center justify-between mt-auto gap-2">
        <span className="text-sm text-gray-600">From PKR {pkg.startingPrice.toLocaleString()} (2 people)</span>
        <Link to={`/packages/${pkg.id}`} className="btn text-sm">Customize</Link>
      </div>
    </div>
  );
}
