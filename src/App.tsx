import * as React from "react"
import { About } from "@/components/About"
import { CvButton } from "@/components/CvButton"
import { Footer } from "@/components/Footer"
import { Hero } from "@/components/Hero"
import { Navbar } from "@/components/Navbar"
import { NotFound } from "@/components/NotFound"
import { Projects } from "@/components/Projects"
import { ScrollTop } from "@/components/ScrollTop"
import { Terminal } from "@/components/Terminal"

/**
 * Sets html.is-scrolling while the page scrolls and for 250 ms afterwards. index.css uses it to
 * pause the moving drawings while scrolling.
 */
function useScrollingClass() {
  React.useEffect(() => {
    const root = document.documentElement
    let timer: number | undefined
    const onScroll = () => {
      root.classList.add("is-scrolling")
      window.clearTimeout(timer)
      timer = window.setTimeout(() => root.classList.remove("is-scrolling"), 250)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.clearTimeout(timer)
    }
  }, [])
}

export default function App() {
  useScrollingClass()
  return (
    // pb-20: at the end of the page nothing lies under the two corner buttons
    <div className="margin-line relative isolate overflow-x-clip pb-20">
      <Navbar />
      <main>
        <NotFound />
        <Hero />
        <About />
        <Projects />
        <Terminal />
        <CvButton />
      </main>
      <Footer />
      <ScrollTop />
    </div>
  )
}
