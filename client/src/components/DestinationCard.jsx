import { Link } from "react-router-dom";
import SmartImage from "./SmartImage.jsx";

export default function DestinationCard({ destination: d, children }) {
  return (
    <div className="card flex flex-col gap-3">
      <SmartImage src={d.image} query={d.imageQuery || `${d.name} Pakistan`} alt={d.name} className="h-40 rounded-lg" />
      <div>
        <h3 className="font-semibold text-lg">{d.name}</h3>
        <p className="text-sm text-gray-500">{d.region}</p>
      </div>
      <p className="text-sm text-gray-700">{d.description}</p>
      <div className="flex flex-wrap gap-1">
        {d.tags.map((t) => <span key={t} className="text-xs bg-gray-100 rounded-full px-2 py-1">{t}</span>)}
      </div>

      {children}

      {d.packages?.length > 0 && (
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-medium">Packages</p>
          {d.packages.map((p) => (
            <Link key={p.id} to={`/packages/${p.id}`} className="flex justify-between gap-2 rounded-lg bg-brand-light px-3 py-2 text-brand-dark hover:underline">
              <span>{p.days} days</span>
              <span>from PKR {p.startingPrice.toLocaleString()} (2 people)</span>
            </Link>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between mt-auto gap-2">
        {d.hotelFrom ? <span className="text-sm text-gray-600">Hotels from PKR {d.hotelFrom.toLocaleString()} / night</span> : <span />}
        <Link to={`/destinations/${d.slug}`} className="btn text-sm">View details</Link>
      </div>
    </div>
  );
}
