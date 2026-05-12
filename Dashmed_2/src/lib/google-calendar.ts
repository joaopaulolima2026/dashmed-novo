/**
 * Cliente leve da Google Calendar API v3.
 * Recebe sempre o access_token como parâmetro — gestão de refresh fica fora daqui.
 */

const BASE = 'https://www.googleapis.com/calendar/v3'

export interface GoogleEvent {
  id: string
  summary?: string
  description?: string
  location?: string
  status?: 'confirmed' | 'tentative' | 'cancelled'
  start: { dateTime?: string; date?: string; timeZone?: string }
  end: { dateTime?: string; date?: string; timeZone?: string }
  attendees?: Array<{ email: string; displayName?: string; responseStatus?: string }>
  htmlLink?: string
  updated?: string
  created?: string
  colorId?: string
}

export interface GoogleListResult {
  items: GoogleEvent[]
  nextPageToken?: string
  nextSyncToken?: string
}

export type GoogleApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number }

async function googleFetch<T>(
  accessToken: string,
  path: string,
  init?: RequestInit
): Promise<GoogleApiResult<T>> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      let msg = text.slice(0, 240)
      try {
        const j = JSON.parse(text) as { error?: { message?: string } }
        if (j.error?.message) msg = j.error.message
      } catch {
        /* ignora */
      }
      return { ok: false, error: msg || res.statusText, status: res.status }
    }
    const data = (await res.json()) as T
    return { ok: true, data }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Lista eventos num intervalo de tempo do calendário escolhido. */
export async function listGoogleEvents(
  accessToken: string,
  calendarId = 'primary',
  options: { timeMin?: string; timeMax?: string; pageToken?: string } = {}
): Promise<GoogleApiResult<GoogleListResult>> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  })
  if (options.timeMin) params.set('timeMin', options.timeMin)
  if (options.timeMax) params.set('timeMax', options.timeMax)
  if (options.pageToken) params.set('pageToken', options.pageToken)

  return googleFetch<GoogleListResult>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`
  )
}

export interface CreateEventInput {
  summary: string
  description?: string
  location?: string
  startISO: string
  endISO: string
  timeZone?: string
}

export async function createGoogleEvent(
  accessToken: string,
  calendarId = 'primary',
  input: CreateEventInput
): Promise<GoogleApiResult<GoogleEvent>> {
  const body: Record<string, unknown> = {
    summary: input.summary,
    start: { dateTime: input.startISO, timeZone: input.timeZone ?? 'America/Sao_Paulo' },
    end: { dateTime: input.endISO, timeZone: input.timeZone ?? 'America/Sao_Paulo' },
  }
  if (input.description) body.description = input.description
  if (input.location) body.location = input.location

  return googleFetch<GoogleEvent>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    { method: 'POST', body: JSON.stringify(body) }
  )
}

export async function updateGoogleEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  patch: Partial<CreateEventInput>
): Promise<GoogleApiResult<GoogleEvent>> {
  const body: Record<string, unknown> = {}
  if (patch.summary !== undefined) body.summary = patch.summary
  if (patch.description !== undefined) body.description = patch.description
  if (patch.location !== undefined) body.location = patch.location
  if (patch.startISO)
    body.start = { dateTime: patch.startISO, timeZone: patch.timeZone ?? 'America/Sao_Paulo' }
  if (patch.endISO)
    body.end = { dateTime: patch.endISO, timeZone: patch.timeZone ?? 'America/Sao_Paulo' }

  return googleFetch<GoogleEvent>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'PATCH', body: JSON.stringify(body) }
  )
}

export async function deleteGoogleEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<GoogleApiResult<null>> {
  const res = await googleFetch<null>(
    accessToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' }
  )
  return res
}

export interface GoogleCalendarListEntry {
  id: string
  summary: string
  primary?: boolean
  accessRole?: string
  backgroundColor?: string
}

interface GoogleCalendarListResponse {
  items: GoogleCalendarListEntry[]
}

/** Lista todos os calendários acessíveis pela conta autenticada. */
export async function listGoogleCalendarList(
  accessToken: string
): Promise<GoogleApiResult<GoogleCalendarListEntry[]>> {
  const res = await googleFetch<GoogleCalendarListResponse>(
    accessToken,
    `/users/me/calendarList?minAccessRole=writer`
  )
  if (res.ok === false) return res
  return { ok: true, data: res.data.items }
}

/** Confere se o token ainda é válido tentando obter o calendário. */
export async function validateAccessToken(accessToken: string): Promise<boolean> {
  const res = await fetch(`${BASE}/calendars/primary`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => null)
  return Boolean(res?.ok)
}
