import AuthPage from './components/Auth'
import Loading from './components/Loading'
import SidebarLayout from './components/SidebarLayout'
import './index.css'
import { ErrorBook, FavoriteWords } from './pages/ErrorBook'
import { FriendLinks } from './pages/FriendLinks'
import ImportWordsPage from './pages/Gallery-N/ImportWords'
import WorkBuddyGuestPage from './pages/Gallery-N/ImportWords/WorkBuddyGuestPage'
import MobilePage from './pages/Mobile'
import TypingPage from './pages/Typing'
import WordPlanPage from './pages/Typing/components/DailyPlan'
import PetPage from './pages/Typing/components/DailyPlan/PetPage'
import { isOpenDarkModeAtom } from '@/store'
import { AuthProvider, useAuth } from '@/store/auth'
import { Analytics } from '@vercel/analytics/react'
import 'animate.css'
import { useAtomValue } from 'jotai'
import mixpanel from 'mixpanel-browser'
import process from 'process'
import React, { Suspense, lazy, useEffect, useState } from 'react'
import 'react-app-polyfill/stable'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

const AnalysisPage = lazy(() => import('./pages/Analysis'))
const GalleryPage = lazy(() => import('./pages/Gallery-N'))

if (process.env.NODE_ENV === 'production') {
  // for prod
  mixpanel.init('bdc492847e9340eeebd53cc35f321691')
} else {
  // for dev
  mixpanel.init('5474177127e4767124c123b2d7846e2a', { debug: true })
}

function Root() {
  const darkMode = useAtomValue(isOpenDarkModeAtom)
  const { user } = useAuth()
  useEffect(() => {
    darkMode ? document.documentElement.classList.add('dark') : document.documentElement.classList.remove('dark')
  }, [darkMode])

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 600)

  useEffect(() => {
    const handleResize = () => {
      // Routes already switch on this flag. Reloading here drops the
      // current practice and, on GitHub Pages, leaves the basename.
      setIsMobile(window.innerWidth <= 600)
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return (
    <React.StrictMode>
      <BrowserRouter basename={REACT_APP_DEPLOY_ENV === 'pages' ? '/qwerty-learner' : ''}>
        <Suspense fallback={<Loading />}>
          {user ? (
            <Routes>
              {isMobile ? (
                <Route path="/*" element={<Navigate to="/mobile" replace />} />
              ) : (
                <>
                  <Route path="/" element={<TypingPage />}>
                    <Route path="word-plan" element={<WordPlanPage />} />
                    <Route path="my-pet" element={<PetPage />} />
                  </Route>
                  <Route element={<SidebarLayout />}>
                    <Route path="/gallery" element={<GalleryPage />} />
                    <Route path="/analysis" element={<AnalysisPage />} />
                    <Route path="/favorite-words" element={<FavoriteWords />} />
                    <Route path="/error-book" element={<ErrorBook />} />
                  </Route>
                  <Route path="/import-words" element={<ImportWordsPage />} />
                  <Route path="/friend-links" element={<FriendLinks />} />
                  <Route path="/*" element={<Navigate to="/" />} />
                </>
              )}
              <Route path="/mobile" element={isMobile ? <MobilePage /> : <Navigate to="/" replace />} />
            </Routes>
          ) : (
            <Routes>
              <Route path="/import-words" element={<WorkBuddyGuestPage />} />
              <Route path="*" element={<AuthPage />} />
            </Routes>
          )}
        </Suspense>
      </BrowserRouter>
      <Analytics />
    </React.StrictMode>
  )
}

const container = document.getElementById('root')

container &&
  createRoot(container).render(
    <AuthProvider>
      <Root />
    </AuthProvider>,
  )
