import {
  ArrowUpRight01Icon,
  Award01Icon,
  GridViewIcon,
  BubbleChatIcon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  SparklesIcon,
  Share03Icon,
} from "@hugeicons/core-free-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { CraftChip, FeaturedThumb } from "@/components/creators-rail";
import { Icon } from "@/components/icon";
import { OfficialBadge } from "@/components/official-badge";
import { OrangeGradient } from "@/components/orange-gradient";
import { PinGrid } from "@/components/pin-grid";
import { FillButton, HeaderIcon, PinAvatar, PinHeader } from "@/components/pin-ui";
import { EmptyState, ErrorState, ListState, SkeletonList } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { flattenPages, useAuthorPosts, useSavedPosts } from "@/api/posts";
import { useProfileById, useToggleFollow } from "@/api/users";
import { useCreatorByHandle, type CreatorProfile } from "@/api/creators";
import { ArtShareSheet, ProfileArtCard, profileLink } from "@/components/art-share";
import { useProfileActions } from "@/components/profile-actions";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";
import { coverOf } from "@/theme/cards";

type Tab = "Created" | "Saved";


/** What becoming a creator gets you, on the card that invites you to apply. */
const CREATOR_PERKS = [
  { icon: GridViewIcon, title: "a portfolio", detail: "your best work, pinned to your profile" },
  { icon: BubbleChatIcon, title: "your own room", detail: "a place for your people to gather" },
  { icon: Award01Icon, title: "a shot at Spotlight", detail: "featured across Forooms each week" },
] as const;

