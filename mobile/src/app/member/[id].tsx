import {
  ArrowUpRight01Icon,
  PencilEdit02Icon,
  SparklesIcon, Share03Icon } from "@hugeicons/core-free-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { CraftChip, FeaturedThumb } from "@/components/creators-rail";
import { Icon } from "@/components/icon";
import { PinGrid } from "@/components/pin-grid";
import { FillButton, HeaderIcon, PinAvatar, PinHeader } from "@/components/pin-ui";
import { EmptyState, ErrorState, ListState, SkeletonList } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { flattenPages, useAuthorPosts, useSavedPosts } from "@/api/posts";
import { useProfileById, useToggleFollow } from "@/api/users";
import { useCreatorByHandle, type CreatorProfile } from "@/api/creators";
import { shareProfile } from "@/lib/share-profile";
import { pin } from "@/theme/pin";
import { cardById, cardFor } from "@/theme/cards";

type Tab = "Created" | "Saved";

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
          <HeaderIcon
            icon={Share03Icon}
            label="Share profile"
            onPress={() => shareProfile(person.handle)}
          />
        }
      />
      {/* Their card, set in Edit profile (or one picked from their id). */}
      <View style={styles.banner}>
        <Image source={(cardById(person.profileCard) ?? cardFor({ id: person.id })).image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
      </View>
      <View style={styles.identity}>
        <View>
          <PinAvatar
            name={person.displayName}
            color={person.avatarColor}
            url={person.avatarUrl}
            size={64}
          />
          {person.vibe ? (
            <View style={styles.vibe}>
              <Text maxFontSizeMultiplier={1} style={{ fontSize: 13 }}>
                {person.vibe}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} style={styles.name}>
              {person.displayName}
            </Text>
            {creator?.verified ? <CreatorBadge size={20} /> : null}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Become a creator"
            accessibilityHint="Get a creator profile, a portfolio and your own channel"
            onPress={() => router.push("/creator/apply")}
            style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.ctaIcon}>
              <Icon icon={SparklesIcon} size={22} color="#EC5800" strokeWidth={1.8} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.ctaTitle}>Become a creator</Text>
              <Text style={styles.ctaDetail}>
                Make music, art, film or words? Get a portfolio, a channel and a fair shot at
                Spotlight.
              </Text>
            </View>
          </Pressable>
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
    </View>
  );
}

const styles = StyleSheet.create({
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  name: { flexShrink: 1, color: pin.text, fontSize: 22, fontWeight: "500", letterSpacing: -0.4 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  tagline: { color: pin.text, fontSize: 16, lineHeight: 22, fontWeight: "500" },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
    padding: 14,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: pin.card,
    borderWidth: 1,
    borderColor: "rgba(236,88,0,0.3)",
  },
  ctaIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(236,88,0,0.14)",
  },
  ctaTitle: { color: pin.text, fontSize: 16, fontWeight: "600" },
  ctaDetail: { color: pin.muted, fontSize: 13, lineHeight: 18 },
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
  handle: { color: pin.muted, fontSize: 15, marginTop: 2 },
  banner: { height: 110, marginHorizontal: 16, marginBottom: 12, borderRadius: 24, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#121212" },
  vibe: { position: "absolute", right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 2, borderColor: pin.bg },
  extras: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  extra: { color: pin.text, fontSize: 14 },
  extraLink: { color: "#FF9A5C", fontWeight: "600" },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  counts: { color: pin.text, fontSize: 15 },
  bio: { color: pin.text, fontSize: 15, lineHeight: 21 },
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
