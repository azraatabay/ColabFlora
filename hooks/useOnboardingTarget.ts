import { useCallback } from 'react';
import { registerOnboardingTarget, unregisterOnboardingTarget } from '@/store/useOnboardingStore';

export function useOnboardingTarget(targetId: string) {
  const refCallback = useCallback((node: any) => {
    if (node) {
      registerOnboardingTarget(targetId, node);
    } else {
      unregisterOnboardingTarget(targetId);
    }
  }, [targetId]);

  return refCallback;
}
