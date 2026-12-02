import { z } from "zod";

const activeRoomIdSchema = z.string().uuid();
const ACTIVE_ROOM_ID_KEY = "accident.friend.active-room-id";

export interface RoomPointerStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export class ActiveRoomStore {
  constructor(private readonly storage: RoomPointerStorage) {}

  async get(): Promise<string | null> {
    const stored = await this.storage.getItem(ACTIVE_ROOM_ID_KEY);
    if (stored === null) {
      return null;
    }
    const parsed = activeRoomIdSchema.safeParse(stored);
    if (!parsed.success) {
      throw new Error("Saved friend-room reference is invalid.");
    }
    return parsed.data;
  }

  async set(roomId: string): Promise<void> {
    const parsed = activeRoomIdSchema.safeParse(roomId);
    if (!parsed.success) {
      throw new Error("Room ID must be a UUID.");
    }
    await this.storage.setItem(ACTIVE_ROOM_ID_KEY, parsed.data);
  }

  async clear(): Promise<void> {
    await this.storage.removeItem(ACTIVE_ROOM_ID_KEY);
  }
}
