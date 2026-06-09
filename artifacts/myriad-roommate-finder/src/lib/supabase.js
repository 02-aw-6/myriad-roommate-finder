import { createClient } from '@supabase/supabase-js'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export default supabase

supabase.from('profiles').select('count').then(({ data, error }) => {
  if (error) {
    console.log('Supabase connection error:', error.message)
  } else {
    console.log('Supabase connected successfully!')
  }
})
