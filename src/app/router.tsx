import { createBrowserRouter } from "react-router-dom";

import { ROUTES } from "../shared/model/routes";

import { App } from "./app";
import { protectedLoader, ProtectedRoute } from "./protected-route";
import { Providers } from "./providers";
import { RouteErrorBoundary } from "./route-error-boundary";

export const router = createBrowserRouter([
  {
    hydrateFallbackElement: <></>,
    errorElement: <RouteErrorBoundary />,
    element: (
      <Providers>
        <App />
      </Providers>
    ),
    children: [
      {
        loader: protectedLoader,
        element: (
          <>
            <ProtectedRoute />
          </>
        ),
        children: [
          {
            path: ROUTES.HOME,
            lazy: () => import("@/features/exercises/exercises.page"),
          },
          {
            path: ROUTES.TRAINING,
            lazy: () => import("@/features/trainingList/training.page"),
          },
          {
            path: ROUTES.ACTIVE_TRAINING,
            lazy: () => import("@/features/activeTraining/ActiveTraining.page"),
          },
          {
            path: ROUTES.PROFILE,
            lazy: () => import("@/features/profile/profile.page"),
          },
          {
            path: ROUTES.START,
            lazy: () => import("@/features/trainingStart/training-start.page"),
          },
          {
            path: ROUTES.END,
            lazy: () => import("@/features/trainingEnd/training-end.page"),
          },
          {
            path: ROUTES.TRAINING_HISTORY,
            lazy: () =>
              import("@/features/trainingHistory/training-history.page"),
          },
          {
            path: ROUTES.STATISTICS,
            lazy: () => import("@/features/statistics/statistics.page"),
          },
          {
            path: ROUTES.YEAR_REVIEW,
            lazy: () => import("@/features/yearReview/year-review.page"),
          },
          {
            path: ROUTES.USERS,
            lazy: () => import("@/features/users/users.page"),
          },
          {
            path: ROUTES.USER,
            lazy: () => import("@/features/users/user-detail.page"),
          },
        ],
      },

      {
        path: ROUTES.LOGIN,
        lazy: () => import("@/features/auth/login.page"),
      },
      {
        path: ROUTES.REGISTER,
        lazy: () => import("@/features/auth/register.page"),
      },
    ],
  },
]);
