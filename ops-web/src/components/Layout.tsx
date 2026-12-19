import { NavLink, Outlet, useNavigate } from "react-router";
import { useAppSelector } from "../app/hooks";
import { selectIsOwner, selectUser } from "../features/auth/authSlice";
import { useLogoutMutation } from "../services/api";

const LINKS = [
  { to: "/dashboard", label: "Dashboard", ownerOnly: true },
  { to: "/orders", label: "Orders", ownerOnly: false },
  { to: "/reviews", label: "Reviews", ownerOnly: true },
  { to: "/listing", label: "Listing helper", ownerOnly: true },
  { to: "/referrals", label: "Referrals", ownerOnly: true },
  { to: "/users", label: "Team", ownerOnly: true },
];

export function Layout() {
  const user = useAppSelector(selectUser);
  const isOwner = useAppSelector(selectIsOwner);
  const [logout, { isLoading }] = useLogoutMutation();
  const navigate = useNavigate();

  async function signOut() {
    await logout().unwrap().catch(() => undefined);
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:bg-paper focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="bg-ink text-paper md:sticky md:top-0 md:h-dvh md:border-r md:border-dashed md:border-lime/40">
        <div className="flex items-center justify-between px-4 py-3 md:block md:px-5 md:py-6">
          <p className="font-display text-2xl font-extrabold" style={{ fontStretch: "70%" }}>
            snagzo <span className="text-lime">ops</span>
          </p>
          <button type="button" onClick={signOut} disabled={isLoading} className="text-sm underline underline-offset-4 md:hidden">
            Sign out
          </button>
        </div>
        <nav aria-label="Back office" className="overflow-x-auto md:overflow-visible">
          <ul className="flex gap-1 px-3 pb-3 md:flex-col md:px-3">
            {LINKS.filter((l) => isOwner || !l.ownerOnly).map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 whitespace-nowrap ${isActive ? "bg-lime font-semibold text-ink" : "text-paper/85 hover:bg-paper/10"}`
                  }
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden px-5 pt-6 text-sm text-paper/80 md:block">
          <p className="font-semibold text-paper">{user?.name}</p>
          <p>{user?.role === "OWNER" ? "Owner" : "Packer"}</p>
          <button type="button" onClick={signOut} disabled={isLoading} className="mt-3 underline underline-offset-4">
            Sign out
          </button>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-10">
        <Outlet />
      </main>
    </div>
  );
}
