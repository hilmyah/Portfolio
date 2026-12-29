import * as React from "react"
import { PROJECTS } from "@/data"
import type { Project } from "@/data"
import { Reveal } from "@/components/Reveal"
import { MarginDoodles, Pen } from "@/components/ui/pen"
import { usePauseOffscreen } from "@/lib/usePauseOffscreen"
import { cn } from "@/lib/utils"

// Projects are grouped by folder, in the order they first appear in data.ts.
const FOLDERS = PROJECTS.reduce<Map<string, Project[]>>((folders, project) => {
  folders.set(project.folder, [...(folders.get(project.folder) ?? []), project])
  return folders
}, new Map())

function ProjectItem({ project }: { project: Project }) {
  // before: the area that reacts to a tap is larger than the visible label.
  const linkClass = "pen-link font-hand text-2xl leading-none before:absolute before:-inset-x-2 before:-inset-y-3"
  return (
    <li className="flex flex-col gap-4 py-6 min-[30rem]:flex-row sm:gap-6">
      {/* A project without a thumbnail gets the general drawing. */}
      {project.thumbnail ? (
        <img
          src={project.thumbnail}
          alt={`${project.name} thumbnail`}
          className="pen-box aspect-[3/2] w-full shrink-0 self-start object-cover min-[30rem]:w-40 sm:w-56"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <Pen name="project" className="breathe aspect-[3/2] w-36 shrink-0 self-start text-pen [--doodle-fill:var(--card)] sm:w-56" />
      )}
      <div className="min-w-0">
        <h3 className="font-hand text-3xl leading-none">{project.name}</h3>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-pen">
          {project.tech.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{project.description}</p>
        <div className="mt-4 flex gap-6 pb-2">
          {project.repo && (
            <a className={linkClass} href={project.repo} target="_blank" rel="noreferrer">
              repo<span className="sr-only"> of {project.name}</span>
            </a>
          )}
          {project.demo && (
            <a className={linkClass} href={project.demo} target="_blank" rel="noreferrer">
              demo<span className="sr-only"> of {project.name}</span>
            </a>
          )}
        </div>
      </div>
    </li>
  )
}

export function Projects() {
  const [openFolder, setOpenFolder] = React.useState<string | null>(null)
  const sectionRef = React.useRef<HTMLElement | null>(null)
  usePauseOffscreen(sectionRef)
  if (PROJECTS.length === 0) return null

  return (
    <section ref={sectionRef} id="projects" className="page-section">
      <MarginDoodles items={[["star", 3, 2], ["server", 12, 7]]} />
      <Reveal>
        <h2 className="heading">Projects</h2>
      </Reveal>
      {[...FOLDERS].map(([folder, items], idx) => {
        const open = openFolder === folder
        return (
          <Reveal key={folder} delay={idx * 90}>
            <button
              className="flex w-full items-center gap-2 py-4 font-hand text-2xl leading-none hover:text-pen min-[23rem]:gap-3 min-[23rem]:text-3xl md:gap-4"
              onClick={() => setOpenFolder(open ? null : folder)}
              aria-expanded={open}
              aria-controls={`folder-${folder}`}
            >
              <Pen name={open ? "folder-open" : "folder"} className="bob h-9 w-11 shrink-0 text-pen" style={{ "--d": `${idx * -1.3}s` } as React.CSSProperties} />
              {folder}
              {/* dotted line, as in a table of contents */}
              <span aria-hidden className="mt-3 flex-1 border-b-3 border-dotted border-pen/50" />
              <span className="shrink-0 text-2xl leading-none">
                {items.length} {items.length === 1 ? "file" : "files"}
              </span>
            </button>
            {/* Opening and closing a folder: the height of the grid row animates from 0fr to 1fr.
                inert: Tab and screen readers skip the links of a closed folder. */}
            <div className={cn("grid overflow-hidden transition-[grid-template-rows]", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")} id={`folder-${folder}`} inert={!open}>
              <div className="min-h-0">
                <ul className="pen-box m-3 divide-y-2 divide-dotted divide-pen/40 bg-card px-4 md:ml-14 md:px-6">
                  {items.map((p) => (
                    <ProjectItem key={p.id} project={p} />
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        )
      })}
    </section>
  )
}
