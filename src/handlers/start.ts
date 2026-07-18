import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { mainMenuKeyboard, registerMainMenuItem } from "../toolkit/index.js";
import { getOwner, setOwner, getChannelId } from "../storage.js";

registerMainMenuItem({ label: "➕ Add code", data: "addcode:start", order: 10 });
registerMainMenuItem({ label: "📦 Pending codes", data: "codes:pending", order: 20 });
registerMainMenuItem({ label: "🌐 Scrape sources", data: "sources:manage", order: 30 });

const composer = new Composer<Ctx>();

const WELCOME = "👋 Welcome! Tap a button below to get started.";

composer.command("start", async (ctx) => {
  const userId = ctx.from?.id;
  if (userId) {
    const existing = await getOwner();
    if (!existing) {
      await setOwner(userId);
      ctx.session.ownerId = userId;
    } else {
      ctx.session.ownerId = existing;
    }
    const ch = await getChannelId();
    if (ch) ctx.session.channelId = ch;
  }
  ctx.session.step = "idle";
  await ctx.reply(WELCOME, { reply_markup: mainMenuKeyboard() });
});

composer.callbackQuery("menu:main", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = "idle";
  await ctx.editMessageText(WELCOME, { reply_markup: mainMenuKeyboard() });
});

export default composer;
