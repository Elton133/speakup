import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Explore" was renamed "Topics"; keep old links working.
  async redirects() {
    // Explore and the Topics grid became the Topics feed at "/" (?topic= kept).
    return [
      { source: "/explore", destination: "/", permanent: true },
      { source: "/topics", destination: "/", permanent: true },
      // The old SpeakUp story page became the Forooms welcome deck.
      { source: "/about", destination: "/welcome", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
