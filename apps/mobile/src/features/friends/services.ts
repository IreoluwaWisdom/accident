import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

import { getAccessToken, refreshAccessToken } from "./auth";
import { getFriendConfiguration } from "./config";
import { ActiveRoomStore } from "./active-room-store";
import { FriendRoomApiClient } from "./room-api-client";

export const activeRoomStore = new ActiveRoomStore(AsyncStorage);

let roomApiClient: FriendRoomApiClient | null = null;

export function getFriendRoomApi(): FriendRoomApiClient {
  if (!roomApiClient) {
    const configuration = getFriendConfiguration();
    roomApiClient = new FriendRoomApiClient({
      apiBaseUrl: configuration.apiBaseUrl,
      auth: { getAccessToken, refreshAccessToken },
      secureStorage: {
        getItem: (key) => SecureStore.getItemAsync(key),
        setItem: (key, value) => SecureStore.setItemAsync(key, value),
        removeItem: (key) => SecureStore.deleteItemAsync(key),
      },
      createRequestId: Crypto.randomUUID,
      onRoomOpened: (roomId) => activeRoomStore.set(roomId),
    });
  }
  return roomApiClient;
}
