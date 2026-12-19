import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { TokenResponse, User } from "../../services/types";

/**
 * The access token lives only in memory (never localStorage), so a script injected into the page cannot read
 * it from storage. A reload restores the session through the httpOnly refresh cookie.
 */
export type AuthState = {
  status: "unknown" | "signedIn" | "signedOut";
  accessToken: string | null;
  user: User | null;
};

const initialState: AuthState = { status: "unknown", accessToken: null, user: null };

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    sessionStarted(state, action: PayloadAction<TokenResponse>) {
      state.status = "signedIn";
      state.accessToken = action.payload.accessToken;
      state.user = action.payload.user;
    },
    signedOut(state) {
      state.status = "signedOut";
      state.accessToken = null;
      state.user = null;
    },
  },
  selectors: {
    selectUser: (s) => s.user,
    selectIsOwner: (s) => s.user?.role === "OWNER",
    selectAuthStatus: (s) => s.status,
  },
});

export const { sessionStarted, signedOut } = authSlice.actions;
export const { selectUser, selectIsOwner, selectAuthStatus } = authSlice.selectors;
