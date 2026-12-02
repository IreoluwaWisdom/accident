import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { CreateRoomRequest } from "@accident/contracts";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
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
  const [displayName, setDisplayName] = useState("");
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
        displayName: displayName.trim(),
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
        displayName: displayName.trim(),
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

  const canStart =
    !loading &&
    !busy &&
    pendingAction === null &&
    displayName.trim().length > 0;

  return (
    <Page>
      <PageTitle
        title="Play with a friend"
        subtitle="Create a room or join with a code. Your anonymous account is created only when you start or join a match."
      />

      {activeRoomId ? (
        <Panel>
          <Text style={styles.heading}>Your latest friend room</Text>
          <Text style={styles.body}>
            Reconnect to fetch its current server state before playing.
          </Text>
          <ActionButton
            title="Resume friend room"
            onPress={() =>
              router.push({
                pathname: "/friend-room/[roomId]",
                params: { roomId: activeRoomId },
              })
            }
            disabled={loading || busy}
          />
        </Panel>
      ) : null}

      <Panel>
        <Text style={styles.heading}>Your display name</Text>
        <TextInput
          accessibilityLabel="Display name"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={32}
          onChangeText={setDisplayName}
          placeholder="Name shown to your opponent"
          returnKeyType="done"
          style={styles.input}
          value={displayName}
        />
      </Panel>

      <Panel>
        <Text style={styles.heading}>Create a room</Text>
        <Text style={styles.body}>
          Choose a level, then share the room code with your friend.
        </Text>
        <View style={styles.levelChoices}>
          {friendLevels.map((id) => {
            const selected = id === levelId;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={levelLabels[id]}
                accessibilityState={{ checked: selected, disabled: busy }}
                disabled={busy || pendingAction !== null}
                onPress={() => setLevelId(id)}
                style={[
                  styles.levelChoice,
                  selected && styles.selectedLevelChoice,
                ]}
              >
                <Text
                  style={[
                    styles.levelChoiceText,
                    selected && styles.selectedLevelChoiceText,
                  ]}
                >
                  {levelLabels[id]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <ActionButton
          title={busy ? "Creating room…" : "Create friend room"}
          onPress={() => void createRoom()}
          disabled={!canStart}
        />
      </Panel>

      <Panel>
        <Text style={styles.heading}>Join a room</Text>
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
          placeholder="ROOM CODE"
          returnKeyType="go"
          style={[styles.input, styles.codeInput]}
          value={roomCode}
        />
        <ActionButton
          title={busy ? "Joining room…" : "Join friend room"}
          onPress={() => void joinRoom()}
          disabled={!canStart || roomCode.length !== 6}
          secondary
        />
      </Panel>

      {pendingAction ? (
        <Panel>
          <Text style={styles.heading}>
            A room request is awaiting confirmation
          </Text>
          <Text style={styles.body}>
            Retry the same request safely. It will not create a duplicate room
            or submit a second move.
          </Text>
          <ActionButton
            title={busy ? "Checking request…" : "Retry previous request"}
            onPress={() => void retryPending()}
            disabled={busy}
          />
        </Panel>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    </Page>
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
    color: "#20251d",
    fontSize: 18,
    fontWeight: "700",
  },
  body: {
    color: "#41473c",
    fontSize: 15,
    lineHeight: 22,
  },
  input: {
    backgroundColor: "#f5f2eb",
    borderColor: "#dfded5",
    borderRadius: 10,
    borderWidth: 1,
    color: "#20251d",
    fontSize: 16,
    minHeight: 50,
    paddingHorizontal: 14,
  },
  codeInput: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 4,
    textAlign: "center",
  },
  levelChoices: {
    gap: 8,
  },
  levelChoice: {
    borderColor: "#dfded5",
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  selectedLevelChoice: {
    backgroundColor: "#dce9d5",
    borderColor: "#40533b",
  },
  levelChoiceText: {
    color: "#41473c",
    fontSize: 15,
    fontWeight: "600",
  },
  selectedLevelChoiceText: {
    color: "#20251d",
  },
  error: {
    color: "#a12622",
    fontSize: 14,
    fontWeight: "700",
  },
  notice: {
    color: "#40533b",
    fontSize: 14,
    fontWeight: "700",
  },
});
