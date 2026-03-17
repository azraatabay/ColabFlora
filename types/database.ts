import { Timestamp } from 'firebase/firestore';

export interface User {
  uid: string;
  username: string;
  email: string; // Ekledik cunku Firestore'a da yazilacak
  totalFlora: number;
  totalWater: number;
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
  createdAt: Timestamp;
}
