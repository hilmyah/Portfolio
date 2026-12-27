import * as React from "react"

type TooltipProps = {
  content: React.ReactNode
  children: React.ReactElement
}

/** Moves a tooltip that sticks out on the right back into the screen. */
function keepOnScreen(el: HTMLElement | null) {
  const over = el ? el.getBoundingClientRect().right + 8 - document.documentElement.clientWidth : 0
  if (el && over > 0) el.style.marginLeft = `${-over}px`
}

/** Simple tooltip: shown on hover or when the element receives keyboard focus. */
export function Tooltip({ content, children }: TooltipProps) {
  const [open, setOpen] = React.useState(false)
  const id = React.useId()

  return (
    <div className="relative inline-block" onMouseLeave={() => setOpen(false)}>
      <div
        onMouseEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        tabIndex={0}
        aria-describedby={open ? id : undefined}
      >
        {children}
      </div>
      {open && (
        <div
          ref={keepOnScreen}
          role="tooltip"
          id={id}
          className="absolute z-50 mt-2 w-max max-w-xs rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow"
        >
          {content}
        </div>
      )}
    </div>
  )
}
