import { Router } from "express";
import { createTrip, listTrips, getTrip, updateTrip, deleteTrip } from "../controllers/tripController.js";
import {
  getItinerary, setPace, setWeather, adjustDay, restoreDay, swapItem, restoreItem,
  getForecast, applyForecast,
} from "../controllers/itineraryController.js";
import { getInvite, createInvite } from "../controllers/inviteController.js";
import {
  getVoting, castVote, submitBallot, reopenBallot, applyVotes, getFit, setBudget, setChoices,
} from "../controllers/votingController.js";
import { getExpenses, addExpense, deleteExpense } from "../controllers/expenseController.js";
import { protect } from "../middleware/auth.js";

const router = Router();
router.use(protect); // every trip route needs a logged-in user

router.post("/", createTrip);      // POST   /api/trips
router.get("/", listTrips);        // GET    /api/trips
router.get("/:id", getTrip);       // GET    /api/trips/:id
router.put("/:id", updateTrip);    // PUT    /api/trips/:id
router.delete("/:id", deleteTrip); // DELETE /api/trips/:id

// Day-by-day itinerary
router.get("/:id/itinerary", getItinerary);                          // GET  /api/trips/:id/itinerary
router.put("/:id/itinerary/pace", setPace);                          // PUT  .../pace
router.get("/:id/itinerary/forecast", getForecast);                  // GET  .../forecast  (live weather forecast for the trip dates)
router.post("/:id/itinerary/forecast/apply", applyForecast);         // POST .../forecast/apply  { adjust }
router.put("/:id/itinerary/days/:day", setWeather);                  // PUT  .../days/2   { weather }
router.post("/:id/itinerary/days/:day/adjust", adjustDay);           // POST .../days/2/adjust  (rain: outdoor -> indoor)
router.post("/:id/itinerary/days/:day/restore", restoreDay);         // POST .../days/2/restore
router.post("/:id/itinerary/items/:itemId/swap", swapItem);          // POST .../items/9/swap  { placeId }
router.post("/:id/itinerary/items/:itemId/restore", restoreItem);    // POST .../items/9/restore

// Invite friends
router.get("/:id/invite", getInvite);                 // GET  /api/trips/:id/invite   (owner)
router.post("/:id/invite", createInvite);             // POST /api/trips/:id/invite   (owner) new link

// Group voting
router.get("/:id/voting", getVoting);                 // GET  /api/trips/:id/voting
router.post("/:id/votes", castVote);                  // POST .../votes          { placeId }  add / remove my vote
router.post("/:id/votes/submit", submitBallot);       // POST .../votes/submit   I am done
router.post("/:id/votes/reopen", reopenBallot);       // POST .../votes/reopen   edit my votes
router.post("/:id/votes/apply", applyVotes);          // POST .../votes/apply    (owner) apply votes so far

// Budget
router.get("/:id/budget/fit", getFit);                // GET  .../budget/fit     cheaper package that fits the balance
router.put("/:id/budget", setBudget);                 // PUT  .../budget         (owner) { budget }
router.put("/:id/choices", setChoices);               // PUT  .../choices        (owner) swap hotel / restaurant / ...

// Shared expenses
router.get("/:id/expenses", getExpenses);                       // GET    /api/trips/:id/expenses
router.post("/:id/expenses", addExpense);                       // POST   /api/trips/:id/expenses
router.delete("/:id/expenses/:expenseId", deleteExpense);       // DELETE /api/trips/:id/expenses/:expenseId

export default router;
