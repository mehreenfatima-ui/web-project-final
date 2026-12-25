# Tourism Guide

React (Vite + Tailwind) frontend, Express backend, and a **SQLite database that lives inside this project**
as one file: `server/data/tourism.db`. No MongoDB, no online account, no internet needed for the data.

## What you need
- **Node.js 22.13 or newer** (check with `node -v`). The database uses Node's built-in SQLite, so nothing extra to install.
- Git (optional)

## Setup
    npm run install:all
    copy server\.env.example server\.env       (Windows)   |   cp server/.env.example server/.env
    open server/.env and set JWT_SECRET (see the comment in that file for a command that makes one)
    npm run dev

Website: http://localhost:5173      API check: http://localhost:5000/api/health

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

- **Photo search (Step 7, the last feature):** upload a picture from social media or anywhere; the app works out what it shows and
  recommends similar destinations with the matching activities and a map. The photo is resized in your browser (this removes its GPS
  location), looked at once and never stored. The recognition API is a single plug-in point (`IMAGE_PROVIDER` in `server/.env`):
  `none` (default: you pick what you see in the photo), `demo` (fixed example), `google`, or `anthropic`. See `docs/IMAGE_DISCOVERY.md`
  for the full picture, the options to discuss with your teacher, and how to connect a service later.

Prices are sample estimates. Hotel, restaurant and transport names are realistic examples, not verified businesses.
Map tiles (OpenStreetMap) and destination photos (Unsplash) still need internet.

## Optional photos
Copy `client/.env.example` to `client/.env` and add a free Unsplash key. Or save your own photos in
`client/public/images/` and put the path in `image` for any item.
Your own hero photo: save it as `client/public/images/hero.jpg`.

## API
    POST /api/auth/register   POST /api/auth/login   GET /api/auth/me
    POST /api/contact
    GET  /api/destinations?q=&tag=     GET /api/destinations/:slug
    GET  /api/packages/:id             POST /api/packages/:id/quote
    GET /api/trips/:id/itinerary   PUT .../itinerary/pace   PUT .../itinerary/days/:day   POST .../itinerary/days/:day/adjust
    POST .../itinerary/days/:day/restore   POST .../itinerary/items/:itemId/swap   POST .../itinerary/items/:itemId/restore
    GET/POST /api/trips/:id/invite   GET /api/invites/:code   POST /api/invites/:code/join
    GET /api/trips/:id/voting   POST .../votes   POST .../votes/submit   POST .../votes/reopen   POST .../votes/apply
    GET /api/trips/:id/budget/fit   PUT .../budget   PUT .../choices
    GET /api/discover/status   POST /api/discover/analyze  (body = the image; login required)
    GET /api/interests   GET /api/recommendations?interests=lakes,waterfalls   GET/PUT /api/me/preferences
    GET /api/trips/:id/expenses   POST /api/trips/:id/expenses   DELETE /api/trips/:id/expenses/:expenseId
    POST /api/trips   GET /api/trips   GET /api/trips/:id   PUT /api/trips/:id   DELETE /api/trips/:id   (login required)

## Folders
    server/src/db           database.js (tables), mappers.js
    server/src/controllers  the logic (auth, contact, destinations, packages)
    server/src/routes       URL -> controller
    server/src/middleware   protect (login check), error handling
    server/src/seed         sample data and loader
    server/src/utils        pricing rules
    server/data             tourism.db (the database)
    client/src              pages, components, context, services
