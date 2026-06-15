import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import supabase from '../lib/supabase'
import BottomNav from '../components/BottomNav'

const INTERESTS = [
  'Padel', 'Football', 'Basketball', 'Cricket', 'Gym', 'Gaming',
  'Pool/Billiards', 'Cooking', 'Parties', 'Music', 'Dance', 'Movies/TV',
  'Anime', 'Art/Design', 'Tech/Coding', 'Trading', 'Reading', 'Photography', 'Fashion',
]

export default function MyProfile() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const [name, setName] = useState('')
  const [major, setMajor] = useState('')
  const [year, setYear] = useState('')
  const [bio, setBio] = useState('')
  const [profileType, setProfileType] = useState('')
  const [interests, setInterests] = useState([])
  const [userId, setUserId] = useState(null)

  useEffect(() => { loadProfile() }, [])

  async function loadProfile() {
    setLoading(true)
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('Not logged in.')
      setUserId(user.id)

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('name, major, year, bio, profile_type')
        .eq('id', user.id)
        .single()
      if (profileError) throw profileError

      const { data: answers } = await supabase
        .from('questionnaire_answers')
        .select('interests')
        .eq('user_id', user.id)
        .single()

      setName(profile.name || '')
      setMajor(profile.major || '')
      setYear(profile.year || '')
      setBio(profile.bio || '')
      setProfileType(profile.profile_type || '')
      setInterests(answers?.interests || [])
    } catch (err) {
      setError(err.message || 'Failed to load profile.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSuccess(false)
    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ name, major, year, bio })
        .eq('id', userId)
      if (profileError) throw profileError

      const { error: answersError } = await supabase
        .from('questionnaire_answers')
        .update({ interests })
        .eq('user_id', userId)
      if (answersError) throw answersError

      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      setError(err.message || 'Failed to save.')
    } finally {
      setSaving(false)
    }
  }

  function toggleInterest(tag) {
    setInterests((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag])
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/signup')
  }

  const inputClass = "w-full bg-[#1C1C1E] border border-[#3A3A3C] text-white placeholder-[#8E8E93] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#C0392B] transition-colors"
  const labelClass = "block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-2"

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-[#C0392B] border-t-transparent animate-spin" />
          <p className="text-sm text-[#8E8E93]">Loading your profile…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#1C1C1E] px-4 py-8 pb-24">
      <div className="max-w-lg mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-6 animate-fade-in">
          <div>
            <h1 className="text-2xl font-bold text-white">My Profile</h1>
            <p className="text-sm text-[#8E8E93] mt-0.5">
              {profileType === 'has_room' ? 'Has a room' : 'Looking for a room'}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="btn-press text-xs text-[#8E8E93] hover:text-white border border-[#3A3A3C] rounded-xl px-3 py-1.5 transition-colors"
          >
            Log out
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">

          {/* Basic info */}
          <div className="animate-fade-in stagger-1 bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-5 space-y-4">
            <h2 className="text-xs font-semibold text-[#8E8E93] uppercase tracking-widest">Basic info</h2>

            <div>
              <label className={labelClass}>Full name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className={inputClass}
              />
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label className={labelClass}>Major / Course</label>
                <input
                  type="text"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                  placeholder="e.g. Computer Science"
                  className={inputClass}
                />
              </div>
              <div className="w-28">
                <label className={labelClass}>Year</label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. Year 2"
                  className={inputClass}
                />
              </div>
            </div>

            {profileType === 'looking_for_room' && (
              <div>
                <label className={labelClass}>Bio</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell potential roommates a bit about yourself…"
                  rows={3}
                  className={`${inputClass} resize-none`}
                />
              </div>
            )}
          </div>

          {/* Interests */}
          <div className="animate-fade-in stagger-2 bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-5">
            <h2 className="text-xs font-semibold text-[#8E8E93] uppercase tracking-widest mb-4">Interests</h2>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((tag) => {
                const active = interests.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`btn-press px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-[#C0392B] text-white border-[#C0392B]'
                        : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {tag}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Errors / success */}
          {error && (
            <div className="bg-[#C0392B]/10 border border-[#C0392B]/30 rounded-xl px-4 py-3 animate-fade-in-fast">
              <p className="text-sm text-[#C0392B]">{error}</p>
            </div>
          )}
          {success && (
            <div className="bg-[#22c55e]/10 border border-[#22c55e]/30 rounded-xl px-4 py-3 animate-fade-in-fast">
              <p className="text-sm text-[#4ade80]">✓ Profile saved</p>
            </div>
          )}

          {/* Actions */}
          <div className="animate-fade-in stagger-3 flex gap-3 pb-4">
            <button
              type="button"
              onClick={() => navigate('/browse')}
              className="btn-press flex-1 py-3 rounded-2xl text-sm font-semibold border border-[#3A3A3C] text-[#8E8E93] hover:border-[#8E8E93] hover:text-white transition-all"
            >
              Browse
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-press flex-1 py-3 rounded-2xl text-sm font-bold bg-[#C0392B] hover:bg-[#a93226] text-white transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
      <BottomNav />
    </div>
  )
}
