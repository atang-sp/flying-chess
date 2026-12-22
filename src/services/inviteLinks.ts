/**
 * Public share entries. Each material carries its own `src` so landing-page
 * telemetry can attribute later starts to the card that brought the player in.
 */
export const RECRUIT_ENTRY_URL = 'https://ludo.spanking.cn.mt/?src=recruit'
export const ROOM_INVITE_SOURCE = 'room_invite'

export interface RoomInvitationUrlOptions {
  readonly origin: string
  /** Deployed entry path, e.g. `/online.html`. */
  readonly onlineEntryPath: string
  readonly roomCode: string
  readonly version: string
}

export function buildRoomInvitationUrl(options: RoomInvitationUrlOptions): string {
  const url = new URL(options.onlineEntryPath, options.origin)
  url.searchParams.set('room', options.roomCode.trim().toUpperCase())
  url.searchParams.set('v', options.version)
  url.searchParams.set('src', ROOM_INVITE_SOURCE)
  return url.toString()
}
