import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TOUCH_DEVICE_MEDIA_QUERY,
  useIsTouchDevice,
} from './use-is-touch-device';

const mediaQueryList = new EventTarget() as MediaQueryList;

const setMatches = (matches: boolean) => {
  Object.defineProperty(mediaQueryList, 'matches', {
    value: matches,
    configurable: true,
  });
};

describe('useIsTouchDevice', () => {
  beforeEach(() => {
    setMatches(false);
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mediaQueryList));
  });

  it('should query the touch device media query', () => {
    renderHook(() => useIsTouchDevice());

    expect(window.matchMedia).toHaveBeenCalledWith(TOUCH_DEVICE_MEDIA_QUERY);
  });

  it('should report a device with a mouse', () => {
    const { result } = renderHook(() => useIsTouchDevice());

    expect(result.current).toBe(false);
  });

  it('should report a touch device', () => {
    setMatches(true);
    const { result } = renderHook(() => useIsTouchDevice());

    expect(result.current).toBe(true);
  });
});
