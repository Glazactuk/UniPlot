import { useEffect, useState } from 'react'
import { todayInMoscow } from '../utils/academics'

export function useToday() {
  const [today, setToday] = useState(todayInMoscow)
  useEffect(() => {
    const refresh = () => setToday(todayInMoscow())
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return today
}
