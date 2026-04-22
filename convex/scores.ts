import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

const LIMIT = 10;

export const recordMemeTime = mutation({
  args: { name: v.string(), ms: v.number() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("scores")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();
    if (existing) {
      const current = existing.memeBestMs;
      if (current == null || args.ms < current) {
        await ctx.db.patch(existing._id, { memeBestMs: args.ms, updatedAt: Date.now() });
      }
    } else {
      await ctx.db.insert("scores", {
        name: args.name,
        memeBestMs: args.ms,
        updatedAt: Date.now(),
      });
    }
  },
});

export const listTopKills = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("scores").collect();
    return rows
      .filter((r) => (r.kills ?? 0) > 0)
      .sort((a, b) => (b.kills ?? 0) - (a.kills ?? 0))
      .slice(0, LIMIT)
      .map((r) => ({ name: r.name, kills: r.kills ?? 0 }));
  },
});

export const listTopMemeTimes = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("scores").collect();
    return rows
      .filter((r) => typeof r.memeBestMs === "number")
      .sort((a, b) => (a.memeBestMs ?? Infinity) - (b.memeBestMs ?? Infinity))
      .slice(0, LIMIT)
      .map((r) => ({ name: r.name, ms: r.memeBestMs as number }));
  },
});
