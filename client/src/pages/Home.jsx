import Hero from "../components/Hero.jsx";
import JoinByLink from "../components/JoinByLink.jsx";
import PreferenceBar from "../components/PreferenceBar.jsx";
import Recommendations from "../components/Recommendations.jsx";
import { Link } from "react-router-dom";

const features = [
  { title: "Plan together", text: "Pick a destination, set your days and balance, and build the trip with your friends." },
  { title: "Vote as a group", text: "Choose hotels, food and activities by vote so everyone has a say." },
  { title: "Split expenses", text: "Track what everyone spends and see who owes whom, with no arguments." },
];

export default function Home() {
  return (
    <div className="flex flex-col gap-10">
      <Hero />
      <JoinByLink />

      <section className="flex flex-col gap-4" aria-labelledby="find-heading">
        <h2 id="find-heading" className="text-2xl font-bold">Find destinations you will love</h2>
        <PreferenceBar />
        <Recommendations limit={3} seeAllTo="/explore" />
      </section>
      <section className="card flex flex-wrap items-center justify-between gap-3 bg-brand-light border-brand-light" aria-label="Picture search">
        <div>
          <h2 className="font-semibold text-brand-dark">Saw a place on social media?</h2>
          <p className="text-sm text-gray-700">Add the picture and we suggest destinations that feel the same. It stays on your device.</p>
        </div>
        <Link to="/picture-search" className="btn">Search with a picture</Link>
      </section>
      <section className="grid gap-4 sm:grid-cols-3" aria-label="What you can do">
        {features.map((f) => (
          <div key={f.title} className="card">
            <h2 className="font-semibold text-brand-dark">{f.title}</h2>
            <p className="text-sm text-gray-600 mt-1">{f.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
