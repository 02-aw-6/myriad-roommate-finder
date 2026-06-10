import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import supabase from '../lib/supabase'

const QUESTIONS = [
  {
    key: 'sleep_schedule',
    text: 'What time do you usually go to sleep?',
    options: [
      { label: 'Before midnight', value: 'before_midnight' },
      { label: 'Midnight to 2am', value: 'midnight_2am' },
      { label: 'After 2am', value: 'after_2am' },
      { label: 'No fixed schedule', value: 'no_schedule' },
    ],
  },
  {
    key: 'cleanliness',
    text: 'How do you keep shared spaces like the floor and side tables?',
    options: [
      { label: 'Very tidy – I clean daily and throw food wrappers away immediately', value: 'daily' },
      { label: 'Reasonably tidy – I clean every few days', value: 'every_few_days' },
      { label: 'I clean when it gets bad', value: 'when_bad' },
    ],
  },
  {
    key: 'social_personality',
    text: 'How would you describe yourself socially?',
    options: [
      { label: 'Very introverted – I need my own space and quiet time', value: 'introvert' },
      { label: 'Somewhere in between', value: 'in_between' },
      { label: 'Very extroverted – I love being around people', value: 'extrovert' },
    ],
  },
  {
    key: 'study_location',
    text: 'Where do you usually study?',
    options: [
      { label: 'In my room', value: 'in_room' },
      { label: 'Study room or library', value: 'study_room' },
      { label: 'Both depending on my mood', value: 'both' },
    ],
  },
  {
    key: 'sharing_attitude',
    text: 'How do you feel about sharing snacks and small everyday items?',
    options: [
      { label: 'Totally fine with it', value: 'totally_fine' },
      { label: 'Fine with small things, not costly items', value: 'small_things_only' },
      { label: 'I prefer to keep my stuff separate', value: 'prefer_separate' },
    ],
  },
]

const INTERESTS = [
  'Padel', 'Football', 'Basketball', 'Cricket', 'Gym', 'Gaming',
  'Pool/Billiards', 'Cooking', 'Parties', 'Music', 'Dance', 'Movies/TV',
  'Anime', 'Art/Design', 'Tech/Coding', 'Trading', 'Reading', 'Photography', 'Fashion',
]

const TOTAL = 6

export default function Questionnaire() {
  const navigate = useNavigate()

  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState({})
  const [selectedInterests, setSelectedInterests] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function handleMCQ(key, value) {
    setAnswers((prev) => ({ ...prev, [key]: value }))
    setTimeout(() => setStep((s) => s + 1), 150)
  }

  function toggleInterest(tag) {
    setSelectedInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    )
  }

  async function handleSubmit() {
    setError('')
    setLoading(true)
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('You must be logged in to complete the questionnaire.')

      const { error: insertError } = await supabase.from('questionnaire_answers').insert({
        user_id: user.id,
        sleep_schedule: answers.sleep_schedule,
        cleanliness: answers.cleanliness,
        social_personality: answers.social_personality,
        study_location: answers.study_location,
        sharing_attitude: answers.sharing_attitude,
        interests: selectedInterests,
      })

      if (insertError) throw insertError

      navigate('/browse')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const isInterestsStep = step === 5
  const currentQuestion = !isInterestsStep ? QUESTIONS[step] : null
  const progress = step + 1

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-gray-200 p-8">

        <div className="mb-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">
            Question {progress} of {TOTAL}
          </p>
          <div className="w-full bg-gray-100 rounded-full h-1.5">
            <div
              className="bg-gray-900 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${(progress / TOTAL) * 100}%` }}
            />
          </div>
        </div>

        {!isInterestsStep && currentQuestion && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-5">
              {currentQuestion.text}
            </h2>
            <div className="space-y-3">
              {currentQuestion.options.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleMCQ(currentQuestion.key, opt.value)}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors ${
                    answers[currentQuestion.key] === opt.value
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isInterestsStep && (
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              What are your interests?
            </h2>
            <p className="text-sm text-gray-500 mb-5">Select all that apply.</p>
            <div className="flex flex-wrap gap-2 mb-6">
              {INTERESTS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleInterest(tag)}
                  className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                    selectedInterests.includes(tag)
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="w-full bg-gray-900 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : 'Done'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
