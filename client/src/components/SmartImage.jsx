import { useEffect, useState } from "react";
import { getPhoto } from "../services/unsplash.js";

// ---------------------------------------------------------------------------------------------
// LOCAL PICTURES: the files are in server/images and the server shows them at /pics.
// A card first looks for a file named exactly like the card:  "Altit View Guesthouse"  ->  Altit View Guesthouse.jpg
// If the file has a different name, list it below:   "Card name": "file name.jpg"
// Cards with no picture use the Unsplash photo (or a green block). Other files in the folder
// (for example the photo-search pictures) are never used by the cards.
// ---------------------------------------------------------------------------------------------
const CUSTOM_FILES = {
  "Hunza Valley": "hunza valley.jpeg.jpg",
  "Swat Valley": "swat valley.jpeg.jpg",
  "Naran Kaghan": "naran kaghan.jpeg.jpg",
  "Lahore Fort Area": "lahore fort area.jpeg.jpg",
  "Skardu": "skardu.jpeg.jpg",
  "Murree": "Murree.jpeg.jpg",
  "Neelum Valley": "neelam valley.jpeg.jpg",
  "Chitral": "chitral.jpeg.jpg",
  "Karimabad Heritage Inn": "Karimabad Heritage Inn   hunza.jpg",
  "Rakaposhi Peak Resort": "Rakaposhi Peak Resort hunza.jpg",
  "Glacier Breeze Cafe": "Glacier Breeze Cafe 2 hunza.jpg",
  "Apricot Tree Kitchen": "Apricot Tree Kitchen hunza.jpg",
  "Private car with driver": "private cars with driver.jpg",
  "Attabad Lake boating": "Attabad Lake boating hunza.jpg",
  "Eagle's Nest viewpoint": "Eagle's Nest viewpoint huna.jpg",
  "Handicraft and gemstone workshop visit": "Handicraft and gemstone workshop visit hunza.jpg",
  "Malam Jabba chairlift and viewpoint": "Swat Malam Jabba chairlift.jpg",
  "Mahodand Lake trip": "Swat Mahodand Lake view.jpg",
  "Swat Museum visit": "Swat Museum visit mountain area.jpg",
  "Fizagat Park riverside walk": "Fizagat Park swat.jpg",
  "Jarogo Waterfall hike": "Swat Jarogo Waterfall hike.jpg",
  "Saiful Malook Lake jeep trip": "saif ul malook naran.jpg",
  "Lalazar Plateau": "Lalazar Plateau naran.jpg",
  "Babusar Top viewpoint": "Naran Kaghan Babusar Top viewpoint.jpg",
  "Kiwai Waterfall visit": "Kiwai Waterfall visit naran kaghan.jpg",
  "Walled City Haveli Stay": "walled city stay lahore.jpg",
  "Mall Road Grand Hotel": "Mall Road Grand Hotel lahore.jpg",
  "Gulberg Luxury Suites": "Gulberg Luxury Suites lahore.jpg",
  "Badshahi Mosque visit": "badshahi mosque lahore.jpg",
  "Walled City food walk": "lahore street food.jpg",
  "Anarkali handicraft and bazaar tour": "Anarkali handicraft and bazaar tour lahore.jpg",
  "Skardu Riverside Lodge": "shangrila resort skardu.jpg",
  "Kachura Lakeview Hotel": "Kachura Lakeview Hotel sakardo.jpg",
  "Karakoram Grand Resort": "shangrila resort karakom skardu.jpg",
  "Shigar Fort visit": "Shigar Fort visit skardu.jpg",
  "Upper Kachura Lake visit": "Upper Kachura Lake visit skardu.jpg",
  "Deosai Plains jeep trip": "Skardu Deosai Plains.jpg",
  "Satpara Lake viewpoint": "Satpara Lake viewpoint skardu.jpg",
  "Manthokha Waterfall day trip": "Skardu Manthokha Waterfall.jpg",
  "Mall Road View Hotel": "Mall Road View Hotel muree.jpg",
  "Pine Crest Resort": "muree Pine Crest Resort.jpg",
  "Patriata Heights Hotel": "murree Patriata Heights Hotel.jpg",
  "Kashmir Point Grill": "ashmir Point Grill.jpg",
  "Mall Road walk and shopping": "Mall Road walk murree.jpg",
  "Patriata chairlift and cable car": "cable cart muree.jpg",
  "Nathia Gali forest walk": "Nathia Gali forest walk murreee.jpg",
  "Keran Riverside Huts": "Keran riverside neelam.jpg",
  "Kutton Waterfall visit": "Kutton Waterfall visit neelam.jpg",
  "Chitral Fort View Inn": "fort view inn chitral.jpg",
  "Tirich Mir Hotel": "terichmir hotel chitral.jpg",
  "Bumburet Valley Resort": "bumburet valley resort chitral.jpg",
  "Chitrali Kitchen": "chitral kitchen.jpg",
  "Kalash Valley Cafe": "kalash valley cafe.jpg",
  "Riverside Grill": "riverside grill.jpg",
  "Chitral Fort and Shahi Mosque visit": "Chitral Fort and Shahi Mosque visit3.jpg",
  "Kalash valley cultural visit": "Kalash valley cultural visit2.jpg",
  "Chitral bazaar and handicraft walk": "Chitral bazaar and handicraft walk chitral.jpg",
  "Chitral River walk": "Chitral River walk2 chitral.jpg",
};

const localPicture = (name) => (name ? `/pics/${encodeURIComponent(CUSTOM_FILES[name] ?? name + ".jpg")}` : null);

// Every picture fills its box edge to edge (object-cover) so cards look clean and the same size.
// To keep the important part visible, the crop point is chosen automatically:
//   tall pictures (people, buildings) are cropped from the bottom, so the top part stays (faces, roofs),
//   wide pictures are cropped evenly from both sides.
// If one picture still needs a different crop point, add it here:  "Card name": "50% 0%"   (x y; 0% = top/left, 100% = bottom/right)
const POSITIONS = {
  // "Kaghan trout tasting session": "50% 10%",
};

export default function SmartImage({ src, query, alt, className = "", showCredit = true }) {
  const local = src ? null : localPicture(alt);
  const [tall, setTall] = useState(false);
  const [photo, setPhoto] = useState(src ? { url: src } : local ? { url: local, local: true } : null);

  useEffect(() => {
    let active = true;
    if (src) { setPhoto({ url: src }); return; }
    if (local) { setPhoto({ url: local, local: true }); return; }
    setPhoto(null);
    getPhoto(query).then((p) => active && setPhoto(p));
    return () => { active = false; };
  }, [src, query, local]);

  // A local picture that does not exist falls back to Unsplash, then to the gradient
  const onError = () => {
    if (photo?.local) { setPhoto(null); getPhoto(query).then(setPhoto); }
    else setPhoto(null);
  };

  if (!photo) {
    return <div role="img" aria-label={alt} className={`bg-gradient-to-br from-brand to-brand-dark ${className}`} />;
  }

  const position = POSITIONS[alt] ?? (tall ? "50% 20%" : "50% 50%");
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img
        src={photo.url}
        alt={alt}
        loading="lazy"
        onError={onError}
        onLoad={(e) => setTall(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth * 1.1)}
        style={{ objectPosition: position }}
        className="w-full h-full object-cover"
      />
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
