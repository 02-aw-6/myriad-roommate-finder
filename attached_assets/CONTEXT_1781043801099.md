# Myriad Roommate Finder — Project Context

## What This App Does
A web app for Myriad accommodation students to find compatible roommates based on lifestyle
compatibility. Both incoming students and current residents unhappy with their roommate can use it.
Students fill out a questionnaire, get matched with others by a scoring algorithm, and can message
matches in-app. Once both people confirm each other as roommates, their profiles are hidden and
they go to Myriad reception together to request a shared room.

## Tech Stack
- **Frontend:** React + Tailwind CSS (via Vite)
- **Backend:** Supabase (Postgres database, Auth, Storage, Realtime)
- **Hosting (dev):** Replit
- **Hosting (prod):** Vercel (frontend) + Supabase cloud (backend)

---

## Folder Structure
Strictly maintain this structure. Never create files outside it without asking.

```
/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   ├── pages/
│   │   ├── LandingPage.jsx
│   │   ├── SignUp.jsx
│   │   ├── Questionnaire.jsx
│   │   ├── Browse.jsx
│   │   ├── Profile.jsx
│   │   ├── Messages.jsx
│   │   └── MyProfile.jsx
│   ├── lib/
│   │   ├── supabase.js
│   │   └── compatibility.js
│   ├── hooks/
│   ├── App.jsx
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
| name | text | Display name |
| email | text | Personal email |
| profile_type | text | 'has_room' or 'looking_for_room' |
| gender | text | 'male' or 'female' |
| year | text | Year of study |
| major | text | Course / degree |
| bio | text | About me (looking_for_room only) |
| avatar_url | text | Supabase Storage URL |
| is_active | boolean | true = visible in browse, false = found a roommate |
| created_at | timestamp | Auto-generated |

### room_listings
Only created by users with profile_type = 'has_room'.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK | References profiles.id |
| floor | text | Floor number or wing |
| photo_urls | text[] | Up to 3 room photo URLs |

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

### messages
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| sender_id | uuid FK | References profiles.id |
| receiver_id | uuid FK | References profiles.id |
| content | text | Message body |
| created_at | timestamp | Auto-generated |

### interests
Tracks when a user taps "Interested" on someone. When mutual, messaging unlocks.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| sender_id | uuid FK | The user who tapped Interested |
| receiver_id | uuid FK | The profile they tapped it on |
| created_at | timestamp | Auto-generated |

### matches
Created when both users confirm roommate. Both profiles flip to is_active = false.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user1_id | uuid FK | References profiles.id |
| user2_id | uuid FK | References profiles.id |
| confirmed_at | timestamp | Auto-generated |

---

## Compatibility Scoring Algorithm
Lives in src/lib/compatibility.js. Never inline scoring logic in components.

### Weights
| Category | Weight |
|---|---|
| sleep_schedule | 25% |
| cleanliness | 20% |
| interests | 20% |
| social_personality | 15% |
| study_location | 10% |
| sharing_attitude | 10% |

### Scoring Rules
- MCQ questions (Q1-Q5): exact match = full points, 1 option apart = half points, 2+ apart = 0
- Interests (Q6): 3+ shared = full points, 1-2 shared = half points, 0 shared = 0 points
- Final score = weighted sum as percentage (0-100)

### Answer Order (for distance calculation)
- sleep_schedule: ['before_midnight', 'midnight_2am', 'after_2am', 'no_schedule']
- cleanliness: ['daily', 'every_few_days', 'when_bad']
- social_personality: ['introvert', 'in_between', 'extrovert']
- study_location: ['in_room', 'both', 'study_room']
- sharing_attitude: ['totally_fine', 'small_things_only', 'prefer_separate']

---

## Browse Filter Logic
- has_room: sees only looking_for_room profiles WHERE gender matches AND is_active = true
- looking_for_room: sees ALL profiles WHERE gender matches AND is_active = true
- Filtering always happens in the Supabase query, never in the frontend

---

## Matching Flow
1. User A taps "Interested" on User B → inserted into interests table
2. App checks if mutual → if yes, messaging unlocks for both
3. They chat and agree to room together
4. Either taps "Confirm Roommate" → other gets prompted to confirm
5. Both confirm → inserted into matches table → both is_active set to false
6. Both disappear from browse
7. They go to Myriad reception together

---

## Sign Up Flow
1. Name, email, password
2. Gender: Male / Female
3. Profile type: Has a room / Looking for a room
4. Questionnaire (6 questions)
5. If has_room: add floor and room photos
6. Profile goes live in browse

---

## Interests Tag List
Padel, Football, Basketball, Cricket, Gym, Gaming, Pool/Billiards, Cooking,
Parties, Music, Dance, Movies/TV, Anime, Art/Design, Tech/Coding, Trading,
Reading, Photography, Fashion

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
- INSERT: via Supabase function only

### General Rules
- Never select('*') on messages
- Never store auth tokens manually
- Always handle loading and error states
- Never expose another user's email in UI
- Always filter by gender and is_active in browse queries

---

## Coding Standards
- Functional React components with hooks only
- Tailwind only for styling
- Supabase only called from /pages or /hooks
- All Supabase calls use async/await with try/catch
- Remove all console.logs before launch

---

## Build Progress
- Phase 1: Project setup + Supabase connection DONE
- Phase 2: Create database tables in Supabase CURRENT
- Phase 3: Auth + sign up screen
- Phase 4: Questionnaire
- Phase 5: Compatibility algorithm
- Phase 6: Browse screen
- Phase 7: Profile view
- Phase 8: Messaging
- Phase 9: Confirm roommate flow
- Phase 10: Landing page + polish + launch
