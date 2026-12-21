/**
 * Replaceable workbench seats. Later work swaps an entry here instead of
 * editing the shell: the document tab (co-editing with inline revisions and a
 * revision banner), the project stage strip, the memory page, the inbox memory
 * suggestions, the project memory card, the composer memory menu and the
 * memory part of the home footnote.
 */
import type { ComponentType } from 'react'
import type { SiminProject } from './simin-api.ts'
import { DocView } from './pages/DocView.tsx'
import { useSiminMemoryPendingCount } from './memory-api.ts'
import { ComposerMemory, HomeMemoryNote, InboxMemory, ProjectMemoryCard } from './memory-seats.tsx'
import { MemoryPage } from './pages/MemoryPage.tsx'
import { StageStrip } from './pages/StageStrip.tsx'

/** Props of a document tab. */
export interface SiminDocViewProps { project: SiminProject; file: string }
/** The replaceable seats. */
export interface SiminExtensions {
  /** Renders a `doc:<project>/<file>` tab. Default: the document beside its conversation, with inline revisions. */
  DocView: ComponentType<SiminDocViewProps>
  /** The project folder's 梳理进度 strip. Default: stages derived from existing documents; missing stages open a co-writing document tab. */
  StageStrip: ComponentType<{ project: SiminProject }>
  /** The `memory` tab. Default: suggestions, personal and project memory by type, recently forgotten items and memory settings. */
  MemoryPage: ComponentType
  /** The inbox section listing memory suggestions with 记住 / 忽略; renders nothing without suggestions. */
  InboxMemory: ComponentType
  /** Number of memory suggestions waiting, counted into the inbox badge and brief. */
  useMemoryPendingCount: () => number
  /** Body of the project memory paper card (count and first items); null keeps the not-connected hint. */
  ProjectMemoryCard: ComponentType<{ project: SiminProject }> | null
  /** The memory menu in the composer control row: what the conversation carries and the per-conversation opt-out. */
  ComposerMemory: ComponentType<{ project?: string | undefined }>
  /** The memory part of the home footnote, given the number of finalized documents. Default: what new conversations remember. */
  HomeMemoryNote: ComponentType<{ finals: number }>
}
/** Current seat occupants. */
export const siminExtensions: SiminExtensions = {
  DocView,
  StageStrip,
  MemoryPage,
  InboxMemory,
  useMemoryPendingCount: useSiminMemoryPendingCount,
  ProjectMemoryCard,
  ComposerMemory,
  HomeMemoryNote,
}
