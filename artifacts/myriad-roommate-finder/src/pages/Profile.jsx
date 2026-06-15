import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import supabase from '../lib/supabase'
import { calculateCompatibility, getMatchLabel } from '../lib/compatibility'

const VALUE_LABELS = {
  sleep_schedule: {
    before_midnight: 'before midnight',
    midnight_2am: 'midnight to 2am',
    after_2am: 'after 2am',
    no_schedule: 'no fixed schedule',
  },
  cleanliness: {
    daily: 'cleans daily',
    every_few_days: 'cleans every few days',
    when_bad: 'cleans when it gets bad',
  },
  social_personality: {
    introvert: 'introvert',
    in_between: 'somewhere in between',
    extrovert: 'extrovert',
  },
  study_location: {
    in_room: 'studies in room',
    study_room: 'studies in study room',
    both: 'studies in both',
  },
  sharing_attitude: {
    totally_fine: 'totally fine with sharing',
    small_things_only: 'fine with small things only',
    prefer_separate: 'prefers to keep things separate',
  },
}

const CATEGORY_PREFIXES = {
  sleep_schedule: 'Sleep schedule',
  cleanliness: 'Cleanliness',
  social_personality: 'Social personality',
  study_location: 'Study location',
  sharing_attitude: 'Sharing attitude',
  interests: 'Interests',
}

function breakdownExplanation(item) {
  const { category, match, myValue, theirValue } = item
  const key = Object.keys(CATEGORY_PREFIXES).find(
    (k) => CATEGORY_PREFIXES[k] === category
  )
  if (key === 'interests') {
    const mine = Array.isArray(myValue) ? myValue : []
    const theirs = Array.isArray(theirValue) ? theirValue : []
    const shared = mine.filter((t) => theirs.includes(t)).length
    if (match === 'full') return `${shared} shared interests`
    if (match === 'half') return `${shared} shared interest${shared === 1 ? '' : 's'}`
    return 'No shared interests'
  }
  const labels = VALUE_LABELS[key] || {}
  const myLabel = labels[myValue] || myValue
  const theirLabel = labels[theirValue] || theirValue
  if (match === 'full') return `You both — ${myLabel}`
  if (match === 'half') return `You: ${myLabel} · Them: ${theirLabel}`
  return `${myLabel} vs ${theirLabel}`
}

function BreakdownIcon({ match }) {
  if (match === 'full') return <span className="text-sm" style={{ color: '#4ade80' }}>✓</span>
  if (match === 'half') return <span className="text-sm" style={{ color: '#facc15' }}>⚠</span>
  return <span className="text-sm" style={{ color: '#f87171' }}>✗</span>
}

function scoreColor(score) {
  if (score >= 80) return '#4ade80'
  if (score >= 60) return '#60a5fa'
  if (score >= 40) return '#facc15'
  return '#f87171'
}

function scoreBarColor(score) {
  if (score >= 80) return '#22c55e'
  if (score >= 60) return '#3b82f6'
  if (score >= 40) return '#eab308'
  return '#ef4444'
}

