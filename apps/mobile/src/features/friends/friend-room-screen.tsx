import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";

import { LEVELS, isSolved, isValidCode } from "@accident/game-core";
import type { GuessRecord, LevelDefinition } from "@accident/game-core";
import type { RoomSnapshot } from "@accident/contracts";

import {
  AppHeader,
  ConfirmSheet,
  ConnectionBanner,
  CodeSlots,
  DigitKeypad,
  GuessBoard,
  IconButton,
  PrimaryButton,
  ReadyPills,
  RivalStrip,
  RoomCodeCard,
  ScreenShell,
  SecondaryButton,
  SegmentedControl,
  TextAction,
  Tile,
  UtilityKey,
} from "../../components/ui";
import { feedback as haptic, FadeIn } from "../../lib/motion";
import { colors, radius, space, type } from "../../theme";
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
  const { height: windowHeight } = useWindowDimensions();
  const compact = windowHeight < 700;
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [view, setView] = useState<"you" | "rival">("you");
  const [resultView, setResultView] = useState<"you" | "rival">("you");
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
    let failures = 0;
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
        failures = 0;
        setConnectionNotice(null);
        delayMs = 2_000;
      } catch (pollError) {
        if (disposed || pollController.signal.aborted) {
          return;
        }
        failures += 1;
        if (failures >= 2) {
          setConnectionNotice(errorMessage(pollError));
        }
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
  const finalStatus = snapshot?.status;
  const finalOutcome = snapshot?.result?.outcome;
  const finalWinner = snapshot?.result?.winnerSlot;
  const ownSlot = snapshot?.self.slot;
  const hasSnapshot = snapshot !== null;
  const opponentLocked = snapshot?.opponent.submittedThisRound ?? false;
  const selfLocked = snapshot?.self.submittedThisRound ?? false;
  const resolvedCount = snapshot?.resolvedRounds.length ?? 0;
  const previousOpponentLocked = useRef<boolean | null>(null);
  const previousResolvedCount = useRef<number | null>(null);
  useEffect(() => {
    if (!hasSnapshot) {
      return;
    }
    // Friend just locked in while you are still choosing: a soft nudge.
    if (
      previousOpponentLocked.current === false &&
      opponentLocked &&
      !selfLocked
    ) {
      haptic.confirm();
    }
    previousOpponentLocked.current = opponentLocked;
  }, [hasSnapshot, opponentLocked, selfLocked]);
  useEffect(() => {
    if (!hasSnapshot) {
      return;
    }
    // A round just resolved and both results appeared.
    if (
      previousResolvedCount.current !== null &&
      resolvedCount > previousResolvedCount.current
    ) {
      haptic.confirm();
    }
    previousResolvedCount.current = resolvedCount;
  }, [hasSnapshot, resolvedCount]);
  const previousStatus = useRef(finalStatus);
  useEffect(() => {
    const was = previousStatus.current;
    previousStatus.current = finalStatus;
    // Only when a live match just ended, not when reopening a finished room.
    if (was !== "playing" || finalStatus !== "completed") {
      return;
    }
    if (finalOutcome === "draw" || finalWinner === ownSlot) {
      haptic.win();
    } else {
      haptic.warn();
    }
  }, [finalStatus, finalOutcome, finalWinner, ownSlot]);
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
      () => {
        haptic.confirm();
        setSecretDraft("");
      },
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
      () => {
        haptic.confirm();
        setGuessDraft("");
      },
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
    if (snapshot && activeRoomId) {
      setLeaveOpen(true);
    }
  }

  function leaveRoom(): void {
    setLeaveOpen(false);
    if (!activeRoomId) {
      return;
    }
    void runMutation(() => getFriendRoomApi().leaveRoom(activeRoomId));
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

  const headerBack = (
    <AppHeader
      onBack={() => router.replace("/")}
      backLabel="Back to home. The room stays open."
    />
  );

  if (!activeRoomId) {
    return (
      <ScreenShell>
        {headerBack}
        <Text accessibilityRole="header" style={styles.heading}>
          Room unavailable
        </Text>
        <Text style={styles.body}>This room link is invalid.</Text>
        <PrimaryButton
          title="Back to friend play"
          onPress={() => router.replace("/friends")}
        />
      </ScreenShell>
    );
  }

  if (loading && !snapshot) {
    return (
      <ScreenShell>
        {headerBack}
        <Text accessibilityRole="header" style={styles.heading}>
          Reconnecting…
        </Text>
        <Text style={styles.body}>
          Getting the latest room state before you play.
        </Text>
      </ScreenShell>
    );
  }

  if (!snapshot || !level) {
    return (
      <ScreenShell>
        {headerBack}
        <Text accessibilityRole="header" style={styles.heading}>
          Room unavailable
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <PrimaryButton
            title={loading ? "Reconnecting…" : "Try again"}
            onPress={() => void loadRoom()}
            disabled={loading}
          />
          <SecondaryButton
            title="Back to friend play"
            onPress={() => router.replace("/friends")}
          />
        </View>
      </ScreenShell>
    );
  }

  const secretEntry = snapshot.status === "setup" && !snapshot.self.ready;
  const playing = snapshot.status === "playing";
  const terminal =
    snapshot.status === "completed" ||
    snapshot.status === "resigned" ||
    snapshot.status === "cancelled" ||
    snapshot.status === "expired";
  const lobby =
    snapshot.status === "waiting" ||
    (snapshot.status === "setup" && snapshot.self.ready);
  const canGuess =
    canMutate &&
    playing &&
    !snapshot.self.submittedThisRound &&
    isValidCode(guessDraft, level) &&
    !repeatedGuess;
  const guessComplete = guessDraft.length === level.length;
  const secretComplete = secretDraft.length === level.length;
  const ownSlotReady = snapshot.self.ready;
  const readyItems = [
    { label: "You", ready: ownSlotReady },
    { label: "Friend", ready: snapshot.opponent.ready },
  ] as const;
  const joined = snapshot.status !== "waiting";
  const lastOpponent =
    resolvedHistory.opponent[resolvedHistory.opponent.length - 1];

  const banner = pendingAction ? (
    <ConnectionBanner
      message="Your last move is still being confirmed."
      actionLabel={busy ? "Checking…" : "Retry"}
      onAction={busy || loading || !pendingLoaded ? undefined : retryPending}
    />
  ) : connectionNotice ? (
    <ConnectionBanner message="Reconnecting… your game is safe." />
  ) : !loading && !pendingLoaded && !error ? (
    <ConnectionBanner message="Actions are paused until secure retry state is available." />
  ) : null;

  const feedback = (
    <>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
    </>
  );

  const leaveButton = (
    <IconButton
      glyph="✕"
      label={playing ? "Resign match" : "Cancel room"}
      onPress={confirmLeave}
      disabled={!canMutate}
    />
  );

  const resigning = playing;
  const leaveSheet = (
    <ConfirmSheet
      visible={leaveOpen}
      title={resigning ? "Resign this match?" : "Cancel this room?"}
      message={
        resigning
          ? "Your opponent will win by resignation. Secrets will not be revealed."
          : "This room will be cancelled and its secrets will be deleted."
      }
      confirmLabel={resigning ? "Resign" : "Cancel room"}
      cancelLabel="Keep playing"
      destructive
      onConfirm={leaveRoom}
      onCancel={() => setLeaveOpen(false)}
    />
  );

  /* ---------------- Terminal: result ---------------- */
  if (terminal) {
    const outcome = resultOutcome(snapshot, level);
    const secrets = snapshot.revealedSecrets
      ? ([
          [
            "Your secret",
            snapshot.self.slot === 1
              ? snapshot.revealedSecrets.playerOne
              : snapshot.revealedSecrets.playerTwo,
          ],
          [
            "Friend's secret",
            snapshot.self.slot === 1
              ? snapshot.revealedSecrets.playerTwo
              : snapshot.revealedSecrets.playerOne,
          ],
        ] as const)
      : null;
    const rematchable =
      snapshot.status === "completed" || snapshot.status === "resigned";
    const shown =
      resultView === "you" ? resolvedHistory.own : resolvedHistory.opponent;
    return (
      <ScreenShell>
        <AppHeader onBack={() => router.replace("/")} backLabel="Home" />
        {banner}
        <FadeIn style={styles.top} duration={300} distance={6}>
          <Text
            accessibilityRole="header"
            style={[styles.headline, { color: outcome.color }]}
          >
            {outcome.title}
          </Text>
          <Text style={styles.body}>{outcome.detail}</Text>
          {snapshot.resolvedRounds.length > 0 ? (
            <Text style={styles.meta}>
              {snapshot.resolvedRounds.length}{" "}
              {snapshot.resolvedRounds.length === 1 ? "round" : "rounds"}
            </Text>
          ) : null}
        </FadeIn>
        {secrets ? (
          <View style={styles.secrets}>
            {secrets.map(([label, code]) => (
              <View key={label} style={styles.secret}>
                <Text style={styles.metaSmall}>{label}</Text>
                <View
                  accessible
                  accessibilityLabel={`${label}: ${[...code].join(" ")}`}
                  style={styles.tileRow}
                >
                  {[...code].map((symbol, index) => (
                    <Tile
                      key={index}
                      symbol={symbol}
                      size={40}
                      delay={300 + index * 70}
                    />
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {snapshot.resolvedRounds.length > 0 ? (
          <>
            <SegmentedControl
              value={resultView}
              onChange={setResultView}
              options={[
                ["you", "You", "Your guesses"],
                ["rival", "Friend", "Friend's guesses"],
              ]}
            />
            <View style={styles.resultBoard}>
              <GuessBoard guesses={shown} showLegend={false} />
            </View>
          </>
        ) : null}
        {feedback}
        <View style={styles.actions}>
          {rematchable ? (
            <PrimaryButton
              title={busy ? "Creating rematch…" : "Rematch"}
              subtitle="Opens a new room to invite your friend again"
              onPress={startRematch}
              disabled={!canMutate}
            />
          ) : null}
          <View style={styles.links}>
            <TextAction title="Home" onPress={() => router.replace("/")} />
            <TextAction
              title="Friend play"
              onPress={() => router.replace("/friends")}
            />
          </View>
        </View>
      </ScreenShell>
    );
  }

  /* ---------------- Playing: arena ---------------- */
  if (playing) {
    const submitted = snapshot.self.submittedThisRound;
    const opponentIn = snapshot.opponent.submittedThisRound;
    const finalRound = snapshot.round >= snapshot.maxRounds;
    const idleLines = [
      "Your friend is working on your code.",
      "Outthink them.",
      "One of you is about to slip.",
    ] as const;
    const tensionCaption =
      !submitted && opponentIn
        ? "Your friend has already locked in."
        : submitted && !opponentIn
          ? "Locked in. Your friend is still thinking…"
          : submitted && opponentIn
            ? "Both locked in. Revealing…"
            : finalRound
              ? "Last chance for both of you."
              : (idleLines[snapshot.round % idleLines.length] ?? idleLines[0]);
    const tensionHot = (!submitted && opponentIn) || finalRound;
    return (
      <ScreenShell scroll={false}>
        {leaveSheet}
        <AppHeader
          title={`${levelName(level.id)} · Round ${snapshot.round}`}
          onBack={() => router.replace("/")}
          backLabel="Back to home. The match stays open."
          right={leaveButton}
        />
        {banner}
        <RivalStrip
          name="Friend"
          caption={tensionCaption}
          hot={tensionHot}
          total={snapshot.maxRounds}
          done={snapshot.resolvedRounds.length}
          last={lastOpponent}
          compact={compact}
          showTrack={false}
        >
          <ReadyPills
            readyWord="locked in"
            waitingWord="still choosing"
            items={[
              { label: "You", ready: snapshot.self.submittedThisRound },
              { label: "Friend", ready: snapshot.opponent.submittedThisRound },
            ]}
          />
        </RivalStrip>
        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            ["you", "You", "Your guesses"],
            ["rival", "Friend", "Friend's guesses"],
          ]}
        />
        <GuessBoard
          guesses={
            view === "you" ? resolvedHistory.own : resolvedHistory.opponent
          }
          emptyText={
            view === "you" ? "Make your first guess." : "Nothing revealed yet."
          }
        />
        <View style={styles.dock}>
          {snapshot.ownSecret ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showOwnSecret ? "Hide your secret" : "Show your secret"
              }
              onPress={() => setShowOwnSecret((value) => !value)}
              style={styles.secretLine}
            >
              <Text style={styles.secretLineText}>
                Your secret:{" "}
                {showOwnSecret
                  ? snapshot.ownSecret
                  : "•".repeat(snapshot.ownSecret.length)}{" "}
                · {showOwnSecret ? "Hide" : "Show"}
              </Text>
            </Pressable>
          ) : null}
          {feedback}
          {submitted ? (
            <View style={styles.waitingCard} accessibilityLiveRegion="polite">
              <Text style={styles.waitingTitle}>Guess sent</Text>
              <Text style={styles.waitingText}>
                {snapshot.opponent.submittedThisRound
                  ? "Resolving the round…"
                  : "Waiting for your friend."}
              </Text>
            </View>
          ) : (
            <>
              {repeatedGuess ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  You already tried that code.
                </Text>
              ) : null}
              <CodeSlots
                length={level.length}
                value={guessDraft}
                label="Current guess"
                invalid={repeatedGuess}
              />
              <DigitKeypad
                alphabet={level.alphabet}
                value={guessDraft}
                showUtility={false}
                full={guessComplete}
                disabled={!canMutate}
                onSymbol={(symbol) => setGuessDraft((value) => value + symbol)}
                onBackspace={() => setGuessDraft((value) => value.slice(0, -1))}
                onClear={() => setGuessDraft("")}
              />
              <View style={styles.actionRow}>
                <UtilityKey
                  label="Clear"
                  accessibilityLabel="Clear"
                  onPress={() => setGuessDraft("")}
                  disabled={!canMutate || guessDraft.length === 0}
                />
                <UtilityKey
                  label="⌫"
                  accessibilityLabel="Delete last"
                  onPress={() => setGuessDraft((value) => value.slice(0, -1))}
                  disabled={!canMutate || guessDraft.length === 0}
                />
                <View style={styles.guessButton}>
                  <PrimaryButton
                    title={busy ? "Sending…" : "Guess"}
                    onPress={submitGuess}
                    disabled={!canGuess}
                  />
                </View>
              </View>
            </>
          )}
        </View>
      </ScreenShell>
    );
  }

  /* ---------------- Setup: choose secret ---------------- */
  if (secretEntry) {
    return (
      <ScreenShell>
        {leaveSheet}
        <AppHeader
          title={levelName(level.id)}
          onBack={() => router.replace("/")}
          backLabel="Back to home. The room stays open."
          right={leaveButton}
        />
        {banner}
        <Text accessibilityRole="header" style={styles.heading}>
          Choose your secret
        </Text>
        <Text style={styles.sub}>
          Your friend must crack it. Use different digits. It locks once
          submitted.
        </Text>
        <View style={styles.slots}>
          <CodeSlots
            length={level.length}
            value={secretDraft}
            masked={!showOwnSecret}
            label="Your secret"
          />
          <View style={styles.tileRow}>
            <TextAction
              title={showOwnSecret ? "Hide" : "Show"}
              onPress={() => setShowOwnSecret((value) => !value)}
            />
            <TextAction
              title="Random"
              onPress={() => {
                const generated = randomSecret(level.alphabet, level.length);
                setSecretDraft(generated);
              }}
              disabled={!canMutate}
            />
          </View>
        </View>
        <DigitKeypad
          alphabet={level.alphabet}
          value={secretDraft}
          full={secretComplete}
          disabled={!canMutate}
          onSymbol={(symbol) => setSecretDraft((value) => value + symbol)}
          onBackspace={() => setSecretDraft((value) => value.slice(0, -1))}
          onClear={() => setSecretDraft("")}
        />
        <Text style={styles.metaCenter}>Never use a real PIN or password.</Text>
        {feedback}
        <PrimaryButton
          title={busy ? "Locking…" : "Lock my code"}
          onPress={lockSecret}
          disabled={!canMutate || !validSecret}
        />
      </ScreenShell>
    );
  }

  /* ---------------- Lobby: waiting / locked ---------------- */
  return (
    <ScreenShell>
      {leaveSheet}
      <AppHeader
        title={levelName(level.id)}
        onBack={() => router.replace("/")}
        backLabel="Back to home. The room stays open."
        right={leaveButton}
      />
      {banner}
      {lobby && snapshot.status === "waiting" ? (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            Invite your friend
          </Text>
          <Text style={styles.sub}>
            Send the code. The game starts when they join.
          </Text>
          <RoomCodeCard
            code={snapshot.roomCode}
            onCopy={() => void copyRoomCode()}
            onShare={() => void shareRoomCode()}
          />
        </>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            Code locked
          </Text>
          <Text style={styles.sub}>
            {snapshot.opponent.ready
              ? "Both codes are locked. Starting…"
              : "Waiting for your friend to lock theirs."}
          </Text>
          {snapshot.ownSecret ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showOwnSecret ? "Hide your secret" : "Show your secret"
              }
              onPress={() => setShowOwnSecret((value) => !value)}
              style={styles.slots}
            >
              <View style={styles.tileRow}>
                {[...snapshot.ownSecret].map((symbol, index) => (
                  <Tile
                    key={index}
                    symbol={showOwnSecret ? symbol : "•"}
                    size={52}
                  />
                ))}
              </View>
              <Text style={styles.metaSmall}>
                {showOwnSecret ? "Tap to hide" : "Tap to show your code"}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
      <View style={styles.pillWrap}>
        <ReadyPills
          items={
            joined
              ? readyItems
              : [
                  { label: "You", ready: true },
                  { label: "Friend", ready: false },
                ]
          }
        />
      </View>
      {feedback}
    </ScreenShell>
  );
}

function levelName(id: string): string {
  return (
    LEVELS.find((candidate) => candidate.id === id)?.label ?? "Friend match"
  );
}

function randomSecret(alphabet: string, length: number): string {
  const pool = [...alphabet];
  let result = "";
  for (let index = 0; index < length; index += 1) {
    const pick = Math.floor(Math.random() * pool.length);
    result += pool.splice(pick, 1)[0] ?? "";
  }
  return result;
}

function resultOutcome(
  snapshot: RoomSnapshot,
  level: LevelDefinition,
): { title: string; detail: string; color: string } {
  const own = snapshot.self.slot;
  if (snapshot.status === "completed" && snapshot.result?.outcome === "draw") {
    const last = snapshot.resolvedRounds[snapshot.resolvedRounds.length - 1];
    const bothSolved =
      last !== undefined &&
      isSolved(last.playerOneClue, level) &&
      isSolved(last.playerTwoClue, level);
    return bothSolved
      ? {
          title: "Great minds think alike.",
          detail: "You both cracked each other's code in the same round.",
          color: colors.winFg,
        }
      : {
          title: "Neither code cracked.",
          detail: "The round limit was reached. It's a draw.",
          color: colors.warningFg,
        };
  }
  if (snapshot.status === "completed" && snapshot.result?.outcome === "win") {
    return snapshot.result.winnerSlot === own
      ? {
          title: "Code cracked!",
          detail: "You solved your friend's code first.",
          color: colors.winFg,
        }
      : {
          title: "Your friend got you.",
          detail: "They cracked your code first. Rematch?",
          color: colors.exactFg,
        };
  }
  if (snapshot.status === "resigned") {
    return snapshot.result?.winnerSlot === own
      ? {
          title: "Your friend resigned.",
          detail: "They left the match. Secrets stay hidden.",
          color: colors.warningFg,
        }
      : {
          title: "You resigned.",
          detail: "You left the match. Secrets stay hidden.",
          color: colors.warningFg,
        };
  }
  if (snapshot.status === "cancelled") {
    return {
      title: "Room cancelled.",
      detail: "This room was closed before play began.",
      color: colors.warningFg,
    };
  }
  return {
    title: "Room expired.",
    detail: "This room timed out and its codes were deleted.",
    color: colors.warningFg,
  };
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
  body: { color: colors.ink, fontSize: type.body, lineHeight: 23 },
  top: { gap: space.sm, paddingTop: space.lg },
  headline: { fontSize: type.result, fontWeight: "800", letterSpacing: -0.5 },
  meta: { color: colors.mutedText, fontSize: type.label },
  metaSmall: { color: colors.mutedText, fontSize: 13 },
  metaCenter: {
    color: colors.mutedText,
    fontSize: 13,
    marginVertical: space.md,
    textAlign: "center",
  },
  secrets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.xl,
    paddingVertical: space.lg,
  },
  secret: { gap: space.xs },
  tileRow: { flexDirection: "row", gap: space.xs, justifyContent: "center" },
  slots: { alignItems: "center", gap: space.xs, marginBottom: space.lg },
  resultBoard: { height: 240, marginVertical: space.md },
  actions: { gap: space.md },
  links: { flexDirection: "row", gap: space.lg, justifyContent: "center" },
  pillWrap: { marginTop: space.xl },
  status: {
    color: colors.mutedText,
    fontSize: 14,
    paddingVertical: space.sm,
    textAlign: "center",
  },
  dock: { gap: space.sm, paddingBottom: space.sm },
  secretLine: { alignItems: "center", justifyContent: "center", minHeight: 48 },
  secretLineText: { color: colors.mutedText, fontSize: 14, fontWeight: "600" },
  waitingCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.button,
    borderWidth: 1,
    gap: space.xs,
    padding: space.xl,
  },
  waitingTitle: { color: colors.ink, fontSize: 20, fontWeight: "800" },
  waitingText: { color: colors.mutedText, fontSize: type.body },
  actionRow: { flexDirection: "row", gap: space.sm },
  guessButton: { flex: 3 },
  notice: { color: colors.mutedText, fontSize: 14, textAlign: "center" },
  error: {
    color: colors.exactFg,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
});
