import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 30_000;
    return await ctx.db
      .query("players")
      .filter((q) => q.gt(q.field("lastSeen"), cutoff))
      .collect();
  },
});

export const upsert = mutation({
  args: {
    name: v.string(),
    x: v.number(),
    y: v.number(),
    direction: v.union(
      v.literal("up"),
      v.literal("down"),
      v.literal("left"),
      v.literal("right"),
    ),
    chatMessage: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("players")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();
    const payload = {
      name: args.name,
      x: args.x,
      y: args.y,
      direction: args.direction,
      lastSeen: Date.now(),
      chatMessage: args.chatMessage === null ? undefined : args.chatMessage,
    };
    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return existing._id;
    }
    return await ctx.db.insert("players", payload);
  },
});

export const disconnect = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("players")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
  },
});

export const kill = mutation({
  args: {
    victim: v.string(),
    x: v.number(),
    y: v.number(),
  },
  handler: async (ctx, args) => {
    const respawnAt = Date.now() + 60_000;
    const existing = await ctx.db
      .query("deaths")
      .withIndex("by_name", (q) => q.eq("name", args.victim))
      .unique();
    const payload = { name: args.victim, x: args.x, y: args.y, respawnAt };
    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert("deaths", payload);
    }
  },
});

export const listDeaths = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    return await ctx.db
      .query("deaths")
      .filter((q) => q.gt(q.field("respawnAt"), now))
      .collect();
  },
});
