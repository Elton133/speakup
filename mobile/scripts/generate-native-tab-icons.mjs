import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const hugeicons = await import("@hugeicons/core-free-icons");
const icons = {
  home: "Home01Icon",
  explore: "Search01Icon",
  create: "Add01Icon",
  notices: "Notification01Icon",
  profile: "UserCircleIcon",
};
const outputDirectory = path.resolve("assets/images/native-tabs");

function attributeName(name) {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function toSvg(icon) {
  const elements = icon
    .map(([tag, attributes]) => {
      const props = Object.entries(attributes)
        .filter(([name]) => name !== "key")
        .map(
          ([name, value]) =>
            `${attributeName(name)}="${value === "currentColor" ? "#000" : value}"`,
        )
        .join(" ");
      return `<${tag} ${props} />`;
    })
    .join("");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${elements}</svg>`,
  );
}

await fs.mkdir(outputDirectory, { recursive: true });
for (const [fileName, exportName] of Object.entries(icons)) {
  const icon = hugeicons[exportName];
  if (!icon) throw new Error(`Hugeicon ${exportName} was not found.`);
  const svg = toSvg(icon);
  for (const scale of [1, 2, 3]) {
    const suffix = scale === 1 ? "" : `@${scale}x`;
    await sharp(svg, { density: 72 * scale })
      .resize(24 * scale, 24 * scale)
      .png()
      .toFile(path.join(outputDirectory, `${fileName}${suffix}.png`));
  }
}
