import { useEffect, useState } from 'preact/hooks'

/** Whether a media query matches now, and again whenever it changes. */
export function useMediaQuery(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const update = () => setOn(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [query])
  return on
}
