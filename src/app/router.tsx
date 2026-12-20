import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppLayout } from './AppLayout'
import { AuthPage } from '@/features/auth/AuthPage'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { OnboardingPage } from '@/features/profile/OnboardingPage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { LogWorkoutPage } from '@/features/workout-log/LogWorkoutPage'
import { ExercisesCatalogPage } from '@/features/exercises/ExercisesCatalogPage'
import { HistoryPage } from '@/features/history/HistoryPage'
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage'
import { ChallengesPage } from '@/features/challenges/ChallengesPage'
import { FriendsPage } from '@/features/friends/FriendsPage'
import { CoachPage } from '@/features/coach/CoachPage'

export const router = createBrowserRouter([
  { path: '/login', element: <AuthPage /> },
  { path: '/onboarding', element: <OnboardingPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/registrar" replace /> },
          { path: 'registrar', element: <LogWorkoutPage /> },
          { path: 'ejercicios', element: <ExercisesCatalogPage /> },
          { path: 'historial', element: <HistoryPage /> },
          { path: 'analiticas', element: <AnalyticsPage /> },
          { path: 'retos', element: <ChallengesPage /> },
          { path: 'companeros', element: <FriendsPage /> },
          { path: 'coach', element: <CoachPage /> },
          { path: 'perfil', element: <ProfilePage /> },
        ],
      },
    ],
  },
])