const MESSAGES: Record<string, string> = {
  NOT_ELIGIBLE: 'Your account is not able to do this right now. Sign in again or finish setting up your profile.',
  NOT_FOUND: 'That item is no longer available.',
  NOT_A_DRAFT: 'Only drafts can be changed or deleted. A published activity can be rescheduled or cancelled.',
  INVALID_REQUEST: 'Something in that request was not valid. Please try again.',
  INVALID_TITLE: 'The title must be 3 to 100 characters.',
  INVALID_DESCRIPTION: 'Add a description of up to 5,000 characters.',
  INVALID_INSTRUCTIONS: 'Venue instructions can be up to 3,000 characters.',
  INVALID_LOCATION: 'Enter the activity area (2 to 200 characters).',
  INVALID_VENUE: 'Enter the exact venue (2 to 200 characters).',
  INVALID_CAPACITY: 'Capacity must be a whole number from 1 to 500.',
  INVALID_SCHEDULE: 'Choose a start in the future and an end after the start.',
  INVALID_CATEGORY: 'Choose a category from the list.',
  INVALID_JOIN_POLICY: 'Choose automatic or manual approval.',
  INVALID_MESSAGE: 'Messages must be 1 to 1,000 characters.',
  INVALID_REASON: 'Choose a report reason.',
  INVALID_DETAILS: 'Report details can be up to 1,000 characters.',
  HOST_CANNOT_JOIN: 'Hosts do not join their own participant list.',
  NOT_ACCEPTING: 'This activity is not accepting members.',
  ACTIVITY_STARTED: 'This activity has already started.',
  ACTIVITY_FULL: 'This activity is full.',
  REQUEST_REJECTED: 'The host must reopen your rejected request before you can try again.',
  NOT_A_MEMBER: 'You do not have an active membership to leave.',
  NOT_PENDING: 'This join request has already been decided.',
  CANNOT_REOPEN: 'Only rejected requests for published activities can be reopened.',
  CANNOT_CANCEL: 'Only the host can cancel an activity that has not started.',
  CANNOT_COMPLETE: 'Only a published activity can be completed.',
  NOT_ENDED: 'An activity can be completed after its end time.',
  CANNOT_RESCHEDULE: 'Only a published activity that has not started can be rescheduled.',
  CANNOT_CHANGE_CAPACITY: 'Capacity can only change before an activity starts.',
  CAPACITY_BELOW_APPROVED: 'Capacity cannot be lower than the number of approved participants.',
  CHAT_CLOSED: 'This group chat is closed.',
  RATE_LIMITED: 'You are doing that too quickly. Please wait a moment and try again.',
  CONFLICT: 'That could not be saved. Please try again.',
};

const GENERIC = 'Something went wrong. Please try again.';

type ErrorLike = { message?: unknown; code?: unknown; };

/** Turns a Supabase/PostgREST error from one of the VIBIN RPCs into a message a person can act on. */
export function backendErrorMessage(error: unknown): string {
  const { message, code } = (error && typeof error === 'object' ? error : {}) as ErrorLike;
  const text = typeof message === 'string' ? message : '';
  if (code === 'P0001' && MESSAGES[text]) return MESSAGES[text];
  if (code === 'PGRST202' || code === '42883') return 'VIBIN is updating. Please try again in a few minutes.';
  if (code === '42501' || code === 'PGRST301' && text.toLowerCase().includes('permission')) {
    return 'VIBIN could not load your data because of a server permission problem. Please try again shortly or contact support.';
  }
  if (code === 'PGRST301' || code === '401' || text.toLowerCase().includes('jwt')) {
    return 'Your session has expired. Sign in again.';
  }
  const lower = text.toLowerCase();
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('timeout')) {
    return 'Could not reach VIBIN. Check your connection and try again.';
  }
  return GENERIC;
}
