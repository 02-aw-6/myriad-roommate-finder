import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import supabase from './lib/supabase'
import LandingPage from './pages/LandingPage'
import SignUp from './pages/SignUp'
import Login from './pages/Login'
import Questionnaire from './pages/Questionnaire'
import Browse from './pages/Browse'
import Profile from './pages/Profile'
import Messages from './pages/Messages'
import MyProfile from './pages/MyProfile'

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center">
      <div className="w-6 h-6 rounded-full border-2 border-[#C0392B] border-t-transparent animate-spin" />
    </div>
  )
}

function ProtectedRoute({ children }) {
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    async function check() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { setStatus('unauthenticated'); return }
      const { error } = await supabase.auth.getUser()
      if (error) { await supabase.auth.signOut(); setStatus('unauthenticated'); return }
      setStatus('authenticated')
    }
    check()
  }, [])

  if (status === 'loading') return <LoadingScreen />
  if (status === 'unauthenticated') return <Navigate to="/login" replace />
  return children
}

function PublicOnlyRoute({ children }) {
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setStatus(session ? 'authenticated' : 'unauthenticated')
    })
  }, [])

  if (status === 'loading') return <LoadingScreen />
  if (status === 'authenticated') return <Navigate to="/browse" replace />
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<PublicOnlyRoute><SignUp /></PublicOnlyRoute>} />
        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/questionnaire" element={<ProtectedRoute><Questionnaire /></ProtectedRoute>} />
        <Route path="/browse" element={<ProtectedRoute><Browse /></ProtectedRoute>} />
        <Route path="/profile/:id" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
        <Route path="/my-profile" element={<ProtectedRoute><MyProfile /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  )
}
