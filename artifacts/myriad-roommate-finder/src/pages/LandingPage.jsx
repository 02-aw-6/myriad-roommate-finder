import { useNavigate } from 'react-router-dom'

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create your profile',
    desc: 'Sign up and answer a quick lifestyle questionnaire so we can understand your living habits.',
  },
  {
    step: '02',
    title: 'Browse matches',
    desc: 'See ranked, compatible roommates. Every profile shows a match score based on your answers.',
  },
  {
    step: '03',
    title: 'Connect & confirm',
    desc: 'Message your top match, agree to room together, and head to Myriad reception.',
  },
]

export default function LandingPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-[#1C1C1E] text-white flex flex-col">

      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-5 max-w-4xl mx-auto w-full">
        <span className="text-lg font-bold tracking-tight text-white">Myriad</span>
        <button
          onClick={() => navigate('/login')}
          className="btn-press text-sm text-[#8E8E93] hover:text-white transition-colors"
        >
          Log in
        </button>
      </nav>

      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16 max-w-3xl mx-auto w-full">
        <div className="animate-slide-up">
          <div className="inline-flex items-center gap-2 bg-[#2C2C2E] border border-[#3A3A3C] rounded-full px-4 py-1.5 mb-8">
            <span className="w-2 h-2 rounded-full bg-[#C0392B] animate-pulse" />
            <span className="text-xs text-[#8E8E93] font-medium">Myriad Accommodation</span>
          </div>

          <h1 className="text-5xl font-bold tracking-tight leading-tight mb-5">
            Find your perfect<br />
            <span className="text-[#C0392B]">roommate.</span>
          </h1>

          <p className="text-[#8E8E93] text-lg leading-relaxed mb-10 max-w-xl mx-auto">
            Answer a few questions about your lifestyle, then get matched with compatible students
            at Myriad accommodation.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => navigate('/signup')}
              className="btn-press bg-[#C0392B] hover:bg-[#a93226] text-white font-semibold px-8 py-3.5 rounded-2xl transition-colors text-sm"
            >
              Get started
            </button>
            <button
              onClick={() => navigate('/login')}
              className="btn-press bg-[#2C2C2E] hover:bg-[#3A3A3C] border border-[#3A3A3C] text-white font-semibold px-8 py-3.5 rounded-2xl transition-colors text-sm"
            >
              Log in
            </button>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="px-6 py-16 max-w-4xl mx-auto w-full">
        <h2 className="text-sm font-semibold text-[#8E8E93] uppercase tracking-widest text-center mb-10">
          How it works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {HOW_IT_WORKS.map((item, i) => (
            <div
              key={item.step}
              className={`animate-fade-in stagger-${i + 1} bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-6`}
            >
              <span className="text-[#C0392B] text-xs font-bold tracking-widest">{item.step}</span>
              <h3 className="text-white font-semibold mt-3 mb-2">{item.title}</h3>
              <p className="text-[#8E8E93] text-sm leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="text-center py-8 text-xs text-[#3A3A3C]">
        Myriad Roommate Finder · Myriad Accommodation
      </footer>
    </div>
  )
}
