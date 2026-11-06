import { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, type ChatInputCommandInteraction, type GuildMember, type VoiceBasedChannel } from "discord.js";
import { EndBehaviorType, VoiceConnectionStatus, entersState, joinVoiceChannel, type VoiceConnection } from "@discordjs/voice";
import prism from "prism-media";
import { createWriteStream, type WriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { complete, shouldStop } from "./api.js";
import { transcribe } from "./transcribe.js";
import { BPS, TrackMap, humansLeft, mergeSegments, remapSegments, type Seg } from "./discord-track.js";

const log = (...a: unknown[]) => console.log(new Date().toISOString(), "[discord]", ...a);
const base = () => (process.env.ACTIONFLOW_URL ?? "http://localhost:3000").replace(/\/$/, "");
const hdr = () => ({ authorization: `Bearer ${process.env.WORKER_SECRET}`, "content-type": "application/json" });
const DIR = process.env.WORK_DIR ?? "/tmp/actionflow-bot";
const ALONE_MS = Number(process.env.ALONE_SECONDS ?? 60) * 1000;
const MIN_SPEECH_SEC = 1;

async function api<T>(path: string, body: unknown): Promise<T & { error?: string }> {
  const r = await fetch(`${base()}${path}`, { method: "POST", headers: hdr(), body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `Notemaker said ${r.status}`);
  return j;
}

type Track = { name: string; map: TrackMap; file: string; out: WriteStream };
type Session = {
  meetingId: string; guildId: string; url: string; startedAt: number; deadline: number; connection: VoiceConnection; channel: VoiceBasedChannel;
  tracks: Map<string, Track>; active: Set<string>; ending: boolean; reason: string; timer: ReturnType<typeof setInterval>; aloneSince: number; lastPing: number;
};
const sessions = new Map<string, Session>();

const commands = [
  new SlashCommandBuilder().setName("notemaker").setDescription("Notemaker meeting notes")
    .addSubcommand((s) => s.setName("join").setDescription("Record the voice channel you are in and write the notes and tasks"))
    .addSubcommand((s) => s.setName("leave").setDescription("Stop recording and write the notes"))
    .addSubcommand((s) => s.setName("status").setDescription("Is a recording running?"))
    .addSubcommand((s) => s.setName("ask").setDescription("Ask a question about your past meetings").addStringOption((o) => o.setName("question").setDescription("What do you want to know?").setRequired(true).setMaxLength(500)))
    .addSubcommand((s) => s.setName("link").setDescription("Connect this server to your Notemaker workspace").addStringOption((o) => o.setName("code").setDescription("The code from Notemaker → Integrations → Discord").setRequired(true).setMaxLength(12)))
    .toJSON(),
];

/* ---------- recording ---------- */
function startReceiving(s: Session) {
  const receiver = s.connection.receiver;
  receiver.speaking.on("start", (userId) => {
    if (s.ending || s.active.has(userId)) return;
    const member = s.channel.guild.members.cache.get(userId);
    if (member?.user.bot) return;
    s.active.add(userId);
    let t = s.tracks.get(userId);
    if (!t) {
      const file = `${DIR}/${s.meetingId}-${userId}.pcm`;
      t = { name: member?.displayName ?? "Speaker", map: new TrackMap(), file, out: createWriteStream(file) };
      s.tracks.set(userId, t);
    }
    const track = t;
    const gap = track.map.begin((Date.now() - s.startedAt) / 1000);
    if (gap) track.out.write(Buffer.alloc(gap));
    const opus = receiver.subscribe(userId, { end: { behavior: EndBehaviorType.AfterSilence, duration: 1000 } });
    const pcm = new prism.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 });
    opus.pipe(pcm);
    pcm.on("data", (chunk: Buffer) => { track.map.add(chunk.length); track.out.write(chunk); });
    const done = () => s.active.delete(userId);
    pcm.on("end", done); pcm.on("error", done); opus.on("error", done);
  });
}

