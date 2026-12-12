/** The hosted site is retiring. A second after any page opens, a panel drops down with the
 * repository and how to run Video Learn yourself (or have a coding agent set it up). It can't
 * be closed: the site behind it stays visible but can't be clicked, typed in or scrolled. */
import { ExternalLink } from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { CopyBlock } from "@/pages/Connect"

const REPO = "https://github.com/bamboo-fx/video-learn"
const SETUP = `${REPO}/blob/main/SETUP.md`
const PROMPT = `Set up Video Learn on this computer for me: clone ${REPO} and follow SETUP.md in it.`

export function RetiringGate({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setShown(true), 1000)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (!shown) return
    document.documentElement.style.overflow = "hidden"
    panel.current?.focus()
  }, [shown])

  return (
    <>
      {/* inert: no clicks, typing, focus or screen reader on the site once the notice is up */}
      <div inert={shown}>{children}</div>
      {shown ? (
        <div className="fixed inset-0 z-50 animate-in bg-black/60 backdrop-blur-[2px] duration-300 fade-in">
          <motion.section
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="retiring-title"
            initial={{ y: "-110%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="mx-3 mt-3 max-w-lg rounded-2xl border border-border bg-card p-5 shadow-2xl shadow-black/50 outline-none sm:mx-auto"
          >
            <h2 id="retiring-title" className="font-serif text-[28px] leading-tight">This website is retiring.</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Video Learn is open source. Run it yourself with your own Anthropic and ElevenLabs keys.
            </p>

            <p className="mt-4 mb-2 text-sm font-medium">Paste this into Claude Code or Codex and it sets everything up:</p>
            <CopyBlock text={PROMPT} label="setup prompt" wrap />

            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <a href={REPO} target="_blank" rel="noreferrer">
                  Open the repo <ExternalLink />
                </a>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href={SETUP} target="_blank" rel="noreferrer">
                  Setup steps
                </a>
              </Button>
            </div>
          </motion.section>
        </div>
      ) : null}
    </>
  )
}
