import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Whether the app is in front: what moves by itself (a montage, Top Sets) rests in the background. */
export function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
}
