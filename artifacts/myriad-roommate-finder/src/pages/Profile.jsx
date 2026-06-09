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

function breakdownExplanation(item, myAnswers) {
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
  if (match === 'full') {
    return <span className="text-green-500 font-bold text-base">✓</span>
  }
  if (match === 'half') {
    return <span className="text-yellow-500 font-bold text-base">⚠</span>
  }
  return <span className="text-red-400 font-bold text-base">✗</span>
}

function scoreColor(score) {
  if (score >= 80) return 'text-green-600'
  if (score >= 60) return 'text-blue-600'
  if (score >= 40) return 'text-yellow-500'
  return 'text-red-500'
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
        supabase
          .from('profiles')
          .select('id, name, major, year, profile_type, gender, bio, avatar_url')
          .eq('id', id)
          .single(),
        supabase
          .from('profiles')
          .select('id, gender, profile_type')
          .eq('id', user.id)
          .single(),
        supabase
          .from('questionnaire_answers')
          .select('sleep_schedule, cleanliness, social_personality, study_location, sharing_attitude, interests')
          .eq('user_id', id)
          .single(),
        supabase
          .from('questionnaire_answers')
          .select('sleep_schedule, cleanliness, social_personality, study_location, sharing_attitude, interests')
          .eq('user_id', user.id)
          .single(),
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
          .from('room_listings')
          .select('floor, photo_urls')
          .eq('user_id', id)
          .single()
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
      await supabase.from('interests').insert({
        sender_id: myUserId,
        receiver_id: id,
      })
      setInterested(true)
    } catch (_) {}
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-400">Loading profile...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</p>
      </div>
    )
  }

  const sharedInterests = theirInterests.filter((t) => myInterests.includes(t))

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="max-w-xl mx-auto space-y-4">

        {/* Top section */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6">
          <div className="flex items-start justify-between gap-3 mb-1">
            <h1 className="text-xl font-semibold text-gray-900">{profile.name}</h1>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
              profile.profile_type === 'has_room'
                ? 'bg-blue-50 text-blue-700'
                : 'bg-purple-50 text-purple-700'
            }`}>
              {profile.profile_type === 'has_room' ? 'Has a room' : 'Looking for a room'}
            </span>
          </div>

          {(profile.major || profile.year) && (
            <p className="text-sm text-gray-400 mb-4">
              {[profile.major, profile.year].filter(Boolean).join(' · ')}
            </p>
          )}

          {profile.profile_type === 'looking_for_room' && profile.bio && (
            <p className="text-sm text-gray-600 leading-relaxed">{profile.bio}</p>
          )}

          {profile.profile_type === 'has_room' && roomListing && (
            <div className="mt-3 space-y-2">
              {roomListing.floor && (
                <p className="text-sm text-gray-500">
                  <span className="font-medium text-gray-700">Floor:</span> {roomListing.floor}
                </p>
              )}
              {roomListing.photo_urls && roomListing.photo_urls.length > 0 && (
                <div className="flex gap-2 mt-2 overflow-x-auto">
                  {roomListing.photo_urls.map((url, i) => (
                    <img
                      key={i}
                      src={url}
                      alt={`Room photo ${i + 1}`}
                      className="w-32 h-24 object-cover rounded-xl shrink-0"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compatibility section */}
        {compatibility && (
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center gap-4 mb-5">
              <p className={`text-5xl font-bold ${scoreColor(compatibility.score)}`}>
                {compatibility.score}%
              </p>
              <div>
                <p className="text-base font-semibold text-gray-900">
                  {getMatchLabel(compatibility.score)}
                </p>
                <p className="text-xs text-gray-400">compatibility score</p>
              </div>
            </div>

            <div className="space-y-3">
              {compatibility.breakdown.map((item) => (
                <div key={item.category} className="flex items-start gap-3">
                  <div className="mt-0.5 w-5 shrink-0 text-center">
                    <BreakdownIcon match={item.match} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">{item.category}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {breakdownExplanation(item)}
                    </p>
                  </div>
                  <p className="text-xs text-gray-400 shrink-0 mt-0.5">
                    {item.points}/{item.weight}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Interests section */}
        {theirInterests.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <h2 className="text-sm font-semibold text-gray-700 mb-3">Interests</h2>
            <div className="flex flex-wrap gap-2">
              {theirInterests.map((tag) => (
                <span
                  key={tag}
                  className={`text-xs px-3 py-1 rounded-full border font-medium ${
                    sharedInterests.includes(tag)
                      ? 'bg-green-50 text-green-700 border-green-200'
                      : 'bg-gray-50 text-gray-500 border-gray-200'
                  }`}
                >
                  {tag}
                </span>
              ))}
            </div>
            {sharedInterests.length > 0 && (
              <p className="text-xs text-green-600 mt-3">
                ✓ {sharedInterests.length} interest{sharedInterests.length !== 1 ? 's' : ''} in common
              </p>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 pb-4">
          <button
            onClick={() => navigate('/browse')}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-gray-200 text-gray-600 bg-white hover:bg-gray-50 transition-colors"
          >
            ← Back
          </button>
          <button
            onClick={handleInterested}
            disabled={interested}
            className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors ${
              interested
                ? 'bg-green-600 text-white cursor-default'
                : 'bg-gray-900 text-white hover:bg-gray-700'
            }`}
          >
            {interested ? '✓ Interested' : 'Interested'}
          </button>
        </div>

      </div>
    </div>
  )
}
