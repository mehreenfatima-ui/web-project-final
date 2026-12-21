# Image-based destination discovery: the big picture

## What it does
A traveller uploads a picture they found on social media or elsewhere (a lake, a waterfall, a chairlift, a fort...).
The app works out what the picture shows and recommends destinations that offer similar things, with the matching
activities and places.

## The flow (one photo, five steps)
1. **Browser** (`client/src/utils/resizeImage.js`): the photo is shrunk to at most 1280 px. This makes it fast and cheap
   to analyse and removes hidden data in the file, such as the GPS location.
2. **Server receives it** (`POST /api/discover/analyze`): login required, 20 searches per 15 minutes, 5 MB limit,
   and the real file type is checked from the first bytes (a renamed file is refused).
3. **Recognition service** (`server/src/services/imageAnalyzer.js`): THE ONLY PLACE THE API PLUGS IN.
   It returns labels ("Waterfall 0.97", "Mountain 0.91") and, if it knows it, a landmark name ("Baltit Fort").
4. **Understanding** (`server/src/utils/imageLabels.js`, `server/src/services/landmarkMatch.js`):
   the labels become the app's own interests (waterfalls, lakes, chairlifts...) and a landmark is matched to our
   places. This is plain text matching, so it works with any provider.
5. **Matching** (the same engine as the interests bar): destinations are ranked by how many of those interests they
   offer. The visitor can correct what was detected before the results are shown.

```
photo -> resize (browser) -> upload -> checks -> [ RECOGNITION SERVICE ] -> labels/landmark
      -> interests -> destinations with matching activities, locations and a map
```

## The contract for the API (what a provider must return)
```
{ available: true,
  labels:   [ { name: "Waterfall", score: 0.97 }, ... ],      // score between 0 and 1
  landmark: { name: "Baltit Fort", score: 0.85 }  or  null }
```
To add a service: write one function `(buffer, mimeType, { signal }) => contract` in `server/src/services/providers/`
and add it to the `PROVIDERS` list in `imageAnalyzer.js`. Nothing else in the app changes.

## The modes (set IMAGE_PROVIDER in server/.env)
| Value | What happens |
|---|---|
| `none` (default) | No service. After uploading, the visitor picks what they see in the photo, and results still work. |
| `demo` | A fixed example answer (lake, mountain, boat). Shown as "Demo mode". For demonstrating the screens only. |
| `google` | Google Cloud Vision. Needs `GOOGLE_VISION_API_KEY`. |
| `anthropic` | A Claude vision model. Needs `ANTHROPIC_API_KEY`. |

The `google` and `anthropic` adapters follow the providers' published request formats and were tested against
imitated replies. They have NOT been run against the real services yet: test them with a real key first.

## Options to discuss with your teacher
| Option | Good | Watch out |
|---|---|---|
| Google Cloud Vision | Labels AND landmark recognition in one call; widely used and documented | Needs a Google Cloud account and billing; check the current free allowance and price |
| Claude (vision model) | Understands whole scenes, answers in the format you ask for, can use the traveller's context | Pay per image; answers need validation (the app treats them as untrusted text) |
| Azure AI Vision / Amazon Rekognition | Similar label detection | Check current landmark support and pricing |
| Self-hosted open model (for example CLIP) | No per-photo fee; can compare the photo directly with photos of your own destinations | Much more work: a Python service or model hosting, and photos for every destination |
| Manual choice only (no API) | Free, no privacy questions | The visitor does the recognising |

The built version uses the label approach (describe the photo, then match). A later version could compare the photo
with photos of each destination ("similarity search"). Both can live together.

## Privacy and safety already built in
- The photo is looked at once and never stored. Only the answer is used.
- The API key lives only in `server/.env`. It never reaches the browser and never appears in error messages.
- Only logged-in users, a rate limit, a 5 MB limit and a file-signature check protect it from abuse and cost.
- Whatever the service returns is treated as untrusted text: names are cut to a safe length and scores clamped to 0..1.
- A service that is down or slow (20 second limit) never breaks the page: the visitor falls back to choosing by hand.

## Limits to be honest about
- Recognition is a guess. Generic photos (a sky, a close-up) give weak or no results.
- Only the places in the app can be recommended. A famous place we do not list says so, then shows similar places.
- Destinations, activities and prices are still sample data.
- The app's interests are only the 11 in `server/src/utils/interests.js`.

## Questions to ask your teacher
1. Which recognition service is acceptable for the project (cost, account, data leaving the country)?
2. Is a label-and-matching design enough, or must the app compare the photo with destination photos?
3. Is it acceptable to send user photos to a third party, and what must the privacy notice say?
4. How should accuracy be shown in the report (a test set of photos with expected results)?
5. Is a demo/fallback mode acceptable when the service is unavailable?

## Connecting the service later (about 10 minutes)
1. Create the account and an API key. Keep the key private; never put it in the website code or in Git.
2. In `server/.env` set `IMAGE_PROVIDER=google` (or `anthropic`) and the matching key.
3. Restart the server and open Photo search. The banner should say "Photo recognition is on".
4. Try 10 photos you know (a lake, a waterfall, a chairlift, a fort, food, a bazaar) and write down what comes back.
5. Adjust the word list in `server/src/utils/imageLabels.js` where the service uses different words.
