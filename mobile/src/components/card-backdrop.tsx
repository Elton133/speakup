import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { CARD_SCRIM, type PostCard } from "@/theme/cards";

/** A text post's card behind its words: the image, and a light wash so white text reads. */
export function CardBackdrop({ card }: { card: PostCard }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={card.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: CARD_SCRIM }]} />
    </View>
  );
}
