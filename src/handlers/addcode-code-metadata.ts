import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import {
  getOwner,
  getChannelId,
  setChannelId,
  saveCode,
  getCode,
  updateCode,
  findCodeByString,
  savePost,
  newId,
  type CodeItem,
} from "../storage.js";

const composer = new Composer<Ctx>();

async function isOwner(ctx: Ctx): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;
  const owner = await getOwner();
  return owner === userId;
}

composer.command("addcode", async (ctx) => {
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can submit codes.");
    return;
  }
  ctx.session.step = "awaiting_code";
  await ctx.reply(
    "Send the Binance Crypto Box code to submit it.\n\nYou can also include optional details after the code (e.g. `ABC123 amount:10 currency:USDT`).",
    {
      reply_markup: {
        force_reply: true,
        input_field_placeholder: "Type or paste the code…",
      },
    },
  );
});

composer.callbackQuery("addcode:start", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can submit codes.");
    return;
  }
  ctx.session.step = "awaiting_code";
  await ctx.reply(
    "Send the Binance Crypto Box code to submit it.\n\nYou can also include optional details after the code (e.g. `ABC123 amount:10 currency:USDT`).",
    {
      reply_markup: {
        force_reply: true,
        input_field_placeholder: "Type or paste the code…",
      },
    },
  );
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "awaiting_code") return next();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can submit codes.");
    ctx.session.step = "idle";
    return;
  }

  const text = ctx.message.text.trim();
  if (!text || text.length < 3) {
    await ctx.reply("That doesn't look like a valid code. Try again with at least 3 characters.");
    return;
  }

  const existing = await findCodeByString(text);
  if (existing) {
    await ctx.reply("This code was already submitted. No duplicate posting.", {
      reply_markup: inlineKeyboard([
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    });
    ctx.session.step = "idle";
    return;
  }

  const id = newId();
  const code: CodeItem = {
    id,
    code: text,
    sourceType: "owner",
    timestamp: Date.now(),
    status: "pending",
  };
  await saveCode(code);

  ctx.session.pendingCodeId = id;
  ctx.session.pendingCode = text;
  ctx.session.step = "confirming_code";

  const channelId = ctx.session.channelId || (await getChannelId());
  if (!channelId) {
    ctx.session.step = "awaiting_channel_id";
    await ctx.reply(
      "Code received! Before posting, I need the target channel.\n\nSend the channel ID (e.g. `@your_channel` or `-1001234567890`).",
      {
        reply_markup: {
          force_reply: true,
          input_field_placeholder: "Channel ID or @username…",
        },
      },
    );
    return;
  }

  await ctx.reply(`Ready to post this code:\n\n<code>${escapeHtml(text)}</code>`, {
    parse_mode: "HTML",
    reply_markup: inlineKeyboard([
      [
        inlineButton("✅ Post to channel", `codes:confirm:${id}`),
        inlineButton("❌ Cancel", "codes:cancel"),
      ],
    ]),
  });
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "awaiting_channel_id") return next();
  if (!(await isOwner(ctx))) {
    ctx.session.step = "idle";
    return;
  }

  const channelId = ctx.message.text.trim();
  if (!channelId) {
    await ctx.reply("That doesn't look like a valid channel ID. Try again.");
    return;
  }

  await setChannelId(channelId);
  ctx.session.channelId = channelId;
  ctx.session.step = "confirming_code";

  const codeId = ctx.session.pendingCodeId;
  const codeText = ctx.session.pendingCode;
  if (!codeId || !codeText) {
    await ctx.reply("Something went wrong. Tap /start to begin again.");
    ctx.session.step = "idle";
    return;
  }

  await ctx.reply(`Channel set. Ready to post this code:\n\n<code>${escapeHtml(codeText)}</code>`, {
    parse_mode: "HTML",
    reply_markup: inlineKeyboard([
      [
        inlineButton("✅ Post to channel", `codes:confirm:${codeId}`),
        inlineButton("❌ Cancel", "codes:cancel"),
      ],
    ]),
  });
});

composer.callbackQuery(/^codes:confirm:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!(await isOwner(ctx))) {
    await ctx.reply("Only the bot owner can submit codes.");
    return;
  }

  const codeId = ctx.match[1];
  const code = await getCode(codeId);
  if (!code) {
    await ctx.editMessageText("Code not found. Tap /start to begin again.", {
      reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
    });
    return;
  }

  const channelId = ctx.session.channelId || (await getChannelId());
  if (!channelId) {
    await ctx.editMessageText("No channel configured. Set one up first.", {
      reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
    });
    return;
  }

  try {
    const msg = await ctx.api.sendMessage(channelId, `🎁 ${code.code}`);
    const postId = newId();
    await savePost({
      id: postId,
      codeId: code.id,
      messageId: msg.message_id,
      timestamp: Date.now(),
      success: true,
    });
    code.status = "posted";
    await updateCode(code);
    await ctx.editMessageText(`✅ Posted to channel.`, {
      reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
    });
  } catch {
    code.status = "failed";
    await updateCode(code);
    await ctx.editMessageText("Failed to post. Check that the bot is a channel admin.", {
      reply_markup: inlineKeyboard([
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    });
  }

  ctx.session.step = "idle";
  ctx.session.pendingCodeId = undefined;
  ctx.session.pendingCode = undefined;
});

composer.callbackQuery("codes:cancel", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = "idle";
  ctx.session.pendingCodeId = undefined;
  ctx.session.pendingCode = undefined;
  await ctx.editMessageText("Cancelled.", {
    reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]),
  });
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default composer;
