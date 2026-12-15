import { ref } from 'vue'

export const PASS_DEVICE_STORAGE_KEY = 'flying-chess-pass-device-v1'

function loadPassDevicePreference(): boolean {
  try {
    return localStorage.getItem(PASS_DEVICE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const enabled = ref(loadPassDevicePreference())

export function setPassDevicePreference(value: boolean): void {
  enabled.value = value
  try {
    localStorage.setItem(PASS_DEVICE_STORAGE_KEY, value ? '1' : '0')
  } catch {
    // A blocked storage API must not stop the local game.
  }
}

/** Same-device hotseat preference shared by the intro toggle and the game screen. */
export function usePassDevicePreference() {
  return {
    enabled,
    setEnabled: setPassDevicePreference,
  }
}
