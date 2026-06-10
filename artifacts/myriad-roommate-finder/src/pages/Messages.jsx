import { useState, useEffect, useRef } from 'react'
import supabase from '../lib/supabase'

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

  // { [partnerId]: { id, status, iAmUser1 } | null }
  const [matchByPartner, setMatchByPartner] = useState({})
  const matchByPartnerRef = useRef({})

  // Incoming request popup from the other side
  const [incomingRequest, setIncomingRequest] = useState(null)
  // { matchId, partnerId, partnerName }
  const incomingRequestRef = useRef(null)

  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)

  const bottomRef = useRef(null)
  const channelRef = useRef(null)
  const pollIntervalRef = useRef(null)
  const messagesRef = useRef([])

  // Keep refs in sync with state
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

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('profile_type')
        .eq('id', user.id)
        .single()
      if (myProfile) setMyProfileType(myProfile.profile_type)

      const { data: sentInterests, error: sentError } = await supabase
        .from('interests')
        .select('receiver_id')
        .eq('sender_id', user.id)
      if (sentError) throw sentError

      const sentToIds = sentInterests.map((r) => r.receiver_id)
      if (sentToIds.length === 0) {
        setConversations([])
        setLoading(false)
        return
      }

      const { data: mutualInterests, error: mutualError } = await supabase
        .from('interests')
        .select('sender_id')
        .eq('receiver_id', user.id)
        .in('sender_id', sentToIds)
      if (mutualError) throw mutualError

      const mutualIds = mutualInterests.map((r) => r.sender_id)
      if (mutualIds.length === 0) {
        setConversations([])
        setLoading(false)
        return
      }

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, name, major, year, profile_type')
        .in('id', mutualIds)
      if (profilesError) throw profilesError

      const convosWithLastMessage = await Promise.all(
        profiles.map(async (profile) => {
          const { data: lastMsgs } = await supabase
            .from('messages')
            .select('content, created_at, sender_id')
            .or(
              `and(sender_id.eq.${user.id},receiver_id.eq.${profile.id}),` +
              `and(sender_id.eq.${profile.id},receiver_id.eq.${user.id})`
            )
            .order('created_at', { ascending: false })
            .limit(1)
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
    const { data } = await supabase
      .from('matches')
      .select('id, status, user1_id, user2_id')
      .or(
        `and(user1_id.eq.${currentMyId},user2_id.eq.${partnerId}),` +
        `and(user1_id.eq.${partnerId},user2_id.eq.${currentMyId})`
      )
      .maybeSingle()
    return data
      ? { id: data.id, status: data.status, iAmUser1: data.user1_id === currentMyId }
      : null
  }

  function startPolling(partnerId) {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)

    pollIntervalRef.current = setInterval(async () => {
      const currentMyId = myIdRef.current
      const convo = activeConvoRef.current
      if (!currentMyId) return

      // --- Poll messages ---
      if (convo && convo.id === partnerId) {
        try {
          const { data } = await supabase
            .from('messages')
            .select('id, sender_id, receiver_id, content, created_at')
            .or(
              `and(sender_id.eq.${currentMyId},receiver_id.eq.${partnerId}),` +
              `and(sender_id.eq.${partnerId},receiver_id.eq.${currentMyId})`
            )
            .order('created_at', { ascending: true })

          if (data) {
            const existingIds = new Set(messagesRef.current.map((m) => m.id))
            const newMsgs = data.filter((m) => !existingIds.has(m.id))
            if (newMsgs.length > 0) {
              setMessages((prev) => [...prev, ...newMsgs])
              const latest = newMsgs[newMsgs.length - 1]
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === partnerId
                    ? { ...c, lastMessage: { content: latest.content, created_at: latest.created_at, sender_id: latest.sender_id } }
                    : c
                )
              )
            }
          }
        } catch (_) {}

        // --- Poll match status for active convo ---
        try {
          const freshMatch = await fetchMatchStatus(partnerId)
          const prev = matchByPartnerRef.current[partnerId]

          // If I was waiting (user1, pending) and partner just accepted → set my is_active=false
          if (prev?.iAmUser1 && prev?.status === 'pending' && freshMatch?.status === 'confirmed') {
            await supabase.from('profiles').update({ is_active: false }).eq('id', currentMyId)
          }

          setMatchByPartner((prevMap) => ({ ...prevMap, [partnerId]: freshMatch }))
        } catch (_) {}
      }

      // --- Poll for incoming requests (any partner sent me a pending request) ---
      if (!incomingRequestRef.current) {
        try {
          const { data: incoming } = await supabase
            .from('matches')
            .select('id, user1_id')
            .eq('user2_id', currentMyId)
            .eq('status', 'pending')
            .limit(1)
            .maybeSingle()

          if (incoming) {
            const partner = conversationsRef.current.find((c) => c.id === incoming.user1_id)
            if (partner) {
              setIncomingRequest({
                matchId: incoming.id,
                partnerId: incoming.user1_id,
                partnerName: partner.name,
              })
            }
          }
        } catch (_) {}
      }
    }, 3000)
  }

  async function openConversation(partner) {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current)
      channelRef.current = null
    }
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current)
      pollIntervalRef.current = null
    }

    setActiveConvo(partner)
    activeConvoRef.current = partner
    setMessages([])
    messagesRef.current = []
    setMessagesLoading(true)

    const currentMyId = myIdRef.current

    try {
      const { data, error: msgsError } = await supabase
        .from('messages')
        .select('id, sender_id, receiver_id, content, created_at')
        .or(
          `and(sender_id.eq.${currentMyId},receiver_id.eq.${partner.id}),` +
          `and(sender_id.eq.${partner.id},receiver_id.eq.${currentMyId})`
        )
        .order('created_at', { ascending: true })
      if (msgsError) throw msgsError
      setMessages(data || [])
    } catch (_) {
      setMessages([])
    } finally {
      setMessagesLoading(false)
    }

    // Load current match status for this partner
    try {
      const matchState = await fetchMatchStatus(partner.id)
      setMatchByPartner((prev) => ({ ...prev, [partner.id]: matchState }))
    } catch (_) {}

    const channel = supabase
      .channel(`messages-${currentMyId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new
          const convo = activeConvoRef.current
          if (!convo) return
          if (msg.sender_id === convo.id && msg.receiver_id === myIdRef.current) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev
              return [...prev, msg]
            })
          }
        }
      )
      .subscribe()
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
      const { data, error: sendError } = await supabase
        .from('messages')
        .insert({ sender_id: myId, receiver_id: activeConvo.id, content })
        .select('id, sender_id, receiver_id, content, created_at')
        .single()
      if (sendError) throw sendError
      setMessages((prev) => [...prev, data])
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvo.id
            ? { ...c, lastMessage: { content, created_at: new Date().toISOString(), sender_id: myId } }
            : c
        )
      )
    } catch (_) {
      setNewMessage(content)
    } finally {
      setSending(false)
    }
  }

  // Clicked "Confirm Roommate" button
  async function handleConfirmClick() {
    if (!activeConvo || !myId) return
    const match = await fetchMatchStatus(activeConvo.id)
    setMatchByPartner((prev) => ({ ...prev, [activeConvo.id]: match }))

    if (!match) {
      // No existing match → open send-request dialog
      setConfirmDialogOpen(true)
      return
    }
    if (match.status === 'confirmed') return
    if (match.status === 'pending' && match.iAmUser1) return // already waiting
    if (match.status === 'pending' && !match.iAmUser1) {
      // They already sent a request to me → show accept/decline popup
      setIncomingRequest({ matchId: match.id, partnerId: activeConvo.id, partnerName: activeConvo.name })
    }
  }

  // Confirmed in dialog → insert pending match row
  async function handleSendRequest() {
    if (!activeConvo || !myId) return
    setConfirmLoading(true)
    try {
      const { data, error: insertError } = await supabase
        .from('matches')
        .insert({ user1_id: myId, user2_id: activeConvo.id, status: 'pending' })
        .select('id')
        .single()
      if (insertError) throw insertError
      setMatchByPartner((prev) => ({
        ...prev,
        [activeConvo.id]: { id: data.id, status: 'pending', iAmUser1: true },
      }))
      setConfirmDialogOpen(false)
    } catch (_) {
      setConfirmDialogOpen(false)
    } finally {
      setConfirmLoading(false)
    }
  }

  // Accept incoming roommate request
  async function handleAccept() {
    if (!incomingRequest) return
    setConfirmLoading(true)
    try {
      const { error: updateError } = await supabase
        .from('matches')
        .update({ status: 'confirmed' })
        .eq('id', incomingRequest.matchId)
      if (updateError) throw updateError

      // Set my own profile inactive
      await supabase.from('profiles').update({ is_active: false }).eq('id', myId)

      setMatchByPartner((prev) => ({
        ...prev,
        [incomingRequest.partnerId]: { id: incomingRequest.matchId, status: 'confirmed', iAmUser1: false },
      }))
      setIncomingRequest(null)
    } catch (_) {
      setIncomingRequest(null)
    } finally {
      setConfirmLoading(false)
    }
  }

  // Decline incoming roommate request
  async function handleDecline() {
    if (!incomingRequest) return
    setConfirmLoading(true)
    try {
      await supabase.from('matches').delete().eq('id', incomingRequest.matchId)
      setMatchByPartner((prev) => ({ ...prev, [incomingRequest.partnerId]: null }))
      setIncomingRequest(null)
    } catch (_) {
      setIncomingRequest(null)
    } finally {
      setConfirmLoading(false)
    }
  }

  function formatTime(ts) {
    if (!ts) return ''
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-400">Loading messages...</p>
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

  const activeMatch = activeConvo ? (matchByPartner[activeConvo.id] ?? null) : null
  const isWaiting = activeMatch?.status === 'pending' && activeMatch?.iAmUser1 === true
  const isConfirmed = activeMatch?.status === 'confirmed'
  const bothLookingForRoom =
    myProfileType === 'looking_for_room' && activeConvo?.profile_type === 'looking_for_room'

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <div className="flex flex-1 overflow-hidden max-w-5xl mx-auto w-full">

        {/* Sidebar */}
        <div className={`w-72 shrink-0 border-r border-gray-200 bg-white flex flex-col ${activeConvo ? 'hidden sm:flex' : 'flex'}`}>
          <div className="px-4 py-4 border-b border-gray-100">
            <h1 className="text-base font-semibold text-gray-900">Messages</h1>
          </div>

          {conversations.length === 0 ? (
            <div className="flex-1 flex items-center justify-center px-6 text-center">
              <p className="text-sm text-gray-400 leading-relaxed">
                No conversations yet — express interest in someone to start chatting
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {conversations.map((convo) => (
                <button
                  key={convo.id}
                  onClick={() => openConversation(convo)}
                  className={`w-full text-left px-4 py-3.5 border-b border-gray-50 hover:bg-gray-50 transition-colors ${
                    activeConvo?.id === convo.id ? 'bg-gray-50' : ''
                  }`}
                >
                  <p className="text-sm font-medium text-gray-900">{convo.name}</p>
                  {convo.lastMessage ? (
                    <p className="text-xs text-gray-400 mt-0.5 truncate">
                      {convo.lastMessage.sender_id === myId ? 'You: ' : ''}
                      {convo.lastMessage.content}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-300 mt-0.5">No messages yet</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chat panel */}
        <div className={`flex-1 flex flex-col ${activeConvo ? 'flex' : 'hidden sm:flex'}`}>
          {!activeConvo ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm text-gray-300">Select a conversation</p>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="px-4 py-3 border-b border-gray-200 bg-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setActiveConvo(null)}
                    className="sm:hidden text-gray-400 hover:text-gray-600 text-sm shrink-0"
                  >
                    ←
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{activeConvo.name}</p>
                    {(activeConvo.major || activeConvo.year) && (
                      <p className="text-xs text-gray-400 truncate">
                        {[activeConvo.major, activeConvo.year].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  onClick={handleConfirmClick}
                  disabled={isWaiting || isConfirmed}
                  className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                    isConfirmed
                      ? 'bg-green-50 text-green-700 border border-green-200 cursor-default'
                      : isWaiting
                      ? 'bg-amber-50 text-amber-700 border border-amber-200 cursor-default'
                      : 'bg-gray-900 text-white hover:bg-gray-700'
                  }`}
                >
                  {isConfirmed
                    ? '✓ Confirmed'
                    : isWaiting
                    ? `⏳ Waiting for ${activeConvo.name}...`
                    : 'Confirm Roommate'}
                </button>
              </div>

              {/* Confirmed success banner */}
              {isConfirmed && (
                <div className="px-4 py-3 bg-green-50 border-b border-green-100">
                  <p className="text-sm font-medium text-green-800">
                    Roommate confirmed! Go to Myriad reception together to request your shared room.
                  </p>
                  {bothLookingForRoom && (
                    <p className="text-xs text-green-700 mt-0.5">
                      You can request a shared room assignment together.
                    </p>
                  )}
                </div>
              )}

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                {messagesLoading ? (
                  <p className="text-xs text-gray-400 text-center">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center">No messages yet. Say hello!</p>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.sender_id === myIdRef.current
                    return (
                      <div key={msg.id} className={`flex w-full ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`flex flex-col gap-1 max-w-[72%] ${isMe ? 'items-end' : 'items-start'}`}>
                          <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                            isMe
                              ? 'bg-gray-900 text-white rounded-br-sm'
                              : 'bg-white border border-gray-200 text-gray-800 rounded-bl-sm'
                          }`}>
                            {msg.content}
                          </div>
                          <p className="text-xs text-gray-400 px-1">{formatTime(msg.created_at)}</p>
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Message input */}
              <form
                onSubmit={handleSend}
                className="px-4 py-3 border-t border-gray-200 bg-white flex gap-2"
              >
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 border border-gray-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sending}
                  className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-xl hover:bg-gray-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <h2 className="text-base font-semibold text-gray-900 mb-2">
              Send roommate request to {activeConvo.name}?
            </h2>
            <p className="text-sm text-gray-500 mb-6 leading-relaxed">
              They'll get a notification to accept or decline. You'll both be removed from browse once they accept.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDialogOpen(false)}
                disabled={confirmLoading}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSendRequest}
                disabled={confirmLoading}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-900 text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
              >
                {confirmLoading ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming request popup */}
      {incomingRequest && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <div className="text-2xl mb-3 text-center">🏠</div>
            <h2 className="text-base font-semibold text-gray-900 mb-2 text-center">
              {incomingRequest.partnerName} wants to confirm you as their roommate!
            </h2>
            <p className="text-sm text-gray-500 mb-6 leading-relaxed text-center">
              Accept to confirm the match. You'll both be removed from browse.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleDecline}
                disabled={confirmLoading}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-red-200 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
              >
                Decline ✗
              </button>
              <button
                onClick={handleAccept}
                disabled={confirmLoading}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-900 text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
              >
                {confirmLoading ? 'Accepting...' : 'Accept ✓'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
