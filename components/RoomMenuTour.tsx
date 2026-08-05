/**
 * RoomMenuTour.tsx
 *
 * Modüler Oda Menüsü Onboarding Komponenti.
 * Kullanım:
 *   - RoomDetailScreen içine <RoomMenuTour /> ekle.
 *   - isRoomMenuOnboardingActive store state'i true olduğunda
 *     OnboardingOverlay otomatik olarak devreye girer.
 *
 * Trigger mantığı RoomDetailScreen'deki handleMenuToggle içindedir.
 */

import React from 'react';
import { OnboardingOverlay } from '@/components/OnboardingOverlay';
import { useOnboardingStore } from '@/store/useOnboardingStore';

interface RoomMenuTourProps {
  onOpenRoomMenu?: () => void;
  /** FIX 4: Passed from RoomDetailScreen to guard measurement when menu closed */
  isMenuOpen?: boolean;
}

export function RoomMenuTour({ onOpenRoomMenu, isMenuOpen }: RoomMenuTourProps) {
  const isActive = useOnboardingStore((s) => s.isRoomMenuOnboardingActive);

  if (!isActive) return null;

  return (
    <OnboardingOverlay
      flowType="roomMenu"
      onOpenRoomMenu={onOpenRoomMenu}
      isMenuOpen={isMenuOpen}
    />
  );
}
