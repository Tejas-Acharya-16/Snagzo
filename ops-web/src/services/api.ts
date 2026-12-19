import {
  createApi,
  fetchBaseQuery,
  type BaseQueryApi,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { sessionStarted, signedOut, type AuthState } from "../features/auth/authSlice";
import type {
  ActionRequest,
  Dashboard,
  ListingDraft,
  ListingRequest,
  NewUser,
  OrderDetail,
  OrderSummary,
  Page,
  PendingReferral,
  Review,
  ReviewCheck,
  ReviewStatus,
  TokenResponse,
  User,
} from "./types";

const rawBaseQuery = fetchBaseQuery({
  // Absolute, so the same code runs in the browser and under the test DOM.
  baseUrl: `${globalThis.location?.origin ?? ""}/api`,
  credentials: "same-origin",
  prepareHeaders(headers, { getState }) {
    const token = (getState() as { auth: AuthState }).auth.accessToken;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    // The refresh endpoint refuses requests without it, so another site cannot use the cookie.
    headers.set("X-Requested-With", "snagzo-ops");
    return headers;
  },
});

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Swaps the refresh cookie for a new access token. Every caller shares one request: the server rotates the
 * refresh token on each use and treats a second use of the old one as theft, so two parallel refreshes would
 * sign the owner out.
 */
export function refreshSession(api: BaseQueryApi, extra: object): Promise<boolean> {
  refreshInFlight ??= (async () => {
    const result = await rawBaseQuery({ url: "/auth/refresh", method: "POST" }, api, extra);
    if (result.data) {
      api.dispatch(sessionStarted(result.data as TokenResponse));
      return true;
    }
    api.dispatch(signedOut());
    return false;
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Retries a request once after a refresh when the access token has expired (15 minutes). */
export const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  let result = await rawBaseQuery(args, api, extra);
  const url = typeof args === "string" ? args : args.url;
  if (result.error?.status === 401 && !url.startsWith("/auth/")) {
    if (await refreshSession(api, extra as object)) {
      result = await rawBaseQuery(args, api, extra);
    }
  }
  return result;
};

export const api = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithReauth,
  tagTypes: ["Order", "Dashboard", "Review", "Referral", "User"],
  endpoints: (build) => ({
    login: build.mutation<TokenResponse, { email: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(sessionStarted(data));
        } catch {
          // a wrong password stays on the sign-in form, which shows the server's message
        }
      },
    }),
    restoreSession: build.mutation<boolean, void>({
      queryFn: async (_arg, api, extra) => ({ data: await refreshSession(api, extra as object) }),
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        // Signed out here whether or not the server answered: the cookie is cleared by the server or expires.
        await queryFulfilled.catch(() => undefined);
        dispatch(signedOut());
        dispatch(api.util.resetApiState());
      },
    }),

    dashboard: build.query<Dashboard, void>({ query: () => "/dashboard", providesTags: ["Dashboard"] }),

    orders: build.query<Page<OrderSummary>, { statuses: string; page?: number }>({
      query: ({ statuses, page = 0 }) => ({ url: "/orders", params: { status: statuses, page, size: 50 } }),
      providesTags: (result) => [
        { type: "Order", id: "LIST" },
        ...(result?.items.map((o) => ({ type: "Order" as const, id: o.id })) ?? []),
      ],
    }),
    order: build.query<OrderDetail, string>({
      query: (id) => `/orders/${encodeURIComponent(id)}`,
      providesTags: (_r, _e, id) => [{ type: "Order", id }],
    }),
    orderAction: build.mutation<OrderDetail, { id: string } & ActionRequest>({
      query: ({ id, ...body }) => ({ url: `/orders/${encodeURIComponent(id)}/actions`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Order", id }, { type: "Order", id: "LIST" }, "Dashboard", "Referral"],
    }),

    reviews: build.query<Review[], ReviewStatus>({
      query: (status) => ({ url: "/reviews", params: { status } }),
      providesTags: ["Review"],
    }),
    reviewCheck: build.query<ReviewCheck, string>({ query: (id) => `/reviews/${id}/check` }),
    decideReview: build.mutation<Review, { id: string; approve: boolean }>({
      query: ({ id, approve }) => ({ url: `/reviews/${id}/${approve ? "approve" : "reject"}`, method: "POST" }),
      invalidatesTags: ["Review", "Dashboard"],
    }),

    aiStatus: build.query<{ enabled: boolean }, void>({ query: () => "/ai/status" }),
    listingDraft: build.mutation<ListingDraft, ListingRequest>({
      query: (body) => ({ url: "/ai/listing-draft", method: "POST", body }),
    }),

    pendingReferrals: build.query<PendingReferral[], void>({ query: () => "/referrals/pending", providesTags: ["Referral"] }),
    markRewardSent: build.mutation<void, string>({
      query: (orderId) => ({ url: `/referrals/${encodeURIComponent(orderId)}/reward-sent`, method: "POST" }),
      invalidatesTags: ["Referral", "Dashboard"],
    }),

    users: build.query<User[], void>({ query: () => "/users", providesTags: ["User"] }),
    createUser: build.mutation<User, NewUser>({
      query: (body) => ({ url: "/users", method: "POST", body }),
      invalidatesTags: ["User"],
    }),
    deactivateUser: build.mutation<User, string>({
      query: (id) => ({ url: `/users/${id}/deactivate`, method: "POST" }),
      invalidatesTags: ["User"],
    }),
  }),
});

export const {
  useLoginMutation,
  useRestoreSessionMutation,
  useLogoutMutation,
  useDashboardQuery,
  useOrdersQuery,
  useOrderQuery,
  useOrderActionMutation,
  useReviewsQuery,
  useLazyReviewCheckQuery,
  useDecideReviewMutation,
  useAiStatusQuery,
  useListingDraftMutation,
  usePendingReferralsQuery,
  useMarkRewardSentMutation,
  useUsersQuery,
  useCreateUserMutation,
  useDeactivateUserMutation,
} = api;
