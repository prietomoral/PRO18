import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { router } from '@/app/router'
import { useAuthStore } from '@/features/auth/useAuthStore'
import '@/styles/theme.css'

const savedTheme = localStorage.getItem('pro18-theme') === 'light' ? 'light' : 'dark'
document.documentElement.setAttribute('data-theme', savedTheme)

function Root() {
  const initialize = useAuthStore((s) => s.initialize)

  useEffect(() => {
    initialize()
  }, [initialize])

  return <RouterProvider router={router} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)