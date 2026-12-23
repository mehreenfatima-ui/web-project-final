import PictureSearch from "../components/PictureSearch.jsx";

export default function PictureSearchPage() {
  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-3xl font-bold">Picture search</h1>
        <p className="text-gray-600 mt-1">Found a place you love on social media? Add the picture and we suggest destinations that feel the same.</p>
      </div>
      <PictureSearch />
    </section>
  );
}
