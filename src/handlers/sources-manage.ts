import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import {
  getOwner,
  getAllSources,
  saveSource,
  deleteSource,
  newId,
  type ScrapeSource,
} from "../storage.js";

const composer = new Composer<Ctx>();

async function isOwner(ctx: Ctx): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;
  const owner = await getOwner();
  return owner === userId;
}

async function showSources(ctx: Ctx): Promise<void> {
  const sources = await getAllSources();
  if (sources.length === 0) {
    await ctx.reply("No scrape sources configured yet.\n\nTap Add source to get started.", {
      reply_markup: inlineKeyboard([
        [inlineButton("➕ Add source", "sources:add")],
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    });
    return;
  }

  const rows = sources.map((s) => [
    inlineButton(s.url.length > 30 ? s.url.slice(0, 27) + "…" : s.url, `sources:view:${s.id}`),
    inlineButton("🗑", `sources:del:${s.id}`),
  ]);

  await ctx.reply(`${sources.length} source${sources.length === 1 ? "" : "s"} configured:`, {
    reply_markup: inlineKeyboard([
      ...rows,
      [inlineButton("➕ Add source", "sources:add")],
      [inlineButton("⬅️ Back to menu", "menu:main")],
    ]),
  });
}

composer.callbackQuery("sources:manage", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage scrape sources.");
    return;
  }
  await showSources(ctx);
});

composer.callbackQuery("sources:add", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage scrape sources.");
    return;
  }
  ctx.session.step = "awaiting_source_url";
  await ctx.reply("Send the URL of the scrape source.", {
    reply_markup: {
      force_reply: true,
      input_field_placeholder: "https://example.com/codes…",
    },
  });
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "awaiting_source_url") return next();
  if (!(await isOwner(ctx))) {
    ctx.session.step = "idle";
    return;
  }

  const url = ctx.message.text.trim();
  if (!url || !url.startsWith("http")) {
    await ctx.reply("That doesn't look like a valid URL. It should start with `http`.", {
      parse_mode: "Markdown",
    });
    return;
  }

  const source: ScrapeSource = {
    id: newId(),
    url,
    enabled: true,
  };
  await saveSource(source);
  ctx.session.step = "idle";
  await ctx.reply(`Added: ${url}`, {
    reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
  });
});

composer.callbackQuery(/^sources:view:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage scrape sources.");
    return;
  }
  const sourceId = ctx.match[1];
  const { getSource } = await import("../storage.js");
  const source = await getSource(sourceId);
  if (!source) {
    await ctx.editMessageText("Source not found.", {
      reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
    });
    return;
  }
  await ctx.editMessageText(`Source: ${source.url}`, {
    reply_markup: inlineKeyboard([
      [inlineButton("🗑 Remove", `sources:del:${source.id}`)],
      [inlineButton("⬅️ Back to sources", "sources:manage")],
    ]),
  });
});

composer.callbackQuery(/^sources:del:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage scrape sources.");
    return;
  }
  const sourceId = ctx.match[1];
  ctx.session.pendingDeleteId = sourceId;
  ctx.session.step = "confirming_delete_source";
  await ctx.editMessageText("Remove this source?", {
    reply_markup: inlineKeyboard([
      [
        inlineButton("✅ Yes", `sources:yesdel:${sourceId}`),
        inlineButton("❌ No", "sources:manage"),
      ],
    ]),
  });
});

composer.callbackQuery(/^sources:yesdel:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage scrape sources.");
    return;
  }
  const sourceId = ctx.match[1];
  await deleteSource(sourceId);
  ctx.session.step = "idle";
  ctx.session.pendingDeleteId = undefined;
  await showSources(ctx);
});

export default composer;
