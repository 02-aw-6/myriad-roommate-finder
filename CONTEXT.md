# Myriad Roommate Finder — Project Context

## What This App Does
A web app for Myriad accommodation students (500+ residents) with three pillars:
1. **Roommate Finder** — matches students on lifestyle compatibility before they arrive
2. **Find Your People** — helps students find friends by nationality and shared interests (Pillar 2 - planned)
3. **Myriad Community Feed** — a public noticeboard replacing fragmented WhatsApp groups (Pillar 3 - planned)

Both incoming students and current residents can use it. Once two people confirm as roommates,
they go to Myriad reception together to request a shared room.

## Tech Stack
- **Frontend:** React + Tailwind CSS (via Vite)
- **Backend:** Supabase (Postgres database, Auth, Storage, Realtime)
- **Hosting (dev):** Replit
- **Hosting (prod):** Vercel (frontend) + Supabase cloud (backend)
- **Mobile:** PWA wrapper planned (manifest + service worker) — no native app yet

---

## Folder Structure
Strictly maintain this structure. Never create files outside it without asking.

```
/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   └── BottomNav.jsx       # Persistent bottom navigation
│   ├── pages/
│   │   ├── LandingPage.jsx
│   │   ├── SignUp.jsx
│   │   ├── Login.jsx
│   │   ├── Questionnaire.jsx
│   │   ├── Browse.jsx
│   │   ├── Profile.jsx
│   │   ├── Messages.jsx
│   │   └── MyProfile.jsx
│   ├── lib/
│   │   ├── supabase.js          # Supabase client ONLY place keys are used
│   │   └── compatibility.js     # Compatibility scoring algorithm
│   ├── hooks/
│   ├── App.jsx                  # Routing + auth guard
│   └── main.jsx
├── CONTEXT.md
└── vite.config.js
```

---

## Database Schema (6 tables)

### profiles
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | Linked to Supabase auth user |
| name | text | Display name — no emojis allowed |
| email | text | Personal email |
| profile_type | text | 'has_room' or 'looking_for_room' |
| gender | text | 'male' or 'female' |
| nationality | text | Country name — nullable, selected from dropdown |
| university | text | University name — nullable |
| year | text | 'Year 1' / 'Year 2' / 'Year 3' / 'Year 4' — nullable |
| major | text | Course / degree — nullable |
| bio | text | About me as a roommate (looking_for_room only) — nullable |
| avatar_url | text | Supabase Storage URL — nullable |
| is_active | boolean | true = visible in browse, false = found a roommate |
| created_at | timestamp | Auto-generated |

### room_listings
Only created by users with profile_type = 'has_room'.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK | References profiles.id |
| floor | text | Floor number or wing — nullable |
| photo_urls | text[] | Up to 3 room photo URLs from Supabase Storage |

### questionnaire_answers
| Column | Type | Notes |
|---|---|---|
| user_id | uuid FK PK | References profiles.id, one row per user |
| sleep_schedule | text | 'before_midnight' / 'midnight_2am' / 'after_2am' / 'no_schedule' |
| cleanliness | text | 'daily' / 'every_few_days' / 'when_bad' |
| social_personality | text | 'introvert' / 'in_between' / 'extrovert' |
| study_location | text | 'in_room' / 'study_room' / 'both' |
| sharing_attitude | text | 'totally_fine' / 'small_things_only' / 'prefer_separate' |
| interests | text[] | Array of selected interest tags |
| food_choice | text | 'vegetarian' / 'non_vegetarian' |
| smoking | text | 'yes' / 'outside_only' / 'no' |

### messages
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| sender_id | uuid FK | References profiles.id |
| receiver_id | uuid FK | References profiles.id |
| content | text | Message body |
| created_at | timestamp | Auto-generated |

### interests
Tracks when a user taps Interested on someone. When mutual, messaging unlocks.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| sender_id | uuid FK | The user who tapped Interested |
| receiver_id | uuid FK | The profile they tapped |
| created_at | timestamp | Auto-generated |
| UNIQUE | (sender_id, receiver_id) | One interest per pair |

### matches
Created when both users confirm roommate. Both profiles flip to is_active = false.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user1_id | uuid FK | References profiles.id |
| user2_id | uuid FK | References profiles.id |
| status | text | 'pending' or 'confirmed' |
| confirmed_at | timestamp | Auto-generated |

---

## Supabase Storage Buckets
Two storage buckets must exist in Supabase Storage:

**avatars** — profile photos
- Public bucket
- Max file size: 2MB
- Accepted types: image/jpeg, image/png, image/webp
- File path: {user_id}/avatar.jpg

**room-photos** — room photos for has_room users
- Public bucket
- Max file size: 5MB per photo
- Accepted types: image/jpeg, image/png, image/webp
- File path: {user_id}/{timestamp}.jpg

---

## Sign Up Flow (updated)
1. Name (text — no emojis, validated with regex)
2. Email + password
3. Gender: Male / Female
4. Profile type: Has a room / Looking for a room
5. Nationality (dropdown — list of countries)
6. Year of study (Year 1 / Year 2 / Year 3 / Year 4)
7. Major (text input)
8. University (text input — required)
8. Profile photo upload (optional but encouraged)
9. Complete questionnaire (6 questions)
10. If has_room: add floor number and room photos (optional)
11. Bio — "about me as a roommate" (looking_for_room only, optional)
12. Profile goes live in browse

---

## Compatibility Scoring Algorithm
Lives in src/lib/compatibility.js. Never inline scoring logic in components.

### Weights
| Category | Weight |
|---|---|
| sleep_schedule | 20% |
| cleanliness | 15% |
| interests | 15% |
| social_personality | 10% |
| study_location | 10% |
| sharing_attitude | 10% |
| smoking | 15% |
| food_choice | 5% |