/** Featured works, links, and the way into their channel. */
function Portfolio({ creator }: { creator: CreatorProfile }) {
  return (
    <View style={styles.portfolio}>
      <Text accessibilityRole="header" style={styles.portfolioTitle}>
        Portfolio
      </Text>
      {creator.featuredMedia.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
        >
          {creator.featuredMedia.map((work, i) => (
            <Pressable
              key={`${work.postId ?? i}`}
              accessibilityRole="button"
              accessibilityLabel={work.title || work.alt || "Open work"}
              disabled={!work.postId}
              onPress={() =>
                work.postId && router.push({ pathname: "/post/[id]", params: { id: work.postId } })
              }
              style={({ pressed }) => [{ gap: 6, width: 132 }, pressed && { opacity: 0.8 }]}
            >
              <FeaturedThumb work={work} width={132} height={132} accent={creator.user.avatarColor} />
              <Text numberOfLines={1} style={styles.workTitle}>
                {work.title || work.alt || " "}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Text style={[styles.handle, { paddingHorizontal: 16 }]}>
          Featured work shows up here once it’s posted.
        </Text>
      )}
      {creator.links.length ? (
        <View style={styles.links}>
          {creator.links.map((link) => (
            <Pressable
              key={link.url}
              accessibilityRole="link"
              accessibilityLabel={`${link.label}, opens in browser`}
              onPress={() => WebBrowser.openBrowserAsync(link.url).catch(() => undefined)}
              style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.linkLabel}>{link.label}</Text>
              <Icon icon={ArrowUpRight01Icon} size={16} color={pin.text} strokeWidth={2} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A full profile: yours from "View profile", or anyone else's. */
export default function ProfileScreen() {
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfileById(id);
  const person = profile.data;
  const isMe = Boolean(person?.viewer?.isMe);
  const created = useAuthorPosts(person?.handle);
  // Saves are private, so only your own profile has a Saved tab.
  const saved = useSavedPosts(isMe);
  const follow = useToggleFollow();
  const creator = useCreatorByHandle(person?.handle).data ?? null;
  // Your own profile opens on Saved; anyone else's on what they created.
  const [picked, setPicked] = useState<Tab | null>(null);
  const [sharingProfile, setSharingProfile] = useState(false);
  // Report or block; after a block their profile is gone for you, so leave it.
  const actions = useProfileActions(isMe ? null : person, () => goBack());

  if (profile.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <SkeletonList rows={3} />
      </View>
    );
  }
  if (!person) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <ErrorState
          error={profile.error}
          onRetry={profile.refetch}
          title="That profile isn't available."
        />
      </View>
    );
  }

  const following = Boolean(person.viewer?.isFollowing);
  const tab: Tab = picked ?? (isMe ? "Saved" : "Created");
  const tabs: Tab[] = isMe ? ["Created", "Saved"] : ["Created"];
  const active = tab === "Saved" ? saved : created;
  const posts = tab === "Saved" ? (saved.data ?? []) : flattenPages(created.data);

  const header = (
    <View>
      <PinHeader
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
            <HeaderIcon
              icon={Share03Icon}
              label="Share profile"
              onPress={() => setSharingProfile(true)}
            />
            {isMe ? null : (
              <HeaderIcon icon={MoreHorizontalIcon} label="More options" onPress={actions.open} />
            )}
          </View>
        }
      />
      {/* Their card, set in Edit profile (or one picked from their id). */}
      <View style={styles.banner}>
        <Image source={coverOf(person)} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      </View>
      {/* The photo sits on the card's bottom edge, as on Edit profile. */}
      <View style={styles.identity}>
        <View style={styles.avatarRing}>
          <PinAvatar
            name={person.displayName}
            color={person.avatarColor}
            url={person.avatarUrl}
            size={84}
          />
          {person.vibe ? (
            <View style={styles.vibe}>
              <Text maxFontSizeMultiplier={1} style={{ fontSize: 16 }}>
                {person.vibe}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.who}>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} style={styles.name}>
              {person.displayName}
            </Text>
            {creator?.verified ? <CreatorBadge size={20} /> : null}
            {person.official ? <OfficialBadge size={22} /> : null}
          </View>
          <Text numberOfLines={1} style={styles.handle}>
            @{person.handle}
            {creator ? " · Creator" : ""}
            {person.pronouns ? ` · ${person.pronouns}` : ""}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.counts}>
          {person.counts.followers} {person.counts.followers === 1 ? "follower" : "followers"} ·{" "}
          <Text style={{ fontWeight: "600" }}>{person.counts.following} following</Text>
        </Text>

        {creator ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.tagline}>{creator.tagline}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {creator.crafts.map((craft) => (
                <CraftChip key={craft} craft={craft} />
              ))}
            </View>
          </View>
        ) : null}

        {person.location || person.link ? (
          <View style={styles.extras}>
            {person.location ? <Text style={styles.extra}>📍 {person.location}</Text> : null}
            {person.link ? (
              <Pressable accessibilityRole="link" hitSlop={6} onPress={() => WebBrowser.openBrowserAsync(person.link!).catch(() => undefined)}>
                <Text numberOfLines={1} style={[styles.extra, styles.extraLink]}>
                  🔗 {person.link.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {person.bio ? (
          <Text style={styles.bio}>{person.bio}</Text>
        ) : isMe ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/edit-profile")}
            style={styles.bioPrompt}
          >
            <Text style={styles.bioPromptText}>Add a short bio to personalise your profile</Text>
            <Icon icon={PencilEdit02Icon} size={16} color={pin.muted} strokeWidth={1.7} />
          </Pressable>
        ) : null}

        <View style={styles.actionRow}>
        {isMe ? (
          <FillButton
            label="Edit profile"
            style={styles.action}
            onPress={() => router.push("/edit-profile")}
          />
        ) : (
          <FillButton
            label={following ? "Following" : "Follow"}
            style={styles.action}
            onPress={() =>
              // This screen caches the profile under its id, so the id is what
              // the optimistic update has to patch.
              follow.mutate(
                { userId: person.id, handle: id, on: !following },
                {
                  onError: (error) =>
                    toast({
                      title: "Could not update follow",
                      detail: errorText(error),
                      tone: "error",
                    }),
                },
              )
            }
          />
        )}
        </View>

        {isMe && !creator ? (
          <View style={styles.cta}>
            <OrangeGradient />
            <View style={styles.ctaTop}>
              <Text style={styles.ctaEyebrow}>FOR CREATORS</Text>
              <Icon icon={SparklesIcon} size={20} color="#FFFFFF" strokeWidth={1.8} />
            </View>
            <Text style={styles.ctaTitle}>become a creator</Text>
            <Text style={styles.ctaDetail}>Make music, art, film or words? Share it with people who&apos;ll actually listen.</Text>
            <View style={styles.perks}>
              {CREATOR_PERKS.map((perk) => (
                <View key={perk.title} style={styles.perk}>
                  <View style={styles.perkIcon}>
                    <Icon icon={perk.icon} size={17} color="#FFFFFF" strokeWidth={1.9} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.perkTitle}>{perk.title}</Text>
                    <Text style={styles.perkDetail}>{perk.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Apply to become a creator"
              onPress={() => router.push("/creator/apply")}
              style={({ pressed }) => [styles.ctaButton, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
            >
              <Text style={styles.ctaButtonText}>apply now</Text>
              <Icon icon={ArrowUpRight01Icon} size={18} color="#EC5800" strokeWidth={2.2} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {creator ? <Portfolio creator={creator} /> : null}

      <View style={styles.tabs} accessibilityRole="tablist">
        {tabs.map((item) => {
          const on = item === tab;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setPicked(item)}
              style={styles.tab}
            >
              <Text style={styles.tabLabel}>{item}</Text>
              <View style={[styles.underline, on && { backgroundColor: pin.text }]} />
            </Pressable>
          );
        })}
      </View>

      {posts.length ? (
        <Text accessibilityRole="header" style={styles.gridHeading}>
          {tab === "Saved"
            ? "Your saved posts"
            : isMe
              ? "Your posts"
              : `Posts by ${person.displayName}`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        columns={3}
        posts={posts}
        header={header}
        bottomInset={40}
        empty={
          <ListState
            isLoading={active.isPending}
            error={active.error}
            onRetry={active.refetch}
            empty={
              <EmptyState
                title={
                  tab === "Saved"
                    ? "Nothing saved yet"
                    : isMe
                      ? "You haven't posted yet"
                      : "No posts yet"
                }
                detail={
                  tab === "Saved"
                    ? "Saved posts only show up for you."
                    : "Anonymous posts never appear here."
                }
              />
            }
          />
        }
      />
      {actions.sheets}
      <ArtShareSheet
        visible={sharingProfile}
        onClose={() => setSharingProfile(false)}
        title={isMe ? "share your profile" : `share ${person.displayName.split(" ")[0]}`}
        card={<ProfileArtCard person={person} />}
        link={profileLink(person.handle)}
        message={isMe ? "Find me on forooms" : `${person.displayName} on forooms`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { alignItems: "center", marginTop: -46, paddingHorizontal: 16, gap: 6 },
  avatarRing: { padding: 4, borderRadius: 46, backgroundColor: pin.bg },
  who: { alignItems: "center" },
  name: { flexShrink: 1, color: pin.text, fontSize: 24, fontFamily: "TitanOne", lineHeight: 30 },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  tagline: { color: pin.text, fontSize: 16, lineHeight: 22, fontWeight: "500" },
  actionRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  cta: { marginTop: 8, padding: 18, gap: 10, borderRadius: 24, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#EC5800" },
  ctaTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  ctaEyebrow: { color: "rgba(255,255,255,0.8)", fontSize: 11, fontWeight: "800", letterSpacing: 1.4 },
  ctaTitle: { color: "#FFFFFF", fontSize: 26, fontFamily: "TitanOne", lineHeight: 32 },
  ctaDetail: { color: "rgba(255,255,255,0.88)", fontSize: 14, lineHeight: 20 },
  perks: { gap: 12, marginTop: 6, marginBottom: 6 },
  perk: { flexDirection: "row", alignItems: "center", gap: 12 },
  perkIcon: { width: 34, height: 34, borderRadius: 11, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.2)" },
  perkTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  perkDetail: { color: "rgba(255,255,255,0.8)", fontSize: 13, marginTop: 1 },
  ctaButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 48, borderRadius: 24, backgroundColor: "#FFFFFF" },
  ctaButtonText: { color: "#EC5800", fontSize: 17, fontFamily: "TitanOne", lineHeight: 22 },
  portfolio: { paddingTop: 28, gap: 12 },
  portfolioTitle: { color: pin.text, fontSize: 17, fontWeight: "500", paddingHorizontal: 16 },
  workTitle: { color: pin.text, fontSize: 13 },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 },
  link: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  linkLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
  handle: { color: pin.muted, fontSize: 15, marginTop: 2, textAlign: "center" },
  banner: { height: 130, marginHorizontal: 16, borderRadius: 26, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#121212" },
  vibe: { position: "absolute", right: 0, bottom: 2, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 2, borderColor: pin.bg },
  extras: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14 },
  extra: { color: pin.text, fontSize: 14 },
  extraLink: { color: "#FF9A5C", fontWeight: "600" },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  counts: { color: pin.text, fontSize: 15, textAlign: "center" },
  bio: { color: pin.text, fontSize: 15, lineHeight: 21, textAlign: "center" },
  bioPrompt: { flexDirection: "row", alignItems: "center", gap: 8 },
  bioPromptText: { color: pin.muted, fontSize: 15 },
  action: { alignSelf: "flex-start", marginTop: 6 },
  tabs: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 28,
    paddingTop: 36,
    paddingBottom: 24,
  },
  tab: { alignItems: "center", gap: 6 },
  tabLabel: { color: pin.text, fontSize: 17, fontWeight: "500" },
  gridHeading: {
    color: pin.text,
    fontSize: 22,
    fontWeight: "600",
    letterSpacing: -0.4,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  underline: { height: 3, alignSelf: "stretch", borderRadius: 2, backgroundColor: "transparent" },
});
