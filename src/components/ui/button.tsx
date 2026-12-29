import * as React from "react"
import { Pen } from "@/components/ui/pen"
import { cn } from "@/lib/utils"

type Variant = "icon" | "play" | "outline"

export type ButtonProps = React.ComponentProps<"button"> & { variant?: Variant }

const variantClasses: Record<Variant, string> = {
  icon: "h-10 w-10 pointer-coarse:h-11 pointer-coarse:w-11",
  play: "h-14 w-14 text-pen",
  outline: "pen-box-sm h-11 bg-card px-4 font-hand text-2xl hover:text-pen",
}

/**
 * A circle drawn around the button. "play" always has one; "icon" gets one under the mouse and
 * while the button is switched on (aria-pressed), the way one circles something in a notebook.
 */
const ringClasses = {
  icon: "text-pen opacity-0 transition-opacity [--doodle-fill:none] group-hover/button:opacity-60 group-aria-pressed/button:opacity-100",
  play: "transition-[rotate] duration-300 group-hover/button:rotate-45",
}

export function Button({ className, variant = "icon", children, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "group/button relative inline-flex shrink-0 items-center justify-center transition-[color,scale] active:scale-90 disabled:pointer-events-none disabled:opacity-50",
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {variant !== "outline" && <Pen name="ring" className={cn("ring-circle absolute inset-0 h-full w-full", ringClasses[variant])} />}
      {children}
    </button>
  )
}
