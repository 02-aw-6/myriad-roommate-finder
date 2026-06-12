import { useState, useEffect, useRef } from 'react'
import supabase from '../lib/supabase'
import BottomNav from '../components/BottomNav'

export default function Messages() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [myId, setMyId] = useState(null)
  const [myProfileType, setMyProfileType] = useState(null)
  const myIdRef = useRef(null)

  const [conversations, setConversations] = useState([])
  const conversationsRef = useRef([])
  const [activeConvo, setActiveConvo] = useState(null)
  const activeConvoRef = useRef(null)

  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)

  const [matchByPartner, setMatchByPartner] = useState({})
  const matchByPartnerRef = useRef({})
  const [incomingRequest, setIncomingRequest] = useState(null)
  const incomingRequestRef = useRef(null)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)

  const bottomRef = useRef(null)
  const channelRef = useRef(null)
  const pollIntervalRef = useRef(null)
  const messagesRef = useRef([])

  useEffect(() => { conversationsRef.current = conversations }, [conversations])
  useEffect(() => { matchByPartnerRef.current = matchByPartner }, [matchByPartner])
  useEffect(() => { incomingRequestRef.current = incomingRequest }, [incomingRequest])
  useEffect(() => {
    messagesRef.current = messages
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    loadConversations()
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current)
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    }
  }, [])

  async function loadConversations() {
    setLoading(true)
    setError('')
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user) throw new Error('You must be logged in to view messages.')
      setMyId(user.id)
      myIdRef.current = user.id

      const { data: myProfile } = await supabase.from('profiles').select('profile_type').eq('id', user.id).single()
      if (myProfile) setMyProfileType(myProfile.profile_type)

      const { data: sentInterests, error: sentError } = await supabase.from('interests').select('receiver_id').eq('sender_id', user.id)
      if (sentError) throw sentError

      const sentToIds = sentInterests.map((r) => r.receiver_id)
      if (sentToIds.length === 0) { setConversations([]); setLoading(false); return }

      const { data: mutualInterests, error: mutualError } = await supabase.from('interests').select('sender_id').eq('receiver_id', user.id).in('sender_id', sentToIds)
      if (mutualError) throw mutualError

      const mutualIds = mutualInterests.map((r) => r.sender_id)
      if (mutualIds.length === 0) { setConversations([]); setLoading(false); return }

      const { data: profiles, error: profilesError } = await supabase.from('profiles').select('id, name, major, year, profile_type').in('id', mutualIds)
      if (profilesError) throw profilesError

      const convosWithLastMessage = await Promise.all(
        profiles.map(async (profile) => {
          const { data: lastMsgs } = await supabase
            .from('messages').select('content, created_at, sender_id')
            .or(`and(sender_id.eq.${user.id},receiver_id.eq.${profile.id}),and(sender_id.eq.${profile.id},receiver_id.eq.${user.id})`)
            .order('created_at', { ascending: false }).limit(1)
          return { ...profile, lastMessage: lastMsgs?.[0] || null }
        })
      )

      convosWithLastMessage.sort((a, b) => {
        if (!a.lastMessage && !b.lastMessage) return 0
        if (!a.lastMessage) return 1
        if (!b.lastMessage) return -1
        return new Date(b.lastMessage.created_at) - new Date(a.lastMessage.created_at)
      })
      setConversations(convosWithLastMessage)
    } catch (err) {
      setError(err.message || 'Failed to load conversations.')
    } finally {
      setLoading(false)
    }
  }

  async function fetchMatchStatus(partnerId) {
    const currentMyId = myIdRef.current
    if (!currentMyId || !partnerId) return null
    const { data } = await supabase.from('matches').select('id, status, user1_id, user2_id')
      .or(`and(user1_id.eq.${currentMyId},user2_id.eq.${partnerId}),and(user1_id.eq.${partnerId},user2_id.eq.${currentMyId})`)
      .maybeSingle()
    return data ? { id: data.id, status: data.status, iAmUser1: data.user1_id === currentMyId } : null
  }

  function startPolling(partnerId) {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    pollIntervalRef.current = setInterval(async () => {
      const currentMyId = myIdRef.current
      const convo = activeConvoRef.current
      if (!currentMyId) return

      if (convo && convo.id === partnerId) {
        try {
          const { data } = await supabase.from('messages').select('id, sender_id, receiver_id, content, created_at')
            .or(`and(sender_id.eq.${currentMyId},receiver_id.eq.${partnerId}),and(sender_id.eq.${partnerId},receiver_id.eq.${currentMyId})`)
            .order('created_at', { ascending: true })
          if (data) {
            const existingIds = new Set(messagesRef.current.map((m) => m.id))
            const newMsgs = data.filter((m) => !existingIds.has(m.id))
            if (newMsgs.length > 0) {
              setMessages((prev) => [...prev, ...newMsgs])
              const latest = newMsgs[newMsgs.length - 1]
              setConversations((prev) => prev.map((c) => c.id === partnerId
                ? { ...c, lastMessage: { content: latest.content, created_at: latest.created_at, sender_id: latest.sender_id } }
                : c
              ))
            }
          }
        } catch (_) {}

        try {
          const freshMatch = await fetchMatchStatus(partnerId)
          const prev = matchByPartnerRef.current[partnerId]
          if (prev?.iAmUser1 && prev?.status === 'pending' && freshMatch?.status === 'confirmed') {
            await supabase.from('profiles').update({ is_active: false }).eq('id', currentMyId)
          }
          setMatchByPartner((prevMap) => ({ ...prevMap, [partnerId]: freshMatch }))
        } catch (_) {}
      }

      if (!incomingRequestRef.current) {
        try {
          const { data: incoming } = await supabase.from('matches').select('id, user1_id').eq('user2_id', currentMyId).eq('status', 'pending').limit(1).maybeSingle()
          if (incoming) {
            const partner = conversationsRef.current.find((c) => c.id === incoming.user1_id)
            if (partner) setIncomingRequest({ matchId: incoming.id, partnerId: incoming.user1_id, partnerName: partner.name })
          }
        } catch (_) {}
      }
    }, 3000)
  }

  async function openConversation(partner) {
    if (channelRef.current) { supabase.removeChannel(channelRef.current); channelRef.current = null }
    if (pollIntervalRef.current) { clearInterval(pollIntervalRef.current); pollIntervalRef.current = null }

    setActiveConvo(partner)
    activeConvoRef.current = partner
    setMessages([])
    messagesRef.current = []
    setMessagesLoading(true)

    const currentMyId = myIdRef.current
    try {
      const { data, error: msgsError } = await supabase.from('messages').select('id, sender_id, receiver_id, content, created_at')
        .or(`and(sender_id.eq.${currentMyId},receiver_id.eq.${partner.id}),and(sender_id.eq.${partner.id},receiver_id.eq.${currentMyId})`)
        .order('created_at', { ascending: true })
      if (msgsError) throw msgsError
      setMessages(data || [])
    } catch (_) { setMessages([]) } finally { setMessagesLoading(false) }

    try {
      const matchState = await fetchMatchStatus(partner.id)
      setMatchByPartner((prev) => ({ ...prev, [partner.id]: matchState }))
    } catch (_) {}

    const channel = supabase.channel(`messages-${currentMyId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new
        const convo = activeConvoRef.current
        if (!convo) return
        if (msg.sender_id === convo.id && msg.receiver_id === myIdRef.current) {
          setMessages((prev) => { if (prev.some((m) => m.id === msg.id)) return prev; return [...prev, msg] })
        }
      }).subscribe()
    channelRef.current = channel
    startPolling(partner.id)
  }

  async function handleSend(e) {
    e.preventDefault()
    const content = newMessage.trim()
    if (!content || !activeConvo || sending) return
    setSending(true)
    setNewMessage('')
    try {
      const { data, error: sendError } = await supabase.from('messages')
        .insert({ sender_id: myId, receiver_id: activeConvo.id, content })
        .select('id, sender_id, receiver_id, content, created_at').single()
      if (sendError) throw sendError
      setMessages((prev) => [...prev, data])
      setConversations((prev) => prev.map((c) => c.id === activeConvo.id
        ? { ...c, lastMessage: { content, created_at: new Date().toISOString(), sender_id: myId } } : c
      ))
    } catch (_) { setNewMessage(content) } finally { setSending(false) }
  }

  async function handleConfirmClick() {
    if (!activeConvo || !myId) return
    const match = await fetchMatchStatus(activeConvo.id)
    setMatchByPartner((prev) => ({ ...prev, [activeConvo.id]: match }))
    if (!match) { setConfirmDialogOpen(true); return }
    if (match.status === 'confirmed') return
    if (match.status === 'pending' && match.iAmUser1) return
    if (match.status === 'pending' && !match.iAmUser1) {
      setIncomingRequest({ matchId: match.id, partnerId: activeConvo.id, partnerName: activeConvo.name })
    }
  }

  async function handleSendRequest() {
    if (!activeConvo || !myId) return
    setConfirmLoading(true)
    try {
      const { data, error: insertError } = await supabase.from('matches')
        .insert({ user1_id: myId, user2_id: activeConvo.id, status: 'pending' }).select('id').single()
      if (insertError) throw insertError
      setMatchByPartner((prev) => ({ ...prev, [activeConvo.id]: { id: data.id, status: 'pending', iAmUser1: true } }))
      setConfirmDialogOpen(false)
    } catch (_) { setConfirmDialogOpen(false) } finally { setConfirmLoading(false) }
  }

  async function handleAccept() {
    if (!incomingRequest) return
    setConfirmLoading(true)
    try {
      const { error: updateError } = await supabase.from('matches').update({ status: 'confirmed' }).eq('id', incomingRequest.matchId)
      if (updateError) throw updateError
      await supabase.from('profiles').update({ is_active: false }).eq('id', myId)
      setMatchByPartner((prev) => ({ ...prev, [incomingRequest.partnerId]: { id: incomingRequest.matchId, status: 'confirmed', iAmUser1: false } }))
      setIncomingRequest(null)
    } catch (_) { setIncomingRequest(null) } finally { setConfirmLoading(false) }
  }

  async function handleDecline() {
    if (!incomingRequest) return
    setConfirmLoading(true)
    try {
      await supabase.from('matches').delete().eq('id', incomingRequest.matchId)
      setMatchByPartner((prev) => ({ ...prev, [incomingRequest.partnerId]: null }))
      setIncomingRequest(null)
    } catch (_) { setIncomingRequest(null) } finally { setConfirmLoading(false) }
  }

  function formatTime(ts) {
    if (!ts) return ''
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1C1C1E] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 rounded-full border-2 border-[#C0392B] border-t-transparent animate-spin" />
          <p className="text-sm text-[#8E8E93]">Loading messages…</p>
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

  const activeMatch = activeConvo ? (matchByPartner[activeConvo.id] ?? null) : null
  const isWaiting = activeMatch?.status === 'pending' && activeMatch?.iAmUser1 === true
  const isConfirmed = activeMatch?.status === 'confirmed'
  const bothLookingForRoom = myProfileType === 'looking_for_room' && activeConvo?.profile_type === 'looking_for_room'

  return (
    <div className="flex flex-col bg-[#1C1C1E]" style={{ height: 'calc(100vh - 64px)' }}>
      <div className="flex flex-1 overflow-hidden max-w-5xl mx-auto w-full">

        {/* Sidebar */}
        <div className={`w-72 shrink-0 border-r border-[#3A3A3C] bg-[#2C2C2E] flex flex-col ${activeConvo ? 'hidden sm:flex' : 'flex'}`}>
          <div className="px-5 py-4 border-b border-[#3A3A3C]">
            <h1 className="text-base font-bold text-white">Messages</h1>
          </div>

          {conversations.length === 0 ? (
            <div className="flex-1 flex items-center justify-center px-6 text-center">
              <p className="text-sm text-[#8E8E93] leading-relaxed">
                No conversations yet — express interest in someone to start chatting
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {conversations.map((convo) => (
                <button
                  key={convo.id}
                  onClick={() => openConversation(convo)}
                  className={`w-full text-left px-5 py-4 border-b border-[#3A3A3C]/50 transition-colors ${
                    activeConvo?.id === convo.id
                      ? 'bg-[#3A3A3C]'
                      : 'hover:bg-[#3A3A3C]/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#3A3A3C] flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-[#8E8E93]">
                        {convo.name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{convo.name}</p>
                      {convo.lastMessage ? (
                        <p className="text-xs text-[#8E8E93] mt-0.5 truncate">
                          {convo.lastMessage.sender_id === myId ? 'You: ' : ''}
                          {convo.lastMessage.content}
                        </p>
                      ) : (
                        <p className="text-xs text-[#3A3A3C] mt-0.5">No messages yet</p>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chat panel */}
        <div className={`flex-1 flex flex-col ${activeConvo ? 'flex' : 'hidden sm:flex'}`}>
          {!activeConvo ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm text-[#3A3A3C]">Select a conversation</p>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="px-5 py-3.5 border-b border-[#3A3A3C] bg-[#2C2C2E] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setActiveConvo(null)}
                    className="sm:hidden text-[#8E8E93] hover:text-white text-sm shrink-0 transition-colors"
                  >
                    ←
                  </button>
                  <div className="w-8 h-8 rounded-full bg-[#3A3A3C] flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-[#8E8E93]">
                      {activeConvo.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{activeConvo.name}</p>
                    {(activeConvo.major || activeConvo.year) && (
                      <p className="text-xs text-[#8E8E93] truncate">
                        {[activeConvo.major, activeConvo.year].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  onClick={handleConfirmClick}
                  disabled={isWaiting || isConfirmed}
                  className={`btn-press shrink-0 text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                    isConfirmed
                      ? 'bg-[#22c55e]/15 text-[#4ade80] border border-[#22c55e]/30 cursor-default'
                      : isWaiting
                      ? 'bg-[#eab308]/10 text-[#facc15] border border-[#eab308]/30 cursor-default'
                      : 'bg-[#C0392B] hover:bg-[#a93226] text-white'
                  }`}
                >
                  {isConfirmed
                    ? '✓ Confirmed'
                    : isWaiting
                    ? `⏳ Waiting…`
                    : 'Confirm Roommate'}
                </button>
              </div>

              {/* Confirmed banner */}
              {isConfirmed && (
                <div className="px-5 py-3 bg-[#22c55e]/10 border-b border-[#22c55e]/20 animate-fade-in-fast">
                  <p className="text-sm font-semibold text-[#4ade80]">
                    Roommate confirmed! 🎉 Go to Myriad reception together to request your shared room.
                  </p>
                  {bothLookingForRoom && (
                    <p className="text-xs text-[#4ade80]/70 mt-0.5">
                      You can request a shared room assignment together.
                    </p>
                  )}
                </div>
              )}

              {/* Messages area */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
                {messagesLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="w-5 h-5 rounded-full border-2 border-[#C0392B] border-t-transparent animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-[#8E8E93] text-center py-8">
                    No messages yet — say hello!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.sender_id === myIdRef.current
                    return (
                      <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`flex flex-col gap-1 max-w-[72%] ${isMe ? 'items-end' : 'items-start'}`}>
                          <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                            isMe
                              ? 'bg-[#C0392B] text-white rounded-br-sm'
                              : 'bg-[#2C2C2E] text-white rounded-bl-sm border border-[#3A3A3C]'
                          }`}>
                            {msg.content}
                          </div>
                          <p className="text-xs text-[#8E8E93] px-1">{formatTime(msg.created_at)}</p>
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <form
                onSubmit={handleSend}
                className="px-4 py-3 border-t border-[#3A3A3C] bg-[#2C2C2E] flex gap-2"
              >
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Message…"
                  className="flex-1 bg-[#3A3A3C] border border-[#3A3A3C] text-white placeholder-[#8E8E93] rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#8E8E93] transition-colors"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sending}
                  className="btn-press px-4 py-2.5 bg-[#C0392B] hover:bg-[#a93226] text-white text-sm font-semibold rounded-2xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Send request dialog */}
      {confirmDialogOpen && activeConvo && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4 animate-fade-in-fast">
          <div className="bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-scale-in">
            <h2 className="text-base font-bold text-white mb-2">
              Send request to {activeConvo.name}?
            </h2>
            <p className="text-sm text-[#8E8E93] mb-6 leading-relaxed">
              They'll get a notification to accept or decline. You'll both be removed from browse once they accept.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDialogOpen(false)}
                disabled={confirmLoading}
                className="btn-press flex-1 py-2.5 rounded-xl text-sm font-semibold border border-[#3A3A3C] text-[#8E8E93] hover:border-[#8E8E93] hover:text-white transition-all disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSendRequest}
                disabled={confirmLoading}
                className="btn-press flex-1 py-2.5 rounded-xl text-sm font-bold bg-[#C0392B] hover:bg-[#a93226] text-white transition-colors disabled:opacity-50"
              >
                {confirmLoading ? 'Sending…' : 'Send Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming request popup */}
      {incomingRequest && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4 animate-fade-in-fast">
          <div className="bg-[#2C2C2E] border border-[#3A3A3C] rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-scale-in">
            <div className="text-3xl mb-4 text-center">🏠</div>
            <h2 className="text-base font-bold text-white mb-2 text-center">
              {incomingRequest.partnerName} wants you as their roommate!
            </h2>
            <p className="text-sm text-[#8E8E93] mb-6 leading-relaxed text-center">
              Accept to confirm the match. You'll both be removed from browse.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleDecline}
                disabled={confirmLoading}
                className="btn-press flex-1 py-2.5 rounded-xl text-sm font-semibold border border-[#f87171]/30 text-[#f87171] hover:bg-[#f87171]/10 transition-all disabled:opacity-50"
              >
                Decline ✗
              </button>
              <button
                onClick={handleAccept}
                disabled={confirmLoading}
                className="btn-press flex-1 py-2.5 rounded-xl text-sm font-bold bg-[#C0392B] hover:bg-[#a93226] text-white transition-colors disabled:opacity-50"
              >
                {confirmLoading ? 'Accepting…' : 'Accept ✓'}
              </button>
            </div>
          </div>
        </div>
      )}
      <BottomNav />
    </div>
  )
}
