import type { ReviewSummary, StepAction } from '../shared/reviews'

/** Where an article by a driver is, for an editor. Without a user it is for the driver. */
export function describeReview({ status, lastAction, editor, editorId }: Pick<ReviewSummary, 'status' | 'lastAction' | 'editor' | 'editorId'>, userId?: number) {
  const isEditor = userId !== undefined
  if (status === 'submitted') return isEditor ? 'To review' : 'Waiting for an editor'
  if (status === 'claimed') return editorId === userId ? 'You are reviewing this' : `${editor ?? 'An editor'} is reviewing ${isEditor ? 'this' : 'it'}`
  if (status === 'returned') return isEditor ? 'Waiting for the driver' : 'Your turn'
  if (status === 'published') return 'Published'
  return lastAction === 'rejected' ? 'Not accepted' : 'Draft'
}

export const stepText: Record<StepAction, string> = {
  submitted: 'sent it to the editors',
  returned: 'sent it back to the driver',
  rejected: 'did not accept it',
  cancelled: 'made it a draft again',
  published: 'agreed and published it',
  reopened: 'took it offline to review it again',
}
