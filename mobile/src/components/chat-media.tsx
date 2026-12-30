import { Cancel01Icon, PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { errorText, useToast } from "@/components/toast";
import { uploadFile, uploadImage } from "@/api/media";
import type { MessageMedia } from "@/api/social";

const ORANGE = "#EC5800";

const clockOf = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* -------------------------------------------------------------- photos ---- */

const VIDEO_MAX_S = 180;

/**
 * Pick a photo or video from the library, or take one with the camera,
 * and upload it (photos are shrunk on the phone first; videos are capped at
 * three minutes). Resolves to the media to send, or null if cancelled.
 */
export function usePhotoSender() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function pick(source: "library" | "camera"): Promise<MessageMedia | null> {
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        toast({ title: "Camera is off for Forooms", detail: "Turn it on in iPhone Settings.", tone: "error" });
        if (!perm.canAskAgain) void Linking.openSettings();
        return null;
      }
    }
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images", "videos"],
            quality: 1,
            videoMaxDuration: VIDEO_MAX_S,
            videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images", "videos"],
            quality: 1,
            videoMaxDuration: VIDEO_MAX_S,
            videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
            // JPEG and H.264 rather than HEIC/HEVC, which some phones can't show.
            preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
          });
    if (result.canceled) return null;
    const asset = result.assets[0];
    const isVideo = asset.type === "video";
    if (isVideo && (asset.duration ?? 0) > VIDEO_MAX_S * 1000 + 500) {
      toast({ title: "That video is too long", detail: "Videos can be up to 3 minutes.", tone: "error" });
      return null;
    }
    setBusy(true);
    try {
      if (isVideo) {
        const contentType = asset.mimeType === "video/mp4" ? "video/mp4" : "video/quicktime";
        const url = await uploadFile({ uri: asset.uri, purpose: "video", contentType });
        return {
          kind: "video",
          url,
          width: asset.width || null,
          height: asset.height || null,
          durationMs: asset.duration ? Math.max(1, Math.round(asset.duration)) : null,
        };
      }
      const url = await uploadImage({ uri: asset.uri, width: asset.width, kind: "photo" });
      const scale = Math.min(1, 1600 / (asset.width || 1600));
      return {
        kind: "photo",
        url,
        width: Math.round((asset.width || 1600) * scale),
        height: Math.round((asset.height || 1200) * scale),
        durationMs: null,
      };
    } catch (e) {
      toast({ title: isVideo ? "Couldn't send the video" : "Couldn't send the photo", detail: errorText(e), tone: "error" });
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { busy, pick };
}

/* -------------------------------------------------------------- voice ---- */

/**
 * Records a voice note. `start` asks for the microphone the first time;
 * `finish` uploads it and resolves to the media to send; `cancel` throws it
 * away. Notes are capped at five minutes.
 */
