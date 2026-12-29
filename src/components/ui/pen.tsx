import doodles from "@/assets/pen/doodles.svg"
import { idle } from "@/lib/idle"
import { cn } from "@/lib/utils"

/** One drawing (a <symbol>) from src/assets/pen/doodles.svg. Its lines take the text color. */
export function Pen({ name, className, ...props }: React.ComponentProps<"svg"> & { name: string }) {
  return (
    <svg aria-hidden="true" className={cn("pen", className)} {...props}>
      <use href={`${doodles}#${name}`} />
    </svg>
  )
}

/**
 * Moving drawings in the margin, left of the red line. Each one is [name, top, left] in rem, where
 * left counts from the text column. Those further out need a wider screen.
 */
export function MarginDoodles({ items }: { items: [name: string, top: number, left: number][] }) {
  return (
    <div aria-hidden="true">
      {items.map(([name, top, left], i) => (
        <Pen
          key={name}
          name={name}
          className={cn("absolute hidden h-12 w-12 text-pen", left > 2 ? "2xl:block" : "xl:block", idle(i).className)}
          style={{ ...idle(i).style, top: `${top}rem`, left: `${-left}rem` }}
        />
      ))}
    </div>
  )
}
