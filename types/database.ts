import { Timestamp } from 'firebase/firestore';

export interface User {
  uid: string;
  username: string;
  email: string; // Ekledik cunku Firestore'a da yazilacak
  phone?: string; // Telefon numarası (opsiyonel)
  totalFlora: number;
  totalWater: number;
  birthDate?: string; // YYYY-MM-DD formatında doğum tarihi
  isVerified: boolean; // Özel 6 haneli kod ile doğrulama durumu
  createdAt: Timestamp;
}

export interface PomodoroSession {
  id: string;
  duration: number;
  earnedFlora: number;
  completedAt: Timestamp;
}

export interface Plant {
  id: string;
  type: string;
  level: number;
  lastWateredAt: Timestamp | null;
  plantedAt: Timestamp;
}

export interface Badge {
  id: string;
  name: string;
  earnedAt: Timestamp;
}

export interface Room {
  id: string;
  name: string;
  members: string[]; // uid listesi
  createdBy: string;
  admins?: string[];
  description?: string;
  createdAt: Timestamp;
}