export function useVoiceRecorder() {
  const toast = useToast();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [busy, setBusy] = useState(false);

  async function start() {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      toast({ title: "Microphone is off for Forooms", detail: "Turn it on in iPhone Settings to send voice notes.", tone: "error" });
      if (!perm.canAskAgain) void Linking.openSettings();
      return false;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    return true;
  }

  async function stop() {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
  }

  async function finish(): Promise<MessageMedia | null> {
    const durationMs = Math.min(state.durationMillis, 5 * 60_000);
    await stop();
    const uri = recorder.uri;
    if (!uri || durationMs < 700) return null; // a tap, not a note
    setBusy(true);
    try {
      const url = await uploadFile({ uri, purpose: "voice", contentType: "audio/m4a" });
      return { kind: "voice", url, width: null, height: null, durationMs };
    } catch (e) {
      toast({ title: "Couldn't send the voice note", detail: errorText(e), tone: "error" });
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { recording: state.isRecording, durationMs: state.durationMillis, busy, start, finish, cancel: stop };
}

/** Shown in place of the text box while recording: a live dot, the time, cancel. */
export function RecordingBar({ durationMs, onCancel }: { durationMs: number; onCancel: () => void }) {
  return (
    <View style={styles.recording}>
      <View style={styles.recDot} />
      <Text style={styles.recTime}>{clockOf(durationMs)}</Text>
      <Text style={styles.recHint}>Recording…</Text>
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel voice note" hitSlop={8} onPress={onCancel}>
        <Icon icon={Cancel01Icon} size={22} color={"#FFFFFF"} strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------- bubbles ---- */

export function PhotoBubble({ media }: { media: MessageMedia }) {
  const { width } = useWindowDimensions();
  const max = Math.min(260, width * 0.66);
  const ratio = media.width && media.height ? media.height / media.width : 0.75;
  return (
    <Image
      source={{ uri: media.url ?? undefined }}
      alt="Photo"
      contentFit="cover"
      transition={150}
      style={{ width: max, height: Math.min(max * ratio, 360), borderRadius: 16 }}
    />
  );
}

export function VoiceBubble({ media, mine }: { media: MessageMedia; mine: boolean }) {
  const player = useAudioPlayer(media.url ?? null);
  const status = useAudioPlayerStatus(player);
  const total = (status.duration || (media.durationMs ?? 0) / 1000) * 1000;
  const progress = total ? Math.min(1, (status.currentTime * 1000) / total) : 0;
  const fg = mine ? "#FFFFFF" : "#F5F5F2";

  function toggle() {
    Haptics.selectionAsync().catch(() => undefined);
    if (status.playing) {
      player.pause();
      return;
    }
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.3)) {
      player.seekTo(0).catch(() => undefined);
    }
    player.play();
  }

  return (
    <View style={styles.voice}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause voice note" : "Play voice note"}
        onPress={toggle}
        style={[styles.play, { backgroundColor: mine ? "rgba(255,255,255,0.22)" : ORANGE }]}
      >
        <Icon icon={status.playing ? PauseIcon : PlayIcon} size={16} color="#FFFFFF" strokeWidth={2} filled />
      </Pressable>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${progress * 100}%`, backgroundColor: fg }]} />
      </View>
      <Text style={[styles.voiceTime, { color: fg }]}>
        {clockOf(status.playing || status.currentTime > 0 ? status.currentTime * 1000 : total)}
      </Text>
    </View>
  );
}

/** Size a photo or video bubble from its shape, within the chat's column. */
function useMediaBox(media: MessageMedia) {
  const { width } = useWindowDimensions();
  const max = Math.min(260, width * 0.66);
  const ratio = media.width && media.height ? media.height / media.width : 0.75;
  return { width: max, height: Math.min(max * ratio, 360) };
}

/** The player, made only once someone taps play, so a long chat stays light. */
function PlayingVideo({ url, box }: { url: string; box: { width: number; height: number } }) {
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });
  return <VideoView player={player} nativeControls contentFit="cover" style={[box, styles.videoBox]} />;
}

export function VideoBubble({ media }: { media: MessageMedia }) {
  const box = useMediaBox(media);
  const [playing, setPlaying] = useState(false);
  if (!media.url) return null;
  if (playing) return <PlayingVideo url={media.url} box={box} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play video${media.durationMs ? `, ${clockOf(media.durationMs)}` : ""}`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        setPlaying(true);
      }}
      style={[box, styles.videoBox, styles.videoPoster]}
    >
      <View style={styles.videoPlay}>
        <Icon icon={PlayIcon} size={22} color="#FFFFFF" strokeWidth={2} filled />
      </View>
      {media.durationMs ? <Text style={styles.videoTime}>{clockOf(media.durationMs)}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  recording: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, height: 48, borderRadius: 24, backgroundColor: "#3A1F12" },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FF4D3D" },
  recTime: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  recHint: { color: "#FFB48A", fontSize: 14 },
  voice: { flexDirection: "row", alignItems: "center", gap: 10, minWidth: 180, paddingVertical: 2 },
  play: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" },
  trackFill: { height: 4, borderRadius: 2 },
  voiceTime: { fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  videoBox: { borderRadius: 16, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#000" },
  videoPoster: { alignItems: "center", justifyContent: "center", backgroundColor: "#121212" },
  videoPlay: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,88,0,0.92)" },
  videoTime: { position: "absolute", right: 10, bottom: 8, color: "#FFFFFF", fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
