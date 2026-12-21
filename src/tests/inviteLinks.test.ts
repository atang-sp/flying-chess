import { describe, expect, it } from 'vitest'
import {
  buildRoomInvitationUrl,
  RECRUIT_ENTRY_URL,
  ROOM_INVITE_SOURCE,
} from '../services/inviteLinks'

describe('invite links', () => {
  it('keeps the public recruit entry attributable', () => {
    expect(RECRUIT_ENTRY_URL).toBe('https://ludo.spanking.cn.mt/?src=recruit')
  })

  it('builds a direct room link that carries the room, version and material', () => {
    const url = new URL(
      buildRoomInvitationUrl({
        origin: 'https://ludo.spanking.cn.mt',
        onlineEntryPath: '/online.html',
        roomCode: ' abc234 ',
        version: '1.23.0',
      })
    )

    expect(url.origin).toBe('https://ludo.spanking.cn.mt')
    expect(url.pathname).toBe('/online.html')
    expect(url.searchParams.get('room')).toBe('ABC234')
    expect(url.searchParams.get('v')).toBe('1.23.0')
    expect(url.searchParams.get('src')).toBe(ROOM_INVITE_SOURCE)
    expect(url.searchParams.get('src')).toBe('room_invite')
  })
})
