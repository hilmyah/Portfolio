import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * A pen stroke with a knob on it. The stroke lies under the input, whose own track is transparent;
 * its colors are in index.css (.slider). The area that reacts to a click or tap is 32px high.
 */
export function Slider({ className, style, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <span className={cn("slider relative flex w-full items-center", className)} style={style}>
      <span aria-hidden className="pen-line absolute inset-x-0" />
      <input
        type="range"
        className={cn(
          "relative h-8 w-full cursor-pointer appearance-none bg-transparent",
          "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4.5 [&::-webkit-slider-thumb]:w-4.5 [&::-webkit-slider-thumb]:rounded-[45%_55%_50%_50%/55%_45%_55%_45%] [&::-webkit-slider-thumb]:border-[2.5px] [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-pen [&::-webkit-slider-thumb]:bg-white",
          "[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:h-4.5 [&::-moz-range-thumb]:w-4.5 [&::-moz-range-thumb]:rounded-[45%_55%_50%_50%/55%_45%_55%_45%] [&::-moz-range-thumb]:border-[2.5px] [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-pen [&::-moz-range-thumb]:bg-white"
        )}
        {...props}
      />
    </span>
  )
}
