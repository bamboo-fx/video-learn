import {
  AudioLines,
  Captions,
  CaptionsOff,
  Check,
  CloudOff,
  FastForward,
  History as HistoryIcon,
  Link2,
  Loader2,
  Maximize,
  Mic,
  Minimize,
  Pause,
  Play,
  Plus,
  Rewind,
  SkipBack,
  SkipForward,
  Users,
  X,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { Logo } from "@/components/common/bits"
import { Stage } from "@/components/stage/Stage"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TextShimmer } from "@/components/ui/text-shimmer"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ApiError, githubUrl, type VersionFull } from "@/lib/api"
import { deleteScene, duplicateScene, insertScene, MAX_SCENES, moveScene, updateScene } from "@/lib/edit"
import { buildTimeline, captionAt, clock, sceneAt } from "@/lib/timing"
import { RATES, usePlayback } from "@/lib/usePlayback"
import { cn } from "@/lib/utils"

import { AskAI } from "./AskAI"
import { History } from "./History"
import { SceneInspector, VoiceRow } from "./SceneInspector"
import { Script } from "./Script"
import { ShareDialog } from "./ShareDialog"
import { Timeline } from "./Timeline"
import type { EditorHost, NarratorHost, VoiceState } from "./types"

export function Editor({ host, banner }: { host: EditorHost; banner?: React.ReactNode }) {
  const { voices } = host
  // Looking at an older version puts its storyboard on the stage in place of the lesson's.
  // It plays like any lesson; nothing can be changed until you stop looking.
  const [viewing, setViewing] = useState<VersionFull | null>(null)
  const board = viewing?.storyboard ?? host.board
  // while an AI edit runs, hand edits pause, so its reply can't overwrite what you typed
  const editable = host.editable && !host.locked && !viewing
  const voiceState = viewing
    ? (id: string): VoiceState => {
        const scene = board.scenes.find((s) => s.id === id)
        return scene && voices[id]?.text === scene.narration ? { kind: "voiced" } : { kind: "stale" }
      }
    : host.voiceState
  // an older version's code may come from an older commit
  const repo = viewing?.repo_sha && host.repo ? { name: host.repo.name, sha: viewing.repo_sha } : host.repo
  const [sharing, setSharing] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const timeline = useMemo(() => buildTimeline(board, voices), [board, voices])
  const pb = usePlayback(timeline)
  const [selectedId, setSelectedId] = useState<string | null>(board.scenes[0]?.id ?? null)
  const [cc, setCc] = useState(true)
  const [tab, setTab] = useState(host.editable ? "scene" : "script")
  // someone who just became an editor (an invite or claim link answered) lands on the editing tab
  const [wasEditable, setWasEditable] = useState(host.editable)
  if (host.editable !== wasEditable) {
    setWasEditable(host.editable)
    if (host.editable && tab === "script") setTab("scene")
  }

  const current = sceneAt(timeline, pb.time)
  const activeId = pb.playing ? (current?.id ?? null) : selectedId
  const activeIndex = Math.max(0, board.scenes.findIndex((s) => s.id === activeId))
  const activeScene = board.scenes[activeIndex] ?? null
  const shownTiming = pb.playing ? current : timeline.scenes[activeIndex]
  const local = shownTiming ? pb.time - shownTiming.start : 0
  const inScene = shownTiming && pb.time >= shownTiming.start && pb.time < shownTiming.start + shownTiming.duration
  // Paused, show the whole scene (a half-empty slide reads as broken); playing, reveal on cue.
  const preview = !pb.playing
  const shown = shownTiming?.reveals.map((r) => (preview ? true : inScene ? local >= r : false))
  const caption = cc && pb.playing && inScene ? (captionAt(shownTiming, local)?.text ?? null) : null

  // when playback stops, keep the scene it stopped on selected
  useEffect(() => {
    if (!pb.playing && current) setSelectedId(current.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pb.playing])

  // a scene that no longer exists can't stay selected
  useEffect(() => {
    if (selectedId && !board.scenes.some((s) => s.id === selectedId)) setSelectedId(board.scenes[0]?.id ?? null)
  }, [board, selectedId])

  const select = useCallback(
    (id: string) => {
      setSelectedId(id)
      const t = timeline.scenes.find((s) => s.id === id)
      if (t) pb.seek(t.start + 0.001)
    },
    [timeline, pb],
  )

  const seek = (t: number) => {
    pb.seek(t)
    const s = sceneAt(timeline, t)
    if (s) setSelectedId(s.id)
  }

  const step = (by: -1 | 1) => {
    const i = Math.max(0, Math.min(board.scenes.length - 1, activeIndex + by))
    select(board.scenes[i].id)
  }

  /** Jump by seconds. Playback carries on from the new spot if it was playing. */
  const skip = (by: number) => seek(pb.time + by)

  // Fullscreen takes the stage column (the stage and its controls), so play, skip, speed and
  // captions still work. Where the browser can't fullscreen a page element (Safari on an
  // iPhone), the column fills the window instead.
  const stageColumn = useRef<HTMLElement>(null)
  const [full, setFull] = useState(false)
  const enterFull = () => {
    setFull(true)
    stageColumn.current?.requestFullscreen?.().catch(() => {}) // refused: it still fills the window
  }
  const exitFull = () => {
    setFull(false)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }
  const toggleFull = () => (full ? exitFull() : enterFull())
  // Esc (or the browser's own control) ends real fullscreen without asking us
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFull(false)
    }
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const stepRate = (by: -1 | 1) => {
    const i = RATES.indexOf(pb.rate as (typeof RATES)[number])
    pb.setRate(RATES[Math.max(0, Math.min(RATES.length - 1, (i < 0 ? RATES.indexOf(1) : i) + by))])
  }

  // The keys video players have taught everyone, unless you're typing: Space or K plays and
  // pauses, the arrows skip 5 seconds (as the buttons do), J and L skip 10, and < and >
  // change the speed. F goes fullscreen, and Esc leaves it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a control that already used the key (a menu button opening its menu) keeps it
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement
      if (el.closest("input, textarea, select, [contenteditable], [role=combobox], [role=slider]")) return
      // arrows and letters already mean something in tabs, menus and dialogs, and Space on a
      // button that opens a menu opens the menu
      const inWidget = !!el.closest("[role=tablist], [role=menu], [role=listbox], [role=radiogroup], [role=dialog], [aria-haspopup]")
      if (e.code === "Space") {
        if (inWidget) return
        e.preventDefault()
        pb.toggle()
        return
      }
      if (inWidget) return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const act: Record<string, () => void> = {
        k: pb.toggle,
        ArrowLeft: () => skip(-SKIP),
        ArrowRight: () => skip(SKIP),
        j: () => skip(-SKIP_LONG),
        l: () => skip(SKIP_LONG),
        "<": () => stepRate(-1),
        ">": () => stepRate(1),
        f: toggleFull,
      }
      if (full) act.Escape = exitFull
      if (!Object.hasOwn(act, key)) return
      e.preventDefault()
      act[key]()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pb, timeline, full])

  const patchScene = (id: string, patch: Parameters<typeof updateScene>[2]) => host.setBoard(updateScene(board, id, patch))
  const stale = board.scenes.filter((s) => voiceState(s.id).kind === "stale").length
  const editors = host.sharing?.people.length ?? 0

  const goBackToViewed = async () => {
    if (!viewing || !host.history || restoring) return
    setRestoring(true)
    try {
      await host.history.restore(viewing.id)
      toast.success(`The lesson is back at version ${viewing.number}.`, { description: "The versions after it are still in History, so you can undo this." })
      setViewing(null)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't go back to that version.")
    } finally {
      setRestoring(false)
    }
  }

  const sceneName = (id: string) => {
    const i = board.scenes.findIndex((s) => s.id === id)
    return i >= 0 ? `Scene ${i + 1}, ${board.scenes[i].heading}:` : "A scene"
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background animate-in duration-200 fade-in lg:h-dvh lg:overflow-hidden">
      {/* top bar */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-3 sm:px-4">
        <Logo className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
        <div className="mx-1 h-5 w-px bg-border" aria-hidden />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-medium">{board.title}</h1>
          <p className="truncate text-[11px] text-muted-foreground">
            {repo ? (
              <a href={githubUrl(repo)} target="_blank" rel="noreferrer" className="font-mono hover:text-foreground hover:underline">
                {repo.name}@{repo.sha.slice(0, 7)}
              </a>
            ) : null}
            {repo ? " · " : ""}
            {board.scenes.length} scenes · {clock(timeline.total)}
          </p>
        </div>
        {editable && host.saveState ? <SaveBadge state={host.saveState} error={host.saveError} /> : null}
        {editable && host.narrator && host.narrator.options.length > 1 ? <NarratorMenu narrator={host.narrator} /> : null}
        {editable && host.voiceAll && stale > 0 ? (
          <Button size="sm" variant="secondary" onClick={host.voiceAll} className="hidden sm:inline-flex">
            <Mic /> Voice {stale} {stale === 1 ? "scene" : "scenes"}
          </Button>
        ) : null}
        {host.shareUrl ? (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" variant="outline" onClick={() => setSharing(true)} aria-label={editors > 1 ? `Share. ${editors} people can edit` : "Share"}>
                  {editors > 1 ? <Users /> : <Link2 />}
                  <span className="hidden sm:inline">Share</span>
                  {editors > 1 ? <span className="font-mono tabular-nums">{editors}</span> : null}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{host.sharing ? "Links to watch, or to edit together" : "A link anyone can watch"}</TooltipContent>
            </Tooltip>
            <ShareDialog open={sharing} onOpenChange={setSharing} shareUrl={host.shareUrl} sharing={host.sharing} />
          </>
        ) : null}
      </header>
      {banner}
      {viewing ? (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ember/40 bg-ember-soft/60 px-4 py-2 text-xs">
          <HistoryIcon className="size-3.5 shrink-0 text-ember" aria-hidden />
          <span className="min-w-0 flex-1 basis-56 text-muted-foreground">
            <span className="font-medium text-foreground">
              You're looking at version {viewing.number}
              {viewing.name ? `, “${viewing.name}”` : ""}
            </span>{" "}
            from {new Date(viewing.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}. The lesson itself hasn't changed.
          </span>
          <span className="flex gap-1.5">
            <Button size="xs" onClick={goBackToViewed} disabled={restoring || !!host.locked}>
              {restoring ? <Loader2 className="animate-spin" /> : null} Go back to this version
            </Button>
            <Button size="xs" variant="outline" onClick={() => setViewing(null)}>
              <X /> Stop looking
            </Button>
          </span>
        </div>
      ) : null}
      {host.locked ? (
        <div role="status" className="flex items-center gap-2 border-b border-border bg-ember-soft/40 px-4 py-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 shrink-0 animate-spin text-ember motion-reduce:animate-none" aria-hidden /> <TextShimmer duration={2.4}>{host.locked}</TextShimmer>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* scene rail */}
        <nav aria-label="Scenes" className="hidden w-[232px] shrink-0 flex-col border-r border-border bg-panel lg:flex">
          <ScrollArea className="min-h-0 flex-1">
            <ol className="flex flex-col gap-2 p-3">
              {board.scenes.map((scene, i) => (
                <li key={scene.id}>
                  <SceneThumb
                    index={i}
                    title={board.title}
                    scene={scene}
                    active={scene.id === activeId}
                    voice={voiceState(scene.id)}
                    seconds={timeline.scenes[i]?.duration ?? 0}
                    onClick={() => select(scene.id)}
                  />
                </li>
              ))}
            </ol>
          </ScrollArea>
          {editable ? (
            <div className="border-t border-border p-3">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                disabled={board.scenes.length >= MAX_SCENES}
                title={board.scenes.length >= MAX_SCENES ? `A lesson has at most ${MAX_SCENES} scenes` : undefined}
                onClick={() => {
                  const r = insertScene(board, activeId)
                  host.setBoard(r.board)
                  setSelectedId(r.id)
                }}
              >
                <Plus /> Add scene
              </Button>
            </div>
          ) : null}
        </nav>

        {/* stage */}
        <main ref={stageColumn} className={cn("flex min-w-0 flex-1 flex-col", full && "fixed inset-0 z-50 bg-background")}>
          <div
            className={cn(
              "flex min-h-0 flex-1 items-center justify-center bg-[radial-gradient(ellipse_at_center,oklch(0.2_0.008_275),transparent_70%)]",
              full ? "p-2 sm:p-4" : "p-3 sm:p-6",
            )}
          >
            <div
              className={cn(
                "w-full",
                // the stage as large as the screen allows, leaving the transport row
                full
                  ? "max-w-[min(100%,calc((100dvh-80px)*16/9))]"
                  : "max-w-[min(100%,calc((100dvh-56px-176px-140px)*16/9))] max-lg:max-w-full",
              )}
            >
              <StageGestures playing={pb.playing} boosted={pb.boost !== null} onBoost={(on) => pb.setBoost(on ? HOLD_RATE : null)} onSkip={skip}>
                <Stage
                  scene={activeScene}
                  shown={shown}
                  index={activeIndex}
                  count={board.scenes.length}
                  lessonTitle={board.title}
                  caption={caption}
                  className="rounded-[14px] shadow-[0_40px_90px_-30px_oklch(0_0_0/0.9),0_0_0_1px_oklch(1_0_0/0.06)]"
                />
              </StageGestures>
            </div>
          </div>

          {/* transport */}
          <div className="flex shrink-0 items-center gap-2 border-t border-border px-3 py-2.5 sm:px-5">
            {/* on a phone the scene strip below does previous and next, so the row has room to skip */}
            <TransportButton label="Previous scene" onClick={() => step(-1)} className="max-sm:hidden">
              <SkipBack />
            </TransportButton>
            <TransportButton label={`Back ${SKIP} seconds`} keys="←" onClick={() => skip(-SKIP)}>
              <Rewind />
            </TransportButton>
            <Button size="icon-lg" className="rounded-full" onClick={pb.toggle} aria-label={pb.playing ? "Pause" : "Play"}>
              {pb.playing ? <Pause className="fill-current" /> : <Play className="ml-0.5 fill-current" />}
            </Button>
            <TransportButton label={`Forward ${SKIP} seconds`} keys="→" onClick={() => skip(SKIP)}>
              <FastForward />
            </TransportButton>
            <TransportButton label="Next scene" onClick={() => step(1)} className="max-sm:hidden">
              <SkipForward />
            </TransportButton>
            <span className="ml-1 font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums" aria-live="off">
              <span className="text-foreground">{clock(pb.time)}</span>
              <span className="max-sm:hidden"> / {clock(timeline.total)}</span>
            </span>
            {/* phone scrubber, in place of the timeline */}
            <input
              type="range"
              min={0}
              max={Math.max(1, timeline.total)}
              step={0.1}
              value={pb.time}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Playhead"
              className={cn("mx-2 h-1 min-w-0 flex-1 cursor-pointer accent-[var(--ember)]", !full && "lg:hidden")}
            />
            <div className="ml-auto flex items-center gap-1">
              {pb.audioError ? (
                <span role="status" className="text-xs text-destructive">
                  {pb.audioError}
                </span>
              ) : null}
              <SpeedMenu rate={pb.rate} onRate={pb.setRate} />
              <Button variant="ghost" size="icon-sm" onClick={() => setCc((v) => !v)} aria-pressed={cc} aria-label={cc ? "Hide captions" : "Show captions"}>
                {cc ? <Captions /> : <CaptionsOff />}
              </Button>
              <TransportButton label={full ? "Exit full screen" : "Full screen"} keys="F" onClick={toggleFull}>
                {full ? <Minimize /> : <Maximize />}
              </TransportButton>
            </div>
          </div>

          {/* phone: scenes as a strip */}
          <div className={cn("border-t border-border lg:hidden", full && "hidden")}>
            <ol className="flex snap-x gap-2 overflow-x-auto p-3" aria-label="Scenes">
              {board.scenes.map((scene, i) => (
                <li key={scene.id} className="w-[148px] shrink-0 snap-start">
                  <SceneThumb
                    index={i}
                    title={board.title}
                    scene={scene}
                    active={scene.id === activeId}
                    voice={voiceState(scene.id)}
                    seconds={timeline.scenes[i]?.duration ?? 0}
                    onClick={() => select(scene.id)}
                    compact
                  />
                </li>
              ))}
            </ol>
          </div>
        </main>

        {/* inspector */}
        <aside aria-label="Edit" className="flex shrink-0 flex-col border-t border-border bg-panel lg:w-[372px] lg:border-t-0 lg:border-l">
          <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-0">
            <TabsList className={cn("m-3 mb-0 grid w-auto", host.history ? "grid-cols-4" : "grid-cols-3")}>
              <TabsTrigger value="scene">{editable ? "Edit scene" : "Scene"}</TabsTrigger>
              <TabsTrigger value="script">Script</TabsTrigger>
              <TabsTrigger value="ai">Ask AI</TabsTrigger>
              {host.history ? <TabsTrigger value="history">History</TabsTrigger> : null}
            </TabsList>
            <ScrollArea className="min-h-0 flex-1">
              <TabsContent value="scene">
                {activeScene && editable ? (
                  <SceneInspector
                    scene={activeScene}
                    repo={repo}
                    sourcesLocked={host.sourcesLocked}
                    index={activeIndex}
                    count={board.scenes.length}
                    voice={voiceState(activeScene.id)}
                    onChange={(patch) => patchScene(activeScene.id, patch)}
                    onVoice={host.voiceScene ? () => host.voiceScene!(activeScene.id) : undefined}
                    onMove={(by) => host.setBoard(moveScene(board, activeScene.id, by))}
                    onDuplicate={() => {
                      const r = duplicateScene(board, activeScene.id)
                      host.setBoard(r.board)
                      setSelectedId(r.id)
                    }}
                    onDelete={() => host.setBoard(deleteScene(board, activeScene.id))}
                  />
                ) : activeScene ? (
                  <div className="flex flex-col gap-3 p-4 text-sm">
                    <p className="font-serif text-2xl leading-tight">{activeScene.heading}</p>
                    <p className="leading-relaxed text-muted-foreground">{activeScene.narration}</p>
                    <VoiceRow voice={voiceState(activeScene.id)} />
                    <p className="text-xs text-muted-foreground">
                      {viewing
                        ? `This is the scene as it was in version ${viewing.number}. Stop looking to edit the lesson as it is now.`
                        : host.locked
                          ? host.locked
                          : "You're watching. Only the person who made this lesson, and people they invite, can change it."}
                    </p>
                  </div>
                ) : null}
              </TabsContent>
              <TabsContent value="script">
                <Script
                  board={board}
                  timeline={timeline}
                  time={pb.time}
                  playing={pb.playing}
                  activeId={activeId}
                  editable={editable}
                  onJump={select}
                  onNarration={(id, text) => patchScene(id, { narration: text })}
                />
              </TabsContent>
              <TabsContent value="ai">
                <AskAI
                  scene={activeScene}
                  sceneIndex={activeIndex}
                  aiEdit={host.editable && !viewing ? host.aiEdit : null}
                  unavailable={
                    viewing
                      ? "You're looking at an older version. Stop looking to ask for changes to the lesson as it is now."
                      : host.editable
                        ? host.aiUnavailable
                        : "Only the person who made this lesson, and people they invite, can ask for changes."
                  }
                  onJump={select}
                  sceneName={sceneName}
                />
              </TabsContent>
              {host.history ? (
                <TabsContent value="history">
                  <History host={host.history} viewing={viewing?.id ?? null} onView={setViewing} locked={host.locked} />
                </TabsContent>
              ) : null}
            </ScrollArea>
          </Tabs>
        </aside>
      </div>

      <Timeline
        className="hidden h-[156px] shrink-0 lg:block"
        timeline={timeline}
        board={board}
        time={pb.time}
        activeId={activeId}
        voiceState={voiceState}
        onSeek={seek}
        onSelect={select}
      />
    </div>
  )
}

/** Seconds the skip buttons, the arrow keys and a double tap on the stage jump; J and L jump further. */
const SKIP = 5
const SKIP_LONG = 10

/** Pressing and holding the stage plays at this speed until you let go. */
const HOLD_RATE = 2
/** How long a press lasts before it counts as a hold. */
const HOLD_MS = 350
/** Two taps this close together, on the same half of the stage, skip. */
const DOUBLE_TAP_MS = 300
/** A press that moves this far (px) is a scroll or a drag, not a hold or a tap. */
const SLOP = 10

/**
 * The gestures phones have taught everyone, on the stage: press and hold to play at 2x
 * (back to the chosen speed when you let go, and nothing is saved), and double tap the left
 * or right half to skip 5 seconds back or forward. Each further quick tap skips 5 more.
 * Keyboard users have the same through the arrows and the speed menu.
 */
function StageGestures({ playing, boosted, onBoost, onSkip, children }: {
  playing: boolean
  boosted: boolean
  onBoost: (on: boolean) => void
  onSkip: (by: number) => void
  children: React.ReactNode
}) {
  const press = useRef<{ x: number; y: number; timer: number; held: boolean } | null>(null)
  const lastTap = useRef<{ at: number; side: -1 | 1 } | null>(null)
  const playingRef = useRef(playing)
  playingRef.current = playing
  const [flash, setFlash] = useState<{ side: -1 | 1; seconds: number; key: number } | null>(null)
  const flashTimer = useRef<number | undefined>(undefined)

  const endPress = () => {
    const p = press.current
    press.current = null
    if (!p) return false
    window.clearTimeout(p.timer)
    if (p.held) onBoost(false)
    return p.held
  }

  // a boost never outlives the editor
  useEffect(() => () => {
    window.clearTimeout(flashTimer.current)
    if (press.current?.held) onBoost(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const side: -1 | 1 = e.clientX - box.left < box.width / 2 ? -1 : 1
    const now = performance.now()
    const last = lastTap.current
    lastTap.current = { at: now, side }
    if (!last || last.side !== side || now - last.at > DOUBLE_TAP_MS) return
    onSkip(side * SKIP)
    // a run of taps on one side adds up, and the badge counts it: 5s, 10s, 15s
    setFlash((f) => ({ side, seconds: f && f.side === side ? f.seconds + SKIP : SKIP, key: now }))
    window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(null), 700)
  }

  return (
    <div
      className="relative touch-manipulation select-none [-webkit-touch-callout:none]"
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        endPress()
        const timer = window.setTimeout(() => {
          const p = press.current
          if (!p || !playingRef.current) return
          p.held = true
          onBoost(true)
        }, HOLD_MS)
        press.current = { x: e.clientX, y: e.clientY, timer, held: false }
      }}
      onPointerMove={(e) => {
        const p = press.current
        if (p && !p.held && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP) endPress()
      }}
      onPointerUp={(e) => {
        const wasPress = press.current !== null
        if (endPress() || !wasPress) return
        tap(e)
      }}
      onPointerCancel={endPress}
      onPointerLeave={endPress}
      // a long press on a phone would otherwise open the browser's menu over the lesson
      onContextMenu={(e) => press.current && e.preventDefault()}
    >
      {children}
      {boosted && playing ? (
        <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center" role="status" aria-label={`Playing at ${HOLD_RATE} times speed`}>
          <span className="flex items-center gap-1 rounded-full bg-black/65 px-3 py-1 font-mono text-xs text-white tabular-nums shadow-lg backdrop-blur-sm animate-in fade-in motion-reduce:animate-none">
            {HOLD_RATE}× <FastForward className="size-3.5 fill-current" aria-hidden />
          </span>
        </div>
      ) : null}
      {flash ? (
        <div
          key={flash.key}
          className={cn(
            "pointer-events-none absolute inset-y-0 flex w-1/2 items-center justify-center",
            flash.side < 0 ? "left-0" : "right-0",
          )}
          aria-hidden
        >
          <span className="flex size-20 flex-col items-center justify-center gap-0.5 rounded-full bg-black/45 font-mono text-xs text-white tabular-nums backdrop-blur-sm animate-in fade-in zoom-in-90 duration-150 motion-reduce:animate-none">
            {flash.side < 0 ? <Rewind className="size-5 fill-current" /> : <FastForward className="size-5 fill-current" />}
            {flash.seconds}s
          </span>
        </div>
      ) : null}
    </div>
  )
}

function TransportButton({ label, keys, onClick, className, children }: {
  label: string
  /** the keyboard shortcut, shown in the tooltip */
  keys?: string
  onClick: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label} className={className}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {keys ? <kbd className="ml-1.5 font-mono opacity-70">{keys}</kbd> : null}
      </TooltipContent>
    </Tooltip>
  )
}

