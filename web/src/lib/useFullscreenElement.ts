import { useSyncExternalStore } from "react"

const subscribe = (onChange: () => void) => {
  document.addEventListener("fullscreenchange", onChange)
  return () => document.removeEventListener("fullscreenchange", onChange)
}

/**
 * The element in fullscreen, if any. While one is, only it shows, so menus and tooltips
 * portal into it (where they'd otherwise go to document.body and never be seen).
 */
export function useFullscreenElement(): HTMLElement | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (document.fullscreenElement as HTMLElement | null) ?? undefined,
    () => undefined,
  )
}
