import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { LEVELS } from "@accident/game-core";

import type { CreateRoomRequest } from "@accident/contracts";

import {
  AppHeader,
  ConnectionBanner,
  PrimaryButton,
  ScreenShell,
  SegmentedControl,
  Tile,
} from "../components/ui";
import { colors, radius, space, type } from "../theme";
import { FriendAuthError } from "../features/friends/auth";
import { FriendConfigurationError } from "../features/friends/config";
import {
  FriendApiError,
  FriendNetworkError,
  PendingActionConflictError,
  PendingActionStorageError,
} from "../features/friends/room-api-client";
import type { PendingRoomAction } from "../features/friends/room-api-client";
import {
  activeRoomStore,
  getFriendRoomApi,
} from "../features/friends/services";
import { ensureAnonymousSession } from "../features/friends/auth";

const friendLevels: readonly CreateRoomRequest["rulesId"][] = [
  "digits-3",
  "digits-4",
  "digits-5",
];
const levelLabels: Record<CreateRoomRequest["rulesId"], string> = {
  "digits-3": "Rookie · 3 digits",
  "digits-4": "Challenger · 4 digits",
  "digits-5": "Expert · 5 digits",
};

export default function FriendsScreen() {
  const router = useRouter();
  const [levelId, setLevelId] =
    useState<CreateRoomRequest["rulesId"]>("digits-3");
  const [displayName, setDisplayName] = useState("Player");
  const [mode, setMode] = useState<"create" | "join">("create");
  const [roomCode, setRoomCode] = useState("");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingRoomAction | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadLobbyState(): Promise<void> {
      try {
        const savedRoomId = await activeRoomStore.get();
        if (active) {
          setActiveRoomId(savedRoomId);
        }
        const pending = await getFriendRoomApi().getPendingAction("lobby");
        if (active) {
          setPendingAction(pending);
        }
      } catch (loadError) {
        if (active) {
          setError(errorMessage(loadError));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void loadLobbyState();
    return () => {
      active = false;
    };
  }, []);

  async function createRoom(): Promise<void> {
    if (!canStart || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await ensureAnonymousSession();
      const room = await getFriendRoomApi().createRoom({
        rulesId: levelId,
        displayName: displayName.trim() || "Player",
      });
      await openRoom(room.roomId);
    } catch (createError) {
      setError(errorMessage(createError));
      await refreshPendingAction();
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom(): Promise<void> {
    if (!canStart || roomCode.length !== 6 || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await ensureAnonymousSession();
      const room = await getFriendRoomApi().joinRoom({
        roomCode,
        displayName: displayName.trim() || "Player",
      });
      await openRoom(room.roomId);
    } catch (joinError) {
      setError(errorMessage(joinError));
      await refreshPendingAction();
    } finally {
      setBusy(false);
    }
  }

  async function retryPending(): Promise<void> {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const room = await getFriendRoomApi().retryPendingAction("lobby");
      await openRoom(room.roomId);
    } catch (retryError) {
      setError(errorMessage(retryError));
      await refreshPendingAction();
    } finally {
      setBusy(false);
    }
  }

  async function openRoom(roomId: string): Promise<void> {
    router.replace({ pathname: "/friend-room/[roomId]", params: { roomId } });
  }

  async function refreshPendingAction(): Promise<void> {
    try {
      setPendingAction(await getFriendRoomApi().getPendingAction("lobby"));
    } catch (pendingError) {
      setPendingAction(null);
      setError(errorMessage(pendingError));
    }
  }

  const canStart = !loading && !busy && pendingAction === null;

  return (
    <ScreenShell>
      <AppHeader
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      <Text accessibilityRole="header" style={styles.heading}>
        Play together
      </Text>
      <Text style={styles.sub}>Private match with one friend.</Text>

      {activeRoomId ? (
        <View style={styles.resume}>
          <PrimaryButton
            title="Resume your room"
            subtitle="Reconnects to the latest game state"
            onPress={() =>
              router.push({
                pathname: "/friend-room/[roomId]",
                params: { roomId: activeRoomId },
              })
            }
            disabled={loading || busy}
          />
        </View>
      ) : null}

      {pendingAction ? (
        <ConnectionBanner
          message="Your last request is still being confirmed."
          actionLabel={busy ? "Checking…" : "Retry"}
          onAction={busy ? undefined : () => void retryPending()}
        />
      ) : null}

      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          ["create", "Create room", "Create a room"],
          ["join", "Join room", "Join a room"],
        ]}
      />

      {mode === "create" ? (
        <View style={styles.section}>
          <View style={styles.levels} accessibilityRole="radiogroup">
            {friendLevels.map((id) => {
              const selected = id === levelId;
              const definition = LEVELS.find((level) => level.id === id);
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityLabel={levelLabels[id]}
                  accessibilityState={{
                    checked: selected,
                    disabled: busy || pendingAction !== null,
                  }}
                  disabled={busy || pendingAction !== null}
                  onPress={() => setLevelId(id)}
                  style={[styles.level, selected && styles.levelSelected]}
                >
                  <View style={styles.levelTiles}>
                    {Array.from(
                      { length: definition?.length ?? 3 },
                      (_, index) => (
                        <Tile
                          key={index}
                          symbol="?"
                          size={22}
                          tone={selected ? "ink" : "surface"}
                        />
                      ),
                    )}
                  </View>
                  <Text style={styles.levelName}>
                    {definition?.label ?? id}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <PrimaryButton
            title={busy ? "Creating…" : "Create room"}
            onPress={() => void createRoom()}
            disabled={!canStart}
          />
        </View>
      ) : (
        <View style={styles.section}>
          <TextInput
            accessibilityLabel="Six-character room code"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            onChangeText={(value) =>
              setRoomCode(
                value
                  .toUpperCase()
                  .replace(/[^A-HJ-NP-Z2-9]/g, "")
                  .slice(0, 6),
              )
            }
            onSubmitEditing={() => void joinRoom()}
            placeholder="ROOM CODE"
            placeholderTextColor={colors.disabledFg}
            returnKeyType="go"
            style={[styles.input, styles.codeInput]}
            value={roomCode}
          />
          <PrimaryButton
            title={busy ? "Joining…" : "Join room"}
            onPress={() => void joinRoom()}
            disabled={!canStart || roomCode.length !== 6}
          />
        </View>
      )}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <View style={styles.nameRow}>
        <Text style={styles.nameLabel}>Playing as</Text>
        <TextInput
          accessibilityLabel="Display name"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={32}
          onChangeText={setDisplayName}
          returnKeyType="done"
          style={styles.nameInput}
          value={displayName}
        />
      </View>
    </ScreenShell>
  );
}

function errorMessage(error: unknown): string {
  if (
    error instanceof FriendApiError ||
    error instanceof FriendAuthError ||
    error instanceof FriendConfigurationError ||
    error instanceof FriendNetworkError ||
    error instanceof PendingActionConflictError ||
    error instanceof PendingActionStorageError
  ) {
    return error.message;
  }
  return "The friend-room action could not be completed. Try again.";
}

const styles = StyleSheet.create({
  heading: {
    color: colors.ink,
    fontSize: type.heading,
    fontWeight: "800",
    marginTop: space.sm,
  },
  sub: {
    color: colors.mutedText,
    fontSize: type.body,
    marginBottom: space.lg,
    marginTop: space.xs,
  },
  resume: { marginBottom: space.lg },
  section: { gap: space.lg, marginTop: space.xl },
  levels: { flexDirection: "row", gap: space.sm },
  level: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.button,
    borderWidth: 1.5,
    flex: 1,
    gap: space.sm,
    justifyContent: "center",
    minHeight: 84,
    padding: space.sm,
  },
  levelSelected: { borderColor: colors.ink },
  levelTiles: { flexDirection: "row", gap: 3 },
  levelName: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.button,
    borderWidth: 1.5,
    color: colors.ink,
    fontSize: 16,
    minHeight: 56,
    paddingHorizontal: space.lg,
  },
  codeInput: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 8,
    textAlign: "center",
  },
  nameRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: space.md,
    justifyContent: "center",
    marginTop: space.xl,
  },
  nameLabel: { color: colors.mutedText, fontSize: 14 },
  nameInput: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    color: colors.ink,
    fontSize: 16,
    fontWeight: "700",
    minHeight: 48,
    minWidth: 120,
    textAlign: "center",
  },
  error: {
    color: colors.exactFg,
    fontSize: 14,
    fontWeight: "700",
    marginTop: space.md,
    textAlign: "center",
  },
  notice: {
    color: colors.mutedText,
    fontSize: 14,
    marginTop: space.md,
    textAlign: "center",
  },
});
