import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import supabase from '../lib/supabase'

export default function SignUp() {
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [gender, setGender] = useState('')
  const [profileType, setProfileType] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!gender) {
      setError('Please select your gender.')
      return
    }
    if (!profileType) {
      setError('Please select your profile type.')
      return
    }

    setLoading(true)
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
      })

      if (authError) throw authError

      const user = authData.user
      if (!user) throw new Error('Account created but no user returned. Please try signing in.')

      const { error: profileError } = await supabase.from('profiles').insert({
        id: user.id,
        name,
        email,
        gender,
        profile_type: profileType,
        is_active: true,
      })

      if (profileError) throw profileError

      navigate('/questionnaire')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const inputClass = "w-full bg-[#2C2C2E] border border-[#3A3A3C] text-white placeholder-[#8E8E93] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#C0392B] transition-colors"
  const labelClass = "block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-2"

  return (
    <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-scale-in">

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-1">Create account</h1>
          <p className="text-[#8E8E93] text-sm">Join Myriad and find your ideal roommate</p>
        </div>

        <div className="bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-7 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className={labelClass}>Full name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Gender</label>
              <div className="flex gap-3">
                {['male', 'female'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setGender(option)}
                    className={`btn-press flex-1 py-3 rounded-xl text-sm font-semibold border transition-all ${
                      gender === option
                        ? 'bg-[#C0392B] text-white border-[#C0392B]'
                        : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {option.charAt(0).toUpperCase() + option.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className={labelClass}>Profile type</label>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setProfileType('has_room')}
                  className={`btn-press w-full py-3 rounded-xl text-sm font-semibold border transition-all text-left px-4 ${
                    profileType === 'has_room'
                      ? 'bg-[#C0392B] text-white border-[#C0392B]'
                      : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                  }`}
                >
                  🏠 I have a room
                </button>
                <button
                  type="button"
                  onClick={() => setProfileType('looking_for_room')}
                  className={`btn-press w-full py-3 rounded-xl text-sm font-semibold border transition-all text-left px-4 ${
                    profileType === 'looking_for_room'
                      ? 'bg-[#C0392B] text-white border-[#C0392B]'
                      : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                  }`}
                >
                  🔍 I'm looking for a room
                </button>
              </div>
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
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="text-sm text-[#8E8E93] text-center mt-5">
          Already have an account?{' '}
          <Link to="/login" className="text-white font-semibold hover:text-[#C0392B] transition-colors">
            Log in
          </Link>
        </p>
      </div>
    </div>
  )
}
