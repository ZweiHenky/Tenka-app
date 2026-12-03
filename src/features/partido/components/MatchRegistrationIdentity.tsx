import { Text, View } from "react-native"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import type { ScoreSide, ScorerCandidate } from "../scoring"

export function RegistrationTeamHeader({ side, name }: { side: ScoreSide; name: string }) {
  const palette = usePalette()
  const accent = side === "LOCAL" ? palette.cyan : palette.playoff
  return (
    <View style={{ gap: Gap.micro, borderLeftWidth: 4, borderLeftColor: accent, paddingLeft: Pad.md, paddingVertical: Pad.sm }}>
      <Text style={{ color: accent, fontFamily: Fonts.bold, fontSize: 11, letterSpacing: 1 }}>{side === "LOCAL" ? "LOCAL" : "VISITANTE"}</Text>
      <Text selectable style={{ color: palette.text, fontFamily: Fonts.bold, fontSize: 18 }}>{name}</Text>
    </View>
  )
}

export function RegistrationPlayerIdentity({ player }: { player?: ScorerCandidate }) {
  const palette = usePalette()
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
      <View style={{ minWidth: 56, minHeight: 48, padding: Pad.sm, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: palette.cyan10 }}>
        <Text style={{ color: palette.cyan, fontFamily: Fonts.displayBold, fontSize: player?.dorsal != null ? 22 : 12, fontVariant: ["tabular-nums"] }}>{player?.dorsal != null ? `#${player.dorsal}` : "Sin nº"}</Text>
      </View>
      <Text style={{ flex: 1, color: palette.textSecondary, fontFamily: Fonts.medium, fontSize: 12 }}>{player?.nombre ?? "Jugador"}</Text>
    </View>
  )
}

export function compareRegistrationPlayers(a?: ScorerCandidate, b?: ScorerCandidate) {
  return (a?.dorsal ?? Infinity) - (b?.dorsal ?? Infinity)
    || (a?.nombre ?? "").localeCompare(b?.nombre ?? "", "es")
}
