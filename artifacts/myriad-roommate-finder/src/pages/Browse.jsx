import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import supabase from '../lib/supabase'
import { calculateCompatibility, getMatchLabel } from '../lib/compatibility'

export default function Browse() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [profiles, setProfiles] = useState([])
  const [hasMatch, setHasMatch] = useState(false)

  useEffect(() => {
    loadProfiles()
  }, [])

  async function loadProfiles() {
    setLoading(true)
    setError('')
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('You must be logged in to browse.')

      const { data: myProfile, error: myProfileError } = await supabase
        .from('profiles')
        .select('id, gender, profile_type')
        .eq('id', user.id)
        .single()
      if (myProfileError) throw myProfileError

      const { data: existingMatch } = await supabase
        .from('matches')
        .select('id')
        .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
        .limit(1)
        .maybeSingle()
      if (existingMatch) {
        setHasMatch(true)
        setLoading(false)
        return
      }

      const { data: myAnswers, error: myAnswersError } = await supabase
        .from('questionnaire_answers')
        .select('sleep_schedule, cleanliness, social_personality, study_location, sharing_attitude, interests')
        .eq('user_id', user.id)
        .single()
      if (myAnswersError) throw myAnswersError

      let query = supabase
        .from('profiles')
        .select('id, name, major, year, profile_type, gender')
        .eq('is_active', true)
        .eq('gender', myProfile.gender)
        .neq('id', user.id)

      if (myProfile.profile_type === 'has_room') {
        query = query.eq('profile_type', 'looking_for_room')
      }

      const { data: otherProfiles, error: othersError } = await query
      if (othersError) throw othersError

      const profilesWithScores = await Promise.all(
        otherProfiles.map(async (profile) => {
          const { data: theirAnswers } = await supabase
            .from('questionnaire_answers')
            .select('sleep_schedule, cleanliness, social_personality, study_location, sharing_attitude, interests')
            .eq('user_id', profile.id)
            .single()

          if (!theirAnswers) {
            return { ...profile, score: 0, matchLabel: 'Incomplete profile', interests: [] }
          }

          const { score } = calculateCompatibility(myAnswers, theirAnswers)
          return {
            ...profile,
            score,
            matchLabel: getMatchLabel(score),
            interests: theirAnswers.interests || [],
          }
        })
      )

      profilesWithScores.sort((a, b) => b.score - a.score)
      setProfiles(profilesWithScores)
    } catch (err) {
      setError(err.message || 'Failed to load profiles.')
    } finally {
      setLoading(false)
    }
  }

  async function handleInterested(e, profileId) {
    e.stopPropagation()
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      await supabase.from('interests').insert({
        sender_id: user.id,
        receiver_id: profileId,
      })
    } catch (_) {}
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/signup')
  }

  function scoreColor(score) {
    if (score >= 80) return 'text-green-600'
    if (score >= 60) return 'text-blue-600'
    if (score >= 40) return 'text-yellow-500'
    return 'text-red-500'
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-400">Loading profiles...</p>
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

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-start justify-between mb-4">
          <h1 className="text-2xl font-semibold text-gray-900">Find a roommate</h1>
          <button
            onClick={handleLogout}
            className="text-xs text-gray-400 hover:text-gray-600 border border-gray-200 rounded-lg px-2.5 py-1 transition-colors"
          >
            Log out
          </button>
        </div>

        {hasMatch ? (
          <div className="bg-green-50 border border-green-200 rounded-2xl px-5 py-4">
            <p className="text-sm font-semibold text-green-800">You've confirmed a roommate! 🎉</p>
            <p className="text-sm text-green-700 mt-1">
              Head to Myriad reception together to sort your room.
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-400 mb-6">
              {profiles.length} profile{profiles.length !== 1 ? 's' : ''} matched
            </p>

            {profiles.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
                <p className="text-gray-500 text-sm font-medium">No profiles found</p>
                <p className="text-gray-400 text-xs mt-1">Check back soon — more students are joining.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {profiles.map((profile) => (
                  <div
                    key={profile.id}
                    onClick={() => navigate(`/profile/${profile.id}`)}
                    className="bg-white rounded-2xl border border-gray-200 p-5 cursor-pointer hover:border-gray-300 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <h2 className="text-base font-semibold text-gray-900">{profile.name}</h2>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            profile.profile_type === 'has_room'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-purple-50 text-purple-700'
                          }`}>
                            {profile.profile_type === 'has_room' ? 'Has a room' : 'Looking for a room'}
                          </span>
                        </div>

                        {(profile.major || profile.year) && (
                          <p className="text-sm text-gray-400 mb-3">
                            {[profile.major, profile.year].filter(Boolean).join(' · ')}
                          </p>
                        )}

                        {profile.interests.slice(0, 3).length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {profile.interests.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <p className={`text-3xl font-bold ${scoreColor(profile.score)}`}>
                          {profile.score}%
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">{profile.matchLabel}</p>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-gray-100 flex justify-end">
                      <button
                        onClick={(e) => handleInterested(e, profile.id)}
                        className="px-4 py-1.5 rounded-lg text-sm font-medium bg-gray-900 text-white hover:bg-gray-700 transition-colors"
                      >
                        Interested
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
