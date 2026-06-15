import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import supabase from '../lib/supabase'
import { calculateCompatibility, getMatchLabel } from '../lib/compatibility'
import BottomNav from '../components/BottomNav'

export default function Browse() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [profiles, setProfiles] = useState([])
  const [hasMatch, setHasMatch] = useState(false)
  const [interestedIds, setInterestedIds] = useState(new Set())

  // Issue 1: interest sent banner
  const [interestBanner, setInterestBanner] = useState(null)
  const bannerTimerRef = useRef(null)

  // Issue 2: mutual interest popup
  const [mutualPopup, setMutualPopup] = useState(null)
  const mutualNotifiedRef = useRef(new Set())
  const myIdRef = useRef(null)
  const profilesRef = useRef([])
  const hasMatchRef = useRef(false)
  const pollIntervalRef = useRef(null)

  useEffect(() => { profilesRef.current = profiles }, [profiles])
  useEffect(() => { hasMatchRef.current = hasMatch }, [hasMatch])

  useEffect(() => {
    loadProfiles()
    pollIntervalRef.current = setInterval(pollMutuals, 3000)
    return () => {
      clearInterval(pollIntervalRef.current)
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)
    }
  }, [])

  async function loadProfiles() {
    setLoading(true)
    setError('')
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('You must be logged in to browse.')
      myIdRef.current = user.id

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
        .select('id, name, university, major, year, nationality, profile_type, gender')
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

  async function pollMutuals() {
    const myId = myIdRef.current
    if (!myId || hasMatchRef.current) return
    try {
      const { data: sentInterests } = await supabase
        .from('interests')
        .select('receiver_id')
        .eq('sender_id', myId)
      if (!sentInterests?.length) return

      const sentToIds = sentInterests.map((r) => r.receiver_id)

      const { data: theyLikeMe } = await supabase
        .from('interests')
        .select('sender_id')
        .eq('receiver_id', myId)
        .in('sender_id', sentToIds)
      if (!theyLikeMe?.length) return

      for (const m of theyLikeMe) {
        if (!mutualNotifiedRef.current.has(m.sender_id)) {
          mutualNotifiedRef.current.add(m.sender_id)
          const profile = profilesRef.current.find((p) => p.id === m.sender_id)
          if (profile) {
            setMutualPopup({ id: m.sender_id, name: profile.name })
            return
          }
        }
      }
    } catch (_) {}
  }

  async function handleInterested(e, profileId) {
    e.stopPropagation()
    if (interestedIds.has(profileId)) return
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      await supabase.from('interests').insert({
        sender_id: user.id,
        receiver_id: profileId,
      })
      setInterestedIds((prev) => new Set([...prev, profileId]))

      const profile = profiles.find((p) => p.id === profileId)
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)
      setInterestBanner({ name: profile?.name || '' })
      bannerTimerRef.current = setTimeout(() => setInterestBanner(null), 4000)
    } catch (_) {}
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/signup')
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-[#C0392B] border-t-transparent animate-spin" />
          <p className="text-sm text-[#8E8E93]">Finding your matches…</p>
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

  return (
    <div className="min-h-screen bg-[#1C1C1E] px-4 py-8 pb-24">
      <div className="max-w-2xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-4 animate-fade-in">
          <div>
            <h1 className="text-2xl font-bold text-white">Find a roommate</h1>
            {!hasMatch && (
              <p className="text-sm text-[#8E8E93] mt-0.5">
                {profiles.length} profile{profiles.length !== 1 ? 's' : ''} matched
              </p>
            )}
          </div>
          <button
            onClick={handleLogout}
            className="btn-press text-xs text-[#8E8E93] hover:text-white border border-[#3A3A3C] rounded-xl px-3 py-1.5 transition-colors"
          >
            Log out
          </button>
        </div>

        {/* Issue 1: Interest sent banner */}
        {interestBanner && (
          <div className="animate-slide-up mb-4 bg-[#2C2C2E] border border-[#4ade80]/30 rounded-2xl px-4 py-3 flex items-start justify-between gap-3">
            <p className="text-sm text-white leading-snug">
              Interest sent to <span className="font-bold">{interestBanner.name}</span>.{' '}
              <span className="text-[#8E8E93]">If they're interested too, you'll be able to chat.</span>
            </p>
            <button
              onClick={() => { clearTimeout(bannerTimerRef.current); setInterestBanner(null) }}
              className="text-[#8E8E93] hover:text-white shrink-0 text-lg leading-none mt-0.5 transition-colors"
            >
              ×
            </button>
          </div>
        )}

        {/* Confirmed match banner */}
        {hasMatch ? (
          <div className="animate-scale-in bg-[#2C2C2E] border border-[#4ade80]/30 rounded-2xl px-6 py-5">
            <div className="flex items-center gap-3 mb-1">
              <span className="text-2xl">🎉</span>
              <p className="text-base font-bold text-white">You've confirmed a roommate!</p>
            </div>
            <p className="text-sm text-[#8E8E93] ml-9">
              Head to Myriad reception together to sort your room.
            </p>
          </div>
        ) : profiles.length === 0 ? (
          <div className="animate-fade-in bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-12 text-center">
            <p className="text-white text-sm font-semibold mb-1">No profiles found yet</p>
            <p className="text-[#8E8E93] text-xs">Check back soon — more students are joining.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {profiles.map((profile, index) => {
              const alreadyInterested = interestedIds.has(profile.id)
              return (
                <div
                  key={profile.id}
                  className={`animate-fade-in stagger-${Math.min(index + 1, 5)} bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-5 cursor-pointer hover:border-[#8E8E93]/40 transition-all duration-200`}
                  onClick={() => navigate(`/profile/${profile.id}`)}
                >
                  {/* Top row: name + score */}
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h2 className="text-base font-bold text-white">{profile.name}</h2>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                          profile.profile_type === 'has_room'
                            ? 'bg-blue-500/15 text-blue-400'
                            : 'bg-purple-500/15 text-purple-400'
                        }`}>
                          {profile.profile_type === 'has_room' ? 'Has a room' : 'Looking'}
                        </span>
                      </div>
                      {profile.university && (
                        <p className="text-sm text-white/80 mb-0.5">{profile.university}</p>
                      )}
                      {[profile.major, profile.year, profile.nationality].some(Boolean) && (
                        <p className="text-xs text-[#8E8E93]">
                          {[profile.major, profile.year, profile.nationality].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    {/* Score */}
                    <div className="text-right shrink-0">
                      <p className="text-3xl font-bold leading-none" style={{ color: scoreColor(profile.score) }}>
                        {profile.score}%
                      </p>
                      <p className="text-xs text-[#8E8E93] mt-0.5">{profile.matchLabel}</p>
                    </div>
                  </div>

                  {/* Match bar */}
                  <div className="w-full bg-[#3A3A3C] rounded-full h-1 mb-4 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${profile.score}%`, backgroundColor: scoreBarColor(profile.score) }}
                    />
                  </div>

                  {/* Interests */}
                  {profile.interests.slice(0, 4).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {profile.interests.slice(0, 4).map((tag) => (
                        <span key={tag} className="text-xs px-2.5 py-1 bg-[#3A3A3C] text-[#8E8E93] rounded-xl">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Buttons */}
                  <div className="flex gap-2 pt-3 border-t border-[#3A3A3C]">
                    <button
                      onClick={(e) => { e.stopPropagation(); navigate(`/profile/${profile.id}`) }}
                      className="btn-press flex-1 py-2 rounded-xl text-xs font-semibold border border-[#3A3A3C] text-[#8E8E93] hover:border-[#8E8E93] hover:text-white transition-all"
                    >
                      View profile
                    </button>
                    <button
                      onClick={(e) => handleInterested(e, profile.id)}
                      disabled={alreadyInterested}
                      className={`btn-press flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${
                        alreadyInterested
                          ? 'bg-[#3A3A3C] text-[#4ade80] cursor-default'
                          : 'bg-[#C0392B] hover:bg-[#a93226] text-white'
                      }`}
                    >
                      {alreadyInterested ? 'Interest sent ✓' : 'Interested'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Issue 2: Mutual interest popup */}
      {mutualPopup && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 px-4 animate-fade-in-fast">
          <div
            className="bg-[#2C2C2E] rounded-3xl p-8 max-w-sm w-full text-center animate-scale-in"
            style={{ border: '1.5px solid #C0392B', boxShadow: '0 0 40px rgba(192,57,43,0.25)' }}
          >
            <div className="text-5xl mb-4">🔥</div>
            <h2 className="text-xl font-bold text-white mb-2 leading-snug">
              You and <span className="text-[#C0392B]">{mutualPopup.name}</span> are both interested!
            </h2>
            <p className="text-[#8E8E93] text-sm mb-7 leading-relaxed">
              You can now message each other. Start a conversation and find out if you're a good fit!
            </p>
            <button
              onClick={() => { setMutualPopup(null); navigate('/messages') }}
              className="btn-press w-full bg-[#C0392B] hover:bg-[#a93226] text-white font-bold py-4 rounded-2xl text-sm transition-colors mb-2"
            >
              Start chatting →
            </button>
            <button
              onClick={() => setMutualPopup(null)}
              className="btn-press w-full text-[#8E8E93] hover:text-white text-sm py-2 transition-colors"
            >
              Maybe later
            </button>
          </div>
        </div>
      )}

      {/* Issue 3: Bottom nav */}
      <BottomNav />
    </div>
  )
}