const humans = (c: VoiceBasedChannel) => c.members.filter((m) => !m.user.bot).size;

async function toMp3(raw: string, out: string) {
  await new Promise<void>((res, rej) => {
    const p = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", raw, "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k", out], { stdio: "inherit" });
    p.on("error", rej);
    p.on("exit", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`))));
  });
}

async function finish(s: Session, reason: string) {
  if (s.ending) return;
  s.ending = true; s.reason = reason;
  clearInterval(s.timer);
  log(`[${s.meetingId}] ending: ${reason}`);
  try { s.connection.destroy(); } catch { /* already gone */ }
  await Promise.all([...s.tracks.values()].map((t) => new Promise<void>((r) => t.out.end(() => r()))));
  const all: Seg[] = [];
  let failed = 0;
  for (const [id, t] of s.tracks) {
    try {
      if (t.map.speechSeconds < MIN_SPEECH_SEC) continue;
      const mp3 = t.file.replace(/\.pcm$/, ".mp3");
      await toMp3(t.file, mp3);
      const segs = await transcribe(mp3);
      all.push(...remapSegments(t.map, t.name, segs));
      await rm(mp3, { force: true });
    } catch (e) { failed++; log(`[${s.meetingId}] transcription failed for ${id}: ${(e as Error).message}`); }
    await rm(t.file, { force: true });
  }
  sessions.delete(s.guildId);
  const segments = mergeSegments(all);
  try {
    await complete(s.meetingId, segments.length ? { segments } : { error: failed ? "Transcription failed, please try again later." : "Nobody spoke, so there is nothing to transcribe." });
    await s.channel.send(segments.length ? `Recording saved (${reason}). Notes and tasks will be ready in a minute: ${s.url}` : `Recording ended (${reason}), but nobody spoke, so there are no notes.`).catch(() => {});
  } catch (e) { log(`[${s.meetingId}] could not save: ${(e as Error).message}`); }
}

async function tick(s: Session) {
  if (s.ending) return;
  if (Date.now() > s.deadline) return finish(s, "time limit for your plan reached");
  const n = humans(s.channel);
  if (n === 0) s.aloneSince ||= Date.now(); else s.aloneSince = 0;
  if (humansLeft(n, s.aloneSince, Date.now(), ALONE_MS)) return finish(s, "everyone left");
  if (Date.now() - s.lastPing > 10_000) { s.lastPing = Date.now(); if (await shouldStop(s.meetingId)) return finish(s, "stopped from Notemaker"); }
}

async function join(i: ChatInputCommandInteraction) {
  const member = i.member as GuildMember | null;
  const channel = member?.voice.channel;
  if (!i.guildId || !channel) return i.editReply("Join a voice channel first, then type /notemaker join.");
  if (sessions.has(i.guildId)) return i.editReply("I'm already recording in this server. Type /notemaker leave to stop.");
  let started: { meetingId: string; maxMinutes: number; url: string; consent: string };
  try { started = await api("/api/discord/start", { guildId: i.guildId, channelName: channel.name, startedBy: i.user.tag }); }
  catch (e) { return i.editReply((e as Error).message); }
  await mkdir(DIR, { recursive: true });
  const connection = joinVoiceChannel({ channelId: channel.id, guildId: i.guildId, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: false, selfMute: true });
  try { await entersState(connection, VoiceConnectionStatus.Ready, 20_000); }
  catch { connection.destroy(); await complete(started.meetingId, { error: "The bot could not connect to the voice channel. Check that it has Connect permission there." }).catch(() => {}); return i.editReply("I couldn't connect to that voice channel. Make sure I have the Connect permission there."); }
  const s: Session = { meetingId: started.meetingId, guildId: i.guildId, url: started.url, startedAt: Date.now(), deadline: Date.now() + started.maxMinutes * 60_000, connection, channel, tracks: new Map(), active: new Set(), ending: false, reason: "", aloneSince: 0, lastPing: 0, timer: setInterval(() => void tick(s), 5000) };
  sessions.set(i.guildId, s);
  startReceiving(s);
  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try { await Promise.race([entersState(connection, VoiceConnectionStatus.Signalling, 5000), entersState(connection, VoiceConnectionStatus.Connecting, 5000)]); }
    catch { void finish(s, "disconnected from the voice channel"); }
  });
  log(`[${s.meetingId}] recording #${channel.name} in ${channel.guild.name}`);
  await channel.send(`🔴 **${started.consent}**\nType \`/notemaker leave\` to stop. If you don't want to be recorded, please leave this voice channel.`).catch(() => log("could not post the recording notice in the channel"));
  await i.editReply(`Recording **#${channel.name}**. When it ends the notes and tasks appear at ${started.url}`);
}

async function onCommand(i: ChatInputCommandInteraction) {
  if (!i.inGuild()) return i.reply({ content: "Use this in a server.", ephemeral: true });
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: sub === "link" });
  try {
    if (sub === "join") return await join(i);
    if (sub === "leave") { const s = sessions.get(i.guildId!); if (!s) return await i.editReply("I'm not recording right now."); await i.editReply("Stopping and writing the notes…"); return void finish(s, `stopped by ${i.user.displayName}`); }
    if (sub === "status") { const s = sessions.get(i.guildId!); return await i.editReply(s ? `Recording #${s.channel.name} for ${Math.round((Date.now() - s.startedAt) / 60000)} min. ${s.url}` : "Not recording."); }
    if (sub === "link") { const r = await api<{ workspaceName: string }>("/api/discord/link", { code: i.options.getString("code", true), guildId: i.guildId, guildName: i.guild?.name ?? "Discord server" }); return await i.editReply(`Linked to **${r.workspaceName}**. Join a voice channel and type /notemaker join.`); }
    if (sub === "ask") { const r = await api<{ answer: string; sources: { title: string }[] }>("/api/discord/ask", { guildId: i.guildId, question: i.options.getString("question", true) }); return await i.editReply(`${r.answer}${r.sources.length ? `\n\n*From: ${r.sources.map((x) => x.title).join(", ")}*` : ""}`.slice(0, 1990)); }
  } catch (e) { await i.editReply(`${(e as Error).message}`.slice(0, 1900)).catch(() => {}); }
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN, appId = process.env.DISCORD_CLIENT_ID;
  if (!token || !appId || !process.env.WORKER_SECRET) { log("DISCORD_BOT_TOKEN / DISCORD_CLIENT_ID not set: the Discord bot is idle. Set them in worker.env and restart."); return void setInterval(() => {}, 1 << 30); }
  const rest = new REST({ version: "10" }).setToken(token);
  // Per-server commands show up instantly (global ones can take up to an hour), so register per server and clear the global set.
  await rest.put(Routes.applicationCommands(appId), { body: [] });
  const register = (guildId: string) => rest.put(Routes.applicationGuildCommands(appId, guildId), { body: commands }).then(() => log(`commands ready in server ${guildId}`)).catch((e) => log(`could not register commands in ${guildId}: ${(e as Error).message}`));
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  client.on("interactionCreate", (i) => { if (i.isChatInputCommand() && i.commandName === "notemaker") void onCommand(i); });
  client.on("guildCreate", (g) => void register(g.id));
  client.once("ready", (c) => { log(`signed in as ${c.user.tag} in ${c.guilds.cache.size} server(s)`); c.guilds.cache.forEach((g) => void register(g.id)); });
  const shutdown = async () => { await Promise.all([...sessions.values()].map((s) => finish(s, "bot restarting"))); process.exit(0); };
  process.on("SIGTERM", () => void shutdown()); process.on("SIGINT", () => void shutdown());
  await client.login(token);
}
main().catch((e) => { console.error(e); process.exit(1); });
void BPS;
