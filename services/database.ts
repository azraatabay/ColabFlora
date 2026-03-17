import { collection, doc, DocumentData, FirestoreDataConverter, QueryDocumentSnapshot, SnapshotOptions } from 'firebase/firestore';
import { db } from '@/firebaseConfig';
import { User, PomodoroSession, Plant, Badge, Room } from '@/types/database';

const converter = <T>(): FirestoreDataConverter<T> => ({
  toFirestore: (data: T): DocumentData => data as DocumentData,
  fromFirestore: (snapshot: QueryDocumentSnapshot, options: SnapshotOptions): T => {
    return snapshot.data(options) as T;
  }
});

export const getUsersRef = () => collection(db, 'users').withConverter(converter<User>());

export const getUserPomodorosRef = (uid: string) => 
  collection(db, 'users', uid, 'pomodoros').withConverter(converter<PomodoroSession>());

export const getUserPlantsRef = (uid: string) => 
  collection(db, 'users', uid, 'plants').withConverter(converter<Plant>());

export const getUserBadgesRef = (uid: string) => 
  collection(db, 'users', uid, 'badges').withConverter(converter<Badge>());

export const getRoomsRef = () => collection(db, 'rooms').withConverter(converter<Room>());
