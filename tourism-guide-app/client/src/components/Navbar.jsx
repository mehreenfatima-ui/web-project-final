import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <Link to="/" className="font-bold text-brand text-lg">Tourism Guide</Link>
        <nav className="flex items-center gap-3 text-sm">
          <Link to="/explore" className="font-medium text-gray-700 hover:text-brand">Explore</Link>
          <Link to="/picture-search" className="font-medium text-gray-700 hover:text-brand">Picture search</Link>
          {user && <Link to="/trips" className="font-medium text-gray-700 hover:text-brand">My Trips</Link>}
          {user ? (
            <>
              <span className="hidden sm:inline">Hi, {user.name.split(" ")[0]}</span>
              <button className="btn-outline" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-outline">Log in</Link>
              <Link to="/register" className="btn">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
