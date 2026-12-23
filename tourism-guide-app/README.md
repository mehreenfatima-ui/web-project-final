# Tourism Guide

React (Vite + Tailwind) frontend, Express backend, and a **SQLite database that lives inside this project**
as one file: `server/data/tourism.db`. No MongoDB, no online account, no internet needed for the data.

## What you need
- **Node.js 22.13 or newer** (check with `node -v`). The database uses Node's built-in SQLite, so nothing extra to install.
- Git (optional)

## Setup
Open a terminal **inside the project folder** (the one that contains `client`, `server` and `package.json`; if you unzipped into a
folder that holds ANOTHER `tourism-guide-app` folder, go into that one first with `cd tourism-guide-app`), then:

    npm run install:all        (once; takes a few minutes)
    npm run dev                (starts the backend and the website together)

Website: http://localhost:5173      Backend check: http://localhost:5000/api/health

There is nothing else to set up. The first time the server starts it creates `server/.env` for you with a secret key
(`JWT_SECRET`) and loads the sample data if the database is empty. To change settings later (port, database location),
edit `server/.env`; `server/.env.example` lists the options.

If anything does not work, run `npm run doctor`. It checks Node.js, the installed packages, `.env`, the database, the backend and
the website, and tells you in plain words what to fix.

## If you see "Something went wrong" or "Cannot reach the server"
The page could not get an answer from the backend (the part that holds the data). It is almost never the data itself. In order:
1. Is the backend running? Open http://localhost:5000/api/health . You should see `{"status":"ok", ...}`. If the page does not open,
   the backend is not running: start it with `npm run dev` from the project folder, and read the terminal for a red error.
2. Run `npm run doctor`. It names the problem (packages not installed, port 5000 used by another program, old Node.js...).
3. Are you in the right folder? `npm run dev` only works in the folder that contains `client`, `server` and `package.json`.
4. Port 5000 busy? Close the other terminal that is still running the server (or change `PORT` in `server/.env` and the proxy
   address in `client/vite.config.js`).
5. Still stuck? Copy the red text from the terminal where `npm run dev` runs. It says which request failed and why.

The database file is already included with 8 sample destinations. If it is ever missing or empty,
the server creates it and loads the sample data automatically on start.

## The database
- File: `server/data/tourism.db` (open it with the free "DB Browser for SQLite" or the VS Code "SQLite Viewer" extension)
- Tables: users, messages, destinations, places, packages, trips, trip_members, trip_choices,
  itineraries, itinerary_days, itinerary_items, trip_invites, votes, ballots, vote_results, expenses, user_interests
- Table definitions: `server/src/db/database.js`
- Sample data: `server/src/seed/seedData.js` and `packageData.js`

Reset the sample destinations, places and packages (users and messages are kept):

    npm run seed          (refuses to run if saved trips exist, so you never lose them by accident)
    npm run seed:force    (same, but deletes the saved trips too)

Back up or share your data: copy `server/data/tourism.db`.
To start completely fresh: stop the server, delete `server/data/tourism.db`, start again.

The file holds user accounts (passwords are stored as hashes). `.gitignore` keeps it out of Git by default.
Delete that line in `.gitignore` if you want to commit the database.

## What works
- Register, log in, stay logged in after refresh
- Home page with picture and quotes, footer, Contact page (messages saved in the database)
- Explore: search, filter, map; 8 destinations
- Destination page: hotels, restaurants, transport, activities (3 each), 3-day and 5-day packages
- Package page: choose a hotel, restaurant and transport (1 of 3 each) and activities; the price updates from the server.
  Defaults: 2 members, PKR 40,000 balance.

- **Trips (Step 3):** a logged-in user saves a customized package as a trip (name, start date, members, balance and the
  chosen hotel, restaurant, transport and activities), sees all trips under **My Trips**, opens a trip with its cost
  breakdown, edits it or deletes it. Only people on a trip can open it; only the owner can change or delete it.
  Defaults: 2 members, PKR 40,000.

- **Activities (Step 3b):** every destination has 6 activities, 3 indoor and 3 outdoor. Choose any mix when you customize a
  package (filter buttons: All / Indoor / Outdoor).
- **Day-by-day itinerary (Step 3b):** open a trip, press **Open itinerary**. Day 1, Day 2, Day 3... each list every plan with
  exact times (breakfast, activities, lunch, rest, sunset, dinner, night walk), shown one day at a time or all days together.
  Pace: Relaxed or Max fun.