const rateLabel = (rate: number) => `${rate}×`

/** Who reads the lesson. Each voice's clips are kept, so going back to one is free. */
function NarratorMenu({ narrator }: { narrator: NarratorHost }) {
  const current = narrator.options.find((n) => n.key === narrator.value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" disabled={narrator.busy} aria-label={`Narrator: ${current?.name ?? "the server's voice"}. Change`}>
          <AudioLines />
          <span className="hidden md:inline">{current?.name ?? "Narrator"}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Narrator</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={narrator.value} onValueChange={(v) => v !== narrator.value && narrator.set(v)}>
          {narrator.options.map((n) => (
            <DropdownMenuRadioItem key={n.key} value={n.key}>
              <span className="flex flex-col">
                <span>{n.name}</span>
                <span className="text-xs text-muted-foreground">{n.about}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <p className="px-2 pt-1 pb-1.5 text-[11px] leading-snug text-muted-foreground">
          Scenes not yet read by the new voice are voiced again. Switching back is free.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SpeedMenu({ rate, onRate }: { rate: number; onRate: (rate: number) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Playback speed, ${rate === 1 ? "normal" : `${rate} times`}`}
          className={cn("min-w-10 px-1.5 font-mono text-xs tabular-nums", rate !== 1 && "text-ember hover:text-ember")}
        >
          {rateLabel(rate)}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-36">
        <DropdownMenuLabel>Speed</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={String(rate)} onValueChange={(v) => onRate(Number(v))}>
          {RATES.map((r) => (
            <DropdownMenuRadioItem key={r} value={String(r)} className="font-mono text-xs tabular-nums">
              {rateLabel(r)}
              {r === 1 ? <span className="font-sans text-muted-foreground">Normal</span> : null}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SceneThumb({ index, title, scene, active, voice, seconds, onClick, compact }: {
  index: number
  title: string
  scene: EditorHost["board"]["scenes"][number]
  active: boolean
  voice: VoiceState
  seconds: number
  onClick: () => void
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      aria-label={`Scene ${index + 1}: ${scene.heading}`}
      className={cn(
        "group w-full rounded-[12px] border p-1.5 text-left transition-colors",
        active ? "border-ember bg-ember-soft" : "border-transparent hover:border-border hover:bg-panel-raised",
      )}
    >
      <Stage scene={scene} lessonTitle={title} thumb className="rounded-[7px] ring-1 ring-black/20" />
      <div className="flex items-center gap-1.5 px-0.5 pt-1.5 text-[11px]">
        <span className="font-mono text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
        {!compact ? <span className="min-w-0 flex-1 truncate">{scene.heading}</span> : <span className="flex-1" />}
        <VoiceDot voice={voice} />
        <span className="font-mono text-muted-foreground tabular-nums">{clock(seconds)}</span>
      </div>
    </button>
  )
}

function VoiceDot({ voice }: { voice: VoiceState }) {
  const label = { voiced: "Voiced", stale: "Not voiced yet", voicing: "Voicing", failed: "Voice failed" }[voice.kind]
  if (voice.kind === "voicing") return <Loader2 className="size-3 animate-spin text-ember" aria-label={label} />
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "size-1.5 rounded-full",
        voice.kind === "voiced" ? "bg-ok" : voice.kind === "failed" ? "bg-destructive" : "bg-muted-foreground/50",
      )}
    />
  )
}

function SaveBadge({ state, error }: { state: NonNullable<EditorHost["saveState"]>; error?: string }) {
  const map = {
    saved: [<Check key="i" />, "Saved", "text-muted-foreground"],
    saving: [<Loader2 key="i" className="animate-spin" />, "Saving…", "text-muted-foreground"],
    unsaved: [<Loader2 key="i" className="animate-spin" />, "Saving…", "text-muted-foreground"],
    error: [<CloudOff key="i" />, "Not saved", "text-destructive"],
  } as const
  const [icon, label, cls] = map[state]
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs [&_svg]:size-3.5", cls)} role="status" title={error}>
      {icon} <span className={state === "error" ? "" : "sr-only sm:not-sr-only"}>{label}</span>
    </span>
  )
}
