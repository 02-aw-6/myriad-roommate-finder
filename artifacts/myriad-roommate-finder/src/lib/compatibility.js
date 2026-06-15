const MCQ_ORDERS = {
  sleep_schedule: ['before_midnight', 'midnight_2am', 'after_2am', 'no_schedule'],
  cleanliness: ['daily', 'every_few_days', 'when_bad'],
  social_personality: ['introvert', 'in_between', 'extrovert'],
  study_location: ['in_room', 'both', 'study_room'],
  sharing_attitude: ['totally_fine', 'small_things_only', 'prefer_separate'],
  smoking: ['no', 'outside_only', 'yes'],
  food_choice: ['vegetarian', 'non_vegetarian'],
}

// Keys where only exact match scores — no half points for distance-1
const EXACT_ONLY_KEYS = new Set(['food_choice'])

const WEIGHTS = {
  sleep_schedule: 20,
  cleanliness: 15,
  smoking: 15,
  interests: 15,
  social_personality: 10,
  study_location: 10,
  sharing_attitude: 10,
  food_choice: 5,
}

const CATEGORY_LABELS = {
  sleep_schedule: 'Sleep schedule',
  cleanliness: 'Cleanliness',
  smoking: 'Smoking',
  interests: 'Interests',
  social_personality: 'Social personality',
  study_location: 'Study location',
  sharing_attitude: 'Sharing attitude',
  food_choice: 'Food preference',
}

function scoreMCQ(key, myValue, theirValue) {
  const order = MCQ_ORDERS[key]
  const myIndex = order.indexOf(myValue)
  const theirIndex = order.indexOf(theirValue)

  if (myIndex === -1 || theirIndex === -1) return { points: 0, match: 'none' }

  const distance = Math.abs(myIndex - theirIndex)

  if (distance === 0) return { points: WEIGHTS[key], match: 'full' }
  if (distance === 1 && !EXACT_ONLY_KEYS.has(key)) return { points: WEIGHTS[key] / 2, match: 'half' }
  return { points: 0, match: 'none' }
}

function scoreInterests(myInterests, theirInterests) {
  const mine = Array.isArray(myInterests) ? myInterests : []
  const theirs = Array.isArray(theirInterests) ? theirInterests : []
  const shared = mine.filter((tag) => theirs.includes(tag)).length

  if (shared >= 3) return { points: WEIGHTS.interests, match: 'full' }
  if (shared >= 1) return { points: WEIGHTS.interests / 2, match: 'half' }
  return { points: 0, match: 'none' }
}

export function calculateCompatibility(myAnswers, theirAnswers) {
  const breakdown = []
  let totalPoints = 0

  const MCQ_KEYS = [
    'sleep_schedule',
    'cleanliness',
    'social_personality',
    'study_location',
    'sharing_attitude',
    'smoking',
    'food_choice',
  ]

  for (const key of MCQ_KEYS) {
    const { points, match } = scoreMCQ(key, myAnswers[key], theirAnswers[key])
    totalPoints += points
    breakdown.push({
      category: CATEGORY_LABELS[key],
      weight: WEIGHTS[key],
      points,
      match,
      myValue: myAnswers[key] ?? null,
      theirValue: theirAnswers[key] ?? null,
    })
  }

  const { points: interestPoints, match: interestMatch } = scoreInterests(
    myAnswers.interests,
    theirAnswers.interests
  )
  totalPoints += interestPoints
  breakdown.push({
    category: CATEGORY_LABELS.interests,
    weight: WEIGHTS.interests,
    points: interestPoints,
    match: interestMatch,
    myValue: myAnswers.interests ?? [],
    theirValue: theirAnswers.interests ?? [],
  })

  return {
    score: Math.round(totalPoints),
    breakdown,
  }
}

export function getMatchLabel(score) {
  if (score >= 80) return 'Excellent match'
  if (score >= 60) return 'Good match'
  if (score >= 40) return 'Decent match'
  return 'Poor match'
}

// --- Quick test ---
const personA = {
  sleep_schedule: 'before_midnight',
  cleanliness: 'daily',
  social_personality: 'introvert',
  study_location: 'in_room',
  sharing_attitude: 'totally_fine',
  smoking: 'no',
  food_choice: 'vegetarian',
  interests: ['Gym', 'Gaming', 'Music', 'Cooking'],
}

const personB = {
  sleep_schedule: 'midnight_2am',
  cleanliness: 'daily',
  social_personality: 'in_between',
  study_location: 'both',
  sharing_attitude: 'totally_fine',
  smoking: 'no',
  food_choice: 'non_vegetarian',
  interests: ['Gym', 'Gaming', 'Football'],
}

const result = calculateCompatibility(personA, personB)
console.log('Score:', result.score, '|', getMatchLabel(result.score))
console.log('Breakdown:')
result.breakdown.forEach(({ category, weight, points, match, myValue, theirValue }) => {
  console.log(`  ${category}: ${points}/${weight} (${match}) — me: ${JSON.stringify(myValue)} | them: ${JSON.stringify(theirValue)}`)
})
