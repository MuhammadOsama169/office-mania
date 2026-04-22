import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  players: defineTable({
    name: v.string(),
    x: v.number(),
    y: v.number(),
    direction: v.union(
      v.literal("up"),
      v.literal("down"),
      v.literal("left"),
      v.literal("right"),
    ),
    lastSeen: v.number(),
    chatMessage: v.optional(v.string()),
    equippedItemId: v.optional(v.union(v.string(), v.null())),
    // Ownership fields. `sessionId` is a per-tab UUID minted by the client;
    // `authed` is true only when the player logged in with credentials.
    // Guest clients cannot overwrite rows owned by an authed session.
    sessionId: v.optional(v.string()),
    authed: v.optional(v.boolean()),
    // Kept as optional for backward compat with legacy rows — the leaderboard
    // now lives on the `scores` table. Do not read/write in new code.
    kills: v.optional(v.number()),
  }).index("by_name", ["name"]),

  deaths: defineTable({
    name: v.string(),
    x: v.number(),
    y: v.number(),
    respawnAt: v.number(),
  }).index("by_name", ["name"]),

  // Persistent per-player stats. Survives disconnects (unlike `players`), so
  // both the knockouts and meme-best leaderboards are durable + shared.
  scores: defineTable({
    name: v.string(),
    kills: v.optional(v.number()),
    memeBestMs: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_name", ["name"]),
});
