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
  }).index("by_name", ["name"]),

  deaths: defineTable({
    name: v.string(),
    x: v.number(),
    y: v.number(),
    respawnAt: v.number(),
  }).index("by_name", ["name"]),
});
