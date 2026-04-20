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
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("players")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();
    const payload = { ...args, lastSeen: Date.now() };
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
