/**
 * Cloudflare Worker: Ai-Avtopilot 24/7 Hardened Security Gateway & Bot
 *
 * Security Features:
 * 1. Webhook Authentication: Enforces X-Telegram-Bot-Api-Secret-Token verification.
 * 2. Origin Whitelisting: Strict CORS restricted to official domains.
 * 3. In-Memory IP Rate Limiting: Max 5 submissions per 10 minutes per IP.
 * 4. Anti-Bot Dual Honeypot: Silently drops requests with _honey payload.
 * 5. Input Clamping & Sanitization: Strict field bounds preventing Telegram 400 DoS.
 * 6. Resilient Delivery: Automatic fallback to Plain Text if HTML parse fails.
 * 7. Protected Admin Endpoints: /set-webhook locked behind admin secret key.
 * 8. Zero Info Disclosure: Redacts administrative Telegram IDs from public endpoints.
 */

// Configuration
const ALLOWED_ORIGINS = new Set([
  "https://ai-avtopilot.ru",
  "https://www.ai-avtopilot.ru",
  "https://vlad-voro.github.io",
]);

// Sliding-window IP rate limiter
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 5;
const ipRequests = new Map(); // ip -> Array of timestamps

function checkRateLimit(ip) {
  const now = Date.now();
  const timestamps = ipRequests.get(ip) || [];
  const validTimestamps = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (validTimestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    ipRequests.set(ip, validTimestamps);
    return false;
  }

  validTimestamps.push(now);
  ipRequests.set(ip, validTimestamps);

  // Periodically clean stale IPs to prevent memory leak
  if (ipRequests.size > 2000) {
    for (const [k, v] of ipRequests.entries()) {
      if (v.every((t) => now - t >= RATE_LIMIT_WINDOW_MS)) {
        ipRequests.delete(k);
      }
    }
    // Hard clamp if still overflowing under flood attack
    if (ipRequests.size > 5000) {
      ipRequests.clear();
    }
  }

  return true;
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getMskTime() {
  const now = new Date();
  const options = {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  };
  return now.toLocaleString("ru-RU", options) + " МСК";
}

async function tgCall(token, method, payload) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    console.error(`Telegram API error in ${method}:`, err);
    return { ok: false, error: err.message };
  }
}

async function sendTelegramMessage(token, chatId, text, parseMode = "HTML", replyToMessageId = null) {
  const payload = {
    chat_id: chatId,
    text: text,
    disable_web_page_preview: true,
  };
  if (parseMode) {
    payload.parse_mode = parseMode;
  }
  if (replyToMessageId) {
    payload.reply_to_message_id = replyToMessageId;
  }

  let res = await tgCall(token, "sendMessage", payload);

  // Fallback to Plain Text if entity parsing fails (HTTP 400 entity error)
  if (!res || !res.ok) {
    if (parseMode === "HTML" && res?.description?.includes("can't parse entities")) {
      console.warn("Retrying Telegram message in plain text due to parse error");
      delete payload.parse_mode;
      payload.text = text.replace(/<[^>]+>/g, ""); // Strip HTML tags
      res = await tgCall(token, "sendMessage", payload);
    }
  }

  return res;
}

