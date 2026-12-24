/** Presentation data shared by the document owner and the mounted conversation. */
import { createContext, useContext, useMemo } from 'react'

/** A confirmation interval in one conversation. Only live requests omit the end. */
export interface DocumentReview {
  readonly sessionId: string
  readonly start: number
  readonly end?: number
  readonly file: string
  /** Open the target when the document is not already on screen. */
  readonly open?: () => void
}

const Reviews = createContext<readonly DocumentReview[]>([])

/** Supply review times without sharing document bodies with the transcript. */
export const DocumentReviewProvider = Reviews.Provider

/**
 * Select a Turn's active request and the union of earlier confirmation intervals.
 * @param sessionId - conversation being rendered.
 * @param start - Turn start, absent while its first event is loading.
 * @param end - Turn end, omitted for the live clock.
 * @returns completed waiting time in milliseconds and the earliest outstanding request.
 */
export function useDocumentReview(
  sessionId: string,
  start?: number,
  end?: number,
): { waited: number; pending: DocumentReview | undefined } {
  const reviews = useContext(Reviews)
  return useMemo(() => {
    let through = start
    let waited = 0
    let pending: DocumentReview | undefined
    const rows = reviews.filter(row => row.sessionId === sessionId && (start === undefined || row.start >= start)
      && (end === undefined || row.start < end)).sort((a, b) => a.start - b.start)
    for (const row of rows) {
      if (row.end === undefined) {
        if (end === undefined) pending = row
        break
      }
      if (through === undefined) continue
      const until = Math.min(row.end, end ?? row.end)
      waited += Math.max(0, until - Math.max(through, row.start))
      through = Math.max(through, until)
    }
    // Parallel requests may overlap the beginning of the still-open wait.
    if (pending && through !== undefined) waited -= Math.max(0, through - pending.start)
    return { waited, pending }
  }, [reviews, sessionId, start, end])
}