### Scoring Rules
- MCQ (Q1-Q5): exact match = full points, 1 apart = half, 2+ apart = 0
- Interests: 3+ shared = full, 1-2 shared = half, 0 = 0
- Final score = weighted sum as percentage (0-100)

### Answer Order
- food_choice: ['vegetarian', 'non_vegetarian']
- smoking: ['no', 'outside_only', 'yes']
- sleep_schedule: ['before_midnight', 'midnight_2am', 'after_2am', 'no_schedule']
- cleanliness: ['daily', 'every_few_days', 'when_bad']
- social_personality: ['introvert', 'in_between', 'extrovert']
- study_location: ['in_room', 'both', 'study_room']
- sharing_attitude: ['totally_fine', 'small_things_only', 'prefer_separate']

---

## Browse Filter Logic
- has_room: sees only looking_for_room profiles WHERE gender matches AND is_active = true
- looking_for_room: sees ALL profiles WHERE gender matches AND is_active = true
- Never show the logged in user's own profile
- Filtering always happens in the Supabase query, never in the frontend

---

## Matching Flow
1. User A taps Interested on User B → inserted into interests table
2. App checks if mutual → if yes, messaging unlocks for both
3. Mutual match popup appears on browse screen for both users
4. They chat and agree to room together
5. Either taps Confirm Roommate → other gets popup to confirm
6. Both confirm → inserted into matches table → both is_active = false
7. Both disappear from browse
8. They go to Myriad reception together

---

## Interests Tag List
Padel, Football, Basketball, Cricket, Gym, Gaming, Pool/Billiards, Cooking,
Parties, Music, Dance, Movies/TV, Anime, Art/Design, Tech/Coding, Trading,
Reading, Photography, Fashion

---

## Auth Guard — CRITICAL
Every protected page must check for a valid Supabase session on load.
If no session exists, redirect immediately to /login.
Protected pages: Browse, Profile, Messages, MyProfile, Questionnaire.
Public pages: LandingPage, SignUp, Login.

Implement auth guard in App.jsx using a ProtectedRoute wrapper component:
```jsx
function ProtectedRoute({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
  }, [])
  if (loading) return <div>Loading...</div>
  if (!session) return <Navigate to="/login" />
  return children
}
```

---

## Security Rules — NEVER BREAK THESE

### API Keys
- Publishable key in Replit Secrets as VITE_SUPABASE_ANON_KEY
- URL in Replit Secrets as VITE_SUPABASE_URL
- Secret key NEVER touches the frontend. Ever.
- Keys only imported in src/lib/supabase.js

### RLS Policies
**profiles**
- SELECT: authenticated users can read active profiles (is_active = true)
- INSERT: auth.uid() = id
- UPDATE: auth.uid() = id

**room_listings**
- SELECT: all authenticated users
- INSERT/UPDATE: auth.uid() = user_id

**questionnaire_answers**
- SELECT: all authenticated users (needed for scoring)
- INSERT/UPDATE: auth.uid() = user_id

**messages**
- SELECT: only where sender_id = auth.uid() OR receiver_id = auth.uid()
- INSERT: only where sender_id = auth.uid()

**interests**
- SELECT: all authenticated users
- INSERT: only where sender_id = auth.uid()
- DELETE: only where sender_id = auth.uid()

**matches**
- SELECT: only where user1_id = auth.uid() OR user2_id = auth.uid()
- INSERT: auth.uid() = user1_id
- UPDATE: auth.uid() = user2_id (recipient accepts/declines)
- DELETE: auth.uid() = user2_id (recipient declines)

### Storage Policies
**avatars bucket**
- SELECT: public (anyone can view)
- INSERT: auth.uid() matches folder name
- UPDATE: auth.uid() matches folder name

**room-photos bucket**
- SELECT: public (anyone can view)
- INSERT: auth.uid() matches folder name

### General Rules
- Never select('*') on messages
- Never store auth tokens manually
- Always handle loading and error states in every component
- Never expose another user's email in the UI
- Always filter by gender and is_active in browse queries
- Name field must reject emojis — use regex: /[\u{1F300}-\u{1FFFF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u
- All new columns added to profiles must be nullable — never NOT NULL without a migration plan

---

## Coding Standards
- Functional React components with hooks only
- Tailwind only for styling — dark charcoal (#1C1C1E) + crimson (#C0392B) + white theme
- Supabase only called from /pages or /hooks
- All Supabase calls use async/await with try/catch
- Remove all console.logs before launch
- Mobile first — test all UI at 390px width minimum

---

## Build Progress
- Phase 1: Project setup + Supabase connection ✅
- Phase 2: Database tables with RLS ✅
- Phase 3: Auth + sign up screen ✅
- Phase 4: Questionnaire ✅
- Phase 5: Compatibility algorithm ✅
- Phase 6: Browse screen ✅
- Phase 7: Profile view ✅
- Phase 8: Mutual interest system ✅
- Phase 9: Messaging ✅
- Phase 10: Confirm roommate flow ✅
- Phase 11: UI redesign (charcoal + crimson) ✅
- Phase 12: Bottom navigation ✅
- Phase 13: CURRENT — Fix Pillar 1 issues:
  - Auth guard on all protected routes
  - Profile photo upload
  - Room photo upload
  - My Profile screen rebuild
  - Add nationality, year, major to sign up
  - Emoji restriction on name field
  - Move log out to My Profile
  - Mobile responsiveness fixes
- Phase 14: Find Your People (Pillar 2)
- Phase 15: Community Feed (Pillar 3)
- Phase 16: PWA wrapper + push notifications
- Phase 17: Myriad management partnership