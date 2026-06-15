import { useState, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import Select from 'react-select'
import { countries } from 'countries-list'
import supabase from '../lib/supabase'

const EMOJI_REGEX = /[\u{1F300}-\u{1FFFF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u

const COUNTRY_OPTIONS = [
  ...Object.values(countries)
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b))
    .map((n) => ({ value: n, label: n })),
  { value: 'Other', label: 'Other' },
]

const UNIVERSITY_LIST = [
  'American University in Dubai',
  'American University in the Emirates',
  'Amity University Dubai',
  'BITS Pilani Dubai',
  'British University in Dubai',
  'Canadian University Dubai',
  'City University of London Dubai',
  'Curtin University Dubai',
  'Emirates Aviation University',
  'Heriot-Watt University Dubai',
  'Higher Colleges of Technology Dubai',
  'Hult International Business School Dubai',
  'Institute of Management Technology Dubai',
  'London Business School Dubai',
  'Manipal University Dubai',
  'Michigan State University Dubai',
  'Middlesex University Dubai',
  'Mohammed Bin Rashid University',
  'Murdoch University Dubai',
  'Rochester Institute of Technology Dubai',
  'SP Jain School of Global Management Dubai',
  'University of Birmingham Dubai',
  'University of Bradford Dubai',
  'University of Dubai',
  'University of Wollongong in Dubai',
  'Zayed University Dubai',
  'Other',
]

const UNIVERSITY_OPTIONS = UNIVERSITY_LIST.map((u) => ({ value: u, label: u }))

const selectStyles = {
  control: (base, state) => ({
    ...base,
    backgroundColor: '#2C2C2E',
    borderColor: state.isFocused ? '#C0392B' : '#3A3A3C',
    borderRadius: '0.75rem',
    boxShadow: 'none',
    minHeight: '46px',
    fontSize: '0.875rem',
    cursor: 'text',
    '&:hover': { borderColor: '#C0392B' },
  }),
  menu: (base) => ({
    ...base,
    backgroundColor: '#2C2C2E',
    border: '1px solid #3A3A3C',
    borderRadius: '0.75rem',
    overflow: 'hidden',
    zIndex: 50,
  }),
  menuList: (base) => ({
    ...base,
    padding: 0,
    maxHeight: '200px',
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected ? '#C0392B' : state.isFocused ? '#3A3A3C' : '#2C2C2E',
    color: '#FFFFFF',
    fontSize: '0.875rem',
    cursor: 'pointer',
    '&:active': { backgroundColor: '#C0392B' },
  }),
  singleValue: (base) => ({ ...base, color: '#FFFFFF' }),
  placeholder: (base) => ({ ...base, color: '#8E8E93' }),
  input: (base) => ({ ...base, color: '#FFFFFF' }),
  indicatorSeparator: () => ({ display: 'none' }),
  dropdownIndicator: (base) => ({
    ...base,
    color: '#8E8E93',
    '&:hover': { color: '#8E8E93' },
  }),
  clearIndicator: (base) => ({
    ...base,
    color: '#8E8E93',
    '&:hover': { color: '#FFFFFF' },
  }),
  noOptionsMessage: (base) => ({
    ...base,
    color: '#8E8E93',
    fontSize: '0.875rem',
  }),
}

export default function SignUp() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [gender, setGender] = useState('')
  const [profileType, setProfileType] = useState('')
  const [university, setUniversity] = useState(null)
  const [nationality, setNationality] = useState(null)
  const [year, setYear] = useState('')
  const [major, setMajor] = useState('')
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function handlePhotoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (EMOJI_REGEX.test(name)) {
      setError('Name cannot contain emojis')
      return
    }
    if (!gender) {
      setError('Please select your gender.')
      return
    }
    if (!profileType) {
      setError('Please select your profile type.')
      return
    }
    if (!university) {
      setError('Please select your university.')
      return
    }

    setLoading(true)
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
      })

      if (authError) throw authError

      const user = authData.user
      if (!user) throw new Error('Account created but no user returned. Please try signing in.')

      let avatarUrl = null
      if (avatarFile) {
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(`${user.id}/avatar`, avatarFile, {
            upsert: true,
            contentType: avatarFile.type,
          })
        if (uploadError) throw uploadError
        const { data: urlData } = supabase.storage
          .from('avatars')
          .getPublicUrl(`${user.id}/avatar`)
        avatarUrl = urlData.publicUrl
      }

      const { error: profileError } = await supabase.from('profiles').insert({
        id: user.id,
        name,
        email,
        gender,
        profile_type: profileType,
        university: university.value,
        nationality: nationality?.value || null,
        year: year || null,
        major: major.trim() || null,
        avatar_url: avatarUrl,
        is_active: true,
      })

      if (profileError) throw profileError

      navigate('/questionnaire')
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const inputClass = "w-full bg-[#2C2C2E] border border-[#3A3A3C] text-white placeholder-[#8E8E93] rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#C0392B] transition-colors"
  const labelClass = "block text-xs font-semibold text-[#8E8E93] uppercase tracking-wide mb-2"
  const selectClass = `${inputClass} appearance-none cursor-pointer`

  return (
    <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-scale-in">

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-1">Create account</h1>
          <p className="text-[#8E8E93] text-sm">Join Myriad and find your ideal roommate</p>
        </div>

        <div className="bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-7 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Profile photo */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative w-24 h-24 rounded-full bg-[#3A3A3C] border-2 border-dashed border-[#8E8E93] hover:border-[#C0392B] transition-colors overflow-hidden flex items-center justify-center group"
              >
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <svg className="w-8 h-8 text-[#8E8E93] group-hover:text-[#C0392B] transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                )}
              </button>
              <span className="text-xs text-[#8E8E93]">
                {avatarPreview ? 'Tap to change photo' : 'Add profile photo (optional)'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handlePhotoChange}
              />
            </div>

            {/* Full name */}
            <div>
              <label className={labelClass}>Full name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className={inputClass}
              />
            </div>

            {/* Email */}
            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            {/* Password */}
            <div>
              <label className={labelClass}>Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className={inputClass}
              />
            </div>

            {/* Gender */}
            <div>
              <label className={labelClass}>Gender</label>
              <div className="flex gap-3">
                {['male', 'female'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setGender(option)}
                    className={`btn-press flex-1 py-3 rounded-xl text-sm font-semibold border transition-all ${
                      gender === option
                        ? 'bg-[#C0392B] text-white border-[#C0392B]'
                        : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                    }`}
                  >
                    {option.charAt(0).toUpperCase() + option.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Profile type */}
            <div>
              <label className={labelClass}>Profile type</label>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setProfileType('has_room')}
                  className={`btn-press w-full py-3 rounded-xl text-sm font-semibold border transition-all text-left px-4 ${
                    profileType === 'has_room'
                      ? 'bg-[#C0392B] text-white border-[#C0392B]'
                      : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                  }`}
                >
                  🏠 I have a room
                </button>
                <button
                  type="button"
                  onClick={() => setProfileType('looking_for_room')}
                  className={`btn-press w-full py-3 rounded-xl text-sm font-semibold border transition-all text-left px-4 ${
                    profileType === 'looking_for_room'
                      ? 'bg-[#C0392B] text-white border-[#C0392B]'
                      : 'bg-transparent text-[#8E8E93] border-[#3A3A3C] hover:border-[#8E8E93] hover:text-white'
                  }`}
                >
                  🔍 I'm looking for a room
                </button>
              </div>
            </div>

            {/* University */}
            <div>
              <label className={labelClass}>University <span className="text-[#C0392B]">*</span></label>
              <Select
                options={UNIVERSITY_OPTIONS}
                value={university}
                onChange={setUniversity}
                placeholder="Search your university…"
                styles={selectStyles}
                isClearable
              />
            </div>

            {/* Nationality */}
            <div>
              <label className={labelClass}>Nationality</label>
              <Select
                options={COUNTRY_OPTIONS}
                value={nationality}
                onChange={setNationality}
                placeholder="Search your country…"
                styles={selectStyles}
                isClearable
              />
            </div>

            {/* Year of study */}
            <div>
              <label className={labelClass}>Year of study</label>
              <div className="relative">
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className={`${selectClass} ${!year ? 'text-[#8E8E93]' : 'text-white'}`}
                >
                  <option value="" disabled>Select year</option>
                  {['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((y) => (
                    <option key={y} value={y} className="bg-[#2C2C2E] text-white">{y}</option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                  <svg className="w-4 h-4 text-[#8E8E93]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Major */}
            <div>
              <label className={labelClass}>Major <span className="text-[#8E8E93] normal-case font-normal">(optional)</span></label>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="e.g. Computer Science"
                className={inputClass}
              />
            </div>

            {error && (
              <div className="bg-[#C0392B]/10 border border-[#C0392B]/30 rounded-xl px-4 py-3">
                <p className="text-sm text-[#C0392B]">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-press w-full bg-[#C0392B] hover:bg-[#a93226] text-white py-3.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="text-sm text-[#8E8E93] text-center mt-5">
          Already have an account?{' '}
          <Link to="/login" className="text-white font-semibold hover:text-[#C0392B] transition-colors">
            Log in
          </Link>
        </p>
      </div>
    </div>
  )
}
