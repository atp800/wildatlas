// Desktop keyboards normally emit repeat keydowns while a key is held. If a
// browser or OS intercepts the keyup, stop treating that key as held after a
// generous grace period. Repeats renew the hold without triggering another slam.
export const keyHoldTimeout = 3000;

export function createDuckInput() {
  const keys = new Map<string, number>();
  const pointers = new Map<number, string>();

  return {
    pressKey(code: string, now: number) {
      keys.set(code, now + keyHoldTimeout);
    },
    repeatKey(code: string, now: number) {
      const expiry = keys.get(code);
      // Never revive an expired or explicitly cleared hold on a late repeat.
      if (expiry !== undefined && expiry > now) keys.set(code, now + keyHoldTimeout);
    },
    releaseKey(code: string) {
      keys.delete(code);
    },
    pressPointer(id: number, type: string) {
      pointers.set(id, type);
    },
    releasePointer(id: number) {
      pointers.delete(id);
    },
    releaseTouches() {
      for (const [id, type] of pointers) if (type === 'touch') pointers.delete(id);
    },
    clear() {
      keys.clear();
      pointers.clear();
    },
    isHeld(now: number) {
      for (const [code, expiry] of keys) if (now >= expiry) keys.delete(code);
      return keys.size > 0 || pointers.size > 0;
    },
  };
}
