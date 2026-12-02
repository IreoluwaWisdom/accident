import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AppState,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";

import { LEVELS, isValidCode } from "@accident/game-core";
import type { GuessRecord } from "@accident/game-core";
import type { RoomSnapshot } from "@accident/contracts";

import {
  ActionButton,
  CodeKeypad,
  GuessHistory,
  Page,
  PageTitle,
  Panel,
} from "../../components/game-ui";
import { FriendAuthError } from "./auth";
import { FriendConfigurationError } from "./config";
import {
  chooseLatestSnapshot,
  FriendApiError,
  FriendNetworkError,
  PendingActionConflictError,
  PendingActionStorageError,
} from "./room-api-client";
import type { PendingRoomAction } from "./room-api-client";
import { activeRoomStore, getFriendRoomApi } from "./services";

const roomIdSchema = z.string().uuid();
const ACTIVE_ROOM_STATUSES = new Set(["waiting", "setup", "playing"]);

export default function FriendRoomScreen() {
  const router = useRouter();
  const { roomId: routeRoomId } = useLocalSearchParams<{ roomId?: string }>();
  const roomId = Array.isArray(routeRoomId) ? routeRoomId[0] : routeRoomId;
  const validRoomId = roomIdSchema.safeParse(roomId);
  const activeRoomId = validRoomId.success ? validRoomId.data : null;
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingRoomAction | null>(
    null,
  );
  const [pendingLoaded, setPendingLoaded] = useState(false);
  const [secretDraft, setSecretDraft] = useState("");
  const [guessDraft, setGuessDraft] = useState("");
  const [showOwnSecret, setShowOwnSecret] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionNotice, setConnectionNotice] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [appState, setAppState] = useState(AppState.currentState);
  const [isFocused, setIsFocused] = useState(false);

  const loadRoom = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      if (!activeRoomId) {
        setError("This room link is invalid.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const api = getFriendRoomApi();
        const nextSnapshot = await api.getRoom(activeRoomId, signal);
        if (signal?.aborted) {
          return;
        }
        setSnapshot((current) =>
          current?.roomId === activeRoomId
            ? chooseLatestSnapshot(current, nextSnapshot)
            : nextSnapshot,
        );
        try {
          await activeRoomStore.set(activeRoomId);
        } catch {
          setConnectionNotice(
            "The room is open, but its resume shortcut could not be saved.",
          );
        }
        const pending = await api.getPendingAction(activeRoomId);
        if (signal?.aborted) {
          return;
        }
        setPendingAction(pending);
        setPendingLoaded(true);
      } catch (loadError) {
        if (!signal?.aborted) {
          setError(errorMessage(loadError));
          setPendingLoaded(false);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeRoomId],
  );

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setSnapshot(null);
      setPendingAction(null);
      setPendingLoaded(false);
      const controller = new AbortController();
      void loadRoom(controller.signal);
      return () => {
        setIsFocused(false);
        controller.abort();
      };
    }, [loadRoom]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", setAppState);
    return () => subscription.remove();
  }, []);

  const roomStatus = snapshot?.status;
  const shouldPoll =
    Boolean(snapshot) &&
    roomStatus !== undefined &&
    ACTIVE_ROOM_STATUSES.has(roomStatus);

  useEffect(() => {
    if (!activeRoomId || !shouldPoll || appState !== "active" || !isFocused) {
      return;
    }
    const pollingRoomId = activeRoomId;
    let disposed = false;
    let delayMs = 2_000;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | null = null;

    async function poll(): Promise<void> {
      const pollController = new AbortController();
      controller = pollController;
      try {
        const nextSnapshot = await getFriendRoomApi().getRoom(
          pollingRoomId,
          pollController.signal,
        );
        if (disposed || pollController.signal.aborted) {
          return;
        }
        setSnapshot((current) =>
          current ? chooseLatestSnapshot(current, nextSnapshot) : nextSnapshot,
        );
        setConnectionNotice(null);
        delayMs = 2_000;
      } catch (pollError) {
        if (disposed || pollController.signal.aborted) {
          return;
        }
        setConnectionNotice(errorMessage(pollError));
        delayMs = Math.min(delayMs * 2, 15_000);
      }
      if (!disposed) {
        timer = setTimeout(() => void poll(), delayMs);
      }
    }

    timer = setTimeout(() => void poll(), delayMs);
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [activeRoomId, appState, isFocused, shouldPoll]);

  const level = useMemo(
    () => LEVELS.find((candidate) => candidate.id === snapshot?.rulesId),
    [snapshot?.rulesId],
  );
  const isPending = pendingAction !== null;
  const canMutate =
    !loading &&
    !busy &&
    pendingLoaded &&
    !isPending &&
    appState === "active" &&
    snapshot !== null;
  const validSecret = Boolean(level && isValidCode(secretDraft, level));
  const resolvedHistory = useMemo(() => {
    if (!snapshot) {
      return { own: [], opponent: [] } as const;
    }
    const ownSlot = snapshot.self.slot;
    const own: GuessRecord[] = [];
    const opponent: GuessRecord[] = [];
    for (const round of snapshot.resolvedRounds) {
      const playerOne: GuessRecord = {
        code: round.playerOneGuess,
        clue: round.playerOneClue,
      };
      const playerTwo: GuessRecord = {
        code: round.playerTwoGuess,
        clue: round.playerTwoClue,
      };
      if (ownSlot === 1) {
        own.push(playerOne);
        opponent.push(playerTwo);
      } else {
        own.push(playerTwo);
        opponent.push(playerOne);
      }
    }
    return { own, opponent } as const;
  }, [snapshot]);
  const repeatedGuess = resolvedHistory.own.some(
    (record) => record.code === guessDraft,
  );

  async function runMutation(
    operation: () => Promise<RoomSnapshot>,
    afterSuccess?: () => void,
    allowPendingAction = false,
  ): Promise<void> {
    if ((!canMutate && !allowPendingAction) || !activeRoomId) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const nextSnapshot = await operation();
      setSnapshot((current) =>
        current ? chooseLatestSnapshot(current, nextSnapshot) : nextSnapshot,
      );
      afterSuccess?.();
      setPendingAction(await getFriendRoomApi().getPendingAction(activeRoomId));
      setPendingLoaded(true);
    } catch (actionError) {
      setError(errorMessage(actionError));
      try {
        setPendingAction(
          await getFriendRoomApi().getPendingAction(activeRoomId),
        );
        setPendingLoaded(true);
      } catch (pendingError) {
        setPendingLoaded(false);
        setError(errorMessage(pendingError));
      }
    } finally {
      setBusy(false);
    }
  }

  function lockSecret(): void {
    if (!activeRoomId || !validSecret) {
      return;
    }
    void runMutation(
      () => getFriendRoomApi().lockSecret(activeRoomId, secretDraft),
      () => setSecretDraft(""),
    );
  }

  function submitGuess(): void {
    if (
      !activeRoomId ||
      !level ||
      !snapshot ||
      !isValidCode(guessDraft, level) ||
      repeatedGuess ||
      snapshot.self.submittedThisRound
    ) {
      return;
    }
    void runMutation(
      () =>
        getFriendRoomApi().submitGuess(
          activeRoomId,
          guessDraft,
          snapshot.round,
        ),
      () => setGuessDraft(""),
    );
  }

  function retryPending(): void {
    if (!activeRoomId) {
      return;
    }
    void runMutation(
      () => getFriendRoomApi().retryPendingAction(activeRoomId),
      undefined,
      true,
    );
  }

  function confirmLeave(): void {
    if (!snapshot || !activeRoomId) {
      return;
    }
    const resigning = snapshot.status === "playing";
    Alert.alert(
      resigning ? "Resign this match?" : "Cancel this room?",
      resigning
        ? "Your opponent will win by resignation. Secrets will not be revealed."
        : "This room will be cancelled and its secrets will be deleted.",
      [
        { text: "Keep playing", style: "cancel" },
        {
          text: resigning ? "Resign" : "Cancel room",
          style: "destructive",
          onPress: () =>
            void runMutation(() => getFriendRoomApi().leaveRoom(activeRoomId)),
        },
      ],
    );
  }

  function startRematch(): void {
    if (!activeRoomId) {
      return;
    }
    void runMutation(async () => {
      const nextRoom = await getFriendRoomApi().rematch(activeRoomId);
      router.replace({
        pathname: "/friend-room/[roomId]",
        params: { roomId: nextRoom.roomId },
      });
      return nextRoom;
    });
  }

  async function copyRoomCode(): Promise<void> {
    if (!snapshot) {
      return;
    }
    try {
      await Clipboard.setStringAsync(snapshot.roomCode);
      setNotice("Room code copied.");
    } catch (copyError) {
      setError(errorMessage(copyError));
    }
  }

  async function shareRoomCode(): Promise<void> {
    if (!snapshot) {
      return;
    }
    try {
      await Share.share({
        message: `Join my Accident friend match with room code ${snapshot.roomCode}.`,
      });
    } catch (shareError) {
      setError(errorMessage(shareError));
    }
  }

  if (!activeRoomId) {
    return (
      <Page>
        <PageTitle title="Friend room unavailable" />
        <Text accessibilityRole="alert" style={styles.error}>
          This room link is invalid.
        </Text>
        <ActionButton
          title="Back to friend lobby"
          onPress={() => router.replace("/friends")}
        />
      </Page>
    );
  }

  if (loading && !snapshot) {
    return (
      <Page>
        <PageTitle title="Reconnecting to friend room…" />
        <Text style={styles.body}>
          The server state is being fetched before you can play.
        </Text>
      </Page>
    );
  }

  if (!snapshot || !level) {
    return (
      <Page>
        <PageTitle title="Friend room unavailable" />
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <ActionButton
          title={loading ? "Reconnecting…" : "Retry connection"}
          onPress={() => void loadRoom()}
          disabled={loading}
        />
        <ActionButton
          title="Back to friend lobby"
          onPress={() => router.replace("/friends")}
          secondary
        />
      </Page>
    );
  }

  const secretEntry = snapshot.status === "setup" && !snapshot.self.ready;
  const playing = snapshot.status === "playing";
  const waitingForOpponent =
    (snapshot.status === "waiting" && snapshot.self.slot === 1) ||
    (snapshot.status === "setup" &&
      snapshot.self.ready &&
      !snapshot.opponent.ready);
  const terminal =
    snapshot.status === "completed" ||
    snapshot.status === "resigned" ||
    snapshot.status === "cancelled" ||
    snapshot.status === "expired";
  const canGuess =
    canMutate &&
    playing &&
    !snapshot.self.submittedThisRound &&
    isValidCode(guessDraft, level) &&
    !repeatedGuess;
  const title = terminal
    ? resultTitle(snapshot)
    : snapshot.status === "waiting"
      ? "Waiting for a friend"
      : snapshot.status === "setup"
        ? "Lock your secret"
        : `Round ${snapshot.round} of ${snapshot.maxRounds}`;

  return (
    <Page>
      <PageTitle
        title={title}
        subtitle={`${level.id === "digits-3" ? "Rookie" : level.id === "digits-4" ? "Challenger" : "Expert"} · ${level.length} distinct digits`}
      />

      {snapshot.status === "waiting" || snapshot.status === "setup" ? (
        <Panel>
          <Text style={styles.heading}>Room code</Text>
          <Text
            accessibilityLabel={`Room code ${[...snapshot.roomCode].join(" ")}`}
            style={styles.roomCode}
          >
            {snapshot.roomCode}
          </Text>
          <Text style={styles.body}>
            Share this code with your friend. Never use a real PIN or password
            as a game secret.
          </Text>
          <ActionButton
            title="Copy room code"
            onPress={() => void copyRoomCode()}
            secondary
          />
          <ActionButton
            title="Share room code"
            onPress={() => void shareRoomCode()}
            secondary
          />
        </Panel>
      ) : null}

      {snapshot.status === "waiting" ? (
        <Panel>
          <Text style={styles.heading}>Room created</Text>
          <Text style={styles.body}>Waiting for your friend to join.</Text>
        </Panel>
      ) : null}

      {secretEntry ? (
        <Panel>
          <Text style={styles.heading}>Choose your secret</Text>
          <Text style={styles.body}>
            Lock one distinct {level.length}-digit code. It cannot be changed
            once submitted.
          </Text>
          <Text
            accessibilityLabel={`Secret entry: ${[...secretDraft].join(" ") || "empty"}`}
            style={styles.codeDraft}
          >
            {secretDraft.padEnd(level.length, "·")}
          </Text>
          <CodeKeypad
            alphabet={level.alphabet}
            value={secretDraft}
            onChange={setSecretDraft}
            disabled={!canMutate || secretDraft.length >= level.length}
          />
          <View style={styles.editRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove last secret digit"
              accessibilityState={{
                disabled: !canMutate || secretDraft.length === 0,
              }}
              disabled={!canMutate || secretDraft.length === 0}
              onPress={() => setSecretDraft((value) => value.slice(0, -1))}
              style={styles.editButton}
            >
              <Text style={styles.editButtonText}>Backspace</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear secret"
              accessibilityState={{
                disabled: !canMutate || secretDraft.length === 0,
              }}
              disabled={!canMutate || secretDraft.length === 0}
              onPress={() => setSecretDraft("")}
              style={styles.editButton}
            >
              <Text style={styles.editButtonText}>Clear</Text>
            </Pressable>
          </View>
          <ActionButton
            title={busy ? "Locking secret…" : "Lock secret"}
            onPress={lockSecret}
            disabled={!canMutate || !validSecret}
          />
        </Panel>
      ) : null}

      {snapshot.status === "setup" && snapshot.self.ready ? (
        <Panel>
          <Text style={styles.heading}>Secret locked</Text>
          <Text style={styles.body}>
            {snapshot.opponent.ready
              ? "Both secrets are locked. The match is starting."
              : "Waiting for your friend to lock their secret."}
          </Text>
          <OwnSecret
            snapshot={snapshot}
            show={showOwnSecret}
            onToggle={() => setShowOwnSecret((value) => !value)}
          />
        </Panel>
      ) : null}

      {playing ? (
        <>
          <Panel>
            <Text style={styles.heading}>
              {snapshot.self.submittedThisRound
                ? "Guess submitted"
                : "Your turn"}
            </Text>
            <Text style={styles.body}>
              {snapshot.self.submittedThisRound
                ? "Your guess is in. Waiting for your opponent; results appear only when both guesses are submitted."
                : "Submit one guess. Your clue and your opponent's clue will appear together after both guesses are in."}
            </Text>
            {snapshot.self.submittedThisRound ? (
              <Text style={styles.waitingText}>
                {snapshot.opponent.submittedThisRound
                  ? "Resolving the round…"
                  : "Waiting for your opponent…"}
              </Text>
            ) : (
              <>
                <Text
                  accessibilityLabel={`Current guess: ${[...guessDraft].join(" ") || "empty"}`}
                  style={styles.codeDraft}
                >
                  {guessDraft.padEnd(level.length, "·")}
                </Text>
                <CodeKeypad
                  alphabet={level.alphabet}
                  value={guessDraft}
                  onChange={setGuessDraft}
                  disabled={!canMutate || guessDraft.length >= level.length}
                />
                <View style={styles.editRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove last guess digit"
                    accessibilityState={{
                      disabled: !canMutate || guessDraft.length === 0,
                    }}
                    disabled={!canMutate || guessDraft.length === 0}
                    onPress={() => setGuessDraft((value) => value.slice(0, -1))}
                    style={styles.editButton}
                  >
                    <Text style={styles.editButtonText}>Backspace</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear guess"
                    accessibilityState={{
                      disabled: !canMutate || guessDraft.length === 0,
                    }}
                    disabled={!canMutate || guessDraft.length === 0}
                    onPress={() => setGuessDraft("")}
                    style={styles.editButton}
                  >
                    <Text style={styles.editButtonText}>Clear</Text>
                  </Pressable>
                </View>
                {repeatedGuess ? (
                  <Text accessibilityRole="alert" style={styles.error}>
                    You already used that code.
                  </Text>
                ) : null}
                <ActionButton
                  title={busy ? "Submitting guess…" : "Submit guess"}
                  onPress={submitGuess}
                  disabled={!canGuess}
                />
              </>
            )}
          </Panel>
          <OwnSecret
            snapshot={snapshot}
            show={showOwnSecret}
            onToggle={() => setShowOwnSecret((value) => !value)}
          />
        </>
      ) : null}

      {snapshot.resolvedRounds.length > 0 ? (
        <>
          <Panel>
            <Text style={styles.heading}>Your resolved guesses</Text>
            <GuessHistory guesses={resolvedHistory.own} />
          </Panel>
          <Panel>
            <Text style={styles.heading}>Opponent's resolved guesses</Text>
            <GuessHistory guesses={resolvedHistory.opponent} />
          </Panel>
        </>
      ) : null}

      {terminal ? (
        <>
          <Panel>
            <Text style={styles.heading}>{resultTitle(snapshot)}</Text>
            <Text style={styles.body}>{resultDescription(snapshot)}</Text>
            {snapshot.result?.outcome === "win" ||
            snapshot.result?.outcome === "draw" ? (
              <Text style={styles.body}>
                {snapshot.resolvedRounds.length}{" "}
                {snapshot.resolvedRounds.length === 1 ? "round" : "rounds"}{" "}
                resolved.
              </Text>
            ) : null}
            {snapshot.revealedSecrets ? (
              <>
                <Text style={styles.body}>
                  Player one’s secret: {snapshot.revealedSecrets.playerOne}
                </Text>
                <Text style={styles.body}>
                  Player two’s secret: {snapshot.revealedSecrets.playerTwo}
                </Text>
              </>
            ) : null}
          </Panel>
          {snapshot.status === "completed" || snapshot.status === "resigned" ? (
            <ActionButton
              title={busy ? "Creating rematch…" : "Start rematch"}
              onPress={startRematch}
              disabled={!canMutate}
            />
          ) : null}
        </>
      ) : null}

      {pendingAction ? (
        <Panel>
          <Text style={styles.heading}>A move is awaiting confirmation</Text>
          <Text style={styles.body}>
            Retry the same request ID to safely recover the authoritative room
            state.
          </Text>
          <ActionButton
            title={busy ? "Checking request…" : "Retry pending action"}
            onPress={retryPending}
            disabled={busy || loading || !pendingLoaded}
          />
        </Panel>
      ) : null}

      {waitingForOpponent && !pendingAction ? (
        <Text style={styles.waitingText}>
          This room updates automatically when your friend joins or locks a
          secret.
        </Text>
      ) : null}

      {connectionNotice ? (
        <Text accessibilityRole="alert" style={styles.notice}>
          {connectionNotice} Reconnecting automatically while the app is open.
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {loading && snapshot ? (
        <Text style={styles.notice}>Refreshing room state…</Text>
      ) : null}
      {!loading && snapshot && !pendingLoaded && !error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          Room actions are paused until secure retry state is available.
        </Text>
      ) : null}
      {snapshot && !terminal ? (
        <ActionButton
          title={busy ? "Saving…" : "Leave room"}
          onPress={confirmLeave}
          disabled={!canMutate}
          secondary
        />
      ) : null}
      <ActionButton
        title="Back to friend lobby"
        onPress={() => router.replace("/friends")}
        secondary
      />
    </Page>
  );
}

function OwnSecret({
  snapshot,
  show,
  onToggle,
}: Readonly<{
  snapshot: RoomSnapshot;
  show: boolean;
  onToggle: () => void;
}>) {
  if (!snapshot.ownSecret) {
    return null;
  }
  return (
    <Panel>
      <Text style={styles.heading}>Your secret</Text>
      <Text style={styles.codeDraft}>
        {show ? snapshot.ownSecret : "•".repeat(snapshot.ownSecret.length)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={show ? "Hide your secret" : "Show your secret"}
        onPress={onToggle}
        style={styles.secretToggle}
      >
        <Text style={styles.editButtonText}>
          {show ? "Hide secret" : "Show secret"}
        </Text>
      </Pressable>
    </Panel>
  );
}

function resultTitle(snapshot: RoomSnapshot): string {
  if (snapshot.status === "completed" && snapshot.result?.outcome === "draw") {
    return "Draw";
  }
  if (snapshot.status === "completed" && snapshot.result?.outcome === "win") {
    return snapshot.result.winnerSlot === snapshot.self.slot
      ? "You won!"
      : "Your friend won";
  }
  if (snapshot.status === "resigned") {
    return snapshot.result?.winnerSlot === snapshot.self.slot
      ? "Your friend resigned"
      : "You resigned";
  }
  if (snapshot.status === "cancelled") {
    return "Room cancelled";
  }
  return "Room expired";
}

function resultDescription(snapshot: RoomSnapshot): string {
  if (snapshot.status === "completed" && snapshot.result?.outcome === "draw") {
    return "Both players solved the other's secret in the same round, or the round limit was reached.";
  }
  if (snapshot.status === "completed" && snapshot.result?.outcome === "win") {
    return snapshot.result.winnerSlot === snapshot.self.slot
      ? "Your guess solved your friend's secret first."
      : "Your friend solved your secret first.";
  }
  if (snapshot.status === "resigned") {
    return snapshot.result?.winnerSlot === snapshot.self.slot
      ? "Your friend left the active match. Secrets were not revealed."
      : "You left the active match. Secrets were not revealed.";
  }
  if (snapshot.status === "cancelled") {
    return "This room was cancelled before play began.";
  }
  return "This room expired and its secrets were deleted.";
}

function errorMessage(error: unknown): string {
  if (
    error instanceof FriendApiError ||
    error instanceof FriendNetworkError ||
    error instanceof FriendAuthError ||
    error instanceof FriendConfigurationError ||
    error instanceof PendingActionConflictError ||
    error instanceof PendingActionStorageError
  ) {
    return error.message;
  }
  return "The friend room could not be reached. Retry to fetch the latest server state.";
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
  roomCode: {
    color: "#20251d",
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: 8,
    textAlign: "center",
  },
  codeDraft: {
    color: "#20251d",
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: 8,
    textAlign: "center",
  },
  editRow: {
    flexDirection: "row",
    justifyContent: "center",
  },
  editButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  editButtonText: {
    color: "#40533b",
    fontWeight: "700",
  },
  secretToggle: {
    alignSelf: "center",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  waitingText: {
    color: "#40533b",
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
  },
  notice: {
    color: "#40533b",
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    color: "#a12622",
    fontSize: 14,
    fontWeight: "700",
  },
});
