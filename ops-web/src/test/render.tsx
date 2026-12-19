import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/router";
import { makeStore, type RootState } from "../app/store";
import type { User } from "../services/types";

export function signedInAs(user: User): Partial<RootState> {
  return { auth: { status: "signedIn", accessToken: "token-1", user } };
}

/** Renders the real routes at a path, with a fresh store. */
export function renderApp(path: string, preloaded?: Partial<RootState>) {
  const store = makeStore(preloaded);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(<Provider store={store}><RouterProvider router={router} /></Provider>);
  return { store, router, ...view };
}

export function renderWithStore(ui: ReactNode, preloaded?: Partial<RootState>) {
  const store = makeStore(preloaded);
  return { store, ...render(<Provider store={store}>{ui}</Provider>) };
}
