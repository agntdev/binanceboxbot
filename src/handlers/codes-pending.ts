import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard, paginate } from "../toolkit/index.js";
import {
  getOwner,
  getPendingCodes,
  getCode,
  deleteCode,
  updateCode,
  savePost,
  getChannelId,
  newId,
} from "../storage.js";

const composer = new Composer<Ctx>();

const PER_PAGE = 5;

async function isOwner(ctx: Ctx): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;
  const owner = await getOwner();
  return owner === userId;
}

async function renderPending(ctx: Ctx, page: number): Promise<void> {
  const codes = await getPendingCodes();
  if (codes.length === 0) {
    await ctx.reply("No pending codes.\n\nTap ➕ Add code to submit one.", {
      reply_markup: inlineKeyboard([
        [inlineButton("➕ Add code", "addcode:start")],
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    });
    return;
  }

  const sorted = [...codes].sort((a, b) => b.timestamp - a.timestamp);
  const { page: p, pageItems, controls, totalPages } = paginate(sorted, {
    page,
    perPage: PER_PAGE,
    callbackPrefix: "codespg",
  });

  const text = `Pending codes (${codes.length} total) — page ${p + 1}/${totalPages}`;
  const rows = pageItems.map((c) => [
    inlineButton(
      `${c.code.length > 20 ? c.code.slice(0, 17) + "…" : c.code}`,
      `codes:delconfirm:${c.id}`,
    ),
  ]);

  const kb = inlineKeyboard([
    ...rows,
    ...controls.inline_keyboard,
    [inlineButton("⬅️ Back to menu", "menu:main")],
  ]);

  await ctx.reply(text, { reply_markup: kb });
}

composer.callbackQuery("codes:pending", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can view pending codes.");
    return;
  }
  await renderPending(ctx, 0);
});

composer.callbackQuery(/^codespg:prev:(\d+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) return;
  const page = parseInt(ctx.match[1], 10);
  await renderPending(ctx, page);
});

composer.callbackQuery(/^codespg:next:(\d+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) return;
  const page = parseInt(ctx.match[1], 10);
  await renderPending(ctx, page);
});

composer.callbackQuery(/^codes:delconfirm:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage codes.");
    return;
  }
  const codeId = ctx.match[1];
  const code = await getCode(codeId);
  if (!code) {
    await ctx.editMessageText("Code not found.", {
      reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
    });
    return;
  }
  ctx.session.pendingDeleteId = codeId;
  ctx.session.step = "confirming_delete_code";
  await ctx.editMessageText(`Delete this code?\n\n<code>${escapeHtml(code.code)}</code>`, {
    parse_mode: "HTML",
    reply_markup: inlineKeyboard([
      [
        inlineButton("✅ Yes", `codes:yesdel:${codeId}`),
        inlineButton("❌ No", "codes:pending"),
      ],
    ]),
  });
});

composer.callbackQuery(/^codes:yesdel:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can manage codes.");
    return;
  }
  const codeId = ctx.match[1];
  await deleteCode(codeId);
  ctx.session.step = "idle";
  ctx.session.pendingDeleteId = undefined;
  await renderPending(ctx, 0);
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default composer;
