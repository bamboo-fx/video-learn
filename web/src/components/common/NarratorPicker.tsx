import { Square, Volume2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Narrator } from "@/lib/api"

/** Plays one narrator's ElevenLabs sample at a time. Free: it's ElevenLabs' own preview. */
export function useSample() {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const stop = () => {
    audio.current?.pause()
    audio.current = null
    setPlaying(null)
  }
  const play = (n: Narrator) => {
    stop()
    const a = new Audio(n.sample)
    audio.current = a
    a.onended = a.onerror = () => {
      if (audio.current === a) stop()
    }
    setPlaying(n.key)
    a.play().catch(() => {
      if (audio.current === a) stop()
    })
  }
  useEffect(() => () => audio.current?.pause(), [])
  return { playing, play, stop }
}

/** Who reads the lesson: one toggle per narrator, and a button to hear the chosen one. */
export function NarratorPicker({ narrators, value, onChange }: { narrators: Narrator[]; value: string; onChange: (key: string) => void }) {
  const sample = useSample()
  const chosen = narrators.find((n) => n.key === value) ?? narrators[0]
  if (!chosen) return null
  const hearing = sample.playing === chosen.key
  return (
    <span className="flex items-center gap-0.5">
      <ToggleGroup
        type="single"
        value={chosen.key}
        onValueChange={(v) => {
          if (!v) return
          onChange(v)
          // hearing one voice and clicking the other plays the other, so they're easy to compare
          const next = narrators.find((n) => n.key === v)
          if (sample.playing && next) sample.play(next)
        }}
        variant="outline"
        size="sm"
        spacing={0}
        aria-label="Narrator"
      >
        {narrators.map((n) => (
          <ToggleGroupItem key={n.key} value={n.key} title={n.about} aria-label={`${n.name}, ${n.about.toLowerCase()} voice`}>
            {n.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => (hearing ? sample.stop() : sample.play(chosen))}
        aria-label={hearing ? `Stop ${chosen.name}'s sample` : `Hear ${chosen.name}`}
        title={hearing ? "Stop" : `Hear ${chosen.name}`}
        className={hearing ? "text-ember hover:text-ember" : "text-muted-foreground"}
      >
        {hearing ? <Square className="fill-current" aria-hidden /> : <Volume2 aria-hidden />}
      </Button>
    </span>
  )
}