- **Dynamic adjustment:** the owner sets each day's weather (Sunny / Cloudy / Rain). On a rainy day the outdoor plans are flagged;
  **Switch to indoor plans** replaces them with the cheapest indoor activities and indoor versions of the walks, and the trip
  cost updates. **Swap activity** changes any activity by hand. **Restore** brings the original plan back exactly.
  The weather is set by hand for now; a live forecast can be connected later.

- **Group voting (Step 4):** the owner creates an invite link (trip page > Group voting). Friends open it, log in and join
  (up to the trip's number of members). Everyone votes: one hotel, one restaurant, one vehicle, and any activities.
  Each member presses **Submit my votes**. When the LAST member submits, the package updates to the group's winners
  (most votes; ties go to the cheaper option; activities fill the available slots). The owner can also
  **Apply votes now** if someone will not vote. Results refresh every few seconds.
- **Over budget:** if the voted package costs more than the group balance, a panel offers three ways out:
  (1) raise the balance, (2) let the system fit the package (it gives up the least popular choices first), or
  (3) swap options by hand. Only the owner can apply changes; every member can see the proposal.

- **Paste an invite link (Step 5):** the Home page and My Trips have a box: "Got an invite link from a friend?". Paste the whole
  link (or just its 8-character code) and you land on the trip's join page, then on its voting page. If you are not logged in you are
  asked to sign up or log in first and then come straight back.
- **Shared expense manager (Step 5):** open a trip > **Open expense manager**. The package cost is divided equally between all
  travellers. Add extra costs (subject, amount, type, who paid, date) such as medicine, food or souvenirs; each is divided equally too.
  The page ends with the final share per person (package share + extras share), what each person has paid, and **Who pays whom**
  for the extras. Everything is in whole rupees and always adds up exactly (if an amount does not divide evenly, one or two people
  pay 1 rupee more). Travellers who have not joined yet are counted in the split. Any member can add; the person who added an
  expense, or the owner, can delete it.

- **Interests and recommendations (Step 6):** the Home page and Explore have a bar "What do you love?" with chips such as Mountains,
  Lakes, Waterfalls, Hiking, Chairlifts, Boating, Scenic viewpoints, Jeep adventures, Heritage, Local food and Shopping. The number
  on each chip is how many destinations offer it. Pick any and destinations are recommended best fit first. Each card shows how many of your
  interests it matches and exactly which activities and places match (for example Swat: chairlift at Malam Jabba, Jarogo Waterfall hike),
  plus a map of those places on Explore. Matching activities are also marked "Matches your interests" on destination and package pages.
  Choices are remembered in your browser; when logged in they are saved to your account.
  Every destination is matched through its activities (each activity is tagged with interests in `server/src/seed/interestData.js`)
  and through its own tags (Mountains, Lakes, Heritage).
- **Waterfalls:** four real waterfalls were added as activities: Jarogo (Swat), Manthokha (Skardu), Kiwai (Naran Kaghan), Kutton (Neelum Valley).

- **Picture search (free AI, no key):** open **Picture search** in the menu (or the box on the Home page). Choose, drag in or paste
  (Ctrl+V) a picture from Instagram, TikTok, Pinterest or anywhere else. You get an instant quick guess from colours and shapes. Then
  (with your permission, once) a free AI vision model, which runs inside your browser, looks at the picture properly: it finds the
  interests it shows (lakes, mountains, waterfalls, hiking, boating, chairlifts, viewpoints, adventure, heritage, food, shopping),
  tells when a picture is not a place at all (a selfie, a screenshot), and finds the destinations that LOOK like it ("Looks like your
  picture: the closest match"). The destinations come with their activities, packages and a map; tap any interest to correct the result.
  The picture is never uploaded and no key or account is needed. See "How picture search works" below.
- **Maps in every planning step:** the map now follows you through planning, always zoomed in on the destination city.
  *Package page:* a map in the side panel marks the city centre and the hotel, restaurant and activities you have chosen, and moves
  as you change your choices (tick "Show other options" to compare where the alternatives are).
  *Trip page:* a map of the trip's chosen places.
  *Itinerary:* every day has its own map ("Map and route for Day N") with the places numbered in the order you visit them, a dashed
  route line, and a numbered list under the map. Breakfast, check-in and the afternoon rest are at your hotel, lunch and dinner at your
  restaurant, and each activity at its own place. Rainy-day swaps and forecast changes update the map too.
  *Destination, Explore, Recommendations, Picture search:* pins show a letter by kind (H hotel, R restaurant, A activity, star = city
  centre), and clicking a destination pin offers a link to its page.

- **Live weather forecast (Open-Meteo, no key):** on a trip's itinerary page, the **Weather forecast** box shows the forecast for each
  day of the trip (conditions, temperatures, chance of rain). The owner presses **Use the forecast for my trip** and the itinerary's weather
  is filled in for every day; with the tick box on, outdoor plans on rainy days are switched to indoor ones, and plans that were switched
  for rain that no longer comes are put back. The forecast reaches about 16 days ahead; later days say when their forecast opens.
  A day counts as rain when the weather code means rain, snow, showers or a storm, or when both the chance (60% or more) and the amount
  (1 mm or more) are high (see `TUNING` in `server/src/utils/weather.js`). Setting weather by hand still works.
- **Nearby places on the map (OpenStreetMap, no key):** the map on every destination page shows our hand-picked places as pins. Buttons
  below it add **Hotels**, **Restaurants** and **Sights** that OpenStreetMap lists within 2, 5, 10 or 20 km, as coloured dots with a list
  (distance, stars, cuisine, opening hours, phone, website). Places we already list are marked "In our packages".

Prices are sample estimates. Hotel, restaurant and transport names are realistic examples, not verified businesses.
Map tiles (OpenStreetMap) and destination photos (Unsplash) still need internet.

## How the maps work (and their limits)
All maps use Leaflet with the free OpenStreetMap map tiles, so the map is always the current street map (it needs an internet connection;
without one you will see the pins on a grey background). Positions come from our own database: every hotel, restaurant and activity has a
latitude and longitude (`places.lat`, `places.lng`) and so does every destination. Transport has no position on purpose.
- To add a place to the maps, give it `lat` and `lng` in `server/src/seed/seedData.js` (look the position up on openstreetmap.org: right-click the spot, "Show address").
- Free-time slots (for example "Free exploring") and transport have no fixed place, so they are listed as "not on the map" instead of being given an invented position.
- The dashed route line joins the day's places in order with straight lines. It is a picture of the order of the day, not driving directions or a driving time.
- The public OpenStreetMap tile server is meant for light use (a student project is fine). For a busy public site use a tile provider and put its address in `client/src/components/MapView.jsx`.
- The colours and letters of the pins are in one place (`KIND` in `client/src/components/MapView.jsx`).

## How the weather and nearby-places features work (and their rules)
Both use free public services that need no key and no account. Only a destination's coordinates are ever sent: no names, accounts or
trips. Because the services are free, the app is polite to them, and you must keep these rules:
- **Weather (Open-Meteo, https://open-meteo.com):** free for non-commercial use (a student or portfolio project is fine; a site with ads or
  paid plans needs their paid plan) and the credit line "Weather data by Open-Meteo.com" must stay visible (it is on the itinerary page).
  Forecasts are saved for 3 hours in the table `weather_cache`, so one destination is asked about at most every few hours.
- **Nearby places (OpenStreetMap Overpass):** the public server is run by volunteers. The app sends at most one request per 1.1 seconds,
  never the same request twice at once, saves answers for 7 days in the table `nearby_cache`, identifies itself with a User-Agent
  (set `CONTACT_EMAIL` in `server/.env` so they can reach you), and visitors are limited to 30 searches a minute. The data is
  OpenStreetMap's (ODbL licence), so the credit "OpenStreetMap contributors" must stay visible (it is under the map).
- If a service cannot be reached, the app shows the last saved copy (marked as older) or a clear message; nothing else stops working.
- Limits: OpenStreetMap is edited by volunteers, so some areas have few or no hotels and restaurants listed, and it rarely has ratings or
  photos. Check a few of your destinations. A forecast cannot know about road closures or landslides.
- To use your own copy of these services, set `OPEN_METEO_URL` or `OVERPASS_URL` in `server/.env`.

## How picture search works (and its limits)
There are two steps, and both run inside the visitor's browser. The picture is never uploaded anywhere.

**Step 1, the quick guess (instant, nothing to download).** A small program measures colours, where the sky ends, how bumpy the skyline is
and how many straight lines there are (`client/src/utils/pictureAnalysis.js`). It can guess mountains, lakes, waterfalls, heritage
buildings, food and busy markets. It is only a guess: for example, a white-walled temple under blue sky can look like snowy mountains.
It is also the safety net: if the AI model cannot run, this result stays.

**Step 2, the AI model (accurate; one-time download).** The first time, the page offers to download a free open-source vision model
(CLIP, run with the library Transformers.js from `@huggingface/transformers`). It is about 154 MB, comes from huggingface.co, and the
browser keeps it, so later pictures are quick. Nothing is downloaded until the visitor presses the button. The model understands pictures
AND sentences, so the page asks it how well the picture matches short sentences:
- for each interest, a few sentences such as "a calm lake" or "a waterfall" (`client/src/utils/visualConcepts.js`);
- for each destination, 4 or 5 sentences describing what it looks like, such as "an old stone fort on a hillside above a valley"
  (`server/src/seed/visualProfiles.js`, sent to the page by `GET /api/visual-profiles`);
- "not a place" sentences ("a person taking a selfie", "a screenshot of text") so that selfies and screenshots find nothing.
The interests are the best matches plus any almost as good; the destinations that look like the picture are the closest matches
(at most 3). The recommendations then rank destinations by the interests, with the look-alikes added (`picks` in
`GET /api/recommendations?interests=...&picks=hunza-valley,skardu`). The page says which result is a quick guess and which is the AI's.

**Improving the AI results (no coding needed beyond editing text):**
- Edit the sentences in `server/src/seed/visualProfiles.js` (what each destination looks like) and `client/src/utils/visualConcepts.js`
  (what each interest looks like). Describe what is VISIBLE, and keep each interest's sentences about that interest only (do not write
  "a mountain lake" under lakes: a photo of a lake with mountains must be allowed to match both).
- Open **Show how the AI scored this picture** under a result to see every interest's match and which description each destination
  matched. The numbers that decide the outcome are in `TUNING` in `client/src/utils/clipScoring.js`.
- Honest limits: the model is small and general. It is good at scenery, buildings and food, weaker at telling very similar mountain
  valleys apart, and it cannot know a place by name unless the place looks distinctive. Results are a helpful guess, which is why the
  visitor can always tap interests to correct them.

**If it does not work:**
- The page or the terminal shows `Failed to resolve import "@huggingface/transformers"`: the new package is not installed yet. Run
  `npm run install:all` once, then `npm run dev`. (`npm run doctor` also lists missing packages.)
- "The AI model could not load": the browser must be online the first time to download the model from huggingface.co (check VPN or
  firewall). Pressing **Try again** retries; the quick guess is shown meanwhile.
- A very old browser may not support the model. Recent Chrome, Edge, Firefox and Safari do.
- If your site uses a strict Content-Security-Policy, it must allow huggingface.co (model files) and cdn.jsdelivr.net (the engine's runtime).

## Optional photos
Copy `client/.env.example` to `client/.env` and add a free Unsplash key. Or save your own photos in
`client/public/images/` and put the path in `image` for any item.
Your own hero photo: save it as `client/public/images/hero.jpg`.

## API
    POST /api/auth/register   POST /api/auth/login   GET /api/auth/me
    POST /api/contact
    GET  /api/destinations?q=&tag=     GET /api/destinations/:slug     GET /api/destinations/:slug/nearby?kind=hotel|restaurant|sight&radius=5000
    GET  /api/packages/:id             POST /api/packages/:id/quote
    GET /api/trips/:id/itinerary   GET .../itinerary/forecast   POST .../itinerary/forecast/apply {adjust}   PUT .../itinerary/pace   PUT .../itinerary/days/:day   POST .../itinerary/days/:day/adjust
    POST .../itinerary/days/:day/restore   POST .../itinerary/items/:itemId/swap   POST .../itinerary/items/:itemId/restore
    GET/POST /api/trips/:id/invite   GET /api/invites/:code   POST /api/invites/:code/join
    GET /api/trips/:id/voting   POST .../votes   POST .../votes/submit   POST .../votes/reopen   POST .../votes/apply
    GET /api/trips/:id/budget/fit   PUT .../budget   PUT .../choices
    GET /api/visual-profiles   (what each destination looks like: used by the AI picture search)
    GET /api/interests   GET /api/recommendations?interests=lakes,waterfalls   GET/PUT /api/me/preferences
    GET /api/trips/:id/expenses   POST /api/trips/:id/expenses   DELETE /api/trips/:id/expenses/:expenseId
    POST /api/trips   GET /api/trips   GET /api/trips/:id   PUT /api/trips/:id   DELETE /api/trips/:id   (login required)

## Folders
    server/src/db           database.js (tables), mappers.js
    server/src/controllers  the logic (auth, contact, destinations, packages)
    server/src/routes       URL -> controller
    server/src/middleware   protect (login check), error handling
    server/src/seed         sample data and loader
    server/src/utils        weather.js + forecastStore.js (live forecast), overpass.js + nearbyStore.js (nearby places), pricing rules
    server/data             tourism.db (the database)
    client/src              pages, components, context, services; utils/pictureAnalysis.js + picture.js (quick guess), clipClient.js + clip.worker.js + clipScoring.js + visualConcepts.js (AI model)