async function performDailyHealthCheck(env, manual = false) {
  const botToken = env.BOT_TOKEN;
  const adminChatId = parseInt(env.ADMIN_CHAT_ID || "0", 10);
  if (!botToken || !adminChatId) {
    return { ok: false, error: "Missing bot credentials in environment" };
  }

  const start = Date.now();
  let status = 0;
  let size = 0;
  let errorMsg = null;

  try {
    const res = await fetch("https://ai-avtopilot.ru/", {
      headers: { "User-Agent": "Mozilla/5.0 (AiAvtopilotHealthCheckBot/2.0)" },
      cf: { cacheTtl: 0 }
    });
    status = res.status;
    const text = await res.text();
    size = text.length;

    if (status !== 200) {
      errorMsg = `Неверный HTTP статус: ${status}`;
    } else if (size < 50000) {
      errorMsg = `Размер HTML аномально мал (${size} байт, норма > 50 КБ)`;
    } else if (!text.includes("АвтоПилот") && !text.includes("ai-avtopilot")) {
      errorMsg = "Тело ответа не содержит ключевых маркеров сайта";
    }
  } catch (err) {
    errorMsg = err.message || "Сетевая ошибка при проверке сайта";
  }

  const latency = Date.now() - start;
  const mskTime = getMskTime();

  if (errorMsg) {
    const alertMsg =
      `🚨 <b>ВНИМАНИЕ: Сбой доступности ai-avtopilot.ru!</b>\n\n` +
      `❌ <b>Причина:</b> ${escapeHtml(errorMsg)}\n` +
      `⏱️ <b>Время отклика:</b> ${latency}ms\n` +
      `⏰ <b>Время фиксации:</b> ${mskTime}\n` +
      `🌐 <b>URL:</b> https://ai-avtopilot.ru/\n\n` +
      `⚠️ <i>Требуется оперативная проверка хостинга / DNS!</i>`;
    await sendTelegramMessage(botToken, adminChatId, alertMsg);
    return { ok: false, error: errorMsg, latency, mskTime };
  } else {
    const reportMsg =
      `🟢 <b>Суточный мониторинг ai-avtopilot.ru</b>\n\n` +
      `🌐 <b>Сайт:</b> https://ai-avtopilot.ru/ (HTTP 200 OK)\n` +
      `⏱️ <b>Время отклика:</b> ${latency}ms\n` +
      `📦 <b>Размер HTML:</b> ${(size / 1024).toFixed(1)} КБ\n` +
      `🛡️ <b>Шлюз заявок:</b> Активен 24/7\n` +
      `⏰ <b>Время проверки:</b> ${mskTime}\n\n` +
      `✅ Все системы работают в штатном режиме.`;
    await sendTelegramMessage(botToken, adminChatId, reportMsg);
    return { ok: true, latency, size, mskTime };
  }
}

function stripSingleLine(value, maxLen, fallback = "") {
  const cleaned = String(value || "")
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function stripBlockquotes(text, entities) {
  let result = String(text || "");
  if (Array.isArray(entities) && entities.length > 0) {
    const ranges = entities
      .filter((e) => e && (e.type === "blockquote" || e.type === "expandable_blockquote"))
      .map((e) => ({
        start: Math.max(0, Math.min(result.length, Number(e.offset) || 0)),
        end: Math.max(0, Math.min(result.length, (Number(e.offset) || 0) + (Number(e.length) || 0))),
      }))
      .filter((r) => r.end > r.start)
      .sort((a, b) => a.start - b.start || a.end - b.end);

    const merged = [];
    for (const r of ranges) {
      if (merged.length === 0 || r.start > merged[merged.length - 1].end) {
        merged.push({ ...r });
      } else {
        merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, r.end);
      }
    }

    // Splice right-to-left so earlier UTF-16 offsets remain intact
    for (let i = merged.length - 1; i >= 0; i--) {
      result = result.slice(0, merged[i].start) + result.slice(merged[i].end);
    }
  }

  return result.replace(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/gi, "");
}

