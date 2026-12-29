import { Pen } from "@/components/ui/pen"
import { PROFILE } from "@/data"

// src/assets/cv.pdf. While that file does not exist the list is empty and the button is left out.
const [cv] = Object.values(import.meta.glob<string>("@/assets/cv.pdf", { eager: true, query: "?url", import: "default" }))

/** Always visible in the bottom left corner, across from ScrollTop. */
export function CvButton() {
  if (!cv) return null

  return (
    <a href={cv} download={`CV ${PROFILE.name}.pdf`} className="corner-button left-5 pl-2 pr-3 sm:left-6">
      <Pen name="cv" className="bob h-7 w-7 text-pen" />
      <span>
        <span className="max-sm:sr-only">Download </span>CV
      </span>
    </a>
  )
}
