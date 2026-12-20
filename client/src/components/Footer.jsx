import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { siteConfig } from "../config/site.js";

const linkCls = "text-white/85 hover:text-white underline-offset-4 hover:underline";

export default function Footer() {
  const { user } = useAuth();
  const socials = Object.entries(siteConfig.socials).filter(([, url]) => url);

  return (
    <footer className="bg-brand-dark text-white mt-10">
      <div className="max-w-6xl mx-auto px-4 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-bold text-lg">{siteConfig.name}</p>
          <p className="text-sm text-white/85 mt-2">{siteConfig.tagline}</p>
          {socials.length > 0 && (
            <ul className="flex flex-wrap gap-3 mt-4 text-sm">
              {socials.map(([name, url]) => (
                <li key={name}>
                  <a className={linkCls} href={url} target="_blank" rel="noreferrer">{name}</a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label="Explore">
          <h2 className="font-semibold mb-3">Explore</h2>
          <ul className="flex flex-col gap-2 text-sm">
            <li><Link className={linkCls} to="/">Home</Link></li>
            <li><Link className={linkCls} to="/explore">Explore destinations</Link></li>
            <li><Link className={linkCls} to="/contact">Contact us</Link></li>
          </ul>
        </nav>

        <nav aria-label="Account">
          <h2 className="font-semibold mb-3">Account</h2>
          {user ? (
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-white/85">Signed in as {user.name}</p>
              <Link className={linkCls} to="/trips">My trips</Link>
            </div>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              <li><Link className={linkCls} to="/login">Log in</Link></li>
              <li><Link className={linkCls} to="/register">Sign up</Link></li>
            </ul>
          )}
        </nav>

        <div>
          <h2 className="font-semibold mb-3">Need help?</h2>
          <ul className="flex flex-col gap-2 text-sm text-white/85">
            <li><Link className={linkCls} to="/contact">Send us a message</Link></li>
            <li>Email: <a className={linkCls} href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a></li>
            <li>Phone: <a className={linkCls} href={`tel:${siteConfig.phone.replace(/\s/g, "")}`}>{siteConfig.phone}</a></li>
            <li>{siteConfig.hours}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/20">
        <p className="max-w-6xl mx-auto px-4 py-4 text-sm text-white/80">
          &copy; {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