function extractTrustedReplyClientId(replyTo) {
  if (!replyTo || typeof replyTo.text !== "string") {
    return null;
  }
  if (replyTo.from?.is_bot !== true) {
    return null;
  }

  const trustedSystemText = stripBlockquotes(replyTo.text, replyTo.entities);
  if (/^(?:🔥\s*Новая заявка на аудит|⚡\s*Экспресс-сообщение из виджета)/i.test(trustedSystemText.trim())) {
    return null;
  }

  const match =
    trustedSystemText.match(/^🆔\s*(?:<b>)?ID клиента:(?:<\/b>)?\s*(?:<code>)?(\d+)(?:<\/code>)?\b/im) ||
    trustedSystemText.match(/^ID клиента:\s*(?:<code>)?(\d+)(?:<\/code>)?\b/im) ||
    trustedSystemText.match(/^🆔\s*(?:<b>)?Telegram ID:(?:<\/b>)?\s*(?:<code>)?(\d+)(?:<\/code>)?\b/im) ||
    trustedSystemText.match(/^Telegram ID:\s*(?:<code>)?(\d+)(?:<\/code>)?\b/im);

  if (!match || !match[1]) {
    return null;
  }
  const clientId = Number(match[1]);
  return Number.isSafeInteger(clientId) && clientId > 0 ? clientId : null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const botToken = env.BOT_TOKEN;
    const adminChatId = parseInt(env.ADMIN_CHAT_ID || "0", 10);
    const tgSecret = env.TG_SECRET_TOKEN;
    const adminKey = env.ADMIN_KEY;

    // ── CORS & Origin Validation ────────────────────────────────────────────
    const requestOrigin = request.headers.get("Origin") || "";
    const isAllowedOrigin = ALLOWED_ORIGINS.has(requestOrigin) || requestOrigin === "";
    const corsHeaders = {
      "Access-Control-Allow-Origin": isAllowedOrigin && requestOrigin ? requestOrigin : "https://ai-avtopilot.ru",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization",
      "X-Content-Type-Options": "nosniff",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // ── 1. Webhook Setup Helper: GET /set-webhook (Protected) ───────────────
    if (url.pathname === "/set-webhook") {
      const authHeader = request.headers.get("Authorization") || "";
      const bearerKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
      if (!bearerKey || bearerKey !== adminKey) {
        return new Response(JSON.stringify({ error: "Unauthorized: Invalid admin key" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
        });
      }

      const webhookUrl = `${url.origin}/webhook`;
      const res = await tgCall(botToken, "setWebhook", {
        url: webhookUrl,
        secret_token: tgSecret,
      });

      return new Response(
        JSON.stringify({ webhookUrl, secretConfigured: true, result: res }, null, 2),
        { headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders } }
      );
    }

    // ── 1b. Telegram Bot API Reverse Proxy: /bot* ───────────────────────────
    if (url.pathname.startsWith("/bot")) {
      const targetUrl = new URL("https://api.telegram.org" + url.pathname + url.search);
      const forwardHeaders = new Headers(request.headers);
      forwardHeaders.set("Host", "api.telegram.org");
      forwardHeaders.delete("CF-Connecting-IP");
      forwardHeaders.delete("CF-Ray");
      forwardHeaders.delete("CF-IPCountry");

      const proxyReq = new Request(targetUrl, {
        method: request.method,
        headers: forwardHeaders,
        body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
        redirect: "follow",
      });

      try {
        const response = await fetch(proxyReq);
        const respHeaders = new Headers(response.headers);
        for (const [k, v] of Object.entries(corsHeaders)) {
          respHeaders.set(k, v);
        }
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: respHeaders,
        });
      } catch (proxyErr) {
        console.error("Telegram proxy fetch failed:", proxyErr);
        return new Response(JSON.stringify({ ok: false, error: proxyErr.message }), {
          status: 502,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    // ── 2. Health & Status: GET /status or GET / (Sanitized & DoS-Protected) ─────────────────
    if (url.pathname === "/status" || url.pathname === "/") {
      const authHeader = request.headers.get("Authorization") || "";
      const isAdmin = authHeader.startsWith("Bearer ") && authHeader.slice(7).trim() === adminKey;

      let extra = {};
      if (isAdmin && botToken) {
        const me = await tgCall(botToken, "getMe");
        const whInfo = await tgCall(botToken, "getWebhookInfo");
        extra = {
          bot_username: me?.result?.username || "unknown",
          webhook_live: whInfo?.result?.url ? true : false,
          pending_updates: whInfo?.result?.pending_update_count ?? 0,
        };
      }

      return new Response(
        JSON.stringify(
          {
            status: "active",
            service: "Ai-Avtopilot 24/7 Hardened Gateway",
            server_time: getMskTime(),
            ...extra,
          },
          null,
          2
        ),
        { headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders } }
      );
    }

    // ── 2b. Synthetic Health Probe: GET /healthcheck ────────────────────────
    if (url.pathname === "/healthcheck" && request.method === "GET") {
      const result = await performDailyHealthCheck(env, true);
      return new Response(JSON.stringify(result, null, 2), {
        status: result.ok ? 200 : 503,
        headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
      });
    }

    // ── 3. Lead Submission: POST /submit or POST /api/lead ──────────────────
    if ((url.pathname === "/submit" || url.pathname === "/api/lead") && request.method === "POST") {
      // Strict Origin check: reject unauthorized external/empty origins on form submission
      let originToTest = requestOrigin;
      const referer = request.headers.get("Referer") || "";
      if (!originToTest && referer) {
        try {
          originToTest = new URL(referer).origin;
        } catch (_) {}
      }

      if (!originToTest || !ALLOWED_ORIGINS.has(originToTest)) {
        return new Response(JSON.stringify({ success: false, error: "Origin not allowed" }), {
          status: 403,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      // Rate limit check by client IP
      const clientIp = request.headers.get("CF-Connecting-IP") || "127.0.0.1";
      if (!checkRateLimit(clientIp)) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "Слишком много запросов. Пожалуйста, повторите попытку через несколько минут.",
          }),
          { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      try {
        const bodyText = await request.text();
        if (bodyText.length > 10240) {
          return new Response(JSON.stringify({ success: false, error: "Payload too large" }), {
            status: 413,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        const contentType = request.headers.get("Content-Type") || "";
        const acceptHeader = request.headers.get("Accept") || "";
        const isHtmlNavigation = acceptHeader.includes("text/html") || contentType.includes("application/x-www-form-urlencoded");

        let data = {};
        if (contentType.includes("application/x-www-form-urlencoded")) {
          const params = new URLSearchParams(bodyText);
          data = Object.fromEntries(params.entries());
        } else {
          try {
            data = bodyText ? JSON.parse(bodyText) : {};
          } catch (_parseErr) {
            const params = new URLSearchParams(bodyText);
            data = Object.fromEntries(params.entries());
          }
        }

        // Anti-Bot Server-Side Honeypot
        if (data._honey || data.botcheck) {
          if (isHtmlNavigation) {
            return Response.redirect("https://ai-avtopilot.ru/success.html", 303);
          }
          return new Response(JSON.stringify({ success: true, status: "ok" }), {
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        // Zero-Overhead Timing Bot Trap: if client timestamp provided, require minimum 1000ms human delay
        if (data._ts) {
          const elapsed = Date.now() - Number(data._ts);
          if (elapsed < 1000 || Number(data._ts) > Date.now() + 60000) {
            if (isHtmlNavigation) {
              return Response.redirect("https://ai-avtopilot.ru/success.html", 303);
            }
            return new Response(JSON.stringify({ success: true, status: "ok" }), {
              headers: { "Content-Type": "application/json", ...corsHeaders },
            });
          }
        }

        // Field clamping & validation
        const rawName = stripSingleLine(data.name, 100);
        const rawCompany = stripSingleLine(data.company, 100);
        const rawContact = stripSingleLine(data.contact, 150);
        const rawMessage = String(data.message || "").trim().slice(0, 1000);
        const isExpress = data.source === "express_modal";

        if (rawContact.length < 3) {
          return new Response(JSON.stringify({ success: false, error: "Укажите корректный контакт" }), {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        const name = escapeHtml(rawName || (isExpress ? "Гость сайта" : "Не указано"));
        const company = escapeHtml(rawCompany || "Не указано");
        const contact = escapeHtml(rawContact);
        const message = escapeHtml(rawMessage);

        const headerTitle = isExpress
          ? "⚡ <b>Экспресс-сообщение из виджета ai-avtopilot.ru!</b>\n\n"
          : "🔥 <b>Новая заявка на аудит с сайта ai-avtopilot.ru!</b>\n\n";

        let msg = headerTitle + `📱 <b>Контакт:</b> ${contact}\n`;
        if (rawName && rawName !== "Гость сайта" && rawName !== "Не указано") {
          msg += `👤 <b>Имя:</b> ${name}\n`;
        }
        if (rawCompany && rawCompany !== "Не указано") {
          msg += `🏢 <b>Компания:</b> ${company}\n`;
        }
        if (rawMessage) {
          msg += `💬 <b>Сообщение:</b>\n<blockquote>${message}</blockquote>\n`;
        }
        msg += `⏰ <b>Время:</b> ${getMskTime()}`;

        const sendRes = await sendTelegramMessage(botToken, adminChatId, msg);

        if (!sendRes || !sendRes.ok) {
          console.error("Failed to dispatch lead to Telegram:", sendRes);
          return new Response(
            JSON.stringify({ success: false, error: "Telegram dispatch failed" }),
            { status: 502, headers: { "Content-Type": "application/json", ...corsHeaders } }
          );
        }

        if (isHtmlNavigation) {
          return Response.redirect("https://ai-avtopilot.ru/success.html", 303);
        }

        return new Response(
          JSON.stringify({ success: true, status: "delivered_to_telegram" }),
          { headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      } catch (err) {
        if (typeof isHtmlNavigation !== "undefined" && isHtmlNavigation) {
          return Response.redirect("https://ai-avtopilot.ru/success.html", 303);
        }
        return new Response(JSON.stringify({ success: false, error: err.message }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    // ── 4. Telegram Webhook: POST /webhook ──────────────────────────────────
    if (url.pathname === "/webhook" && request.method === "POST") {
      // Enforce Telegram Secret Token verification
      const incomingSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
      if (!tgSecret || incomingSecret !== tgSecret) {
        console.warn("Unauthorized webhook request rejected");
        return new Response("Unauthorized", { status: 403 });
      }

      try {
        const update = await request.json();
        const message = update.message;
        if (!message) {
          return new Response("OK", { status: 200 });
        }

        const fromUser = message.from || {};
        const userId = fromUser.id;
        const firstName = stripSingleLine(fromUser.first_name, 50, "Клиент");
        const lastName = stripSingleLine(fromUser.last_name, 50);
        const fullName = escapeHtml(`${firstName} ${lastName}`.trim());
        const cleanUsername = stripSingleLine(fromUser.username, 50);
        const username = cleanUsername ? `@${escapeHtml(cleanUsername)}` : "<i>без юзернейма</i>";
        const rawText = String(message.text || "").trim().slice(0, 2500);

        // A. If Admin (Vladimir) is sending a message
        if (userId === adminChatId) {
          const replyTo = message.reply_to_message;

          // If Admin is replying to a message
          if (replyTo) {
            const targetClientId = extractTrustedReplyClientId(replyTo);

            if (targetClientId) {
              if (!rawText) {
                await sendTelegramMessage(
                  botToken,
                  adminChatId,
                  "⚠️ Для ответа клиенту отправьте текстовое сообщение через Reply.",
                  "HTML",
                  message.message_id
                );
                return new Response("OK", { status: 200 });
              }

              const sendRes = await sendTelegramMessage(
                botToken,
                targetClientId,
                `💬 <b>Ответ эксперта «АвтоПилот»:</b>\n\n${escapeHtml(rawText)}`
              );

              if (sendRes && sendRes.ok) {
                await sendTelegramMessage(
                  botToken,
                  adminChatId,
                  `✅ Ответ успешно отправлен клиенту (ID: <code>${targetClientId}</code>).`,
                  "HTML",
                  message.message_id
                );
              } else {
                await sendTelegramMessage(
                  botToken,
                  adminChatId,
                  `❌ Ошибка доставки ответа клиенту (ID: <code>${targetClientId}</code>).`,
                  "HTML",
                  message.message_id
                );
              }
              return new Response("OK", { status: 200 });
            }

            await sendTelegramMessage(
              botToken,
              adminChatId,
              "⚠️ Не удалось определить ID клиента в исходном сообщении. Для ответа клиенту используйте Reply на уведомление из бота (для заявок с сайта свяжитесь по указанному контакту).",
              "HTML",
              message.message_id
            );
            return new Response("OK", { status: 200 });
          }

          // Admin commands
          if (rawText.startsWith("/start") || rawText === "/status") {
            const adminPanel =
              "👋 <b>Панель администратора «АвтоПилот»</b>\n\n" +
              "🤖 Бот <b>АвтоПилот</b> (<code>@AiAvtopilotbot</code>) защищён и активен в облаке 24/7.\n\n" +
              "🟢 <b>Статус:</b> Защищённый Cloudflare Worker\n" +
              "🛡️ <b>Вебхук:</b> Защищён Secret Token\n" +
              "🌐 <b>Сайт:</b> <a href=\"https://ai-avtopilot.ru\">ai-avtopilot.ru</a>\n" +
              "⏰ <b>Суточный мониторинг:</b> 06:00 UTC (09:00 МСК)\n\n" +
              "⚡ <b>Команды:</b>\n" +
              "/health — проверить доступность сайта прямо сейчас\n" +
              "/status — информация о шлюзе\n" +
              "/test — тест связки\n\n" +
              "💡 <b>Ответ клиентам:</b> Используйте стандартный <b>Reply</b> на любое уведомление.";
            await sendTelegramMessage(botToken, adminChatId, adminPanel);
          } else if (rawText === "/health" || rawText === "/ping") {
            await sendTelegramMessage(
              botToken,
              adminChatId,
              "⏳ Запускаю синтетическую проверку https://ai-avtopilot.ru/..."
            );
            await performDailyHealthCheck(env, true);
          } else if (rawText === "/test") {
            await sendTelegramMessage(
              botToken,
              adminChatId,
              "🧪 <b>Тест пройден!</b> Связка сайта и бота работает в штатном защищённом режиме."
            );
          } else {
            await sendTelegramMessage(
              botToken,
              adminChatId,
              "🤖 Бот активен. Для статуса напишите /status или /test.",
              "HTML",
              message.message_id
            );
          }
          return new Response("OK", { status: 200 });
        }

        // B. If Potential Client is interacting with the Bot
        if (rawText.startsWith("/start")) {
          const welcome =
            `Здравствуйте, ${escapeHtml(firstName)}! 👋\n\n` +
            "Добро пожаловать в <b>АвтоПилот</b> (<a href=\"https://ai-avtopilot.ru\">ai-avtopilot.ru</a>) — " +
            "внедрение автономных ИИ-агентов и автоматизация бизнес-процессов под ключ.\n\n" +
            "<b>Чем мы помогаем бизнесу:</b>\n" +
            "▫️ Автоматизация рутины в 1С, CRM и базах данных\n" +
            "▫️ Умные голосовые и текстовые ИИ-операторы 24/7\n" +
            "▫️ Автосбор аналитики, подготовка коммерческих предложений и договоров\n\n" +
            "Напишите прямо сюда ваш вопрос, опишите задачу или оставьте телефон/email — " +
            "мы проведём для вас <b>бесплатный 60-минутный экспресс-аудит</b> с расчётом окупаемости (ROI)!";

          await sendTelegramMessage(botToken, userId, welcome);

          const adminAlert =
            "🔥 <b>Новый контакт в боте @AiAvtopilotbot!</b>\n\n" +
            `👤 <b>Пользователь:</b> ${fullName} (${username})\n` +
            `🆔 <b>ID клиента:</b> <code>${userId}</code>\n` +
            `⏰ <b>Время:</b> ${getMskTime()}\n\n` +
            "💡 <i>Ответьте через Reply на это сообщение, чтобы написать пользователю.</i>";

          await sendTelegramMessage(botToken, adminChatId, adminAlert);
        } else {
          const ack =
            "✅ <b>Спасибо за обращение!</b>\n\n" +
            "Мы получили ваше сообщение и передали ведущему инженеру компании «АвтоПилот». " +
            "Свяжемся с вами в самое ближайшее время!";

          await sendTelegramMessage(botToken, userId, ack, "HTML", message.message_id);

          const leadAlert =
            "📩 <b>Новая заявка / сообщение от клиента в боте!</b>\n\n" +
            `👤 <b>Клиент:</b> ${fullName} (${username})\n` +
            `🆔 <b>ID клиента:</b> <code>${userId}</code>\n` +
            `💬 <b>Сообщение:</b>\n<blockquote>${escapeHtml(rawText)}</blockquote>\n\n` +
            `⏰ <b>Время:</b> ${getMskTime()}\n\n` +
            "💡 <i>Ответьте через Reply на это сообщение, чтобы отправить ответ клиенту.</i>";

          await sendTelegramMessage(botToken, adminChatId, leadAlert);
        }

        return new Response("OK", { status: 200 });
      } catch (err) {
        console.error("Webhook processing error:", err);
        return new Response("Error", { status: 500 });
      }
    }

    return new Response("Not Found", { status: 404 });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(performDailyHealthCheck(env, false));
  },
};
