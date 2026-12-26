import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const alt = "PropertyOS. Property maintenance, under control.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const font = await readFile(path.join(process.cwd(), "node_modules/@expo-google-fonts/hanken-grotesk/600SemiBold/HankenGrotesk_600SemiBold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a1322", color: "#fff", padding: 80, fontFamily: "Hanken" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22, fontSize: 40 }}>
          <svg width="72" height="72" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="7" fill="#2A5BD7" />
            <path d="M7 14.6 16 7.4l9 7.2" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M10.2 18.4 16 13.8l5.8 4.6V24H10.2z" fill="#fff" />
          </svg>
          PropertyOS
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 92, lineHeight: 1.05, letterSpacing: -3 }}>
          <span>Property maintenance.</span>
          <span>Under control.</span>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#c4cfdf" }}>For UK landlords, their tenants and contractors</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Hanken", data: font, weight: 600 }] },
  );
}
