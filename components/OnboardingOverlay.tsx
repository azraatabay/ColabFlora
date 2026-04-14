import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableWithoutFeedback,
  Animated,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import Svg, { Line, Polygon, Defs, Rect, Mask } from 'react-native-svg';
import { useOnboardingStore, measureOnboardingTarget } from '@/store/useOnboardingStore';
import { MAIN_ONBOARDING_STEPS, ROOM_ONBOARDING_STEPS } from '@/constants/onboardingSteps';
import { ChevronRight } from 'lucide-react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const TOOLTIP_MARGIN = 20;
const TOOLTIP_PADDING = 20;
const HIGHLIGHT_PADDING = 8;

interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface OnboardingOverlayProps {
  flowType: 'main' | 'room';
  onNavigateTab?: (tab: string) => void;
  onSwitchProfileTab?: (tab: 'profile' | 'friends' | 'messages') => void;
  onOpenRoomMenu?: () => void;
}

export function OnboardingOverlay({
  flowType,
  onNavigateTab,
  onSwitchProfileTab,
  onOpenRoomMenu,
}: OnboardingOverlayProps) {
  const isMainActive = useOnboardingStore((s) => s.isMainOnboardingActive);
  const isRoomActive = useOnboardingStore((s) => s.isRoomOnboardingActive);
  const isWelcomeVisible = useOnboardingStore((s) => s.isWelcomeVisible);
  const currentStep = useOnboardingStore((s) => s.currentStep);
  const nextStep = useOnboardingStore((s) => s.nextStep);
  const completeMainOnboarding = useOnboardingStore((s) => s.completeMainOnboarding);
  const completeRoomOnboarding = useOnboardingStore((s) => s.completeRoomOnboarding);

  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [tooltipLayout, setTooltipLayout] = useState<{ width: number; height: number } | null>(null);
  const [fallbackActive, setFallbackActive] = useState(false);
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const retryCountRef = useRef(0);
  const measureTimerRef = useRef<any>(null);
  const prevTabRef = useRef<string | undefined>();
  const activeStepRef = useRef(currentStep);

  const isActive = flowType === 'main' ? isMainActive : isRoomActive;
  const steps = flowType === 'main' ? MAIN_ONBOARDING_STEPS : ROOM_ONBOARDING_STEPS;
  const currentStepConfig = steps[currentStep];

  // 1. Strict Blocking: Welcome ekranı açıkken Overlay KESİNLİKLE render edilmez.
  if (isWelcomeVisible) return null;

  // Measure the target element using the global registry
  const tryMeasure = useCallback(() => {
    if (!currentStepConfig) return;

    if (!currentStepConfig.targetId) {
      setTargetRect(null);
      setFallbackActive(false);
      retryCountRef.current = 0;
      return;
    }

    const stepAtCallTime = activeStepRef.current;
    measureOnboardingTarget(currentStepConfig.targetId, (x, y, width, height) => {
      // Stale callback koruması: ölçüm başladığında hangi adımdaydık?
      if (activeStepRef.current !== stepAtCallTime) return;
      setTargetRect(prev => {
        if (prev && Math.abs(prev.x - x) < 2 && Math.abs(prev.y - y) < 2 && Math.abs(prev.width - width) < 2 && Math.abs(prev.height - height) < 2) {
          return prev; // Aynıysa referansı koru (Gereksiz render döngülerini engelle)
        }
        return { x, y, width, height };
      });
      // Başarılı ölçümde retry zamanlayıcısını ve sayacı temizle
      if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
      retryCountRef.current = 0;
    });

    if (retryCountRef.current < 20) {
      retryCountRef.current++;
      measureTimerRef.current = setTimeout(tryMeasure, 400); // 400ms aralıklarla dene
    } else {
      // B Planı (Fallback): 20 deneme sonunda bulunamazsa donmayı engelle
      setTargetRect(null);
      setFallbackActive(true);
    }
  }, [currentStepConfig]);

  // Fallback durumunda config'i ez ("unbound" ve "requireAction: false" yap)
  const activeConfig = fallbackActive ? {
    ...currentStepConfig,
    targetId: null as any,
    requireAction: false,
    text: currentStepConfig.tab === 'index'
      ? "Buradan görevlerini ekleyebilirsin."
      : "Şu an bu alanı göremiyor olabilirsiniz. Ekranı incelemeye devam edin.",
  } : currentStepConfig;

  // Navigate to the correct tab when step changes
  useEffect(() => {
    if (!isActive || !currentStepConfig) return;

    // Navigate to correct tab/screen
    if (flowType === 'main' && currentStepConfig.tab && onNavigateTab) {
      onNavigateTab(currentStepConfig.tab);
    }

    if (currentStepConfig.profileTab && onSwitchProfileTab) {
      onSwitchProfileTab(currentStepConfig.profileTab);
    }

    if (flowType === 'room' && onOpenRoomMenu) {
      onOpenRoomMenu();
    }

    // Reset and re-measure
    activeStepRef.current = currentStep;
    setTargetRect(null);
    setFallbackActive(false);
    retryCountRef.current = 0;

    // Dinamik Navigation Delay
    const isStepChanged = currentStep > 0;
    let delay = 300; // Aynı sekme içi normal geçiş
    
    if (currentStepConfig.tab !== prevTabRef.current) {
        delay = 1500; // Sekme değişimi
    } else if (flowType === 'room' && isStepChanged) {
        delay = 300; // Oda menüsü kapalı kaldığından kısa gecikme yeterli
    }
    
    const timer = setTimeout(tryMeasure, delay);

    // Bir sonraki adıma geçerken kullanmak üzere mevcut sekmeyi kaydet
    prevTabRef.current = currentStepConfig.tab;

    return () => {
      clearTimeout(timer);
      if (measureTimerRef.current) clearTimeout(measureTimerRef.current);
    };
  }, [isActive, currentStep, currentStepConfig, flowType]);

  // Görünürlük Kilidi (Fade-in Animasyonu)
  useEffect(() => {
    if ((targetRect || fallbackActive) && tooltipLayout) {
      // Race condition ve loop engellemek için doğrudan opacity 1'e çekiliyor
      opacityAnim.setValue(1);
    } else {
      opacityAnim.setValue(0);
    }
  }, [targetRect, tooltipLayout, fallbackActive]);

  const handleAdvance = () => {
    setTargetRect(null); // Eski koordinatları temizle (sayfa geçişi için temiz sayfa)
    setFallbackActive(false);

    // Geçerli akışın (flowType) adım sayısını al
    const currentStepsLength = flowType === 'main' ? MAIN_ONBOARDING_STEPS.length : ROOM_ONBOARDING_STEPS.length;

    // Eğer son adımda isek akışı bitir
    if (currentStep >= currentStepsLength - 1) {
      if (flowType === 'main') {
        completeMainOnboarding();
      } else {
        completeRoomOnboarding();
      }
    } else {
      // Değilse bir sonraki adıma geç
      nextStep();
    }
  };

  if (!isActive || !currentStepConfig) return null;

  // Calculate tooltip position
  const getTooltipPosition = () => {
    if (!targetRect || !tooltipLayout) {
      return { top: SCREEN_HEIGHT * 0.35, left: TOOLTIP_MARGIN, right: TOOLTIP_MARGIN };
    }

    const direction = activeConfig.pointerDirection || 'down';
    const tooltipH = tooltipLayout.height;
    const tooltipW = tooltipLayout.width;

    let top = 0;
    let left = 0;

    if (direction === 'up') {
      // Arrow points UP to target → tooltip is BELOW
      top = targetRect.y + targetRect.height + HIGHLIGHT_PADDING + 40;
    } else {
      // Arrow points DOWN to target → tooltip is ABOVE
      top = targetRect.y - tooltipH - HIGHLIGHT_PADDING - 40;
    }

    left = targetRect.x + targetRect.width / 2 - tooltipW / 2;

    // Clamp Left/Right
    if (left < TOOLTIP_MARGIN) left = TOOLTIP_MARGIN;
    if (left + tooltipW > SCREEN_WIDTH - TOOLTIP_MARGIN) left = SCREEN_WIDTH - TOOLTIP_MARGIN - tooltipW;

    // Clamp Top (Zıplamayı ve Yön değişimini engelleme - Hata Payı Kesin Kes)
    if (direction === 'up') {
      // Arrow points UP, Tooltip is BELOW limit
      const minTop = targetRect.y + targetRect.height + HIGHLIGHT_PADDING;
      if (top + tooltipH > SCREEN_HEIGHT - 50) top = SCREEN_HEIGHT - 50 - tooltipH;
      if (top < minTop) top = minTop; // Force not to flip
    } else {
      // Arrow points DOWN, Tooltip is ABOVE limit
      const maxTop = targetRect.y - HIGHLIGHT_PADDING - tooltipH;
      if (top < 50) top = 50;
      if (top > maxTop) top = maxTop; // Force not to flip
    }

    return { top, left };
  };

  const tooltipPos = getTooltipPosition();

  // Arrow line coordinates
  const getArrowCoords = () => {
    if (!targetRect || !tooltipLayout || !tooltipPos) return null;

    const direction = activeConfig.pointerDirection || 'down';
    const tooltipW = tooltipLayout.width;
    const tooltipH = tooltipLayout.height;
    const targetCenterX = targetRect.x + targetRect.width / 2;

    let fromX: number, fromY: number, toX: number, toY: number;

    if (direction === 'up') {
      fromX = (tooltipPos.left || 0) + tooltipW / 2;
      fromY = tooltipPos.top;
      toX = targetCenterX;
      toY = targetRect.y + targetRect.height + HIGHLIGHT_PADDING;
    } else {
      fromX = (tooltipPos.left || 0) + tooltipW / 2;
      fromY = tooltipPos.top + tooltipH;
      toX = targetCenterX;
      toY = targetRect.y - HIGHLIGHT_PADDING;
    }

    return { fromX, fromY, toX, toY };
  };

  const arrowCoords = getArrowCoords();

  const getArrowHead = () => {
    if (!arrowCoords) return null;
    const { toX, toY, fromX, fromY } = arrowCoords;
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const headLen = 12;

    return `${toX},${toY} ${toX - headLen * Math.cos(angle - Math.PI / 6)},${toY - headLen * Math.sin(angle - Math.PI / 6)} ${toX - headLen * Math.cos(angle + Math.PI / 6)},${toY - headLen * Math.sin(angle + Math.PI / 6)}`;
  };

  const stepIndicator = `${currentStep + 1} / ${steps.length}`;

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 9999, elevation: 9999 }]} pointerEvents="box-none">

      {/* Background interaction layer: Touch blocker overlay (does not advance step!) */}
      {activeConfig.requireAction !== true ? (
        <View style={StyleSheet.absoluteFill}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>
        </View>
      ) : null}

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: opacityAnim }]} pointerEvents="box-none">
        {/* Visual Mask Layer (no touch) - Altına tıklandığında uygulamanın gerçek UI'ı çalışır */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {/* SVG Overlay: Masked dark background, Green glow, and Dashed Arrow */}
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            {targetRect ? (
              <>
                <Defs>
                  <Mask id="cutout-mask">
                    <Rect x="0" y="0" width="100%" height="100%" fill="white" />
                    <Rect
                      x={targetRect.x - HIGHLIGHT_PADDING}
                      y={targetRect.y - HIGHLIGHT_PADDING}
                      width={targetRect.width + HIGHLIGHT_PADDING * 2}
                      height={targetRect.height + HIGHLIGHT_PADDING * 2}
                      rx={14}
                      ry={14}
                      fill="black"
                    />
                  </Mask>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="rgba(0,0,0,0.6)" mask="url(#cutout-mask)" />
              </>
            ) : (
              <Rect x="0" y="0" width="100%" height="100%" fill="rgba(0,0,0,0.6)" />
            )}

            {/* Glowing borders */}
            {targetRect && (
              <>
                {/* Outer soft glow */}
                <Rect
                  x={targetRect.x - HIGHLIGHT_PADDING - 2}
                  y={targetRect.y - HIGHLIGHT_PADDING - 2}
                  width={targetRect.width + HIGHLIGHT_PADDING * 2 + 4}
                  height={targetRect.height + HIGHLIGHT_PADDING * 2 + 4}
                  rx={16}
                  ry={16}
                  fill="none"
                  stroke="rgba(144, 238, 144, 0.3)"
                  strokeWidth={8}
                />
                {/* Inner sharp stroke */}
                <Rect
                  x={targetRect.x - HIGHLIGHT_PADDING}
                  y={targetRect.y - HIGHLIGHT_PADDING}
                  width={targetRect.width + HIGHLIGHT_PADDING * 2}
                  height={targetRect.height + HIGHLIGHT_PADDING * 2}
                  rx={14}
                  ry={14}
                  fill="none"
                  stroke="rgba(144, 238, 144, 0.9)"
                  strokeWidth={2}
                />
              </>
            )}

            {/* Dashed arrow */}
            {arrowCoords && (
              <>
                <Line
                  x1={arrowCoords.fromX} y1={arrowCoords.fromY}
                  x2={arrowCoords.toX} y2={arrowCoords.toY}
                  stroke="#1a1a1a" strokeWidth={2.5} strokeDasharray="8,6"
                />
                {getArrowHead() && <Polygon points={getArrowHead()!} fill="#1a1a1a" />}
              </>
            )}
          </Svg>
        </View>

        {/* Tooltip */}
        <View
          key={`tooltip-${currentStep}`}
          pointerEvents="box-none"
          style={[
            styles.tooltip,
            { top: tooltipPos.top, left: tooltipPos.left, right: tooltipPos.right, maxWidth: SCREEN_WIDTH - TOOLTIP_MARGIN * 2 },
          ]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (!tooltipLayout || Math.abs(tooltipLayout.width - width) > 2 || Math.abs(tooltipLayout.height - height) > 2) {
              setTooltipLayout({ width, height });
            }
          }}
        >
          <Text style={styles.tooltipText}>{activeConfig.text}</Text>
          <View style={styles.tooltipFooter}>
            <Text style={styles.stepIndicator}>{stepIndicator}</Text>
            {activeConfig.requireAction !== true && (
              <TouchableOpacity style={styles.nextArrow} onPress={handleAdvance} activeOpacity={0.7}>
                <ChevronRight size={22} color="#FFFFFF" strokeWidth={2.5} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayContainer: {
    flex: 1,
  },
  tooltip: {
    position: 'absolute',
    backgroundColor: '#E8A0A0',
    borderRadius: 22,
    paddingHorizontal: TOOLTIP_PADDING,
    paddingTop: TOOLTIP_PADDING,
    paddingBottom: 14,
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 10,
  },
  tooltipText: {
    fontSize: 16,
    color: '#3A2E1F',
    lineHeight: 24,
    fontWeight: '500',
  },
  tooltipFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  stepIndicator: {
    fontSize: 13,
    color: '#6B4D4D',
    fontWeight: '600',
  },
  nextArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
});
