export interface OnboardingStep {
  targetId: string;
  text: string;
  tab?: string; // 'index' | 'groups' | 'pomodoro' | 'garden' | 'profile'
  profileTab?: 'profile' | 'friends' | 'messages';
  pointerDirection?: 'up' | 'down' | 'left' | 'right';
  requireAction?: boolean;
}

export const MAIN_ONBOARDING_STEPS: OnboardingStep[] = [
  // Step 0 (index 0): Takvim - Görev Ekleme
  {
    targetId: 'onboarding-task-input',
    text: 'İlk görevini ekleyerek başlayalım!',
    tab: 'index',
    pointerDirection: 'up',
    requireAction: true,
  },
  // Step 1 (index 1): Takvim - Görev İşlemleri
  {
    targetId: 'onboarding-task-item-0',
    text: 'Harika! Eklenen görevleri silmek için sağa, düzenlemek için sola kaydırman yeterli.',
    tab: 'index',
    pointerDirection: 'down',
  },
  // Step 2 (index 2): Odalar - Oda Kur
  {
    targetId: 'onboarding-create-room',
    text: 'Buradan kendi odanı kurabilirsin.',
    tab: 'groups',
    pointerDirection: 'up',
  },
  // Step 3 (index 3): Pomodoro - Süre Seçimi
  {
    targetId: 'onboarding-pomodoro-timer',
    text: 'Ne kadar çalışacağına sen karar ver! Odaklanacağın süreyi buradan ayarla.',
    tab: 'pomodoro',
    pointerDirection: 'up',
  },
  // Step 4 (index 4): Pomodoro - Arkadaşla Çalışma
  {
    targetId: 'onboarding-pomodoro-invite',
    text: 'Arkadaşını davet et ve birlikte bir pomodoro başlat.',
    tab: 'pomodoro',
    pointerDirection: 'up',
  },
  // Step 5 (index 5): Bahçe - Market
  {
    targetId: 'onboarding-market-btn',
    text: 'Biriktirdiğin Floralarla markete uğrayıp bahçen için yeni tohumlar ve su alabilirsin.',
    tab: 'garden',
    pointerDirection: 'up',
  },
  // Step 7 (index 7): Bahçe - Tohumlarım
  {
    targetId: 'onboarding-seeds-btn',
    text: 'Aldığın tüm tohumları burada bulabilirsin. Hadi onları toprakla buluşturalım!',
    tab: 'garden',
    pointerDirection: 'up',
  },
  // Step 8 (index 8): Profil - Rozetler
  {
    targetId: 'onboarding-badges',
    text: 'Çiçeklerini son seviyeye kadar büyüt, birbirinden güzel rozetleri koleksiyonuna ekle!',
    tab: 'profile',
    profileTab: 'profile',
    pointerDirection: 'up',
  },
  // Step 9 (index 9): Profil - Arkadaşlar
  {
    targetId: 'onboarding-friends-tab',
    text: 'Hedeflerine ulaşırken sana eşlik eden tüm çalışma dostlarını burada bulabilirsin.',
    tab: 'profile',
    pointerDirection: 'up',
  },
  // Step 10 (index 10): Profil - Mesajlar
  {
    targetId: 'onboarding-messages-tab',
    text: 'Arkadaşlarınla olan sohbetlerine ve sana gelen mesajlara buradan ulaşabilirsin.',
    tab: 'profile',
    pointerDirection: 'up',
  },
];

export const ROOM_ONBOARDING_STEPS: OnboardingStep[] = [
  // Step 0: Ortak Bahçe
  {
    targetId: 'onboarding-room-garden',
    text: 'Odadaki arkadaşlarınla olan ortak bahçeni büyütebilirsiniz.',
    pointerDirection: 'down',
  },
  // Step 1: Grup Mesajı
  {
    targetId: 'onboarding-room-chat',
    text: 'Odadaki arkadaşlarınla grup sohbeti olarak mesajlaşabilirsiniz.',
    pointerDirection: 'down',
  },
  // Step 2: Paylaşım Alanı
  {
    targetId: 'onboarding-room-feed',
    text: 'Odadaki kişilerle paylaşım yapabilirsiniz.',
    pointerDirection: 'down',
  },
];
