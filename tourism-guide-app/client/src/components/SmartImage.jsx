import { useEffect, useState } from "react";
import { getPhoto } from "../services/unsplash.js";

// Shows `src` if given, otherwise looks up a photo for `query` on Unsplash.
// Falls back to a gradient when there is no key, no result, or while loading.
export default function SmartImage({ src, query, alt, className = "", showCredit = true }) {
  const [photo, setPhoto] = useState(src ? { url: src } : null);

  useEffect(() => {
    let active = true;
    if (src) { setPhoto({ url: src }); return; }
    setPhoto(null);
    getPhoto(query).then((p) => active && setPhoto(p));
    return () => { active = false; };
  }, [src, query]);

  if (!photo) {
    return <div role="img" aria-label={alt} className={`bg-gradient-to-br from-brand to-brand-dark ${className}`} />;
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img src={photo.url} alt={alt} loading="lazy" className="w-full h-full object-cover" />
      {showCredit && photo.credit && (
        <p className="absolute bottom-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
          Photo by{" "}
          <a className="underline" href={photo.credit.profile} target="_blank" rel="noreferrer">{photo.credit.name}</a>
          {" "}on{" "}
          <a className="underline" href={photo.credit.link} target="_blank" rel="noreferrer">Unsplash</a>
        </p>
      )}
    </div>
  );
}
