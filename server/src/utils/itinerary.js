// Builds a timed day-by-day plan from what the group chose (hotel, restaurant, activities).
// Every item has a setting ("indoor" or "outdoor") so the plan can adapt to rain.

export const toMin = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

// Generic plan items that are not a chosen activity. `rain` is what replaces them on a rainy day.
export const FILLERS = {
  explore: { title: "Free time to explore on your own", kind: "fun", setting: "outdoor", location: "Around your hotel",
             rain: { title: "Rest and tea at the hotel", kind: "free", setting: "indoor", location: "Your hotel" } },
  sunrise: { title: "Sunrise photo walk", kind: "fun", setting: "outdoor", location: "Around your hotel",
             rain: { title: "Slow morning with hot tea", kind: "free", setting: "indoor", location: "Your hotel" } },
  sunset:  { title: "Sunset viewpoint stop", kind: "fun", setting: "outdoor", location: "Nearest viewpoint",
             rain: { title: "Cafe and tea break", kind: "fun", setting: "indoor", location: "A local cafe" } },
  night:   { title: "Night walk and stargazing", kind: "fun", setting: "outdoor", location: "Around your hotel",
             rain: { title: "Indoor games and tea evening", kind: "fun", setting: "indoor", location: "Your hotel" } },
  souvenir:{ title: "Souvenir shopping at the local bazaar", kind: "fun", setting: "indoor", location: "Main bazaar" },
};

// Slot templates. type: slot = holds a chosen activity | filler | meal | rest | stay
const REGULAR = [
  { start: "06:00", end: "07:00", type: "filler", key: "sunrise", bonus: true },
  { start: "07:30", end: "08:30", type: "meal", key: "breakfast" },
  { start: "09:00", end: "12:00", type: "slot", key: "am" },
  { start: "13:00", end: "14:00", type: "meal", key: "lunch" },
  { start: "14:00", end: "15:00", type: "rest", key: "rest" },
  { start: "15:00", end: "17:30", type: "slot", key: "pm" },
  { start: "17:30", end: "18:30", type: "filler", key: "sunset", bonus: true },
  { start: "19:30", end: "20:30", type: "meal", key: "dinner" },
  { start: "20:30", end: "22:00", type: "filler", key: "night" },
];
const LAST = [
  { start: "06:30", end: "07:30", type: "filler", key: "sunrise", bonus: true },
  { start: "08:00", end: "09:00", type: "meal", key: "breakfast" },
  { start: "09:30", end: "12:00", type: "slot", key: "am" },
  { start: "12:00", end: "13:00", type: "filler", key: "souvenir" },
  { start: "13:00", end: "14:00", type: "meal", key: "lunch" },
  { start: "14:00", end: "14:30", type: "stay", key: "out" },
];
const CHECK_IN = { start: "07:00", end: "07:30", type: "stay", key: "in" };

const MEAL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };

// hotel / restaurant: place objects or null.  activities: chosen activity places.
// pace "max" keeps the bonus slots, "relaxed" drops them.
export function generateItems({ days, pace, hotel, restaurant, activities }) {
  // 1. lay out each day's slots
  const plan = [];
  for (let day = 1; day <= days; day++) {
    let specs = (day === days && days > 1 ? LAST : REGULAR).map((s) => ({ ...s, day }));
    // Day 1 of a longer trip starts with arriving and checking in, so there is no sunrise walk before it
    if (day === 1 && days > 1) specs = [{ ...CHECK_IN, day }, ...specs.filter((s) => s.key !== "sunrise")];
    if (days === 1) specs = specs.filter((s) => s.type !== "stay");
    if (pace === "relaxed") specs = specs.filter((s) => !s.bonus);
    plan.push(specs);
  }

  // 2. give chosen activities to the free slots: one per morning first, then afternoons,
  //    outdoor ones preferred in the morning and indoor ones in the afternoon
  const byId = (a, b) => a.id - b.id;
  const outdoor = activities.filter((a) => a.setting !== "indoor").sort(byId);
  const indoor = activities.filter((a) => a.setting === "indoor").sort(byId);
  const slots = (key) => plan.flat().filter((s) => s.type === "slot" && s.key === key);
  const fill = (list, first, second) => {
    for (const s of list) s.place = first.shift() ?? second.shift() ?? null;
  };
  fill(slots("am"), outdoor, indoor);
  fill(slots("pm"), indoor, outdoor);

  // 3. turn slots into items
  const items = [];
  plan.forEach((specs) => {
    specs.sort((a, b) => toMin(a.start) - toMin(b.start));
    specs.forEach((s, position) => {
      const base = { day: s.day, position, start: s.start, end: s.end, bonus: s.bonus ? 1 : 0, placeId: null };
      if (s.type === "meal") {
        const spot = s.key === "breakfast" ? hotel : restaurant;
        items.push({ ...base, kind: "meal", ref: `meal:${s.key}`, setting: null,
          title: spot ? `${MEAL[s.key]} at ${spot.name}` : `${MEAL[s.key]}${s.key === "breakfast" ? " at your hotel" : ""}`,
          location: spot?.location ?? null });
      } else if (s.type === "rest") {
        items.push({ ...base, kind: "free", ref: "rest", setting: null, title: "Rest at the hotel", location: hotel?.location ?? "Your hotel" });
      } else if (s.type === "stay") {
        items.push({ ...base, kind: "stay", ref: `stay:${s.key}`, setting: null,
          title: `${s.key === "in" ? "Arrive, check in and freshen up" : "Check out and depart"}${hotel ? ` · ${hotel.name}` : ""}`,
          location: hotel?.location ?? null });
      } else if (s.type === "slot" && s.place) {
        items.push({ ...base, kind: "activity", ref: `slot:${s.key}`, placeId: s.place.id, setting: s.place.setting ?? "outdoor",
          title: s.place.name, location: s.place.location });
      } else {
        const key = s.type === "slot" ? "explore" : s.key; // an empty activity slot becomes free exploring
        const f = FILLERS[key];
        items.push({ ...base, kind: f.kind, ref: `filler:${key}`, setting: f.setting, title: f.title, location: f.location });
      }
    });
  });
  return items;
}
