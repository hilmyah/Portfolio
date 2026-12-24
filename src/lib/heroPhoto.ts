import * as React from "react"

// The profile photo is the largest element on the first screen. On slow connections, loading all
// the tool icons at the same time delays it, so the icons wait until the photo is done (About.tsx
// uses useHeroPhotoLoaded()). If the photo never finishes, they wait no longer than MAX_WAIT_MS.
const MAX_WAIT_MS = 4000

let loaded = false
const listeners = new Set<() => void>()

/** Releases the icons right now. */
export function releaseAfterHeroPhoto() {
  if (loaded) return
  loaded = true
  listeners.forEach((listener) => listener())
}

/**
 * Called when the photo finishes loading after the page is shown (slow connection). The icons are
 * released only once the photo has really been painted (decoded, then two frames).
 */
export function heroPhotoLoaded(photo: HTMLImageElement) {
  const afterPaint = () => requestAnimationFrame(() => requestAnimationFrame(releaseAfterHeroPhoto))
  photo.decode().then(afterPaint, afterPaint)
}

if (typeof window !== "undefined") window.setTimeout(releaseAfterHeroPhoto, MAX_WAIT_MS)

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useHeroPhotoLoaded(): boolean {
  return React.useSyncExternalStore(subscribe, () => loaded)
}
