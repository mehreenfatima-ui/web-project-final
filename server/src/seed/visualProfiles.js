// What does each destination LOOK like? These short descriptions are what the picture search compares a visitor's photo with
// (the AI model understands text and pictures, so "a photo of <this sentence>" is matched against the photo).
// Tips for writing good ones:
//  - describe what you SEE (shapes, colours, buildings, landscape), not facts or names the model cannot see
//  - one idea per sentence, about 5 to 15 words, 3 to 6 sentences per destination
//  - after changing this file, restart the server; no database change is needed
// A destination without an entry here gets a description made from its own name, region and tags.
export const VISUAL_PROFILES = {
  "hunza-valley": [
    "terraced fields and apricot orchards in a high mountain valley",
    "an old stone fort on a hillside above a valley in the Karakoram",
    "a turquoise lake between steep barren mountains",
    "a snow-capped peak rising above green orchards",
    "a village of flat-roofed stone houses in high mountains",
  ],
  "swat-valley": [
    "a wide green river valley with pine forests",
    "a fast clear river flowing through a green valley with hotels on the bank",
    "a chairlift going up a pine-covered hill",
    "a mountain lake surrounded by forest and snowy peaks",
    "a waterfall in a green forested mountain",
  ],
  "naran-kaghan": [
    "a deep blue alpine lake under high snowy peaks",
    "a green plateau meadow with wildflowers and mountains behind",
    "a high mountain pass road with snow beside it",
    "a jeep driving on a rough track to a mountain lake",
    "a rushing river in a narrow mountain valley",
  ],
  "lahore-fort-area": [
    "a red sandstone Mughal fort with large arched gates",
    "a grand red mosque with white marble domes and tall minarets",
    "narrow lanes and old brick houses in a walled city",
    "a busy food street at night with grills and people eating",
    "a crowded bazaar with handicrafts and fabrics",
  ],
  "skardu": [
    "a small blue lake with a lodge among rocky mountains",
    "an old wooden and stone fort in a mountain valley",
    "a vast high plateau of grass and wildflowers with snow peaks",
    "a jeep on a mountain track across a high plateau",
    "a waterfall falling down a rocky mountainside",
  ],
  "murree": [
    "a hill station with tall pine trees and a busy promenade street",
    "a cable car or chairlift above a pine forest",
    "a misty forest walking path among tall pine trees",
    "old colonial-style buildings and a shopping street on a hill",
  ],
  "neelum-valley": [
    "a turquoise river flowing through a green mountain valley",
    "wooden village houses on steep green mountain slopes",
    "a cable car crossing a river valley",
    "small boats on a river bank with green hills behind",
    "a waterfall in a green mountain valley",
  ],
  "chitral": [
    "a mountain town beneath a huge snow peak",
    "a historic fort and a mosque with a white dome beside a river",
    "people in colourful traditional dress and embroidered headdresses in a mountain village",
    "a rocky river valley with orchards and dry mountains",
  ],
};
