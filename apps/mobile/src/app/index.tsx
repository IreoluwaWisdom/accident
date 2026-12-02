import { GAME_CORE_API_VERSION } from "@accident/game-core";
import { SafeAreaView, StyleSheet, Text, View } from "react-native";

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>CODE-BREAKING DEDUCTION</Text>
        <Text style={styles.title}>Accident</Text>
        <Text style={styles.tagline}>
          Guess the code. Outsmart your opponent.
        </Text>
        <Text style={styles.status}>
          Foundation ready - game core API v{GAME_CORE_API_VERSION}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#f5f2eb",
    justifyContent: "center",
    padding: 24,
  },
  content: {
    alignItems: "center",
    gap: 16,
  },
  eyebrow: {
    color: "#66705a",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
  },
  title: {
    color: "#20251d",
    fontSize: 48,
    fontWeight: "800",
  },
  tagline: {
    color: "#41473c",
    fontSize: 18,
    textAlign: "center",
  },
  status: {
    color: "#66705a",
    fontSize: 12,
    marginTop: 16,
  },
});
