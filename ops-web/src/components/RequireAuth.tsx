import { useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAppSelector } from "../app/hooks";
import { selectAuthStatus, selectIsOwner } from "../features/auth/authSlice";
import { useRestoreSessionMutation } from "../services/api";
import { Loading } from "./ui";

/** Restores the session from the refresh cookie on first load, then guards the page. */
export function RequireAuth({ children, ownerOnly = false }: { children: ReactNode; ownerOnly?: boolean }) {
  const status = useAppSelector(selectAuthStatus);
  const isOwner = useAppSelector(selectIsOwner);
  const location = useLocation();
  const [restore] = useRestoreSessionMutation();

  useEffect(() => {
    if (status === "unknown") void restore();
  }, [status, restore]);

  if (status === "unknown") return <Loading label="Checking your session" />;
  if (status === "signedOut") return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (ownerOnly && !isOwner) return <Navigate to="/orders" replace />;
  return children;
}