export default function Profile() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState(null)
  const [roomListing, setRoomListing] = useState(null)
  const [compatibility, setCompatibility] = useState(null)
  const [myInterests, setMyInterests] = useState([])
  const [theirInterests, setTheirInterests] = useState([])
  const [interested, setInterested] = useState(false)
  const [myUserId, setMyUserId] = useState(null)

  useEffect(() => {
    loadProfile()
  }, [id])

  async function loadProfile() {
    setLoading(true)
    setError('')
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('You must be logged in to view profiles.')
      setMyUserId(user.id)

      const [
        { data: theirProfile, error: profileError },
        { data: myProfile, error: myProfileError },
        { data: theirAnswers, error: theirAnswersError },
        { data: myAnswers, error: myAnswersError },
      ] = await Promise.all([
        supabase.from('profiles').select('id, name, major, year, profile_type, gender, bio, avatar_url').eq('id', id).single(),
        supabase.from('profiles').select('id, gender, profile_type').eq('id', user.id).single(),
        supabase.from('questionnaire_answers').select('sleep_schedule, cleanliness, social_personality, study_location, sharing_attitude, interests').eq('user_id', id).single(),
        supabase.from('questionnaire_answers').select('sleep_schedule, cleanliness, social_personality, study_location, sharing_attitude, interests').eq('user_id', user.id).single(),
      ])

      if (profileError) throw profileError
      if (myProfileError) throw myProfileError
      if (theirAnswersError) throw theirAnswersError
      if (myAnswersError) throw myAnswersError

      setProfile(theirProfile)
      setMyInterests(myAnswers.interests || [])
      setTheirInterests(theirAnswers.interests || [])

      const result = calculateCompatibility(myAnswers, theirAnswers)
      setCompatibility(result)

      if (theirProfile.profile_type === 'has_room') {
        const { data: listing } = await supabase
          .from('room_listings').select('floor, photo_urls').eq('user_id', id).single()
        setRoomListing(listing)
      }
    } catch (err) {
      setError(err.message || 'Failed to load profile.')
    } finally {
      setLoading(false)
    }
  }

  async function handleInterested() {
    if (interested || !myUserId) return
    try {
      await supabase.from('interests').insert({ sender_id: myUserId, receiver_id: id })
      setInterested(true)
    } catch (_) {}
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-[#C0392B] border-t-transparent animate-spin" />
          <p className="text-sm text-[#8E8E93]">Loading profile…</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center px-4">
        <div className="bg-[#C0392B]/10 border border-[#C0392B]/30 rounded-2xl px-6 py-4 max-w-sm">
          <p className="text-sm text-[#C0392B]">{error}</p>
        </div>
      </div>
    )
  }

  const sharedInterests = theirInterests.filter((t) => myInterests.includes(t))

  return (
    <div className="min-h-screen bg-[#1C1C1E] px-4 py-8">
      <div className="max-w-xl mx-auto space-y-4">

        {/* Back button */}
        <button
          onClick={() => navigate('/browse')}
          className="btn-press flex items-center gap-2 text-sm text-[#8E8E93] hover:text-white transition-colors animate-fade-in"
        >
          ← Back to browse
        </button>

        {/* Profile card */}
        <div className="animate-fade-in stagger-1 bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-6">
          <div className="flex items-start justify-between gap-3 mb-3">
            <h1 className="text-xl font-bold text-white">{profile.name}</h1>
            <span className={`text-xs px-2.5 py-1 rounded-xl font-semibold shrink-0 ${
              profile.profile_type === 'has_room'
                ? 'bg-blue-500/15 text-blue-400'
                : 'bg-purple-500/15 text-purple-400'
            }`}>
              {profile.profile_type === 'has_room' ? 'Has a room' : 'Looking for a room'}
            </span>
          </div>

          {(profile.major || profile.year) && (
            <p className="text-sm text-[#8E8E93] mb-4">
              {[profile.major, profile.year].filter(Boolean).join(' · ')}
            </p>
          )}

          {profile.profile_type === 'looking_for_room' && profile.bio && (
            <p className="text-sm text-[#8E8E93] leading-relaxed">{profile.bio}</p>
          )}

          {profile.profile_type === 'has_room' && roomListing && (
            <div className="mt-3 space-y-3">
              {roomListing.floor && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#8E8E93] font-semibold uppercase tracking-wide">Floor</span>
                  <span className="text-sm text-white">{roomListing.floor}</span>
                </div>
              )}
              {roomListing.photo_urls && roomListing.photo_urls.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {roomListing.photo_urls.map((url, i) => (
                    <img
                      key={i}
                      src={url}
                      alt={`Room photo ${i + 1}`}
                      className="w-36 h-24 object-cover rounded-xl shrink-0"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compatibility card */}
        {compatibility && (
          <div className="animate-fade-in stagger-2 bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-6">
            <div className="flex items-center gap-4 mb-5">
              <p className="text-5xl font-bold leading-none" style={{ color: scoreColor(compatibility.score) }}>
                {compatibility.score}%
              </p>
              <div>
                <p className="text-base font-bold text-white">
                  {getMatchLabel(compatibility.score)}
                </p>
                <p className="text-xs text-[#8E8E93]">compatibility score</p>
              </div>
            </div>

            {/* Score bar */}
            <div className="w-full bg-[#3A3A3C] rounded-full h-1.5 mb-6 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${compatibility.score}%`, backgroundColor: scoreBarColor(compatibility.score) }}
              />
            </div>

            <div className="space-y-4">
              {compatibility.breakdown.filter((item) => item.myValue != null && item.theirValue != null).map((item) => (
                <div key={item.category} className="flex items-start gap-3">
                  <div className="mt-0.5 w-5 shrink-0 text-center">
                    <BreakdownIcon match={item.match} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white">{item.category}</p>
                    <p className="text-xs text-[#8E8E93] mt-0.5">
                      {breakdownExplanation(item)}
                    </p>
                  </div>
                  <p className="text-xs text-[#8E8E93] shrink-0 mt-0.5 font-medium">
                    {item.points}/{item.weight}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Interests card */}
        {theirInterests.length > 0 && (
          <div className="animate-fade-in stagger-3 bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-6">
            <h2 className="text-xs font-semibold text-[#8E8E93] uppercase tracking-widest mb-4">Interests</h2>
            <div className="flex flex-wrap gap-2">
              {theirInterests.map((tag) => {
                const shared = sharedInterests.includes(tag)
                return (
                  <span
                    key={tag}
                    className={`text-xs px-3 py-1.5 rounded-xl font-medium border ${
                      shared
                        ? 'bg-[#22c55e]/15 text-[#4ade80] border-[#22c55e]/30'
                        : 'bg-[#3A3A3C] text-[#8E8E93] border-transparent'
                    }`}
                  >
                    {tag}
                  </span>
                )
              })}
            </div>
            {sharedInterests.length > 0 && (
              <p className="text-xs mt-3" style={{ color: '#4ade80' }}>
                ✓ {sharedInterests.length} interest{sharedInterests.length !== 1 ? 's' : ''} in common
              </p>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="animate-fade-in stagger-4 flex gap-3 pb-4">
          <button
            onClick={() => navigate('/browse')}
            className="btn-press flex-1 py-3 rounded-2xl text-sm font-semibold border border-[#3A3A3C] text-[#8E8E93] hover:border-[#8E8E93] hover:text-white transition-all"
          >
            ← Back
          </button>
          <button
            onClick={handleInterested}
            disabled={interested}
            className={`btn-press flex-1 py-3 rounded-2xl text-sm font-bold transition-all ${
              interested
                ? 'bg-[#22c55e]/20 text-[#4ade80] cursor-default border border-[#22c55e]/30'
                : 'bg-[#C0392B] hover:bg-[#a93226] text-white'
            }`}
          >
            {interested ? '✓ Interested' : 'Interested'}
          </button>
        </div>

      </div>
    </div>
  )
}
