import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "今日哈基米 · 私人日记",
    short_name: "今日哈基米",
    description: "把不必与人说的日子，安静地留在这里。",
    start_url: "/timeline",
    display: "standalone",
    background_color: "#faf9f6",
    theme_color: "#f4eee1",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
