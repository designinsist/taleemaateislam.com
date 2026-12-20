// Watches latest-updates.html for newly added <article class="update-card">
// entries and pushes a notification to the matching FCM topic for each one.
//
// Why this file specifically: it's already the place either the site owner
// or the daily sync workflow writes a one-line human-readable summary of
// what changed, so it doubles as notification copy with no separate
// authoring step.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const TOPIC_RULES = [
  { pattern: /dars-e-quran(-videos)?\.html/, topic: "dars_e_quran" },
  { pattern: /quran-urdu-translation\.html/, topic: "quran_urdu_translation" },
  { pattern: /yaqeen-ka-safar-shorts\.html/, topic: "yaqeen_ka_safar" },
  { pattern: /jummah-khutbah\.html/, topic: "jummah_khutbah" },
];

function topicFor(href) {
  const rule = TOPIC_RULES.find((r) => r.pattern.test(href));
  return rule ? rule.topic : null;
}

function extractCards(html) {
  const cards = [];
  const cardRe = /<article class="update-card"([^>]*)>([\s\S]*?)<\/article>/g;
  let m;
  while ((m = cardRe.exec(html))) {
    const block = m[2];
    const title = (block.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1];
    const desc = (block.match(/<p>([\s\S]*?)<\/p>/) || [])[1];
    const href = (block.match(/class="update-link" href="([^"]+)"/) || [])[1];
    if (title && href) {
      const clean = text => text.replace(/<[^>]+>/g, "").trim()
        .replaceAll("&ndash;", "–").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
      cards.push({
        id: m[1].match(/data-update-id="([^"]+)"/)?.[1],
        silent: m[1].includes('data-notify="false"') || /\bremoved\b/i.test(title),
        date: block.match(/class="update-date">([^<]+)/)?.[1],
        title: clean(title),
        desc: clean(desc || ""),
        href,
      });
    }
  }
  return cards;
}

export function notifications(before, after) {
  const previous = extractCards(before);
  if (!previous.length) throw Error("Missing update history. Sending nothing.");
  const key = c => c.id || [c.href, c.title, c.desc].join("|");
  const seen = new Set(previous.map(key));
  const pending = new Map();
  for (const card of extractCards(after)) {
    if (seen.has(key(card)) || card.silent || !topicFor(card.href)) continue;
    seen.add(key(card));
    const surah = card.title.match(/Surah (.+?) (Audio|Video) Lessons?$/i);
    const verses = card.desc.match(/verses? (\d+)(?:\s*(?:through|to|–|-)\s*(\d+))?/i);
    if (card.date && surah && verses && topicFor(card.href) === "dars_e_quran") {
      const lesson = [card.date, surah[1], verses[1], verses[2]].join("|");
      const other = pending.get(lesson);
      if (other && other.href.split("#")[0] !== card.href.split("#")[0]) {
        const video = card.href.includes("-videos") ? card : other;
        pending.set(lesson, { ...video, title: video.title.replace("Video", "Audio and Video"),
          desc: video.desc.replace(/^Watch /, "Watch or listen to ") });
      } else pending.set(lesson, card);
    } else pending.set(key(card), card);
  }
  return [...pending.values()];
}

async function main() {
  const before = process.env.GITHUB_EVENT_BEFORE;
  if (!/^[a-f0-9]{40}$/.test(before || "") || /^0+$/.test(before)) throw Error("Missing previous commit");
  const read = ref => execFileSync("git", ["show", ref + ":latest-updates.html"], { encoding: "utf8" });
  const newCards = notifications(read(before), read("HEAD"));
  if (process.argv.includes("--dry-run")) return console.log(newCards);

  if (newCards.length === 0) {
    console.log("No new latest-updates.html cards - nothing to notify.");
    return;
  }

  const serviceAccountJson = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) {
    throw new Error("FCM_SERVICE_ACCOUNT_JSON secret is not set");
  }
  const { default: admin } = await import("firebase-admin");
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(serviceAccountJson)),
  });

  for (const card of newCards) {
    const topic = topicFor(card.href);
    if (!topic) {
      console.log(`Skipping "${card.title}" - href "${card.href}" doesn't match a notification topic.`);
      continue;
    }
    const url = `https://taleemaateislam.com/${card.href}`;
    try {
      await admin.messaging().send({
        topic,
        notification: { title: card.title, body: card.desc || undefined },
        data: { url },
        android: { notification: { channelId: "fcm_default_channel" } },
      });
      console.log(`Sent to topic "${topic}": ${card.title}`);
    } catch (err) {
      console.error(`Failed to send to topic "${topic}" for "${card.title}":`, err.message || err);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((err) => {
  console.error(err);
  process.exit(1);
});
