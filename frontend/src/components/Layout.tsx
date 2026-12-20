import { Camera, HandHeart, Images, Shirt, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useSession } from "../lib/session";

/** Top bar on desktop, bottom tab bar on phones (NFR04). Icon-first navigation (NFR06). */
export function Layout() {
  const { me } = useSession();
  const links = [
    { to: "/", icon: Camera, label: "Ask", end: true },
    { to: "/my", icon: Images, label: "My outfits" },
    { to: "/advise", icon: HandHeart, label: "Advise" },
    { to: "/profile", icon: UserRound, label: "Profile" },
  ];
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Shirt size={24} /> <span>Outfit Advice</span>
        </div>
        <nav className="nav">
          {links.map(({ to, icon: Icon, label, end }) => (
            <NavLink key={to} to={to} end={end} className="nav-link" title={label} aria-label={label}>
              <Icon size={22} />
              <span className="nav-label">{label}</span>
              {to === "/advise" && me?.available && <span className="dot-online" aria-hidden />}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
