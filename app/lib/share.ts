"use client";

/**
 * Shares a post's Stories card (the 1080×1920 image drawn at
 * /post/:id/story). Phones get the share sheet with the image, ready for
 * Instagram, WhatsApp Status, TikTok or Snapchat; elsewhere it downloads.
 * Resolves to what happened, for the confirmation line.
 */
export async function shareStoryCard(postId: string): Promise<"shared" | "downloaded" | "cancelled" | "failed"> {
  try {
    const res = await fetch(`/post/${postId}/story`);
    if (!res.ok) return "failed";
    const blob = await res.blob();
    const file = new File([blob], `forooms-${postId}.jpg`, { type: blob.type || "image/jpeg" });
    const link = `${location.origin}/post/${postId}?via=share`;
    // Phones and tablets: the share sheet. Computers: a download, which is
    // what people want there (and desktop share sheets rarely reach Stories).
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: link });
        return "shared";
      } catch (err) {
        return (err as Error).name === "AbortError" ? "cancelled" : "failed";
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return "downloaded";
  } catch {
    return "failed";
  }
}
