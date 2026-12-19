import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, type RouteObject } from "react-router";
import { useAppSelector } from "./hooks";
import { selectIsOwner } from "../features/auth/authSlice";
import { Layout } from "../components/Layout";
import { RequireAuth } from "../components/RequireAuth";
import { ListingPage } from "../pages/ListingPage";
import { LoginPage } from "../pages/LoginPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { OrderPage } from "../pages/OrderPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ReferralsPage } from "../pages/ReferralsPage";
import { ReviewsPage } from "../pages/ReviewsPage";
import { UsersPage } from "../pages/UsersPage";
import { Loading } from "../components/ui";

// The chart library is the largest dependency; only the owner's dashboard loads it.
const DashboardPage = lazy(() => import("../pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));

function Home() {
  return <Navigate to={useAppSelector(selectIsOwner) ? "/dashboard" : "/orders"} replace />;
}

const owner = (page: ReactNode) => (
  <RequireAuth ownerOnly>
    <Suspense fallback={<Loading />}>{page}</Suspense>
  </RequireAuth>
);

export const routes: RouteObject[] = [
  { path: "/login", element: <LoginPage /> },
  {
    element: <RequireAuth><Layout /></RequireAuth>,
    children: [
      { index: true, element: <Home /> },
      { path: "dashboard", element: owner(<DashboardPage />) },
      { path: "orders", element: <OrdersPage /> },
      { path: "orders/:id", element: <OrderPage /> },
      { path: "reviews", element: owner(<ReviewsPage />) },
      { path: "listing", element: owner(<ListingPage />) },
      { path: "referrals", element: owner(<ReferralsPage />) },
      { path: "users", element: owner(<UsersPage />) },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
