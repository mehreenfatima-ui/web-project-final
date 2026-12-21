import { Routes, Route, Outlet } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Contact from "./pages/Contact.jsx";
import Explore from "./pages/Explore.jsx";
import DestinationDetails from "./pages/DestinationDetails.jsx";
import PackageDetails from "./pages/PackageDetails.jsx";
import MyTrips from "./pages/MyTrips.jsx";
import TripDetails from "./pages/TripDetails.jsx";
import TripItinerary from "./pages/TripItinerary.jsx";
import TripVoting from "./pages/TripVoting.jsx";
import JoinTrip from "./pages/JoinTrip.jsx";
import TripExpenses from "./pages/TripExpenses.jsx";
import PhotoSearch from "./pages/PhotoSearch.jsx";
import RequireAuth from "./components/RequireAuth.jsx";

// Footer stays at the bottom of the screen even on short pages
function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/destinations/:slug" element={<DestinationDetails />} />
        <Route path="/packages/:id" element={<PackageDetails />} />
        <Route path="/trips" element={<RequireAuth><MyTrips /></RequireAuth>} />
        <Route path="/trips/:tripId" element={<RequireAuth><TripDetails /></RequireAuth>} />
        <Route path="/trips/:tripId/itinerary" element={<RequireAuth><TripItinerary /></RequireAuth>} />
        <Route path="/trips/:tripId/voting" element={<RequireAuth><TripVoting /></RequireAuth>} />
        <Route path="/join/:code" element={<RequireAuth><JoinTrip /></RequireAuth>} />
        <Route path="/trips/:tripId/expenses" element={<RequireAuth><TripExpenses /></RequireAuth>} />
        <Route path="/discover" element={<RequireAuth><PhotoSearch /></RequireAuth>} />
        <Route path="/trips/:tripId/edit" element={<RequireAuth><PackageDetails /></RequireAuth>} />
        <Route path="/contact" element={<Contact />} />
      </Route>
    </Routes>
  );
}
