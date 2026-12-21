import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const quotes = [
  "Life is beautiful. Go and see how much of it is waiting for you.",
  "Take only memories, leave only footprints.",
  "The best journeys are the ones we share with the people we love.",
  "Every mountain you climb teaches you something about yourself.",
  "Travel far enough and you will find the quiet parts of yourself.",
];

export default function Hero() {
  const { user } = useAuth();
  const [i, setI] = useState(0);

  // Change the quote every 6 seconds (skipped if the visitor prefers reduced motion)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % quotes.length), 6000);
    return () => clearInterval(t);
  }, []);

  // Uses /images/hero.jpg if you add one, otherwise the built-in hero.svg
  const useFallback = (e) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = "/images/hero.svg";
  };

  return (
    <section className="relative rounded-2xl overflow-hidden min-h-[70vh] flex items-end">
      <img
        src="/images/hero.jpg"
        onError={useFallback}
        alt="Mountains reflected in a calm lake at sunset"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" aria-hidden="true" />

      <div className="relative z-10 p-6 sm:p-12 text-white max-w-3xl flex flex-col gap-5">
        <h1 className="text-4xl sm:text-6xl font-bold leading-tight">Life is beautiful</h1>
        <p className="text-lg sm:text-2xl italic min-h-[4.5rem]">&ldquo;{quotes[i]}&rdquo;</p>
        {user ? (
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-base">Welcome back, {user.name.split(" ")[0]}. Your next adventure starts here.</p>
            <Link to="/explore" className="btn">Explore destinations</Link>
            <Link to="/trips" className="inline-flex items-center justify-center min-h-[44px] rounded-lg px-4 font-semibold bg-white text-brand-dark hover:bg-brand-light transition">My trips</Link>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Link to="/explore" className="btn">Explore destinations</Link>
            <Link to="/register" className="inline-flex items-center justify-center min-h-[44px] rounded-lg px-4 font-semibold bg-white text-brand-dark hover:bg-brand-light transition">Sign up</Link>
          </div>
        )}
      </div>
    </section>
  );
}
