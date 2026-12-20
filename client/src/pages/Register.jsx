import { Navigate, useLocation } from "react-router-dom";
import AuthForm from "../components/AuthForm.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function Register() {
  const { user, loading } = useAuth();
  const from = useLocation().state?.from;
  if (loading) return <p className="text-center text-gray-500">Loading...</p>;
  if (user) return <Navigate to={typeof from === "string" && from.startsWith("/") ? from : "/"} replace />;
  return <AuthForm mode="register" />;
}
