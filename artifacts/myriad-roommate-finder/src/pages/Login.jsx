import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import supabase from '../lib/supabase'

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) throw signInError
      navigate('/browse')
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const inputClass = "w-full bg-[#2C2C2E] border border-[#3A3A3C] text-white placeholder-[#8E8E93] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#C0392B] transition-colors"
  const labelClass = "block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-2"

  return (
    <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center px-4">
      <div className="w-full max-w-sm animate-scale-in">

        <div className="mb-8">
          <p className="text-[#C0392B] text-sm font-semibold mb-2">Myriad</p>
          <h1 className="text-3xl font-bold text-white mb-1">Welcome back</h1>
          <p className="text-[#8E8E93] text-sm">Log in to your account</p>
        </div>

        <div className="bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-7">
          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            {error && (
              <div className="bg-[#C0392B]/10 border border-[#C0392B]/30 rounded-xl px-4 py-3">
                <p className="text-sm text-[#C0392B]">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-press w-full bg-[#C0392B] hover:bg-[#a93226] text-white py-3.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Logging in…' : 'Log in'}
            </button>
          </form>
        </div>

        <p className="text-sm text-[#8E8E93] text-center mt-5">
          Don't have an account?{' '}
          <Link to="/signup" className="text-white font-semibold hover:text-[#C0392B] transition-colors">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  )
}
