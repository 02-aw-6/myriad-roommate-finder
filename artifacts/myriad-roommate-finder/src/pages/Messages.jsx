import { useState, useEffect, useRef } from 'react'
import supabase from '../lib/supabase'

export default function Messages() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [myId, setMyId] = useState(null)
  const [myProfileType, setMyProfileType] = useState(null)
  const myIdRef = useRef(null)
  const [conversations, setConversations] = useState([])
  const [activeConvo, setActiveConvo] = useState(null)
  const activeConvoRef = useRef(null)
  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [confirmedIds, setConfirmedIds] = useState(new Set())
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmSuccess, setConfirmSuccess] = useState(false)
  const bottomRef = useRef(null)
  const channelRef = useRef(null)
  const pollIntervalRef = useRef(null)
  const messagesRef = useRef([])

  useEffect(() => {
    loadConversations()
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current)
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    }
  }, [])

  useEffect(() => {
    messagesRef.current = messages
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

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
          return {
            ...profile,
            lastMessage: lastMsgs?.[0] || null,
          }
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

  function startPolling(partnerId) {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)

    pollIntervalRef.current = setInterval(async () => {
      const currentMyId = myIdRef.current
      const convo = activeConvoRef.current
      if (!currentMyId || !convo || convo.id !== partnerId) return

      try {
        const { data } = await supabase
          .from('messages')
          .select('id, sender_id, receiver_id, content, created_at')
          .or(
            `and(sender_id.eq.${currentMyId},receiver_id.eq.${partnerId}),` +
            `and(sender_id.eq.${partnerId},receiver_id.eq.${currentMyId})`
          )
          .order('created_at', { ascending: true })

        if (!data) return
        const existing = messagesRef.current
        const existingIds = new Set(existing.map((m) => m.id))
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
      } catch (_) {}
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
    setConfirmSuccess(false)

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
        .insert({
          sender_id: myId,
          receiver_id: activeConvo.id,
          content,
        })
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

  async function handleConfirm() {
    if (!activeConvo || !myId) return
    setConfirmLoading(true)
    try {
      await supabase.from('matches').insert({
        user1_id: myId,
        user2_id: activeConvo.id,
      })
      await supabase
        .from('profiles')
        .update({ is_active: false })
        .eq('id', myId)
      setConfirmedIds((prev) => new Set([...prev, activeConvo.id]))
      setConfirmDialogOpen(false)
      setConfirmSuccess(true)
    } catch (_) {
      setConfirmDialogOpen(false)
    } finally {
      setConfirmLoading(false)
    }
  }

  function formatTime(ts) {
    if (!ts) return ''
    const d = new Date(ts)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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

  const isConfirmed = activeConvo && confirmedIds.has(activeConvo.id)
  const bothLookingForRoom =
    myProfileType === 'looking_for_room' &&
    activeConvo?.profile_type === 'looking_for_room'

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
                  onClick={() => !isConfirmed && setConfirmDialogOpen(true)}
                  disabled={isConfirmed}
                  className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
                    isConfirmed
                      ? 'bg-green-50 text-green-700 border border-green-200 cursor-default'
                      : 'bg-gray-900 text-white hover:bg-gray-700'
                  }`}
                >
                  {isConfirmed ? '✓ Confirmed' : 'Confirm Roommate'}
                </button>
              </div>

              {/* Success banner */}
              {confirmSuccess && (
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
                  <p className="text-xs text-gray-400 text-center">
                    No messages yet. Say hello!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.sender_id === myIdRef.current
                    return (
                      <div
                        key={msg.id}
                        className={`flex w-full ${isMe ? 'justify-end' : 'justify-start'}`}
                      >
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

              {/* Input */}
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

      {/* Confirm dialog */}
      {confirmDialogOpen && activeConvo && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <h2 className="text-base font-semibold text-gray-900 mb-2">
              Confirm {activeConvo.name} as your roommate?
            </h2>
            <p className="text-sm text-gray-500 mb-6 leading-relaxed">
              You'll both be removed from browse once they confirm too.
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
                onClick={handleConfirm}
                disabled={confirmLoading}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-900 text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
              >
                {confirmLoading ? 'Confirming...' : 'Yes, confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
