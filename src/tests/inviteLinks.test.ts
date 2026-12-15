import { describe, expect, it } from 'vitest'
import {
  buildRoomInvitationUrl,
  RECRUIT_ENTRY_URL,
  ROOM_INVITE_SOURCE,
} from '../services/inviteLinks'

describe('invite links', () => {
  it('keeps the public recruit entry attributable', () => {
    expect(RECRUIT_ENTRY_URL).toBe('https://atang-sp.github.io/flying-chess/?src=recruit')
  })

  it('builds a direct room link that carries the room, version and material', () => {
    const url = new URL(
      buildRoomInvitationUrl({
        origin: 'https://atang-sp.github.io',
        onlineEntryPath: '/flying-chess/online.html',
        roomCode: ' abc234 ',
        version: '1.23.0',
      })
    )

    expect(url.origin).toBe('https://atang-sp.github.io')
    expect(url.pathname).toBe('/flying-chess/online.html')
    expect(url.searchParams.get('room')).toBe('ABC234')
    expect(url.searchParams.get('v')).toBe('1.23.0')
    expect(url.searchParams.get('src')).toBe(ROOM_INVITE_SOURCE)
    expect(url.searchParams.get('src')).toBe('room_invite')
  })
})
