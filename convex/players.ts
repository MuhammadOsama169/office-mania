import { query, mutation } from "./_generated/server";
import { api } from "./_generated/api";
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
    equippedItemId: v.optional(v.union(v.string(), v.null())),
    sessionId: v.optional(v.string()),
    authed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("players")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();

    // Takeover rule: a guest (authed !== true) cannot overwrite a row that
    // an authed session already owns. Authed logins win freely.
    if (existing) {
      const differentSession =
        !!existing.sessionId && existing.sessionId !== args.sessionId;
      const incumbentIsAuthed = existing.authed === true;
      const challengerIsGuest = args.authed !== true;
      if (differentSession && incumbentIsAuthed && challengerIsGuest) {
        return null;
      }
    }

    const payload = {
      name: args.name,
      x: args.x,
      y: args.y,
      direction: args.direction,
      lastSeen: Date.now(),
      chatMessage: args.chatMessage === null ? undefined : args.chatMessage,
      equippedItemId: args.equippedItemId === null ? undefined : args.equippedItemId,
      sessionId: args.sessionId,
      authed: args.authed,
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
    attacker: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const respawnAt = Date.now() + 30_000;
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

    // Bump the attacker's kill counter. Optional so older clients that don't
    // send `attacker` don't blow up here.
    if (args.attacker) {
      const attackerRow = await ctx.db
        .query("players")
        .withIndex("by_name", (q) => q.eq("name", args.attacker!))
        .unique();
      if (attackerRow) {
        await ctx.db.patch(attackerRow._id, {
          kills: (attackerRow.kills ?? 0) + 1,
          lastSeen: Date.now(),
        });
      }
    }

    // `listDeaths` filters by time but Convex queries only re-fire on DB
    // changes, so we delete the row when the timer expires.
    await ctx.scheduler.runAfter(30_000, api.players.revive, { victim: args.victim });
  },
});

export const revive = mutation({
  args: { victim: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("deaths")
      .withIndex("by_name", (q) => q.eq("name", args.victim))
      .unique();
    // Guard against re-kill races: if the victim died again while a prior
    // scheduled revive was pending, their row has a fresh respawnAt in the
    // future. Only delete if the timer genuinely expired.
    if (existing && existing.respawnAt <= Date.now()) {
      await ctx.db.delete(existing._id);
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
