import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppLayout } from './AppLayout'
import { AuthPage } from '@/features/auth/AuthPage'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { OnboardingPage } from '@/features/profile/OnboardingPage'
import { ProfilePage } from '@/features/profile/ProfilePage'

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
          { path: 'registrar', element: <div>Registrar Entreno</div> },
          { path: 'historial', element: <div>Historial y PRs</div> },
          { path: 'analiticas', element: <div>Analíticas</div> },
          { path: 'retos', element: <div>Retos</div> },
          { path: 'companeros', element: <div>Compañeros</div> },
          { path: 'perfil', element: <ProfilePage /> },
        ],
      },
    ],
  },
])