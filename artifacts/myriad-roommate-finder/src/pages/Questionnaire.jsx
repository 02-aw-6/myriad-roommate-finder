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
  {
    key: 'food_choice',
    text: 'What is your food preference?',
    options: [
      { label: 'Vegetarian', value: 'vegetarian' },
      { label: 'Non-vegetarian', value: 'non_vegetarian' },
    ],
  },
  {
    key: 'smoking',
    text: 'Do you smoke?',
    options: [
      { label: 'No', value: 'no' },
      { label: 'Outside only', value: 'outside_only' },
      { label: 'Yes', value: 'yes' },
    ],
  },
]

const INTERESTS = [
  'Padel', 'Football', 'Basketball', 'Cricket', 'Gym', 'Gaming',
  'Pool/Billiards', 'Cooking', 'Parties', 'Music', 'Dance', 'Movies/TV',
  'Anime', 'Art/Design', 'Tech/Coding', 'Trading', 'Reading', 'Photography', 'Fashion',
]

const TOTAL = 8

export default function Questionnaire() {
  const navigate = useNavigate()

  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState({})
  const [selectedInterests, setSelectedInterests] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Step mapping:
  // 0–4  → QUESTIONS[0–4]  (Q1–Q5)
  // 5    → interests        (Q6)
  // 6    → QUESTIONS[5]    (Q7 food_choice)
  // 7    → QUESTIONS[6]    (Q8 smoking — triggers submit on selection)
  const isInterestsStep = step === 5
  const currentQuestion = !isInterestsStep
    ? QUESTIONS[step <= 4 ? step : step - 1]
    : null

  const progress = step + 1
  const progressPct = (progress / TOTAL) * 100

  function handleMCQ(key, value) {
    const updated = { ...answers, [key]: value }
    setAnswers(updated)
    if (step === TOTAL - 1) {
      setTimeout(() => submitAnswers(updated), 150)
    } else {
      setTimeout(() => setStep((s) => s + 1), 150)
    }
  }

  function toggleInterest(tag) {
    setSelectedInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    )
  }

  async function submitAnswers(finalAnswers) {
    setError('')
    setLoading(true)
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('You must be logged in to complete the questionnaire.')

      const { error: insertError } = await supabase.from('questionnaire_answers').insert({
        user_id: user.id,
        sleep_schedule: finalAnswers.sleep_schedule,
        cleanliness: finalAnswers.cleanliness,
        social_personality: finalAnswers.social_personality,
        study_location: finalAnswers.study_location,
        sharing_attitude: finalAnswers.sharing_attitude,
        interests: selectedInterests,
        food_choice: finalAnswers.food_choice,
        smoking: finalAnswers.smoking,
      })

      if (insertError) throw insertError

      navigate('/browse')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#1C1C1E] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg animate-scale-in">

        {/* Progress header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#8E8E93] uppercase tracking-widest">
              Question {progress} of {TOTAL}
            </span>
            <span className="text-xs font-bold text-[#C0392B]">
              {Math.round(progressPct)}%
            </span>
          </div>
          <div className="w-full bg-[#2C2C2E] rounded-full h-1.5 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#C0392B] transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Global error (shown after failed submit from last MCQ step) */}
        {error && !isInterestsStep && (
          <div className="bg-[#C0392B]/10 border border-[#C0392B]/30 rounded-xl px-4 py-3 mb-6">
            <p className="text-sm text-[#C0392B]">{error}</p>
          </div>
        )}

        {/* MCQ Step (Q1–Q5, Q7–Q8) */}
        {!isInterestsStep && currentQuestion && (
          <div key={step} className="animate-slide-up">
            <h2 className="text-2xl font-bold text-white mb-8 leading-snug">
              {currentQuestion.text}
            </h2>
            <div className="space-y-3">
              {currentQuestion.options.map((opt) => {
                const selected = answers[currentQuestion.key] === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={loading}
                    onClick={() => handleMCQ(currentQuestion.key, opt.value)}
                    className={`btn-press w-full text-left px-5 py-4 rounded-2xl border text-sm font-medium transition-all ${
                      selected
                        ? 'bg-[#C0392B] text-white border-[#C0392B]'
                        : 'bg-[#2C2C2E] text-white border-[#3A3A3C] hover:border-[#8E8E93]'
                    } disabled:opacity-60 disabled:cursor-not-allowed`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Interests Step (Q6) */}
        {isInterestsStep && (
          <div className="animate-slide-up">
            <h2 className="text-2xl font-bold text-white mb-2">
              What are your interests?
            </h2>
            <p className="text-[#8E8E93] text-sm mb-7">Select all that apply.</p>

            <div className="flex flex-wrap gap-2 mb-8">
              {INTERESTS.map((tag) => {
                const active = selectedInterests.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`btn-press px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                      active
                        ? 'bg-[#C0392B] text-white border-[#C0392B]'
                        : 'bg-[#2C2C2E] text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {tag}
                  </button>
                )
              })}
            </div>

            {error && (
              <div className="bg-[#C0392B]/10 border border-[#C0392B]/30 rounded-xl px-4 py-3 mb-4">
                <p className="text-sm text-[#C0392B]">{error}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setStep(6)}
              className="btn-press w-full bg-[#C0392B] hover:bg-[#a93226] text-white py-4 rounded-2xl text-sm font-bold transition-colors"
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
