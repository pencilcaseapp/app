import { useMedia } from 'react-use';

// The same query as the `touch-screen` variant in `app.css`.
export const TOUCH_DEVICE_MEDIA_QUERY = '(pointer: coarse) and (hover: none)';

export const useIsTouchDevice = () => useMedia(TOUCH_DEVICE_MEDIA_QUERY, false);
