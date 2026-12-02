import "react-native-url-polyfill/auto";

import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState, Platform } from "react-native";

import { getFriendConfiguration } from "./config";

type SupabaseClient = ReturnType<typeof createClient>;

export class FriendAuthError extends Error {
  constructor() {
    super(
      "Friend mode could not restore or create a secure sign-in session. Check your connection and try again.",
    );
    this.name = "FriendAuthError";
  }
}

let clientPromise: Promise<SupabaseClient> | null = null;
let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null =
  null;

export async function ensureAnonymousSession(): Promise<void> {
  const client = await getClient();
  configureAutoRefresh(client);
  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new FriendAuthError();
  }
  if (data.session) {
    return;
  }

  const result = await client.auth.signInAnonymously();
  if (result.error || !result.data.session) {
    throw new FriendAuthError();
  }
}

export async function getAccessToken(): Promise<string> {
  const client = await getClient();
  configureAutoRefresh(client);
  const { data, error } = await client.auth.getSession();
  if (error || !data.session) {
    throw new FriendAuthError();
  }
  return data.session.access_token;
}

export async function refreshAccessToken(): Promise<string> {
  const client = await getClient();
  configureAutoRefresh(client);
  const { data, error } = await client.auth.refreshSession();
  if (error || !data.session) {
    throw new FriendAuthError();
  }
  return data.session.access_token;
}

async function getClient(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = createSupabaseClient();
  }
  return clientPromise;
}

async function createSupabaseClient(): Promise<SupabaseClient> {
  const configuration = getFriendConfiguration();
  if (!(await SecureStore.isAvailableAsync())) {
    throw new FriendAuthError();
  }
  return createClient(
    configuration.supabaseUrl,
    configuration.supabasePublishableKey,
    {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: false,
        persistSession: true,
        storage: {
          getItem: (key) => SecureStore.getItemAsync(key),
          setItem: (key, value) => SecureStore.setItemAsync(key, value),
          removeItem: (key) => SecureStore.deleteItemAsync(key),
        },
      },
    },
  );
}

function configureAutoRefresh(client: SupabaseClient): void {
  if (Platform.OS === "web" || appStateSubscription) {
    return;
  }
  if (AppState.currentState === "active") {
    client.auth.startAutoRefresh();
  }
  appStateSubscription = AppState.addEventListener("change", (state) => {
    if (state === "active") {
      client.auth.startAutoRefresh();
    } else {
      client.auth.stopAutoRefresh();
    }
  });
}
