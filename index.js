require("dotenv").config();

const { randomInt } = require("crypto");
const {
  Client,
  GatewayIntentBits,
  Partials,
  Options,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionsBitField,
  ChannelType,
  OverwriteType,
  UserSelectMenuBuilder,
  SlashCommandBuilder,
  REST,
  Routes,
} = require("discord.js");

const { createClient } = require("@supabase/supabase-js");

// ===================== PROTECCIÓN GLOBAL CONTRA CRASHES =====================

function esErrorDiscordIgnorable(err) {
  return err?.code === 10062 || err?.code === 10008 || err?.status === 404;
}

process.on("unhandledRejection", (reason) => {
  if (esErrorDiscordIgnorable(reason)) return;
  console.error("❌ [unhandledRejection]:", reason);
});

process.on("uncaughtException", (err) => {
  if (esErrorDiscordIgnorable(err)) return;
  console.error("❌ [uncaughtException]:", err);
});

// ===================== CONEXIÓN SUPABASE =====================

if (
  !process.env.SUPABASE_URL ||
  !process.env.SUPABASE_KEY ||
  !process.env.DISCORD_TOKEN
) {
  console.error(
    "❌ Faltan variables de entorno: DISCORD_TOKEN, SUPABASE_URL o SUPABASE_KEY."
  );
  process.exit(1);
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  }
);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildMessageReactions, // <-- agregado
  ],
  partials: [Partials.Channel],
  makeCache: Options.cacheWithLimits({
    MessageManager: 25,
    GuildMemberManager: 200,
    UserManager: 200,
    ThreadManager: 0,
    ReactionManager: 50, // <-- antes estaba en 0
    PresenceManager: 0,
  }),
});

// ===================== CONFIGURACIÓN =====================

const GUILD_ID = "1211757600379772939";
const PREFIX_VIVIDO = "!vv2";
const CANAL_MINIJUEGOS_ID = "1577455379036766438";
const CANAL_MERCADITO_ID = "1577636664002740254";
const CANAL_CASINO_VIVIDOS_ID = "1577237496188637254";
const CANAL_EXTRA_PERFIL_ROBAR_ID = "1391624633417076777";

// ===================== CONFIGURACIÓN BOOSTER ROLES =====================

const BOOSTER_ROLE_ID = "1237946288805511300";
const PANEL_BOOSTER_CHANNEL_ID = "1583078608858259548";
const DEUDOR_ROLE_ID = "1585640341833388145";
const borradoresBooster = new Map();

function normalizarHexBooster(raw) {
  if (!raw) return null;
  const limpio = raw.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(limpio)) return null;
  return `#${limpio.toLowerCase()}`;
}

function esBooster(member) {
  if (!member) return false;
  return (
    member.roles.cache.has(BOOSTER_ROLE_ID) || Boolean(member.premiumSince)
  );
}

function crearEmbedPanelBooster() {
  return new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle("💎 Beneficio Booster — Tu Rol Custom")
    .setDescription(
      `Por mejorar el servidor (<@&${BOOSTER_ROLE_ID}>) tenés acceso a crear y manejar **tu propio rol exclusivo** en **La Vagancia**.\n\n` +
        `🎨 **Diseñar rol:** elegí el nombre y color en HEX (podés poner **2 colores** para armar degradado). Antes de guardarlo vas a ver una **vista previa**.\n` +
        `🌈 **Buscar color:** botón directo al selector de Google para copiar tu código HEX *(ej. \`#9b59b6\`)*.\n` +
        `😄 **Ícono / Emoji:** sumale un emoji a tu rol (solo mandámelo cuando te lo pida).\n` +
        `➕ **Dar / Quitar:** sumá o sacá a las personas que quieras (**sin límite**).\n` +
        `👥 **Miembros:** revisá la lista de todos los que tienen tu rol.\n` +
        `🗑️ **Borrar rol:** si ya no lo querés, lo eliminás con un clic.\n\n` +
        `⚠️ *Si dejás de boostear el servidor, el rol se borra automáticamente.*`
    )
    .setFooter({ text: "La Vagancia • Beneficios de Boosters" });
}

function crearBotonesPanelBooster() {
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("vg_booster_crear")
      .setLabel("Diseñar rol")
      .setEmoji("🎨")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("vg_booster_emoji")
      .setLabel("Ícono / Emoji")
      .setEmoji("😄")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setLabel("Buscar color")
      .setEmoji("🌈")
      .setStyle(ButtonStyle.Link)
      .setURL("https://www.google.com/search?q=color+picker"),
    new ButtonBuilder()
      .setCustomId("vg_booster_miembros")
      .setLabel("Miembros")
      .setEmoji("👥")
      .setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("vg_booster_add")
      .setLabel("Dar rol")
      .setEmoji("➕")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("vg_booster_remove")
      .setLabel("Quitar rol")
      .setEmoji("➖")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("vg_booster_delete")
      .setLabel("Borrar mi rol")
      .setEmoji("🗑️")
      .setStyle(ButtonStyle.Danger)
  );

  return [row1, row2];
}

async function obtenerRolBoosterDB(userId) {
  const { data, error } = await supabase
    .from("booster_roles_vg")
    .select("*")
    .eq("user_id", String(userId))
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function guardarRolBoosterDB(payload) {
  const { error } = await supabase.from("booster_roles_vg").upsert(payload);
  if (error) throw error;
}

async function borrarRolBoosterDB(userId) {
  await supabase
    .from("booster_roles_vg")
    .delete()
    .eq("user_id", String(userId));
}

async function verificarYLimpiarBoostersSinBoost(guild) {
  try {
    const { data: rows } = await supabase
      .from("booster_roles_vg")
      .select("user_id, role_id");
    if (!rows || !rows.length) return;

    for (const row of rows) {
      const member = await guild.members.fetch(row.user_id).catch(() => null);
      if (!member || !esBooster(member)) {
        const role = await guild.roles.fetch(row.role_id).catch(() => null);
        if (role) await role.delete("Usuario dejó de boostear").catch(() => {});
        await borrarRolBoosterDB(row.user_id);
      }
    }
  } catch (err) {
    console.error("❌ Error limpiando roles booster:", err);
  }
}

const CANALES_CASINO_VIVIDOS_IDS = new Set([
  CANAL_CASINO_VIVIDOS_ID,
  CANAL_MINIJUEGOS_ID,
]);

const CANALES_DIARIO_IDS = new Set([
  CANAL_CASINO_VIVIDOS_ID,
  CANAL_MINIJUEGOS_ID,
  CANAL_EXTRA_PERFIL_ROBAR_ID,
]);

const CANALES_PERFIL_Y_ROBAR_IDS = new Set([
  CANAL_CASINO_VIVIDOS_ID,
  CANAL_MINIJUEGOS_ID,
  CANAL_EXTRA_PERFIL_ROBAR_ID,
]);

const CANALES_MISIONES_VER_IDS = new Set([
  CANAL_CASINO_VIVIDOS_ID,
  CANAL_MINIJUEGOS_ID,
  CANAL_EXTRA_PERFIL_ROBAR_ID,
]);

// Opcional en .env: ADMIN_COIN_IDS=id1,id2 (siempre se permite al dueño de la guild)
const EXTRA_COIN_ADMINS = new Set(
  (process.env.ADMIN_COIN_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);

function puedeGestionarCoinsAdmin(interaction) {
  if (!interaction.guild) return false;
  if (interaction.user.id === interaction.guild.ownerId) return true;
  if (EXTRA_COIN_ADMINS.has(interaction.user.id)) return true;
  return false;
}

const COMANDOS_CASINO_Y_VIVIDOS = new Set([
  ".paloma",
  ".minas",
  ".blackjack",
  ".duelo",
  ".ruleta",
  ".slots",
  ".ppt",
  ".escaleras",
  ".ruletarusa",
  ".coinflip",
  ".rasca",
  ".laburo",
  ".diario",
  ".mision",
  ".misiones",
  ".topcoins",
  ".comprar",
  ".depositar",
  ".retirarcoins",
  ".robar",
]);

const CREAR_FILA_ROLE_ID = "1486959938038136912";
const LOG_CHANNEL_ID = "1486176116413825206";
const INTER_VIVIDOS_ROLE_ID = "1577211536731148370";
const STAFF_GLOBAL_FILAS_ROLE_ID = "1444250151861354596";
const NUEVO_STAFF_GLOBAL_ROLE_ID = "1568044931249999933";
const CATEGORIA_VIVIDOS_ID = "1577201484335161439";

const COINS_IMAGE_URL =
  "https://cdn.discordapp.com/attachments/1325274349619646505/1578268065530118174/coins.png?ex=6b13942d&is=6b1242ad&hm=be36348cdde284fa49f9ea0c26ac7d45a85aaabdbfdfefacad2b7d21288dc041&";

const TARRITO_IMAGE_URL =
  "https://cdn.discordapp.com/attachments/1325274349619646505/1578268047712583780/tarrito.png?ex=6b139429&is=6b1242a9&hm=848772c7c96768f8ffa9987a2b956a6f57819f6b2d698144dff56697a0d67bb9&";
const PRECIO_TARRITO = 200;
const CAPACIDAD_POR_TARRITO = 350;

const MERCADO_IMAGE_URL =
  "https://cdn.discordapp.com/attachments/1325274349619646505/1578268025679904859/mercado.png?ex=6b139424&is=6b1242a4&hm=cbcbbcdc35bcf9a8e506f47f43e32dae42056211318949922c586f9495e2715d&";

const EMOJI_TROFEO = "<a:c_trofeuTKF:1417262560805392455>";
const EMOJI_FILA = "<a:f_sparklegif:1374847805553639496>";

function extraerIdUsuario(rawArg) {
  if (!rawArg) return null;
  const match = rawArg.trim().match(/^<@!?(\d{15,22})>$|^(\d{15,22})$/);
  return match ? match[1] || match[2] : null;
}

// ===================== MEMORIA =====================

const estadosFilas = new Map();
const combatesActivos = new Map();
const sorteosRewards = new Map();
const sorteosCoins = new Map();
const duelosActivos = new Map();
const pptActivos = new Map();
const minasActivas = new Map();
const blackjackActivos = new Map();
const escalerasActivas = new Map();
const ruletasRusasActivas = new Map();
const palomasActivas = new Map();
const rascasActivas = new Map();

// COOLDOWN GLOBAL DE 30 SEGUNDOS Y LÍMITES DE APUESTA EN MINIJUEGOS
const COOLDOWN_MINIJUEGOS_MS = 30 * 1000;
const MIN_APUESTA_MINIJUEGOS = 10;
const MAX_APUESTA_MINIJUEGOS = 100000;

const cooldownMinijuegos = new Map();
const MINIJUEGOS_CON_COOLDOWN = new Set([
  ".paloma",
  ".minas",
  ".blackjack",
  ".duelo",
  ".ruleta",
  ".slots",
  ".ppt",
  ".escaleras",
  ".ruletarusa",
  ".coinflip",
  ".rasca",
]);

// COOLDOWN DE 6 HORAS PARA .LABURO Y 2 HORAS ENTRE MISIONES COMPLETADAS
const COOLDOWN_LABURO_MS = 6 * 60 * 60 * 1000;
const COOLDOWN_MISION_2H_MS = 2 * 60 * 60 * 1000;
const ultimoCobroMisionMs = new Map();

const LABUROS_VAGANCIA = [
  "Hiciste de intermediario en un 4v4 y cobraste",
  "Cuidaste la mesa en una sala de Vividos y te dieron",
  "Limpiaste los canales de voz de AFKs y ganaste",
  "Moderaste una fila picante sin bardo y te pagaron",
  "Armaste un equipo para la fila y te quedaste con",
];

// ===================== SISTEMA DE MISIONES DIARIAS (5 POR DÍA • 1 CADA 2H • +150 COINS) =====================

const PREMIO_MISION_COINS = 150;
const CANTIDAD_MISIONES_DIA = 5;

const CATALOGO_MISIONES = [
  { tipo: "bj_win", titulo: "🃏 Ganá 1 partida de Blackjack", objetivo: 1 },
  { tipo: "bj_play", titulo: "🂡 Jugá 2 manos de Blackjack", objetivo: 2 },
  { tipo: "paloma_play", titulo: "🕊️ Jugá 2 partidas de La Paloma", objetivo: 2 },
  { tipo: "paloma_win", titulo: "🕊️ Cobrá 1 partida de La Paloma", objetivo: 1 },
  { tipo: "minas_win", titulo: "💣 Ganá 1 partida de Minas", objetivo: 1 },
  { tipo: "minas_play", titulo: "💣 Jugá 2 partidas de Minas", objetivo: 2 },
  { tipo: "escaleras_win", titulo: "🪜 Cobrá 1 partida de Escaleras", objetivo: 1 },
  { tipo: "ruleta_play", titulo: "🎡 Jugá 2 tiros en la Ruleta", objetivo: 2 },
  { tipo: "slots_play", titulo: "🎰 Tirá 2 veces en Slots", objetivo: 2 },
  { tipo: "rasca_play", titulo: "🎫 Jugá 2 cartones de Rasca y Gana", objetivo: 2 },
  { tipo: "duelo_play", titulo: "🪙 Jugá 1 duelo Cara o Cruz", objetivo: 1 },
  { tipo: "ppt_play", titulo: "✂️ Jugá 1 partida de PPT", objetivo: 1 },
  { tipo: "coinflip_play", titulo: "🪙 Jugá 2 tiros de Coinflip", objetivo: 2 },
  { tipo: "vivido_apostar", titulo: "🪙 Apostá en 1 sala de Vivido", objetivo: 1 },
];

function obtenerFechaHoyAR() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

function sortearMisionesDiarias(cantidad = CANTIDAD_MISIONES_DIA) {
  const pool = [...CATALOGO_MISIONES];
  const seleccionadas = [];
  const total = Math.min(cantidad, pool.length);

  for (let i = 0; i < total; i++) {
    const idx = randomInt(0, pool.length);
    const [base] = pool.splice(idx, 1);
    seleccionadas.push({
      id: i + 1,
      tipo: base.tipo,
      progreso: 0,
      objetivo: base.objetivo,
      reclamada: false,
    });
  }

  return seleccionadas;
}

function hidratarMisiones(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((m, i) => {
    const def =
      CATALOGO_MISIONES.find((item) => item.tipo === m.tipo) ||
      CATALOGO_MISIONES[0];
    return {
      id: Number(m.id || i + 1),
      tipo: m.tipo || def.tipo,
      titulo: def.titulo,
      progreso: Number(m.progreso || 0),
      objetivo: Number(m.objetivo || def.objetivo),
      reclamada: Boolean(m.reclamada),
    };
  });
}

async function obtenerMisionesHoy(userId) {
  const hoy = obtenerFechaHoyAR();

  const { data, error } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .select("mision_fecha, misiones_json, ultimo_cobro_mision_ms")
      .eq("discord_id", String(userId))
      .maybeSingle()
  );

  if (error) throw error;

  const dbUltimoCobroMs = Number(data?.ultimo_cobro_mision_ms || 0);
  const memUltimoCobroMs = Number(ultimoCobroMisionMs.get(String(userId)) || 0);
  const ultimoCobroMs = Math.max(dbUltimoCobroMs, memUltimoCobroMs);
  if (ultimoCobroMs > 0) {
    ultimoCobroMisionMs.set(String(userId), ultimoCobroMs);
  }

  if (
    data &&
    data.mision_fecha === hoy &&
    Array.isArray(data.misiones_json) &&
    data.misiones_json.length > 0
  ) {
    return {
      fecha: hoy,
      misiones: hidratarMisiones(data.misiones_json),
      ultimoCobroMs,
    };
  }

  const nuevasBase = sortearMisionesDiarias(CANTIDAD_MISIONES_DIA);

  await conReintentoSupabase(() =>
    supabase.from("vividos_usuarios").upsert({
      discord_id: String(userId),
      mision_fecha: hoy,
      misiones_json: nuevasBase,
    })
  );

  return {
    fecha: hoy,
    misiones: hidratarMisiones(nuevasBase),
    ultimoCobroMs,
  };
}

function obtenerCooldownMision2hRestante(ultimoCobroMs, ahora = Date.now()) {
  if (!ultimoCobroMs || ultimoCobroMs <= 0) return null;
  const restanteMs = ultimoCobroMs + COOLDOWN_MISION_2H_MS - ahora;
  return restanteMs > 0 ? formatearTiempoRestante(restanteMs) : null;
}

async function notificarRecompensaMision(
  canal,
  userId,
  titulosCobradas,
  ganadoCoins,
  nuevoSaldo = null
) {
  if (!canal || !titulosCobradas.length) return;
  const listaTitulos = titulosCobradas.map((t) => `**${t}**`).join(", ");
  const saldoLine =
    nuevoSaldo !== null && nuevoSaldo !== undefined
      ? `\n💰 **Saldo actual:** **${Number(nuevoSaldo).toLocaleString("es-AR")} coins**`
      : "";
  const cooldownLine = `\n⏳ **Próxima misión disponible para completar/cobrar:** en **2h**.`;

  await canal
    .send({
      content:
        `🎁 <@${userId}> completó ${listaTitulos} y recibió **+${ganadoCoins.toLocaleString("es-AR")} coins**!${saldoLine}${cooldownLine}`,
    })
    .catch(() => {});
}

async function avanzarProgresoMision(
  userId,
  tipoAccion,
  incremento = 1,
  canalNotificacion = null
) {
  try {
    const ahora = Date.now();
    const hoy = obtenerFechaHoyAR();
    const { data, error } = await supabase
      .from("vividos_usuarios")
      .select("mision_fecha, misiones_json, ultimo_cobro_mision_ms")
      .eq("discord_id", String(userId))
      .maybeSingle();

    if (error || !data) return;
    if (data.mision_fecha !== hoy || !Array.isArray(data.misiones_json)) return;

    const ultimoCobro = Math.max(
      Number(data.ultimo_cobro_mision_ms || 0),
      Number(ultimoCobroMisionMs.get(String(userId)) || 0)
    );
    if (ultimoCobro > 0 && ahora - ultimoCobro < COOLDOWN_MISION_2H_MS) {
      return;
    }

    let huboCambio = false;
    let completadaYCobrada = null;

    const actualizada = data.misiones_json.map((m) => {
      if (completadaYCobrada) return m;
      if (m.tipo !== tipoAccion || m.reclamada) return m;
      const objetivo = Number(m.objetivo || 1);
      const actual = Number(m.progreso || 0);
      if (actual >= objetivo) return m;

      huboCambio = true;
      const nuevoProgreso = Math.min(objetivo, actual + incremento);

      if (nuevoProgreso >= objetivo) {
        const def = CATALOGO_MISIONES.find((item) => item.tipo === m.tipo);
        completadaYCobrada = def?.titulo || m.tipo;
        return {
          ...m,
          progreso: objetivo,
          reclamada: true,
        };
      }

      return {
        ...m,
        progreso: nuevoProgreso,
      };
    });

    if (!huboCambio) return;

    const updatePayload = { misiones_json: actualizada };
    if (completadaYCobrada) {
      updatePayload.ultimo_cobro_mision_ms = ahora;
    }

    await supabase
      .from("vividos_usuarios")
      .update(updatePayload)
      .eq("discord_id", String(userId));

    if (completadaYCobrada) {
      ultimoCobroMisionMs.set(String(userId), ahora);
      let nuevoSaldo = null;
      try {
        nuevoSaldo = await modificarCoinsVividos(userId, PREMIO_MISION_COINS);
      } catch (errPago) {
        console.error("Error acreditando recompensa automática de misión:", errPago);
      }
      await notificarRecompensaMision(
        canalNotificacion,
        userId,
        [completadaYCobrada],
        PREMIO_MISION_COINS,
        nuevoSaldo
      );
    }
  } catch (err) {
    console.error("Error avanzando progreso de misiones:", err);
  }
}

// ===================== ÍTEMS DEL MERCADITO =====================

const ITEMS_MERCADO = [
  {
    id: 1,
    emoji: "🛡️",
    labelBoton: "1. Escudo 24h",
    nombre: "🛡️ Escudo Anti-Robo (24h)",
    precio: 500,
    descripcion:
      "Bloquea cualquier intento de `.robar` contra vos durante 24 horas.",
  },
  {
    id: 2,
    emoji: "📈",
    labelBoton: "2. Diario x3 (7d)",
    nombre: "📈 Multiplicador x3 en .diario (7 días)",
    precio: 550,
    descripcion:
      "Cobrás 90 coins por día en `.diario` en vez de 30 durante 7 días.",
  },
  {
    id: 3,
    emoji: "🎯",
    labelBoton: "3. Booster Slots",
    nombre: "🎯 Booster de Slots / Dados (1 uso)",
    precio: 850,
    descripcion:
      "Próxima tirada en `.slots`: +25% si ganás o 50% de reintegro si perdés (tope 1.000).",
  },
  {
    id: 4,
    emoji: "🫙",
    labelBoton: "4. Tarrito XL (+500)",
    nombre: "🫙 Tarrito XL (+500 de capacidad)",
    precio: 900,
    descripcion:
      "Suma +500 coins permanentes a tu capacidad protegida en tarritos.",
  },
  {
    id: 5,
    emoji: "🎟️",
    labelBoton: "5. Cashback 50%",
    nombre: "🎟️ Seguro Cashback 50% (1 uso)",
    precio: 1000,
    descripcion:
      "Te devuelve automáticamente el 50% si perdés tu próxima apuesta (tope 1.500 coins).",
  },
  {
    id: 6,
    emoji: "🧹",
    labelBoton: "6. Reset Robo",
    nombre: "🧹 Reset Cooldown de Robo (1 uso)",
    precio: 1200,
    descripcion:
      "Limpia al instante el tiempo de espera de `.robar` para volver a robar ya.",
  },
];

function crearEmbedMercadito() {
  const lista = ITEMS_MERCADO.map(
    (item) =>
      `**${item.nombre}** — 🪙 **${item.precio.toLocaleString("es-AR")} coins**\n` +
      `┗ *${item.descripcion}*`
  ).join("\n\n");

  return new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle("🛒 MERCADITO DE VIVIDOS — LA VAGANCIA")
    .setDescription(
      `Tocá un botón para canjear tus coins al instante.\n\n` + `${lista}`
    )
    .setThumbnail(MERCADO_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • Mercadito Oficial" });
}

function botonesMercadito() {
  const fila1 = new ActionRowBuilder().addComponents(
    ITEMS_MERCADO.slice(0, 3).map((item) =>
      new ButtonBuilder()
        .setCustomId(`mercado_item_${item.id}`)
        .setLabel(item.labelBoton)
        .setEmoji(item.emoji)
        .setStyle(ButtonStyle.Primary)
    )
  );

  const fila2 = new ActionRowBuilder().addComponents(
    ITEMS_MERCADO.slice(3, 6).map((item) =>
      new ButtonBuilder()
        .setCustomId(`mercado_item_${item.id}`)
        .setLabel(item.labelBoton)
        .setEmoji(item.emoji)
        .setStyle(ButtonStyle.Secondary)
    )
  );

  return [fila1, fila2];
}

// ===================== HELPERS SUPABASE, PERSISTENCIA Y VIVIDOS =====================

async function conReintentoSupabase(fn, intentos = 3, delayMs = 400) {
  let ultimoError;
  for (let i = 0; i < intentos; i++) {
    try {
      return await fn();
    } catch (err) {
      ultimoError = err;
      if (i < intentos - 1) {
        await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
      }
    }
  }
  throw ultimoError;
}

function normalizarSaldoRpc(data, fallbackUserId) {
  if (typeof data === "number" && !Number.isNaN(data)) return data;
  if (
    typeof data === "string" &&
    data.trim() !== "" &&
    !Number.isNaN(Number(data))
  ) {
    return Number(data);
  }
  if (data && typeof data === "object") {
    const val =
      data.nuevo_saldo ?? data.coins ?? data.saldo ?? data.result ?? null;
    if (val !== null && val !== undefined && !Number.isNaN(Number(val))) {
      return Number(val);
    }
  }
  return fallbackUserId ? obtenerSaldoVividos(fallbackUserId) : 0;
}

async function obtenerSaldoVividos(userId) {
  const { data, error } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .select("coins")
      .eq("discord_id", userId)
      .maybeSingle()
  );

  if (error) throw error;
  return Number(data?.coins || 0);
}

async function obtenerDatosTarritoVividos(userId) {
  const { data, error } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .select("coins, tarritos, coins_tarrito, capacidad_extra_tarrito")
      .eq("discord_id", userId)
      .maybeSingle()
  );

  if (error) throw error;

  const tarritos = Number(data?.tarritos || 0);
  const coinsTarrito = Number(data?.coins_tarrito || 0);
  const capacidadExtra = Number(data?.capacidad_extra_tarrito || 0);
  const capacidadMaxima = tarritos * CAPACIDAD_POR_TARRITO + capacidadExtra;

  return {
    coins: Number(data?.coins || 0),
    tarritos,
    coinsTarrito,
    capacidadExtra,
    capacidadMaxima,
    espacioDisponible: Math.max(0, capacidadMaxima - coinsTarrito),
  };
}

async function modificarCoinsVividos(userId, delta) {
  const { data, error } = await conReintentoSupabase(() =>
    supabase.rpc("vividos_modificar_coins", {
      p_user_id: String(userId),
      p_cantidad: Number(delta),
    })
  );

  if (error) throw error;
  return await normalizarSaldoRpc(data, userId);
}

async function registrarResultadoVividos(userId, gano) {
  const { data: actual } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .select("victorias, derrotas")
      .eq("discord_id", userId)
      .maybeSingle()
  );

  const victorias = Number(actual?.victorias || 0) + (gano ? 1 : 0);
  const derrotas = Number(actual?.derrotas || 0) + (gano ? 0 : 1);
  const total = victorias + derrotas;
  const winrate = total > 0 ? Math.round((victorias / total) * 100) : 0;

  await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .update({
        victorias,
        derrotas,
        winrate,
      })
      .eq("discord_id", userId)
  );
}

async function obtenerEstadoItemsUsuario(userId) {
  const { data, error } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .select(
        "ultimo_laburo_ms, ultimo_robo_ms, escudo_robo_hasta_ms, diario_x3_hasta_ms, booster_slots, cashback_50"
      )
      .eq("discord_id", userId)
      .maybeSingle()
  );

  if (error) throw error;

  return {
    ultimoLaburoMs: Number(data?.ultimo_laburo_ms || 0),
    ultimoRoboMs: Number(data?.ultimo_robo_ms || 0),
    escudoRoboHastaMs: Number(data?.escudo_robo_hasta_ms || 0),
    diarioX3HastaMs: Number(data?.diario_x3_hasta_ms || 0),
    boosterSlots: Boolean(data?.booster_slots),
    cashback50: Boolean(data?.cashback_50),
  };
}

async function actualizarEstadoUsuarioDB(userId, campos) {
  const { error } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_usuarios")
      .update(campos)
      .eq("discord_id", String(userId))
  );
  if (error) throw error;
}

async function aplicarCashbackSiTiene(userId, apuesta) {
  const estado = await obtenerEstadoItemsUsuario(userId);
  if (!estado.cashback50) return 0;

  await actualizarEstadoUsuarioDB(userId, { cashback_50: false });

  const reintegro = Math.min(Math.floor(apuesta * 0.5), 1500);
  if (reintegro > 0) {
    await modificarCoinsVividos(userId, reintegro);
  }
  return reintegro;
}

function calcularTotalesVivido(combate) {
  const aportes = combate.aportes || {};
  let pozo1 = 0;
  let pozo2 = 0;

  for (const id of combate.equipoA) {
    pozo1 += Number(aportes[id] || 0);
  }
  for (const id of combate.equipoB) {
    pozo2 += Number(aportes[id] || 0);
  }

  return {
    pozo1,
    pozo2,
    pozoTotal: pozo1 + pozo2,
  };
}

function obtenerRequeridosConfirmarVivido(combate) {
  const todos = [...combate.equipoA, ...combate.equipoB];
  return todos.filter((id) => Number(combate.aportes?.[id] || 0) > 0);
}

function limpiarConfirmacionesVivido(combate) {
  if (!combate.confirmados) {
    combate.confirmados = new Set();
  } else {
    combate.confirmados.clear();
  }
}

async function guardarSalaVividoDB(canalId, combate) {
  const payload = {
    canal_id: String(canalId),
    mensaje_combate_id: combate.mensajeCombateId || null,
    equipo_a: combate.equipoA,
    equipo_b: combate.equipoB,
    aportes: combate.aportes || {},
    confirmados: [...(combate.confirmados || [])],
    estado_vivido: combate.estadoVivido || "APORTES",
    creado_en_ms: combate.creadoEn || Date.now(),
  };

  const { error } = await conReintentoSupabase(() =>
    supabase.from("vividos_salas_activas").upsert(payload)
  );
  if (error) {
    console.error("Error guardando sala vivido en DB:", error);
  }
}

async function obtenerCombateVivido(canalId) {
  const enMemoria = combatesActivos.get(canalId);
  if (enMemoria) return enMemoria;

  const { data, error } = await conReintentoSupabase(() =>
    supabase
      .from("vividos_salas_activas")
      .select("*")
      .eq("canal_id", String(canalId))
      .maybeSingle()
  );

  if (error || !data) return null;

  const equipoA = Array.isArray(data.equipo_a) ? data.equipo_a : [];
  const equipoB = Array.isArray(data.equipo_b) ? data.equipo_b : [];

  const reconstruido = {
    equipoA,
    equipoB,
    jugadorA: equipoA[0] || null,
    jugadorB: equipoB[0] || null,
    creadoEn: Number(data.creado_en_ms || Date.now()),
    mensajeCombateId: data.mensaje_combate_id || null,
    esVivido: true,
    estadoVivido: data.estado_vivido || "APORTES",
    aportes:
      data.aportes && typeof data.aportes === "object" ? data.aportes : {},
    confirmados: new Set(
      Array.isArray(data.confirmados) ? data.confirmados : []
    ),
    pozoTotal: 0,
  };
  reconstruido.pozoTotal = calcularTotalesVivido(reconstruido).pozoTotal;

  combatesActivos.set(canalId, reconstruido);
  return reconstruido;
}

async function borrarSalaVividoDB(canalId) {
  await conReintentoSupabase(() =>
    supabase
      .from("vividos_salas_activas")
      .delete()
      .eq("canal_id", String(canalId))
  ).catch((err) => console.error("Error borrando sala vivido en DB:", err));
}

function formatearTiempoRestante(msRestantes) {
  const totalSeg = Math.max(1, Math.ceil(msRestantes / 1000));
  const horas = Math.floor(totalSeg / 3600);
  const minutos = Math.floor((totalSeg % 3600) / 60);
  const segundos = totalSeg % 60;

  const partes = [];
  if (horas > 0) partes.push(`${horas}h`);
  if (minutos > 0) partes.push(`${minutos}m`);
  if (horas === 0 && segundos > 0) partes.push(`${segundos}s`);
  return partes.join(" ");
}

function obtenerCooldownMinijuegoRestante(userId) {
  const ahora = Date.now();
  const ultimo = cooldownMinijuegos.get(userId) || 0;
  const restanteMs = ultimo + COOLDOWN_MINIJUEGOS_MS - ahora;
  return restanteMs > 0 ? formatearTiempoRestante(restanteMs) : null;
}

function registrarCooldownMinijuego(userId) {
  cooldownMinijuegos.set(userId, Date.now());
}

function resolverGanadorPpt(jugadaA, jugadaB) {
  if (jugadaA === jugadaB) return "empate";
  if (
    (jugadaA === "piedra" && jugadaB === "tijera") ||
    (jugadaA === "papel" && jugadaB === "piedra") ||
    (jugadaA === "tijera" && jugadaB === "papel")
  ) {
    return "A";
  }
  return "B";
}

function etiquetaPpt(jugada) {
  if (jugada === "piedra") return "🪨 Piedra";
  if (jugada === "papel") return "📄 Papel";
  if (jugada === "tijera") return "✂️ Tijera";
  return jugada;
}

function tieneEtiquetaServidor(user, member, guildId) {
  const tagData = user?.primaryGuild || user?.clan;
  if (tagData) {
    const mismoServidor = String(tagData.identityGuildId) === String(guildId);
    const activa = tagData.identityEnabled !== false;
    if (mismoServidor && activa) return true;
  }

  const nombreVisible = `${member?.displayName || ""} ${user?.globalName || ""} ${user?.username || ""}`;
  return /(^|[\s\[\(\|•·\-_])vg($|[\s\]\)\|•·\-_])/i.test(nombreVisible);
}

// ===================== EMBEDS Y CONTROLES FILA / SALA DE VIVIDOS =====================

function crearEmbedFilaVividos(data = { f1: [], f2: [], f3: [] }) {
  const formatearSlot = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return "*Esperando rival...*";
    if (arr.length === 1) return `<@${arr[0]}> *(1/2 - esperando rival)*`;
    return `<@${arr[0]}> vs <@${arr[1]}>`;
  };

  return new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle(`${EMOJI_TROFEO} | FILA DE VIVIDOS`)
    .setDescription(
      `**Formato:** Vivido (Coins) 🪙

${EMOJI_FILA} **Fila 1:** ${formatearSlot(data.f1)}
${EMOJI_FILA} **Fila 2:** ${formatearSlot(data.f2)}
${EMOJI_FILA} **Fila 3:** ${formatearSlot(data.f3)}`
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • SISTEMA DE VIVIDOS" });
}

function estaEnAlgunaFila(userId) {
  for (const [, f] of estadosFilas) {
    if (
      (Array.isArray(f.f1) && f.f1.includes(userId)) ||
      (Array.isArray(f.f2) && f.f2.includes(userId)) ||
      (Array.isArray(f.f3) && f.f3.includes(userId))
    ) {
      return true;
    }
  }
  return false;
}

function botonesTripleFila() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("btn_f1")
      .setLabel("Fila 1")
      .setEmoji("✅")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("btn_f2")
      .setLabel("Fila 2")
      .setEmoji("✅")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("btn_f3")
      .setLabel("Fila 3")
      .setEmoji("✅")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("salir_fila")
      .setLabel("Salir")
      .setEmoji("✖️")
      .setStyle(ButtonStyle.Danger)
  );
}

function crearEmbedCombateVivido(combate) {
  const equipoA = combate.equipoA;
  const equipoB = combate.equipoB;
  const aportes = combate.aportes || {};
  const confirmados = combate.confirmados || new Set();
  const { pozo1, pozo2, pozoTotal } = calcularTotalesVivido(combate);
  const enCurso = combate.estadoVivido === "EN_CURSO";

  const requeridos = obtenerRequeridosConfirmarVivido(combate);
  const cantConfirmados = requeridos.filter((id) => confirmados.has(id)).length;

  const formatearJugador = (id, index) => {
    const corona = index === 0 ? "👑" : "👤";
    const monto = Number(aportes[id] || 0);
    if (monto <= 0) {
      return `${corona} <@${id}> — *0 coins (sin aportar)*`;
    }
    const estadoConf = enCurso
      ? "🔒"
      : confirmados.has(id)
      ? "✅ Confirmado"
      : "⏳ Pendiente";
    return `${corona} <@${id}> — 🪙 **${monto.toLocaleString("es-AR")} coins** (${estadoConf})`;
  };

  const listaA = equipoA.map(formatearJugador).join("\n");
  const listaB = equipoB.map(formatearJugador).join("\n");

  const estadoTexto = enCurso
    ? "⚔️ **EN CURSO — POZO BLOQUEADO**"
    : `⏳ **APORTES ABIERTOS — CONFIRMACIONES (${cantConfirmados}/${requeridos.length})**`;

  const instruccionesTexto = enCurso
    ? "🔒 *Todos los jugadores confirmaron el pozo. Cuando termine la partida, el intermediario marca al equipo ganador.*"
    : "📌 **¿Cómo jugar?**\n" +
      "1. Cada jugador que participe escribe **`.apostar <monto>`** (ej: `.apostar 250`) para poner sus coins.\n" +
      "2. Cuando estén conformes con los pozos, **todos los que apostaron** aprietan **✅ Confirmar Pozo**.\n" +
      "3. Apenas confirmen todos, el pozo se cierra solo y arranca la partida *(si alguien cambia su apuesta con `.apostar` o `.retirar`, las confirmaciones se reinician)*.";

  return new EmbedBuilder()
    .setColor(enCurso ? 0x2ecc71 : 0x9b59b6)
    .setTitle("🪙 COMBATE DE VIVIDO INICIADO")
    .setDescription(
      `${estadoTexto}

━━━━━━━━━━━━━━━━━━

🔴 **EQUIPO 1** • Total aportado: **${pozo1.toLocaleString("es-AR")} coins**
${listaA}
- 👥 Compañeros: **${equipoA.length - 1}/3**

━━━━━━━━━━━━━━━━━━

🔵 **EQUIPO 2** • Total aportado: **${pozo2.toLocaleString("es-AR")} coins**
${listaB}
- 👥 Compañeros: **${equipoB.length - 1}/3**

━━━━━━━━━━━━━━━━━━

🏦 **Pozo Total Retenido:** **${pozoTotal.toLocaleString("es-AR")} coins**

${instruccionesTexto}`
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({
      text: "VAGANCIA • Sistema de Vividos (Confirmación entre jugadores)",
    });
}

function componentesVivido(combate) {
  const enCurso = combate?.estadoVivido === "EN_CURSO";
  const requeridos = obtenerRequeridosConfirmarVivido(combate);
  const confirmados = combate?.confirmados || new Set();
  const cantConfirmados = requeridos.filter((id) => confirmados.has(id)).length;

  const labelConfirmar = enCurso
    ? "Pozo Cerrado (En Curso)"
    : `Confirmar Pozo (${cantConfirmados}/${requeridos.length})`;

  const rowJugadores = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("agregar_companero")
      .setLabel("AGREGAR COMPAÑERO")
      .setEmoji("👥")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(enCurso),

    new ButtonBuilder()
      .setCustomId("vivido_confirmar_pozo")
      .setLabel(labelConfirmar)
      .setEmoji(enCurso ? "🔒" : "✅")
      .setStyle(ButtonStyle.Success)
      .setDisabled(enCurso)
  );

  const rowAdmin = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("vivido_gana_1")
      .setLabel("🏆 Ganó Equipo 1")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("vivido_gana_2")
      .setLabel("🏆 Ganó Equipo 2")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("vivido_cancelar")
      .setLabel("❌ Cancelar / Reembolsar")
      .setStyle(ButtonStyle.Danger)
  );

  return [rowJugadores, rowAdmin];
}

function selectorCompanero() {
  return new ActionRowBuilder().addComponents(
    new UserSelectMenuBuilder()
      .setCustomId("seleccionar_companero")
      .setPlaceholder("Selecciona a tu compañero")
      .setMinValues(1)
      .setMaxValues(1)
  );
}

async function cerrarSalaVivido(canalDestino, usuario) {
  if (!canalDestino?.guild) return;
  const logChannel = canalDestino.guild.channels.cache.get(LOG_CHANNEL_ID);

  if (logChannel) {
    const embedLog = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle("📜 Registro de Sala de Vivido Cerrada")
      .addFields(
        { name: "Canal", value: `\`${canalDestino.name}\``, inline: true },
        { name: "Cerrado por", value: `<@${usuario.id}>`, inline: true }
      )
      .setDescription("*Sala cerrada.*");

    await logChannel
      .send({ embeds: [embedLog] })
      .catch((e) => console.error("⚠️ Error enviando el log:", e));
  }

  combatesActivos.delete(canalDestino.id);
  await borrarSalaVividoDB(canalDestino.id);

  await canalDestino.delete().catch((err) => {
    if (!esErrorDiscordIgnorable(err)) console.error(err);
  });
}

// ===================== HELPERS RASCA Y GANA (.RASCA) =====================

const SIMBOLOS_RASCA = [
  { emoji: "👑", mult: 6, nombre: "Corona" },
  { emoji: "💎", mult: 4, nombre: "Diamante" },
  { emoji: "🪙", mult: 2.5, nombre: "Moneda" },
  { emoji: "🍀", mult: 1.8, nombre: "Trébol" },
  { emoji: "💀", mult: 0, nombre: "Calavera" },
];

function generarTableroRasca() {
  const pool = ["💀", "💀", "💀"];
  const premios = ["👑", "💎", "🪙", "🍀"];
  while (pool.length < 9) {
    pool.push(premios[randomInt(0, premios.length)]);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function crearEmbedRasca(partida, estado = "ACTIVA", textoExtra = "") {
  const conteo = {};
  for (const idx of partida.descubiertas) {
    const sim = partida.tablero[idx];
    conteo[sim] = (conteo[sim] || 0) + 1;
  }

  const resumenDescubiertos = SIMBOLOS_RASCA.map((s) => {
    const cant = conteo[s.emoji] || 0;
    const etiquetaMult = s.mult > 0 ? `**x${s.mult}**` : "**Pierde**";
    return `${s.emoji} ${etiquetaMult} (${cant}/3)`;
  }).join("  •  ");

  let color = 0x9b59b6;
  let titulo = "🎫 RASCA Y GANA — VIVIDOS";
  if (estado === "GANO") {
    color = 0x2ecc71;
    titulo = "🏆 RASCA Y GANA — ¡PREMIO!";
  } else if (estado === "PERDIO") {
    color = 0xe74c3c;
    titulo = "💀 RASCA Y GANA — ¡3 CALAVERAS!";
  } else if (estado === "EXPIRADA") {
    color = 0x95a5a6;
    titulo = "⌛ RASCA Y GANA — TIEMPO AGOTADO";
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(titulo)
    .setDescription(
      `👤 **Jugador:** <@${partida.userId}>\n` +
        `💵 **Apuesta:** **${partida.monto.toLocaleString("es-AR")} coins**\n\n` +
        `🎯 **Juntá 3 iguales para ganar (3x 💀 perdés):**\n` +
        `${resumenDescubiertos}` +
        (textoExtra ? `\n\n${textoExtra}` : "")
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • Minijuegos de Vividos (3x3)" });
}

function componentesRasca(partida, revelarTodo = false) {
  const filas = [];
  for (let fila = 0; fila < 3; fila++) {
    const row = new ActionRowBuilder();
    for (let col = 0; col < 3; col++) {
      const idx = fila * 3 + col;
      const yaRaspada = partida.descubiertas.includes(idx);
      const simbolo = partida.tablero[idx];

      let emoji = "❓";
      let style = ButtonStyle.Secondary;

      if (yaRaspada || revelarTodo) {
        emoji = simbolo;
        if (simbolo === "💀") {
          style = ButtonStyle.Danger;
        } else if (yaRaspada) {
          style = ButtonStyle.Success;
        }
      }

      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`rasca_casilla_${idx}`)
          .setLabel(`${idx + 1}`)
          .setEmoji(emoji)
          .setStyle(style)
          .setDisabled(revelarTodo || yaRaspada)
      );
    }
    filas.push(row);
  }
  return filas;
}

// ===================== HELPERS LA PALOMA (.PALOMA) =====================

const TOTAL_TRAMOS_PALOMA = 12;
const MULTIPLICADORES_PALOMA = [
  1, 1.18, 1.38, 1.62, 1.9, 2.25, 2.68, 3.2, 3.85, 4.65, 5.65, 6.9, 8.4,
];

function calcularCobroPaloma(monto, tramosCompletados) {
  if (tramosCompletados <= 0) return 0;
  const mult =
    MULTIPLICADORES_PALOMA[
      Math.min(tramosCompletados, MULTIPLICADORES_PALOMA.length - 1)
    ] || 1;
  return Math.max(1, Math.round(monto * mult));
}

function construirTiraPaloma(partida, estado = "ACTIVA") {
  const casillas = [];
  for (let i = 1; i <= TOTAL_TRAMOS_PALOMA; i++) {
    if (i <= partida.tramoActual) {
      casillas.push("🟩");
    } else if (estado === "PERDIO" && i === partida.tramoActual + 1) {
      casillas.push("💥");
    } else {
      casillas.push("⬜");
    }
  }
  return casillas.join("");
}

function crearEmbedPaloma(
  partida,
  estado = "ACTIVA",
  encabezadoAccion = "",
  saldoActual = null
) {
  const cobroActual = calcularCobroPaloma(partida.monto, partida.tramoActual);
  const cobroMaximo = calcularCobroPaloma(
    partida.monto,
    TOTAL_TRAMOS_PALOMA
  );
  const tira = construirTiraPaloma(partida, estado);

  let color = 0xe74c3c;
  let titulo = "🕊️ Paloma • Carril";

  if (estado === "COBRADO") {
    color = 0x2ecc71;
    titulo = "🕊️ Paloma • Cobrado";
  } else if (estado === "PERDIO") {
    color = 0xe74c3c;
    titulo = "🕊️ Paloma • Carril";
  } else if (estado === "EXPIRADA") {
    color = 0x95a5a6;
    titulo = "🕊️ Paloma • Tiempo agotado";
  } else {
    color = 0x9b59b6;
  }

  const lineas = [];
  if (encabezadoAccion) {
    lineas.push(encabezadoAccion);
  }
  lineas.push(`Apuesta: **${partida.monto.toLocaleString("es-AR")}** 🪙`);
  lineas.push("");
  lineas.push(tira);
  lineas.push("");

  if (estado === "PERDIO") {
    const tramosRestantes = TOTAL_TRAMOS_PALOMA - partida.tramoActual;
    lineas.push(`💸 Perdiste **${partida.monto.toLocaleString("es-AR")}** 🪙.`);
    lineas.push(
      `😫 Los **${tramosRestantes}** tramos restantes habrían pagado hasta **${cobroMaximo.toLocaleString("es-AR")}** 🪙.`
    );
  } else if (estado === "COBRADO") {
    lineas.push(
      `💰 Retiraste **+${cobroActual.toLocaleString("es-AR")}** 🪙 (Tramo **${partida.tramoActual}/${TOTAL_TRAMOS_PALOMA}**).`
    );
  } else {
    lineas.push(
      `📈 Tramo: **${partida.tramoActual}/${TOTAL_TRAMOS_PALOMA}** • Cobro actual: **${cobroActual.toLocaleString("es-AR")}** 🪙`
    );
  }

  if (saldoActual !== null && saldoActual !== undefined) {
    lineas.push(`🪙 Saldo: **${Number(saldoActual).toLocaleString("es-AR")}** 🪙`);
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(titulo)
    .setDescription(lineas.join("\n"))
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • La Paloma" });
}

function componentesPaloma(partida, bloquearTodo = false) {
  const cobroActual = calcularCobroPaloma(partida.monto, partida.tramoActual);
  const sinTramos = partida.tramoActual <= 0;
  const completo = partida.tramoActual >= TOTAL_TRAMOS_PALOMA;

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("paloma_avanzar")
        .setLabel("Avanzar")
        .setEmoji("🕊️")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(bloquearTodo || completo),

      new ButtonBuilder()
        .setCustomId("paloma_retirar")
        .setLabel(
          sinTramos
            ? "Retirar"
            : `Retirar (${cobroActual.toLocaleString("es-AR")})`
        )
        .setEmoji("💰")
        .setStyle(ButtonStyle.Success)
        .setDisabled(bloquearTodo || sinTramos)
    ),
  ];
}

// ===================== HELPERS ESCALERAS (.ESCALERAS) =====================

const TOTAL_PISOS_ESCALERA = 5;
const PUERTAS_POR_PISO = 3;
const MULTIPLICADORES_ESCALERA = [1, 1.35, 1.85, 2.55, 3.6, 5.2];

function crearEmbedEscaleras(partida, estado = "ACTIVA", textoExtra = "") {
  const pisoActual = partida.pisoActual;
  const multActual = MULTIPLICADORES_ESCALERA[pisoActual] || 1;
  const cobroActual =
    pisoActual > 0 ? Math.max(1, Math.round(partida.monto * multActual)) : 0;

  const escaleraVisual = [];
  for (let p = TOTAL_PISOS_ESCALERA; p >= 1; p--) {
    const multPiso = MULTIPLICADORES_ESCALERA[p];
    if (p < pisoActual) {
      escaleraVisual.push(`✅ Piso ${p} — *Superado* (**x${multPiso}**)`);
    } else if (p === pisoActual) {
      escaleraVisual.push(`🧗 Piso ${p} — *Estás acá* (**x${multPiso}**)`);
    } else if (estado === "ACTIVA" && p === pisoActual + 1) {
      escaleraVisual.push(`🎯 Piso ${p} — *Siguiente* (**x${multPiso}**)`);
    } else {
      escaleraVisual.push(`⬜ Piso ${p} — (**x${multPiso}**)`);
    }
  }

  let color = 0x9b59b6;
  let titulo = "🪜 ESCALERAS — VIVIDOS";
  if (estado === "COBRADO") {
    color = 0x2ecc71;
    titulo = "💰 ESCALERAS — COBRO REALIZADO";
  } else if (estado === "CAYO") {
    color = 0xe74c3c;
    titulo = "💀 ESCALERAS — ¡TE CAÍSTE!";
  } else if (estado === "EXPIRADA") {
    color = 0x95a5a6;
    titulo = "⌛ ESCALERAS — TIEMPO AGOTADO";
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(titulo)
    .setDescription(
      `👤 **Jugador:** <@${partida.userId}>\n` +
        `💵 **Apuesta inicial:** **${partida.monto.toLocaleString("es-AR")} coins**\n` +
        `🪜 **Piso:** **${pisoActual}** / ${TOTAL_PISOS_ESCALERA}\n` +
        `📈 **Multiplicador actual:** **x${multActual}**\n` +
        `🪙 **Cobro disponible:** **${cobroActual.toLocaleString("es-AR")} coins**\n\n` +
        `${escaleraVisual.join("\n")}` +
        (textoExtra ? `\n\n${textoExtra}` : "")
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });
}

function componentesEscaleras(partida, bloquearTodo = false) {
  const pisoActual = partida.pisoActual;
  const multActual = MULTIPLICADORES_ESCALERA[pisoActual] || 1;
  const cobroActual =
    pisoActual > 0 ? Math.max(1, Math.round(partida.monto * multActual)) : 0;

  const rowPuertas = new ActionRowBuilder();
  for (let i = 0; i < PUERTAS_POR_PISO; i++) {
    rowPuertas.addComponents(
      new ButtonBuilder()
        .setCustomId(`escalera_puerta_${i}`)
        .setLabel(`Puerta ${i + 1}`)
        .setEmoji("🚪")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(bloquearTodo || pisoActual >= TOTAL_PISOS_ESCALERA)
    );
  }

  const rowAcciones = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("escalera_cobrar")
      .setLabel(
        pisoActual > 0
          ? `Cobrar (${cobroActual.toLocaleString("es-AR")} coins)`
          : "Subí 1 piso para cobrar"
      )
      .setEmoji("💰")
      .setStyle(ButtonStyle.Success)
      .setDisabled(bloquearTodo || pisoActual === 0),

    new ButtonBuilder()
      .setCustomId("escalera_rendirse")
      .setLabel("Retirarse")
      .setEmoji("🏳️")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(bloquearTodo)
  );

  return [rowPuertas, rowAcciones];
}

// ===================== HELPERS RULETA RUSA (.RULETARUSA) =====================

const MAX_JUGADORES_RULETA_RUSA = 6;
const MIN_JUGADORES_RULETA_RUSA = 2;

function crearEmbedRuletaRusa(partida, estado = "LOBBY", textoExtra = "") {
  const listaJugadores =
    partida.jugadores.length > 0
      ? partida.jugadores
          .map((id, idx) => {
            const estaVivo = partida.vivos ? partida.vivos.includes(id) : true;
            const esTurno =
              estado === "EN_CURSO" &&
              estaVivo &&
              partida.vivos[partida.turnoIdx] === id;
            const icono =
              estado === "LOBBY"
                ? idx === 0
                  ? "👑"
                  : "👤"
                : !estaVivo
                ? "💀"
                : esTurno
                ? "🔫"
                : "✅";
            const sufijo =
              estado === "EN_CURSO" && !estaVivo ? " *(eliminado)*" : "";
            return `${icono} <@${id}>${sufijo}`;
          })
          .join("\n")
      : "*Nadie anotado*";

  const pozoTotal = partida.monto * partida.jugadores.length;

  let color = 0x9b59b6;
  let titulo = "🔫 RULETA RUSA — LOBBY ABIERTO";
  if (estado === "EN_CURSO") {
    color = 0xe67e22;
    titulo = "🔫 RULETA RUSA — EN CURSO";
  } else if (estado === "FINALIZADA") {
    color = 0x2ecc71;
    titulo = "🏆 RULETA RUSA — RESULTADO FINAL";
  } else if (estado === "CANCELADA") {
    color = 0x95a5a6;
    titulo = "⌛ RULETA RUSA — CANCELADA";
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(titulo)
    .setDescription(
      `💵 **Entrada por jugador:** **${partida.monto.toLocaleString("es-AR")} coins**\n` +
        `🏦 **Pozo acumulado:** **${pozoTotal.toLocaleString("es-AR")} coins**\n` +
        `👥 **Jugadores (${partida.jugadores.length}/${MAX_JUGADORES_RULETA_RUSA}):**\n${listaJugadores}` +
        (textoExtra ? `\n\n${textoExtra}` : "")
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • Minijuegos de Vividos (2 a 6 jugadores)" });
}

function componentesRuletaRusa(partida, fase = "LOBBY") {
  if (fase === "LOBBY") {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("rr_unirse")
          .setLabel(`Unirse (${partida.monto.toLocaleString("es-AR")} coins)`)
          .setEmoji("🎟️")
          .setStyle(ButtonStyle.Success)
          .setDisabled(partida.jugadores.length >= MAX_JUGADORES_RULETA_RUSA),

        new ButtonBuilder()
          .setCustomId("rr_iniciar")
          .setLabel("Iniciar ahora")
          .setEmoji("🔫")
          .setStyle(ButtonStyle.Primary)
          .setDisabled(partida.jugadores.length < MIN_JUGADORES_RULETA_RUSA),

        new ButtonBuilder()
          .setCustomId("rr_cancelar")
          .setLabel("Cancelar")
          .setEmoji("❌")
          .setStyle(ButtonStyle.Danger)
      ),
    ];
  }

  if (fase === "EN_CURSO") {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("rr_disparar")
          .setLabel("Apretar gatillo")
          .setEmoji("🔫")
          .setStyle(ButtonStyle.Danger)
      ),
    ];
  }

  return [];
}

async function reembolsarRuletaRusa(partida) {
  for (const userId of partida.jugadores) {
    try {
      await modificarCoinsVividos(userId, partida.monto);
    } catch (err) {
      console.error(`Error reembolsando ruleta rusa a ${userId}:`, err);
    }
  }
}

// ===================== HELPERS MINAS (.MINAS) =====================

const TOTAL_CASILLAS_MINAS = 16;
const MIN_MINAS_PERMITIDAS = 4;
const MAX_MINAS_PERMITIDAS = 8;

function calcularMultiplicadorMinas(totalMinas, descubiertasCount) {
  if (descubiertasCount <= 0) return 1;
  let mult = 1;
  for (let i = 0; i < descubiertasCount; i++) {
    const restantes = TOTAL_CASILLAS_MINAS - i;
    const segurasRestantes = restantes - totalMinas;
    if (segurasRestantes <= 0) break;
    mult *= restantes / segurasRestantes;
  }
  return Number((mult * 0.9).toFixed(2));
}

function crearEmbedMinas(partida, estado = "ACTIVA", textoExtra = "") {
  const multActual =
    partida.descubiertas.length > 0
      ? calcularMultiplicadorMinas(
          partida.cantidadMinas,
          partida.descubiertas.length
        )
      : 1;
  const retiroActual =
    partida.descubiertas.length > 0
      ? Math.max(1, Math.round(partida.monto * multActual))
      : 0;

  let color = 0x9b59b6;
  let titulo = "💣 MINAS — VIVIDOS";
  if (estado === "COBRADO") {
    color = 0x2ecc71;
    titulo = "💰 MINAS — COBRO REALIZADO";
  } else if (estado === "EXPLOTO") {
    color = 0xe74c3c;
    titulo = "💥 MINAS — ¡EXPLOTASTE!";
  } else if (estado === "EXPIRADA") {
    color = 0x95a5a6;
    titulo = "⌛ MINAS — TIEMPO AGOTADO";
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(titulo)
    .setDescription(
      `👤 **Jugador:** <@${partida.userId}>\n` +
        `💵 **Apuesta inicial:** **${partida.monto.toLocaleString("es-AR")} coins**\n` +
        `💣 **Minas ocultas:** **${partida.cantidadMinas}** / ${TOTAL_CASILLAS_MINAS} casillas (4x4)\n` +
        `✨ **Casillas seguras abiertas:** **${partida.descubiertas.length}**\n` +
        `📈 **Multiplicador actual:** **x${multActual}**\n` +
        `🪙 **Cobro disponible:** **${retiroActual.toLocaleString("es-AR")} coins**` +
        (textoExtra ? `\n\n${textoExtra}` : "")
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • Minijuegos de Vividos (4 a 8 minas)" });
}

function componentesMinas(partida, bloquearTodo = false) {
  const filas = [];

  for (let fila = 0; fila < 4; fila++) {
    const row = new ActionRowBuilder();
    for (let col = 0; col < 4; col++) {
      const idx = fila * 4 + col;
      const yaDescubierta = partida.descubiertas.includes(idx);
      const tieneMina = partida.minas.includes(idx);

      const label = `${idx + 1}`;
      let emoji = "⬜";
      let style = ButtonStyle.Secondary;

      if (yaDescubierta) {
        emoji = "💎";
        style = ButtonStyle.Success;
      } else if (bloquearTodo && tieneMina) {
        emoji = "💣";
        style = ButtonStyle.Danger;
      }

      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`minas_casilla_${idx}`)
          .setLabel(label)
          .setEmoji(emoji)
          .setStyle(style)
          .setDisabled(bloquearTodo || yaDescubierta)
      );
    }
    filas.push(row);
  }

  const multActual =
    partida.descubiertas.length > 0
      ? calcularMultiplicadorMinas(
          partida.cantidadMinas,
          partida.descubiertas.length
        )
      : 1;
  const retiroActual =
    partida.descubiertas.length > 0
      ? Math.max(1, Math.round(partida.monto * multActual))
      : 0;

  filas.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("minas_cobrar")
        .setLabel(
          partida.descubiertas.length > 0
            ? `Cobrar (${retiroActual.toLocaleString("es-AR")} coins)`
            : "Abrí 1 casilla para cobrar"
        )
        .setEmoji("💰")
        .setStyle(ButtonStyle.Success)
        .setDisabled(bloquearTodo || partida.descubiertas.length === 0),

      new ButtonBuilder()
        .setCustomId("minas_rendirse")
        .setLabel("Retirarse")
        .setEmoji("🏳️")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(bloquearTodo)
    )
  );

  return filas;
}

// ===================== HELPERS BLACKJACK (.BLACKJACK) =====================

const PALOS_BJ = ["♠️", "♥️", "♦️", "♣️"];
const VALORES_BJ = [
  { rank: "A", pts: 11 },
  { rank: "2", pts: 2 },
  { rank: "3", pts: 3 },
  { rank: "4", pts: 4 },
  { rank: "5", pts: 5 },
  { rank: "6", pts: 6 },
  { rank: "7", pts: 7 },
  { rank: "8", pts: 8 },
  { rank: "9", pts: 9 },
  { rank: "10", pts: 10 },
  { rank: "J", pts: 10 },
  { rank: "Q", pts: 10 },
  { rank: "K", pts: 10 },
];

const TIEMPO_BLACKJACK_MS = 5 * 60 * 1000;

function robarCartaBlackjack() {
  const palo = PALOS_BJ[randomInt(0, PALOS_BJ.length)];
  const carta = VALORES_BJ[randomInt(0, VALORES_BJ.length)];
  return {
    texto: `${carta.rank}${palo}`,
    rank: carta.rank,
    pts: carta.pts,
  };
}

function calcularPuntajeBlackjack(mano) {
  let total = 0;
  let ases = 0;

  for (const carta of mano) {
    total += carta.pts;
    if (carta.rank === "A") ases += 1;
  }

  while (total > 21 && ases > 0) {
    total -= 10;
    ases -= 1;
  }

  return total;
}

function crearEmbedBlackjack(
  partida,
  ocultarCartaBanca = true,
  estado = "JUGANDO",
  textoResultado = ""
) {
  const ptsJugador = calcularPuntajeBlackjack(partida.manoJugador);
  const cartasJugadorStr = partida.manoJugador.map((c) => c.texto).join(" ");

  let cartasBancaStr = "";
  let ptsBancaStr = "";

  if (ocultarCartaBanca && partida.manoBanca.length >= 2) {
    cartasBancaStr = `${partida.manoBanca[0].texto} 🎴`;
    ptsBancaStr = `**${partida.manoBanca[0].pts}**`;
  } else {
    cartasBancaStr = partida.manoBanca.map((c) => c.texto).join(" ");
    ptsBancaStr = `**${calcularPuntajeBlackjack(partida.manoBanca)}**`;
  }

  let color = 0x9b59b6;
  let titulo = "🃏 BLACKJACK — VIVIDOS";
  if (estado === "GANO") {
    color = 0x2ecc71;
    titulo = "🏆 BLACKJACK — ¡GANASTE!";
  } else if (estado === "PERDIO") {
    color = 0xe74c3c;
    titulo = "💀 BLACKJACK — PERDISTE";
  } else if (estado === "EMPATE") {
    color = 0xf1c40f;
    titulo = "🤝 BLACKJACK — EMPATE";
  } else if (estado === "EXPIRADA") {
    color = 0x95a5a6;
    titulo = "⌛ BLACKJACK — TIEMPO AGOTADO";
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(titulo)
    .setDescription(
      `👤 **Jugador:** <@${partida.userId}>\n` +
        `💵 **Apuesta:** **${partida.monto.toLocaleString("es-AR")} coins**\n\n` +
        `🃏 **Tu mano (${ptsJugador} pts):** ${cartasJugadorStr}\n` +
        `🏦 **Banca (${ptsBancaStr} pts):** ${cartasBancaStr}` +
        (textoResultado ? `\n\n${textoResultado}` : "")
    )
    .setThumbnail(COINS_IMAGE_URL)
    .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });
}

function botonesBlackjack(deshabilitar = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("bj_pedir")
      .setLabel("Pedir carta")
      .setEmoji("🃏")
      .setStyle(ButtonStyle.Success)
      .setDisabled(deshabilitar),

    new ButtonBuilder()
      .setCustomId("bj_plantarse")
      .setLabel("Plantarse")
      .setEmoji("✋")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(deshabilitar)
  );
}

function cerrarPartidaBlackjack(mensajeId, partida) {
  if (!partida) return;
  partida.finalizada = true;
  if (partida.timeoutId) {
    clearTimeout(partida.timeoutId);
    partida.timeoutId = null;
  }
  blackjackActivos.delete(mensajeId);
}

function programarTimeoutBlackjack(mensajeId, partida, msgRef) {
  if (partida.timeoutId) {
    clearTimeout(partida.timeoutId);
  }

  partida.timeoutId = setTimeout(async () => {
    try {
      const actual = blackjackActivos.get(mensajeId);
      if (!actual || actual.finalizada) return;
      cerrarPartidaBlackjack(mensajeId, actual);

      let saldoActual = 0;
      try {
        saldoActual = await modificarCoinsVividos(actual.userId, actual.monto);
      } catch (e) {
        console.error("Error reembolsando .blackjack por timeout:", e);
        saldoActual = await obtenerSaldoVividos(actual.userId).catch(() => 0);
      }

      if (msgRef) {
        await msgRef
          .edit({
            embeds: [
              crearEmbedBlackjack(
                actual,
                false,
                "EXPIRADA",
                `⌛ Se acabó el tiempo de espera (**5 min**). Se devolvieron **${actual.monto.toLocaleString("es-AR")} coins** a <@${actual.userId}>.\n💰 **Saldo actual:** **${saldoActual.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: [botonesBlackjack(true)],
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error("Error en timeout de .blackjack:", err);
    }
  }, TIEMPO_BLACKJACK_MS);
}

async function resolverTurnoBancaBlackjack(interaction, partida) {
  cerrarPartidaBlackjack(interaction.message.id, partida);

  while (calcularPuntajeBlackjack(partida.manoBanca) < 17) {
    partida.manoBanca.push(robarCartaBlackjack());
  }

  const ptsJugador = calcularPuntajeBlackjack(partida.manoJugador);
  const ptsBanca = calcularPuntajeBlackjack(partida.manoBanca);

  if (ptsBanca > 21 || ptsJugador > ptsBanca) {
    const premio = partida.monto * 2;
    let nuevoSaldo = 0;
    try {
      nuevoSaldo = await modificarCoinsVividos(partida.userId, premio);
      await registrarResultadoVividos(partida.userId, true);
      await avanzarProgresoMision(
        partida.userId,
        "bj_win",
        1,
        interaction.channel
      );
    } catch (err) {
      console.error("Error acreditando victoria en blackjack:", err);
    }

    const motivo =
      ptsBanca > 21
        ? `La banca se pasó de 21 (**${ptsBanca} pts**)`
        : `Tu mano (**${ptsJugador} pts**) superó a la banca (**${ptsBanca} pts**)`;

    return interaction.update({
      embeds: [
        crearEmbedBlackjack(
          partida,
          false,
          "GANO",
          `🏆 ${motivo}. Ganaste **+${premio.toLocaleString("es-AR")} coins** (x2).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
        ),
      ],
      components: [botonesBlackjack(true)],
    });
  }

  if (ptsJugador === ptsBanca) {
    let nuevoSaldo = 0;
    try {
      nuevoSaldo = await modificarCoinsVividos(partida.userId, partida.monto);
    } catch (err) {
      console.error("Error reembolsando empate en blackjack:", err);
    }

    return interaction.update({
      embeds: [
        crearEmbedBlackjack(
          partida,
          false,
          "EMPATE",
          `🤝 Empate en **${ptsJugador} pts**. Se devolvieron **${partida.monto.toLocaleString("es-AR")} coins**.\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
        ),
      ],
      components: [botonesBlackjack(true)],
    });
  }

  let saldoActual = 0;
  let textoCashback = "";
  try {
    const devuelto = await aplicarCashbackSiTiene(partida.userId, partida.monto);
    if (devuelto > 0) {
      textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
    }
    saldoActual = await obtenerSaldoVividos(partida.userId);
    await registrarResultadoVividos(partida.userId, false);
  } catch (err) {
    console.error("Error consultando saldo al perder en blackjack:", err);
  }

  return interaction.update({
    embeds: [
      crearEmbedBlackjack(
        partida,
        false,
        "PERDIO",
        `🏦 La banca ganó con **${ptsBanca} pts** frente a tus **${ptsJugador} pts** (-${partida.monto.toLocaleString("es-AR")} coins).${textoCashback}\n💰 **Saldo actual:** **${saldoActual.toLocaleString("es-AR")} coins**`
      ),
    ],
    components: [botonesBlackjack(true)],
  });
}

// ===================== AUTO-LIMPIEZA DE MEMORIA RAM =====================

setInterval(() => {
  const dosHoras = 2 * 60 * 60 * 1000;
  const ahora = Date.now();

  combatesActivos.forEach((val, key) => {
    if (val.creadoEn && ahora - val.creadoEn > dosHoras) {
      combatesActivos.delete(key);
    }
  });

  for (const [k, ts] of cooldownMinijuegos.entries()) {
    if (ahora - ts > COOLDOWN_MINIJUEGOS_MS * 10) cooldownMinijuegos.delete(k);
  }

  for (const [k, ts] of ultimoCobroMisionMs.entries()) {
    if (ahora - ts > COOLDOWN_MISION_2H_MS * 2) ultimoCobroMisionMs.delete(k);
  }
}, 60 * 60 * 1000);

// ===================== LIMPIEZA DE FILAS BORRADAS =====================

client.on("messageDelete", (msg) => {
  estadosFilas.delete(msg.id);
});

client.on("messageDeleteBulk", (msgs) => {
  msgs.forEach((m) => estadosFilas.delete(m.id));
});

// ===================== MENSAJES =====================

client.on("messageCreate", async (message) => {
  try {
    if (message.author.bot) return;

    const rawArgs = message.content.trim().split(/\s+/);
    const comando = (rawArgs[0] || "").toLowerCase();

    // ===================== COMANDO !PANELBOOSTER =====================

    if (message.guild && comando === "!panelbooster") {
      if (
        !message.member.permissions.has(PermissionsBitField.Flags.Administrator) &&
        message.author.id !== message.guild.ownerId
      ) {
        return;
      }
      await message.delete().catch(() => {});
      const canalPanel =
        (await message.guild.channels
          .fetch(PANEL_BOOSTER_CHANNEL_ID)
          .catch(() => null)) || message.channel;
      await canalPanel.send({
        embeds: [crearEmbedPanelBooster()],
        components: crearBotonesPanelBooster(),
      });
      return;
    }

    // ===================== .TRANSFERIR @USUARIO <MONTO> (TODOS LOS CANALES Y MD) =====================

    if (comando === ".transferir") {
      const receptorId = extraerIdUsuario(rawArgs[1]);
      const cantidad = parseInt(rawArgs[2], 10);

      if (!receptorId || !cantidad || isNaN(cantidad)) {
        return message.reply(
          "⚠️ Uso correcto: `.transferir @usuario <monto>` (mínimo **10 coins**). Ejemplo: `.transferir @jugador 100`"
        );
      }

      if (receptorId === message.author.id) {
        return message.reply("❌ No podés transferirte coins a vos mismo.");
      }

      if (cantidad < 10) {
        return message.reply(
          "⚠️ El monto mínimo para transferir es de **10 coins**."
        );
      }

      let usuarioReceptor = null;
      if (message.guild) {
        const miembroReceptor = await message.guild.members
          .fetch(receptorId)
          .catch(() => null);
        if (!miembroReceptor) {
          return message.reply(
            "❌ No encontré a ese usuario en el servidor. Mencionálo o pegá un ID válido."
          );
        }
        usuarioReceptor = miembroReceptor.user;
      } else {
        usuarioReceptor = await client.users.fetch(receptorId).catch(() => null);
        if (!usuarioReceptor) {
          return message.reply(
            "❌ No encontré a ese usuario. Pegá un ID válido o mencionálo."
          );
        }
      }

      if (usuarioReceptor.bot) {
        return message.reply("❌ No podés transferirle coins a un bot.");
      }

      const { data, error } = await conReintentoSupabase(() =>
        supabase.rpc("vividos_transferir_coins", {
          p_emisor_id: message.author.id,
          p_receptor_id: receptorId,
          p_cantidad: cantidad,
        })
      );

      if (error) {
        console.error("Error en .transferir:", error);
        return message.reply(
          "❌ Error al procesar la transferencia en Supabase."
        );
      }

      if (!data?.ok) {
        return message.reply(
          `❌ ${data?.error || "No se pudo completar la transferencia."}`
        );
      }

      const embedTransfer = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle("💸 TRANSFERENCIA DE COINS REALIZADA")
        .setDescription(
          `👤 **De:** <@${message.author.id}>\n` +
            `🎯 **Para:** <@${receptorId}>\n` +
            `🪙 **Monto enviado:** **${cantidad.toLocaleString("es-AR")} coins**\n\n` +
            `💰 **Tu nuevo saldo:** **${Number(data.saldo_emisor).toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Sistema de Vividos" });

      return message.reply({
        content: message.guild ? `<@${receptorId}>` : null,
        embeds: [embedTransfer],
      });
    }

    // ===================== .PERFIL [@USUARIO] (TODOS LOS CANALES Y MD) =====================

    if (comando === ".perfil") {
      const targetId = extraerIdUsuario(rawArgs[1]) || message.author.id;
      let targetUser = message.author;

      if (targetId !== message.author.id) {
        if (message.guild) {
          const miembroObjetivo = await message.guild.members
            .fetch(targetId)
            .catch(() => null);
          targetUser =
            miembroObjetivo?.user ||
            (await client.users.fetch(targetId).catch(() => message.author));
        } else {
          targetUser =
            (await client.users.fetch(targetId).catch(() => null)) ||
            message.author;
        }
      }

      const { data: perfil, error } = await conReintentoSupabase(() =>
        supabase
          .from("vividos_usuarios")
          .select(
            "coins, victorias, derrotas, winrate, tarritos, coins_tarrito, capacidad_extra_tarrito"
          )
          .eq("discord_id", targetUser.id)
          .maybeSingle()
      );

      if (error) {
        console.error("Error consultando .perfil:", error);
        return message.reply("❌ Error al cargar el perfil.");
      }

      const stats = perfil || {
        coins: 0,
        victorias: 0,
        derrotas: 0,
        winrate: 0,
        tarritos: 0,
        coins_tarrito: 0,
        capacidad_extra_tarrito: 0,
      };

      const tarritos = Number(stats.tarritos || 0);
      const coinsTarrito = Number(stats.coins_tarrito || 0);
      const capacidadTarritos =
        tarritos * CAPACIDAD_POR_TARRITO +
        Number(stats.capacidad_extra_tarrito || 0);

      const embedPerfil = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle(`🪙 PERFIL DE VIVIDO • ${targetUser.username}`)
        .setThumbnail(COINS_IMAGE_URL)
        .addFields(
          {
            name: "💰 Billetera",
            value: `**${Number(stats.coins).toLocaleString("es-AR")}**`,
            inline: true,
          },
          {
            name: "🫙 Tarritos",
            value: `**${tarritos}** (${coinsTarrito.toLocaleString("es-AR")}/${capacidadTarritos.toLocaleString("es-AR")})`,
            inline: true,
          },
          {
            name: "🏆 Victorias",
            value: `**${stats.victorias}**`,
            inline: true,
          },
          {
            name: "💀 Derrotas",
            value: `**${stats.derrotas}**`,
            inline: true,
          },
          {
            name: "📊 Winrate",
            value: `**${stats.winrate}%**`,
            inline: true,
          }
        )
        .setFooter({ text: "VAGANCIA • Estadísticas de Vividos" });

      return message.reply({
        embeds: [embedPerfil],
      });
    }

    if (!message.guild) return;

    const esCanalDeVivido = message.channel.parentId === CATEGORIA_VIVIDOS_ID;

    // ===================== RESTRICCIÓN CANALES CASINO Y VIVIDOS =====================

    if (COMANDOS_CASINO_Y_VIVIDOS.has(comando)) {
      const esComandoRobar = comando === ".robar";
      const esComandoDiario = comando === ".diario";
      const esComandoMisiones = comando === ".mision" || comando === ".misiones";
      const canalesPermitidos = esComandoRobar
        ? CANALES_PERFIL_Y_ROBAR_IDS
        : esComandoDiario
        ? CANALES_DIARIO_IDS
        : esComandoMisiones
        ? CANALES_MISIONES_VER_IDS
        : CANALES_CASINO_VIVIDOS_IDS;

      if (!canalesPermitidos.has(message.channel.id)) {
        const textoCanales =
          esComandoRobar || esComandoDiario || esComandoMisiones
            ? `<#${CANAL_CASINO_VIVIDOS_ID}>, <#${CANAL_MINIJUEGOS_ID}> o <#${CANAL_EXTRA_PERFIL_ROBAR_ID}>`
            : `<#${CANAL_CASINO_VIVIDOS_ID}> o <#${CANAL_MINIJUEGOS_ID}>`;

        return message
          .reply(`❌ Solo podés usar este comando en ${textoCanales}.`)
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 6000));
      }
    }

    // ===================== MERCADITO (.MERCADITO) =====================

    if (comando === ".mercadito") {
      if (message.channel.id !== CANAL_MERCADITO_ID) {
        return message
          .reply(
            `❌ El mercadito solo se puede desplegar en <#${CANAL_MERCADITO_ID}>.`
          )
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 6000));
      }

      await message.delete().catch(() => {});

      return message.channel.send({
        embeds: [crearEmbedMercadito()],
        components: botonesMercadito(),
      });
    }

    // ===================== TARRITO DE COINS (.COMPRAR TARRITO / .DEPOSITAR / .RETIRARCOINS) =====================

    if (comando === ".comprar") {
      const sub = (rawArgs[1] || "").toLowerCase();
      if (sub !== "tarrito" && sub !== "tarritos") {
        return message.reply(
          `⚠️ Uso correcto: \`.comprar tarrito\` (vale **${PRECIO_TARRITO} coins** y guarda hasta **${CAPACIDAD_POR_TARRITO} coins** seguras contra \`.robar\`).`
        );
      }

      let datos;
      try {
        datos = await obtenerDatosTarritoVividos(message.author.id);
      } catch (err) {
        console.error("Error consultando datos en .comprar tarrito:", err);
        return message.reply("❌ Error al consultar tus datos en Supabase.");
      }

      if (datos.coins < PRECIO_TARRITO) {
        return message.reply(
          `❌ No tenés suficientes coins para comprar un tarrito. Sale **${PRECIO_TARRITO} coins** y tenés **${datos.coins.toLocaleString("es-AR")} coins** en tu billetera.`
        );
      }

      let nuevoSaldo = 0;
      try {
        nuevoSaldo = await modificarCoinsVividos(
          message.author.id,
          -PRECIO_TARRITO
        );
      } catch (err) {
        console.error("Error descontando coins en .comprar tarrito:", err);
        return message.reply("❌ Error al descontar las coins en Supabase.");
      }

      const nuevosTarritos = datos.tarritos + 1;
      const nuevaCapacidad =
        nuevosTarritos * CAPACIDAD_POR_TARRITO + datos.capacidadExtra;

      try {
        await actualizarEstadoUsuarioDB(message.author.id, {
          tarritos: nuevosTarritos,
        });
      } catch (errUpdate) {
        console.error("Error sumando tarrito en Supabase:", errUpdate);
        await modificarCoinsVividos(message.author.id, PRECIO_TARRITO).catch(
          () => {}
        );
        return message.reply(
          "❌ Hubo un error al registrar tu tarrito. Se te devolvieron las coins."
        );
      }

      const embedCompra = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle("🫙 ¡TARRITO DE COINS COMPRADO!")
        .setDescription(
          `Compraste **1 Tarrito de Coins** por **${PRECIO_TARRITO} coins**, <@${message.author.id}>.\n\n` +
            `🫙 **Tus tarritos:** **${nuevosTarritos}**\n` +
            `🛡️ **Capacidad total protegida:** **${nuevaCapacidad.toLocaleString("es-AR")} coins** (${CAPACIDAD_POR_TARRITO} por tarrito${datos.capacidadExtra > 0 ? ` + ${datos.capacidadExtra.toLocaleString("es-AR")} XL` : ""})\n` +
            `🔒 **Guardado actualmente:** **${datos.coinsTarrito.toLocaleString("es-AR")} / ${nuevaCapacidad.toLocaleString("es-AR")} coins**\n` +
            `💰 **Saldo en billetera:** **${nuevoSaldo.toLocaleString("es-AR")} coins**\n\n` +
            `📌 Usá **\`.depositar <monto>\`** para guardar coins seguras contra \`.robar\` y **\`.retirarcoins <monto>\`** para sacarlas.`
        )
        .setThumbnail(TARRITO_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Bóveda de Tarritos" });

      return message.reply({
        embeds: [embedCompra],
      });
    }

    if (comando === ".depositar") {
      const monto = parseInt(rawArgs[1], 10);
      if (!monto || isNaN(monto) || monto <= 0) {
        return message.reply(
          "⚠️ Uso correcto: `.depositar <monto>` (ejemplo: `.depositar 200`)."
        );
      }

      let datos;
      try {
        datos = await obtenerDatosTarritoVividos(message.author.id);
      } catch (err) {
        console.error("Error consultando datos en .depositar:", err);
        return message.reply("❌ Error al consultar tus datos en Supabase.");
      }

      if (datos.capacidadMaxima <= 0) {
        return message.reply(
          `❌ Todavía no tenés capacidad de tarrito. Comprá uno con **\`.comprar tarrito\`** (**${PRECIO_TARRITO} coins**) o canjeá un **Tarrito XL** en el mercadito.`
        );
      }

      if (datos.espacioDisponible <= 0) {
        return message.reply(
          `🫙 Tus tarritos ya están llenos (**${datos.coinsTarrito.toLocaleString("es-AR")} / ${datos.capacidadMaxima.toLocaleString("es-AR")} coins**). Comprá otro con \`.comprar tarrito\` para ampliar tu límite.`
        );
      }

      if (monto > datos.espacioDisponible) {
        return message.reply(
          `⚠️ Solo tenés **${datos.espacioDisponible.toLocaleString("es-AR")} coins** de espacio libre en tus tarritos (**${datos.coinsTarrito.toLocaleString("es-AR")} / ${datos.capacidadMaxima.toLocaleString("es-AR")}**). Probá con \`.depositar ${datos.espacioDisponible}\`.`
        );
      }

      if (datos.coins < monto) {
        return message.reply(
          `❌ No tenés suficientes coins en tu billetera. Tenés **${datos.coins.toLocaleString("es-AR")} coins** disponibles.`
        );
      }

      let nuevoSaldoBilletera = 0;
      try {
        nuevoSaldoBilletera = await modificarCoinsVividos(
          message.author.id,
          -monto
        );
      } catch (err) {
        console.error("Error descontando billetera en .depositar:", err);
        return message.reply("❌ Error al mover tus coins en Supabase.");
      }

      const nuevoGuardado = datos.coinsTarrito + monto;

      try {
        await actualizarEstadoUsuarioDB(message.author.id, {
          coins_tarrito: nuevoGuardado,
        });
      } catch (errUpdate) {
        console.error(
          "Error actualizando coins_tarrito en .depositar:",
          errUpdate
        );
        await modificarCoinsVividos(message.author.id, monto).catch(() => {});
        return message.reply(
          "❌ Hubo un error al depositar en tu tarrito. Se te devolvieron las coins a la billetera."
        );
      }

      const embedDeposito = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle("🫙 COINS GUARDADAS EN TU TARRITO")
        .setDescription(
          `Depositaste **+${monto.toLocaleString("es-AR")} coins** de forma segura, <@${message.author.id}>.\n\n` +
            `🔒 **En tarritos:** **${nuevoGuardado.toLocaleString("es-AR")} / ${datos.capacidadMaxima.toLocaleString("es-AR")} coins** (${datos.tarritos} tarrito${datos.tarritos === 1 ? "" : "s"})\n` +
            `💰 **Saldo en billetera:** **${nuevoSaldoBilletera.toLocaleString("es-AR")} coins**\n` +
            `🛡️ *Las coins dentro del tarrito no pueden ser robadas con \`.robar\`.*`
        )
        .setThumbnail(TARRITO_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Bóveda de Tarritos" });

      return message.reply({
        embeds: [embedDeposito],
      });
    }

    if (comando === ".retirarcoins") {
      const monto = parseInt(rawArgs[1], 10);
      if (!monto || isNaN(monto) || monto <= 0) {
        return message.reply(
          "⚠️ Uso correcto: `.retirarcoins <monto>` (ejemplo: `.retirarcoins 100`)."
        );
      }

      let datos;
      try {
        datos = await obtenerDatosTarritoVividos(message.author.id);
      } catch (err) {
        console.error("Error consultando datos en .retirarcoins:", err);
        return message.reply("❌ Error al consultar tus datos en Supabase.");
      }

      if (datos.coinsTarrito <= 0) {
        return message.reply("⚠️ No tenés coins guardadas en tus tarritos.");
      }

      if (monto > datos.coinsTarrito) {
        return message.reply(
          `❌ Solo tenés **${datos.coinsTarrito.toLocaleString("es-AR")} coins** guardadas en tus tarritos.`
        );
      }

      const nuevoGuardado = datos.coinsTarrito - monto;

      try {
        await actualizarEstadoUsuarioDB(message.author.id, {
          coins_tarrito: nuevoGuardado,
        });
      } catch (errUpdate) {
        console.error(
          "Error descontando coins_tarrito en .retirarcoins:",
          errUpdate
        );
        return message.reply("❌ Error al retirar coins de tu tarrito.");
      }

      let nuevoSaldoBilletera = 0;
      try {
        nuevoSaldoBilletera = await modificarCoinsVividos(
          message.author.id,
          monto
        );
      } catch (err) {
        console.error("Error acreditando billetera en .retirarcoins:", err);
        await actualizarEstadoUsuarioDB(message.author.id, {
          coins_tarrito: datos.coinsTarrito,
        }).catch(() => {});
        return message.reply(
          "❌ Hubo un error al acreditar las coins en tu billetera."
        );
      }

      const embedRetiro = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle("🫙 RETIRO DE TARRITO REALIZADO")
        .setDescription(
          `Retiraste **+${monto.toLocaleString("es-AR")} coins** hacia tu billetera, <@${message.author.id}>.\n\n` +
            `🔒 **Restante en tarritos:** **${nuevoGuardado.toLocaleString("es-AR")} / ${datos.capacidadMaxima.toLocaleString("es-AR")} coins** (${datos.tarritos} tarrito${datos.tarritos === 1 ? "" : "s"})\n` +
            `💰 **Saldo en billetera:** **${nuevoSaldoBilletera.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(TARRITO_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Bóveda de Tarritos" });

      return message.reply({
        embeds: [embedRetiro],
      });
    }

    // ===================== MINIJUEGOS =====================

    if (MINIJUEGOS_CON_COOLDOWN.has(comando)) {
      const cooldownRestante = obtenerCooldownMinijuegoRestante(
        message.author.id
      );
      if (cooldownRestante) {
        return message.reply(
          `⏳ Tenés que esperar **${cooldownRestante}** entre minijuegos para evitar fallos o spam.`
        );
      }
    }

    // --- .RASCA <MONTO> ---
    if (comando === ".rasca") {
      const tienePartidaActiva = [...rascasActivas.values()].some(
        (p) => p.userId === message.author.id && !p.finalizada
      );
      if (tienePartidaActiva) {
        return message.reply(
          "⚠️ Ya tenés un cartón de **Rasca y Gana** abierto. Terminalo primero."
        );
      }

      const monto = parseInt(rawArgs[1], 10);
      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.rasca <monto>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.rasca 150`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .rasca:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .rasca:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "rasca_play",
        1,
        message.channel
      );

      const partida = {
        userId: message.author.id,
        monto,
        tablero: generarTableroRasca(),
        descubiertas: [],
        finalizada: false,
        bloqueadaAccion: false,
        timeoutId: null,
      };

      const msgRasca = await message.reply({
        embeds: [
          crearEmbedRasca(
            partida,
            "ACTIVA",
            "👉 Tocá las casillas para raspar el cartón."
          ),
        ],
        components: componentesRasca(partida, false),
      });

      partida.timeoutId = setTimeout(async () => {
        try {
          const actual = rascasActivas.get(msgRasca.id);
          if (!actual || actual.finalizada) return;
          actual.finalizada = true;
          clearTimeout(actual.timeoutId);
          rascasActivas.delete(msgRasca.id);

          try {
            await modificarCoinsVividos(actual.userId, actual.monto);
          } catch (e) {
            console.error("Error reembolsando .rasca por timeout:", e);
          }

          await msgRasca
            .edit({
              embeds: [
                crearEmbedRasca(
                  actual,
                  "EXPIRADA",
                  `⌛ Se acabó el tiempo. Se devolvieron **${actual.monto.toLocaleString("es-AR")} coins** a <@${actual.userId}>.`
                ),
              ],
              components: componentesRasca(actual, true),
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .rasca:", err);
        }
      }, 3 * 60 * 1000);

      rascasActivas.set(msgRasca.id, partida);
      return;
    }

    // --- .COINFLIP <MONTO> <CARA|CRUZ> ---
    if (comando === ".coinflip") {
      const monto = parseInt(rawArgs[1], 10);
      const ladoRaw = (rawArgs[2] || "").toLowerCase();
      const ladoElegido =
        ladoRaw === "cara" || ladoRaw === "c"
          ? "cara"
          : ladoRaw === "cruz" || ladoRaw === "x"
          ? "cruz"
          : null;

      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS ||
        !ladoElegido
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.coinflip <monto> <cara|cruz>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.coinflip 150 cara`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .coinflip:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .coinflip:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "coinflip_play",
        1,
        message.channel
      );

      const ladoSalido = randomInt(0, 2) === 0 ? "cara" : "cruz";
      const gano = ladoSalido === ladoElegido;
      const premioTotal = gano ? monto * 2 : 0;

      let nuevoSaldo = 0;
      let textoCashback = "";
      try {
        if (gano) {
          nuevoSaldo = await modificarCoinsVividos(
            message.author.id,
            premioTotal
          );
          await registrarResultadoVividos(message.author.id, true);
        } else {
          const devuelto = await aplicarCashbackSiTiene(
            message.author.id,
            monto
          );
          if (devuelto > 0) {
            textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
          }
          nuevoSaldo = await obtenerSaldoVividos(message.author.id);
          await registrarResultadoVividos(message.author.id, false);
        }
      } catch (err) {
        console.error("Error resolviendo saldo en .coinflip:", err);
        return message.reply(
          "❌ Hubo un error al actualizar tu saldo final en Supabase."
        );
      }

      const embedCoinflip = new EmbedBuilder()
        .setColor(gano ? 0x2ecc71 : 0xe74c3c)
        .setTitle("🪙 COINFLIP — CARA O CRUZ")
        .setDescription(
          `👤 **Jugador:** <@${message.author.id}>\n` +
            `🎯 **Elegiste:** **${ladoElegido.toUpperCase()}** (**${monto.toLocaleString("es-AR")} coins**)\n` +
            `🪙 **Cayó:** **${ladoSalido.toUpperCase()}**\n\n` +
            (gano
              ? `🎉 **¡GANASTE!** Cobraste **+${premioTotal.toLocaleString("es-AR")} coins** (x2).`
              : `💸 **Perdiste** **${monto.toLocaleString("es-AR")} coins**.`) +
            textoCashback +
            `\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      return message.reply({
        embeds: [embedCoinflip],
      });
    }

    // --- .PALOMA <MONTO> ---
    if (comando === ".paloma") {
      const tienePartidaActiva = [...palomasActivas.values()].some(
        (p) => p.userId === message.author.id && !p.finalizada
      );
      if (tienePartidaActiva) {
        return message.reply(
          "⚠️ Ya tenés una partida de **La Paloma** abierta. Terminala o retirá primero."
        );
      }

      const monto = parseInt(rawArgs[1], 10);
      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.paloma <monto>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.paloma 100`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .paloma:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .paloma:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "paloma_play",
        1,
        message.channel
      );

      const partida = {
        userId: message.author.id,
        monto,
        tramoActual: 0,
        finalizada: false,
        bloqueadaAccion: false,
        timeoutId: null,
      };

      const msgPaloma = await message.reply({
        embeds: [
          crearEmbedPaloma(
            partida,
            "ACTIVA",
            `🕊️ <@${message.author.id}> soltó la paloma en el carril.`
          ),
        ],
        components: componentesPaloma(partida, false),
      });

      partida.timeoutId = setTimeout(async () => {
        try {
          const actual = palomasActivas.get(msgPaloma.id);
          if (!actual || actual.finalizada) return;
          actual.finalizada = true;
          clearTimeout(actual.timeoutId);
          palomasActivas.delete(msgPaloma.id);

          const reembolso =
            actual.tramoActual > 0
              ? calcularCobroPaloma(actual.monto, actual.tramoActual)
              : actual.monto;

          let saldoPost = 0;
          try {
            saldoPost = await modificarCoinsVividos(actual.userId, reembolso);
          } catch (e) {
            console.error("Error reembolsando .paloma por timeout:", e);
          }

          await msgPaloma
            .edit({
              embeds: [
                crearEmbedPaloma(
                  actual,
                  "EXPIRADA",
                  `⌛ Se devolvieron **${reembolso.toLocaleString("es-AR")}** 🪙 a <@${actual.userId}>.`,
                  saldoPost
                ),
              ],
              components: componentesPaloma(actual, true),
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .paloma:", err);
        }
      }, 3 * 60 * 1000);

      palomasActivas.set(msgPaloma.id, partida);
      return;
    }

    // --- .ESCALERAS <MONTO> ---
    if (comando === ".escaleras") {
      const tienePartidaActiva = [...escalerasActivas.values()].some(
        (p) => p.userId === message.author.id && !p.finalizada
      );
      if (tienePartidaActiva) {
        return message.reply(
          "⚠️ Ya tenés una partida de **Escaleras** abierta. Terminala o cobrala primero."
        );
      }

      const monto = parseInt(rawArgs[1], 10);
      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.escaleras <monto>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.escaleras 150`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .escaleras:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .escaleras:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);

      const partida = {
        userId: message.author.id,
        monto,
        pisoActual: 0,
        finalizada: false,
        bloqueadaAccion: false,
        timeoutId: null,
      };

      const msgEsc = await message.reply({
        embeds: [
          crearEmbedEscaleras(
            partida,
            "ACTIVA",
            "👉 Elegí una puerta para subir al **Piso 1** (2 puertas seguras y 1 trampa por piso)."
          ),
        ],
        components: componentesEscaleras(partida, false),
      });

      partida.timeoutId = setTimeout(async () => {
        try {
          const actual = escalerasActivas.get(msgEsc.id);
          if (!actual || actual.finalizada) return;
          actual.finalizada = true;
          clearTimeout(actual.timeoutId);
          escalerasActivas.delete(msgEsc.id);

          const reembolso =
            actual.pisoActual > 0
              ? Math.max(
                  1,
                  Math.round(
                    actual.monto *
                      MULTIPLICADORES_ESCALERA[actual.pisoActual]
                  )
                )
              : actual.monto;

          try {
            await modificarCoinsVividos(actual.userId, reembolso);
          } catch (e) {
            console.error("Error reembolsando .escaleras por timeout:", e);
          }

          await msgEsc
            .edit({
              embeds: [
                crearEmbedEscaleras(
                  actual,
                  "EXPIRADA",
                  `⌛ Se acabó el tiempo. Se devolvieron **${reembolso.toLocaleString("es-AR")} coins** a <@${actual.userId}>.`
                ),
              ],
              components: componentesEscaleras(actual, true),
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .escaleras:", err);
        }
      }, 3 * 60 * 1000);

      escalerasActivas.set(msgEsc.id, partida);
      return;
    }

    // --- .RULETARUSA <MONTO> ---
    if (comando === ".ruletarusa") {
      const tieneLobbyAbierto = [...ruletasRusasActivas.values()].some(
        (p) => p.canalId === message.channel.id && p.fase !== "FINALIZADA"
      );
      if (tieneLobbyAbierto) {
        return message.reply(
          "⚠️ Ya hay una partida o lobby de **Ruleta Rusa** activo en este canal."
        );
      }

      const monto = parseInt(rawArgs[1], 10);
      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.ruletarusa <monto>` (entrada entre **10** y **100.000 coins**). Ejemplo: `.ruletarusa 200`"
        );
      }

      let saldoCreador = 0;
      try {
        saldoCreador = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error consultando saldo en .ruletarusa:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoCreador < monto) {
        return message.reply(
          `❌ No tenés suficientes coins para abrir la mesa. Tu saldo es **${saldoCreador.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando entrada inicial en .ruletarusa:", err);
        return message.reply("❌ Error al descontar tu entrada en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);

      const partida = {
        canalId: message.channel.id,
        creadorId: message.author.id,
        monto,
        jugadores: [message.author.id],
        vivos: [],
        turnoIdx: 0,
        balaEnCamara: 0,
        camaraActual: 0,
        fase: "LOBBY",
        timeoutId: null,
      };

      const msgRr = await message.reply({
        embeds: [
          crearEmbedRuletaRusa(
            partida,
            "LOBBY",
            "👉 Tienen **60 segundos** para unirse (mínimo **2**, máximo **6**). El creador puede iniciar cuando haya al menos 2."
          ),
        ],
        components: componentesRuletaRusa(partida, "LOBBY"),
      });

      partida.timeoutId = setTimeout(async () => {
        try {
          const actual = ruletasRusasActivas.get(msgRr.id);
          if (!actual || actual.fase !== "LOBBY") return;

          if (actual.jugadores.length < MIN_JUGADORES_RULETA_RUSA) {
            actual.fase = "FINALIZADA";
            clearTimeout(actual.timeoutId);
            ruletasRusasActivas.delete(msgRr.id);
            await reembolsarRuletaRusa(actual);

            await msgRr
              .edit({
                embeds: [
                  crearEmbedRuletaRusa(
                    actual,
                    "CANCELADA",
                    `⌛ No se completaron al menos **${MIN_JUGADORES_RULETA_RUSA} jugadores** a tiempo. Se reembolsaron **${actual.monto.toLocaleString("es-AR")} coins**.`
                  ),
                ],
                components: [],
              })
              .catch(() => {});
            return;
          }

          actual.fase = "EN_CURSO";
          actual.vivos = [...actual.jugadores];
          actual.turnoIdx = 0;
          actual.balaEnCamara = randomInt(0, 6);
          actual.camaraActual = 0;

          await msgRr
            .edit({
              content: actual.vivos.map((id) => `<@${id}>`).join(" "),
              embeds: [
                crearEmbedRuletaRusa(
                  actual,
                  "EN_CURSO",
                  `⏱️ Se cerró el lobby automáticamente. Turno de <@${actual.vivos[actual.turnoIdx]}>.`
                ),
              ],
              components: componentesRuletaRusa(actual, "EN_CURSO"),
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .ruletarusa:", err);
        }
      }, 60 * 1000);

      ruletasRusasActivas.set(msgRr.id, partida);
      return;
    }

    // --- .ROBAR @USUARIO ---
    if (comando === ".robar") {
      const COOLDOWN_ROBAR_MS = 2 * 60 * 60 * 1000;
      const ESCUDO_VICTIMA_MS = 2 * 60 * 60 * 1000;
      const SALDO_MINIMO = 50;

      const objetivoId = extraerIdUsuario(rawArgs[1]);
      if (!objetivoId) {
        return message.reply(
          "⚠️ Uso correcto: `.robar @usuario` (cooldown de **2 horas**, saldo mínimo **50 coins** en billetera)."
        );
      }

      if (objetivoId === message.author.id) {
        return message.reply("❌ No podés robarte a vos mismo.");
      }

      const miembroObjetivo = await message.guild.members
        .fetch(objetivoId)
        .catch(() => null);
      if (!miembroObjetivo || miembroObjetivo.user.bot) {
        return message.reply(
          "❌ Tenés que mencionar a un usuario válido del servidor (que no sea un bot)."
        );
      }

      const ahora = Date.now();

      let estadoLadron;
      let estadoVictima;
      try {
        estadoLadron = await obtenerEstadoItemsUsuario(message.author.id);
        estadoVictima = await obtenerEstadoItemsUsuario(objetivoId);
      } catch (err) {
        console.error("Error consultando estados en .robar:", err);
        return message.reply("❌ Error al consultar estados en Supabase.");
      }

      if (ahora - estadoLadron.ultimoRoboMs < COOLDOWN_ROBAR_MS) {
        const restante = formatearTiempoRestante(
          COOLDOWN_ROBAR_MS - (ahora - estadoLadron.ultimoRoboMs)
        );
        return message.reply(
          `⏳ Ya usaste \`.robar\`. Podés volver a intentarlo en **${restante}**.`
        );
      }

      if (ahora < estadoVictima.escudoRoboHastaMs) {
        const restanteEscudo = formatearTiempoRestante(
          estadoVictima.escudoRoboHastaMs - ahora
        );
        return message.reply(
          `🛡️ <@${objetivoId}> tiene escudo anti-robo activo por **${restanteEscudo}**. Elegí a otro objetivo.`
        );
      }

      let saldoLadron = 0;
      let saldoVictima = 0;
      try {
        saldoLadron = await obtenerSaldoVividos(message.author.id);
        saldoVictima = await obtenerSaldoVividos(objetivoId);
      } catch (err) {
        console.error("Error consultando saldos en .robar:", err);
        return message.reply("❌ Error al consultar los saldos en Supabase.");
      }

      if (saldoLadron < SALDO_MINIMO) {
        return message.reply(
          `❌ Necesitás al menos **${SALDO_MINIMO} coins** en tu billetera para intentar un robo (tenés **${saldoLadron.toLocaleString("es-AR")} coins**).`
        );
      }

      if (saldoVictima < SALDO_MINIMO) {
        return message.reply(
          `❌ <@${objetivoId}> no tiene al menos **${SALDO_MINIMO} coins** fuera de sus tarritos (tiene **${saldoVictima.toLocaleString("es-AR")} coins** en billetera).`
        );
      }

      try {
        await actualizarEstadoUsuarioDB(message.author.id, {
          ultimo_robo_ms: ahora,
        });
      } catch (err) {
        console.error("Error guardando ultimo_robo_ms en .robar:", err);
        return message.reply("❌ Error al registrar el intento en Supabase.");
      }

      const exito = randomInt(0, 100) < 45;

      if (exito) {
        const montoRobado = Math.max(
          1,
          Math.min(300, Math.floor(saldoVictima * 0.25))
        );

        let nuevoSaldoLadron = 0;
        try {
          await modificarCoinsVividos(objetivoId, -montoRobado);
          nuevoSaldoLadron = await modificarCoinsVividos(
            message.author.id,
            montoRobado
          );
          await actualizarEstadoUsuarioDB(objetivoId, {
            escudo_robo_hasta_ms: ahora + ESCUDO_VICTIMA_MS,
          });
        } catch (err) {
          console.error("Error aplicando robo exitoso en .robar:", err);
          return message.reply(
            "❌ Hubo un error al actualizar los saldos en Supabase."
          );
        }

        const embedExito = new EmbedBuilder()
          .setColor(0x2ecc71)
          .setTitle("🥷 ¡ROBO EXITOSO!")
          .setDescription(
            `🕵️ <@${message.author.id}> le robó **+${montoRobado.toLocaleString("es-AR")} coins** de la billetera a <@${objetivoId}>.\n\n` +
              `💰 **Tu saldo actual:** **${nuevoSaldoLadron.toLocaleString("es-AR")} coins**\n` +
              `🛡️ <@${objetivoId}> quedó protegido contra robos por **2 horas**.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos (1 cada 2h)" });

        return message.reply({
          content: `<@${objetivoId}>`,
          embeds: [embedExito],
        });
      }

      const multa = Math.max(
        1,
        Math.min(
          saldoLadron,
          Math.min(250, Math.max(20, Math.floor(saldoLadron * 0.2)))
        )
      );

      let nuevoSaldoLadron = 0;
      let nuevoSaldoVictima = 0;
      try {
        nuevoSaldoLadron = await modificarCoinsVividos(
          message.author.id,
          -multa
        );
        nuevoSaldoVictima = await modificarCoinsVividos(objetivoId, multa);
      } catch (err) {
        console.error("Error aplicando multa en .robar:", err);
        return message.reply(
          "❌ Hubo un error al aplicar la multa en Supabase."
        );
      }

      const embedFallo = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle("🚨 ¡TE ATRAPARON ROBANDO!")
        .setDescription(
          `👮 <@${message.author.id}> intentó robarle a <@${objetivoId}> pero lo atraparon.\n\n` +
            `💸 **Multa pagada:** **-${multa.toLocaleString("es-AR")} coins** (entregados a <@${objetivoId}>)\n` +
            `💰 **Tu saldo actual:** **${nuevoSaldoLadron.toLocaleString("es-AR")} coins**\n` +
            `💳 **Saldo de <@${objetivoId}>:** **${nuevoSaldoVictima.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos (1 cada 2h)" });

      return message.reply({
        content: `<@${objetivoId}>`,
        embeds: [embedFallo],
      });
    }

    // --- .MINAS <MONTO> [4-8] ---
    if (comando === ".minas") {
      const tienePartidaActiva = [...minasActivas.values()].some(
        (p) => p.userId === message.author.id && !p.finalizada
      );
      if (tienePartidaActiva) {
        return message.reply(
          "⚠️ Ya tenés una partida de **Minas** abierta. Terminala o cobrala primero."
        );
      }

      const monto = parseInt(rawArgs[1], 10);
      const cantidadMinas =
        rawArgs[2] !== undefined
          ? parseInt(rawArgs[2], 10)
          : MIN_MINAS_PERMITIDAS;

      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS ||
        isNaN(cantidadMinas) ||
        cantidadMinas < MIN_MINAS_PERMITIDAS ||
        cantidadMinas > MAX_MINAS_PERMITIDAS
      ) {
        return message.reply(
          `⚠️ Uso correcto: \`.minas <monto> [${MIN_MINAS_PERMITIDAS}-${MAX_MINAS_PERMITIDAS}]\` (apuesta entre **10** y **100.000 coins**, mínimo **${MIN_MINAS_PERMITIDAS} minas** en tablero de **16 casillas**). Ejemplo: \`.minas 500 4\``
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .minas:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .minas:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "minas_play",
        1,
        message.channel
      );

      const posiciones = Array.from(
        { length: TOTAL_CASILLAS_MINAS },
        (_, i) => i
      );
      const minas = [];
      for (let i = 0; i < cantidadMinas; i++) {
        const idx = randomInt(0, posiciones.length);
        const [elegida] = posiciones.splice(idx, 1);
        minas.push(elegida);
      }

      const partida = {
        userId: message.author.id,
        monto,
        cantidadMinas,
        minas,
        descubiertas: [],
        finalizada: false,
        bloqueadaAccion: false,
        timeoutId: null,
      };

      const msgMinas = await message.reply({
        embeds: [
          crearEmbedMinas(
            partida,
            "ACTIVA",
            "👉 Elegí una casilla segura para subir el multiplicador o cobrá cuando quieras."
          ),
        ],
        components: componentesMinas(partida, false),
      });

      partida.timeoutId = setTimeout(async () => {
        try {
          const actual = minasActivas.get(msgMinas.id);
          if (!actual || actual.finalizada) return;
          actual.finalizada = true;
          clearTimeout(actual.timeoutId);
          minasActivas.delete(msgMinas.id);

          const reembolso =
            actual.descubiertas.length > 0
              ? Math.max(
                  1,
                  Math.round(
                    actual.monto *
                      calcularMultiplicadorMinas(
                        actual.cantidadMinas,
                        actual.descubiertas.length
                      )
                  )
                )
              : actual.monto;

          try {
            await modificarCoinsVividos(actual.userId, reembolso);
          } catch (e) {
            console.error("Error reembolsando .minas por timeout:", e);
          }

          await msgMinas
            .edit({
              embeds: [
                crearEmbedMinas(
                  actual,
                  "EXPIRADA",
                  `⌛ Se acabó el tiempo. Se devolvieron **${reembolso.toLocaleString("es-AR")} coins** a <@${actual.userId}>.`
                ),
              ],
              components: componentesMinas(actual, true),
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .minas:", err);
        }
      }, 3 * 60 * 1000);

      minasActivas.set(msgMinas.id, partida);
      return;
    }

    // --- .BLACKJACK <MONTO> ---
    if (comando === ".blackjack") {
      const tienePartidaActiva = [...blackjackActivos.values()].some(
        (p) => p.userId === message.author.id && !p.finalizada
      );
      if (tienePartidaActiva) {
        return message.reply(
          "⚠️ Ya tenés una partida de **Blackjack** abierta. Terminala antes de empezar otra."
        );
      }

      const monto = parseInt(rawArgs[1], 10);
      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.blackjack <monto>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.blackjack 200`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .blackjack:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .blackjack:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "bj_play",
        1,
        message.channel
      );

      const partida = {
        userId: message.author.id,
        monto,
        manoJugador: [robarCartaBlackjack(), robarCartaBlackjack()],
        manoBanca: [robarCartaBlackjack(), robarCartaBlackjack()],
        finalizada: false,
        bloqueadaAccion: false,
        timeoutId: null,
      };

      const ptsJugadorInicial = calcularPuntajeBlackjack(partida.manoJugador);
      const ptsBancaInicial = calcularPuntajeBlackjack(partida.manoBanca);

      if (ptsJugadorInicial === 21) {
        partida.finalizada = true;

        if (ptsBancaInicial === 21) {
          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              partida.monto
            );
          } catch (e) {
            console.error("Error reembolsando empate natural blackjack:", e);
          }

          return message.reply({
            embeds: [
              crearEmbedBlackjack(
                partida,
                false,
                "EMPATE",
                `🤝 Ambos tienen **21**. Se devolvieron **${partida.monto.toLocaleString("es-AR")} coins**.\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: [botonesBlackjack(true)],
          });
        }

        const premioBj = Math.round(partida.monto * 2.5);
        let nuevoSaldo = 0;
        try {
          nuevoSaldo = await modificarCoinsVividos(partida.userId, premioBj);
          await registrarResultadoVividos(partida.userId, true);
          await avanzarProgresoMision(
            partida.userId,
            "bj_win",
            1,
            message.channel
          );
        } catch (e) {
          console.error("Error pagando blackjack natural:", e);
        }

        return message.reply({
          embeds: [
            crearEmbedBlackjack(
              partida,
              false,
              "GANO",
              `🔥 **¡BLACKJACK NATURAL!** Cobraste **+${premioBj.toLocaleString("es-AR")} coins** (x2.5).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
            ),
          ],
          components: [botonesBlackjack(true)],
        });
      }

      const msgBj = await message.reply({
        embeds: [
          crearEmbedBlackjack(
            partida,
            true,
            "JUGANDO",
            "👉 Usá **Pedir carta** o **Plantarse** (tenés **5 minutos**; se renueva al pedir carta)."
          ),
        ],
        components: [botonesBlackjack(false)],
      });

      programarTimeoutBlackjack(msgBj.id, partida, msgBj);
      blackjackActivos.set(msgBj.id, partida);
      return;
    }

    // --- .DUELO @USUARIO <MONTO> ---
    if (comando === ".duelo") {
      const rivalId = extraerIdUsuario(rawArgs[1]);
      const monto = parseInt(rawArgs[2], 10);

      if (!rivalId || !monto || isNaN(monto) || monto < 10) {
        return message.reply(
          "⚠️ Uso correcto: `.duelo @usuario <monto>` (mínimo **10 coins**). Ejemplo: `.duelo @amigo 150`"
        );
      }

      if (rivalId === message.author.id) {
        return message.reply("❌ No podés desafiarte a vos mismo.");
      }

      const miembroRival = await message.guild.members
        .fetch(rivalId)
        .catch(() => null);
      if (!miembroRival || miembroRival.user.bot) {
        return message.reply(
          "❌ Tenés que mencionar a un usuario válido del servidor (que no sea un bot)."
        );
      }

      try {
        const saldoRetador = await obtenerSaldoVividos(message.author.id);
        if (saldoRetador < monto) {
          return message.reply(
            `❌ No tenés suficientes coins. Tu saldo actual es **${saldoRetador.toLocaleString("es-AR")} coins**.`
          );
        }

        const saldoRival = await obtenerSaldoVividos(rivalId);
        if (saldoRival < monto) {
          return message.reply(
            `❌ <@${rivalId}> no tiene suficientes coins para aceptar (**${saldoRival.toLocaleString("es-AR")} coins**).`
          );
        }
      } catch (err) {
        console.error("Error verificando saldos en .duelo:", err);
        return message.reply("❌ Error al consultar los saldos en Supabase.");
      }

      const embedDuelo = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle("🪙 DUELO CARA O CRUZ")
        .setDescription(
          `⚔️ <@${message.author.id}> desafió a <@${rivalId}>.\n\n` +
            `💰 **Apuesta:** **${monto.toLocaleString("es-AR")} coins** cada uno\n` +
            `🏦 **Pozo total:** **${(monto * 2).toLocaleString("es-AR")} coins**\n\n` +
            `👉 <@${rivalId}>, tenés **60 segundos** para aceptar o rechazar.`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      const rowDuelo = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("duelo_aceptar")
          .setLabel("Aceptar duelo")
          .setEmoji("🪙")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("duelo_rechazar")
          .setLabel("Rechazar")
          .setEmoji("❌")
          .setStyle(ButtonStyle.Danger)
      );

      const msgDuelo = await message.reply({
        content: `<@${rivalId}>`,
        embeds: [embedDuelo],
        components: [rowDuelo],
      });

      const timeoutId = setTimeout(async () => {
        try {
          const dueloActual = duelosActivos.get(msgDuelo.id);
          if (!dueloActual || dueloActual.resuelto) return;
          dueloActual.resuelto = true;
          clearTimeout(dueloActual.timeoutId);
          duelosActivos.delete(msgDuelo.id);

          const embedExpirado = EmbedBuilder.from(embedDuelo)
            .setColor(0x95a5a6)
            .setDescription(
              `⌛ El duelo entre <@${message.author.id}> y <@${rivalId}> por **${monto.toLocaleString("es-AR")} coins** expiró.`
            );

          await msgDuelo
            .edit({
              embeds: [embedExpirado],
              components: [],
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .duelo:", err);
        }
      }, 60 * 1000);

      duelosActivos.set(msgDuelo.id, {
        retadorId: message.author.id,
        rivalId,
        monto,
        resuelto: false,
        timeoutId,
      });

      return;
    }

    // --- .RULETA <MONTO> <ROJO|NEGRO|VERDE> ---
    if (comando === ".ruleta") {
      const monto = parseInt(rawArgs[1], 10);
      const colorElegido = (rawArgs[2] || "").toLowerCase();

      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS ||
        !["rojo", "negro", "verde"].includes(colorElegido)
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.ruleta <monto> <rojo|negro|verde>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.ruleta 200 rojo`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .ruleta:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .ruleta:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "ruleta_play",
        1,
        message.channel
      );

      const casilla = randomInt(0, 18);
      let colorSalido = "negro";
      if (casilla === 0 || casilla === 9) {
        colorSalido = "verde";
      } else if (casilla % 2 === 1) {
        colorSalido = "rojo";
      }

      const gano = colorSalido === colorElegido;
      const multiplicador = colorElegido === "verde" ? 10 : 2;
      const gananciaTotal = gano ? monto * multiplicador : 0;

      let nuevoSaldo = 0;
      let textoCashback = "";
      try {
        if (gananciaTotal > 0) {
          nuevoSaldo = await modificarCoinsVividos(
            message.author.id,
            gananciaTotal
          );
        } else {
          const devuelto = await aplicarCashbackSiTiene(
            message.author.id,
            monto
          );
          if (devuelto > 0) {
            textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
          }
          nuevoSaldo = await obtenerSaldoVividos(message.author.id);
        }
      } catch (err) {
        console.error("Error acreditando premio en .ruleta:", err);
        return message.reply(
          "❌ Hubo un error al actualizar tu saldo final en Supabase."
        );
      }

      const emojiColor = {
        rojo: "🔴 Rojo",
        negro: "⚫ Negro",
        verde: "🟢 Verde",
      };

      const embedRuleta = new EmbedBuilder()
        .setColor(gano ? 0x2ecc71 : 0xe74c3c)
        .setTitle("🎡 RULETA DE COLORES")
        .setDescription(
          `👤 **Jugador:** <@${message.author.id}>\n` +
            `🎯 **Elegiste:** ${emojiColor[colorElegido]} (**${monto.toLocaleString("es-AR")} coins**)\n` +
            `🎲 **Salió:** ${emojiColor[colorSalido]}\n\n` +
            (gano
              ? `🎉 **¡GANASTE!** Recibiste **+${gananciaTotal.toLocaleString("es-AR")} coins** (x${multiplicador}).`
              : `💸 **Perdiste** **${monto.toLocaleString("es-AR")} coins**.`) +
            textoCashback +
            `\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      return message.reply({
        embeds: [embedRuleta],
      });
    }

    // --- .SLOTS <MONTO> ---
    if (comando === ".slots") {
      const monto = parseInt(rawArgs[1], 10);
      if (
        !monto ||
        isNaN(monto) ||
        monto < MIN_APUESTA_MINIJUEGOS ||
        monto > MAX_APUESTA_MINIJUEGOS
      ) {
        return message.reply(
          "⚠️ Uso correcto: `.slots <monto>` (apuesta entre **10** y **100.000 coins**). Ejemplo: `.slots 100`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error obteniendo saldo en .slots:", err);
        return message.reply("❌ Error al consultar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins. Tu saldo es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      try {
        await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta en .slots:", err);
        return message.reply("❌ Error al descontar tu apuesta en Supabase.");
      }

      registrarCooldownMinijuego(message.author.id);
      await avanzarProgresoMision(
        message.author.id,
        "slots_play",
        1,
        message.channel
      );

      const simbolos = ["🪙", "👑", "💎", "🔥", "💀"];
      const r1 = simbolos[randomInt(0, simbolos.length)];
      const r2 = simbolos[randomInt(0, simbolos.length)];
      const r3 = simbolos[randomInt(0, simbolos.length)];

      let multiplicador = 0;
      let tituloResultado = "🎰 TRAGAMONEDAS";
      let lineaResultado = `💸 No hubo combinación ganadora (-${monto.toLocaleString("es-AR")} coins).`;

      if (r1 === r2 && r2 === r3) {
        multiplicador = r1 === "🪙" || r1 === "👑" ? 8 : 4;
        const premio = monto * multiplicador;
        tituloResultado = "🎰 ¡TRIPLE JACKPOT EN SLOTS!";
        lineaResultado = `🎉 **¡3 IGUALES!** Ganaste **+${premio.toLocaleString("es-AR")} coins** (x${multiplicador}).`;
      } else if (r1 === r2 || r1 === r3 || r2 === r3) {
        multiplicador = 1.5;
        const premio = Math.round(monto * multiplicador);
        tituloResultado = "🎰 ¡DOBLE COINCIDENCIA EN SLOTS!";
        lineaResultado = `✨ **¡2 IGUALES!** Recibiste **+${premio.toLocaleString("es-AR")} coins** (x1.5).`;
      }

      const gananciaTotal =
        multiplicador > 0 ? Math.round(monto * multiplicador) : 0;

      let estadoItems;
      try {
        estadoItems = await obtenerEstadoItemsUsuario(message.author.id);
        if (estadoItems.boosterSlots) {
          await actualizarEstadoUsuarioDB(message.author.id, {
            booster_slots: false,
          });
        }
      } catch (err) {
        console.error("Error consultando/limpiando booster_slots:", err);
        estadoItems = { boosterSlots: false, cashback50: false };
      }

      const teniaBooster = estadoItems.boosterSlots;

      let nuevoSaldo = 0;
      let textoExtraItem = "";
      try {
        if (gananciaTotal > 0) {
          let bonoExtra = 0;
          if (teniaBooster) {
            const gananciaNeta = Math.max(0, gananciaTotal - monto);
            bonoExtra = Math.min(Math.floor(gananciaNeta * 0.25), 1000);
            if (bonoExtra > 0) {
              textoExtraItem = `\n🎯 **Booster Slots (+25%):** **+${bonoExtra.toLocaleString("es-AR")} coins** extra.`;
            }
          }
          nuevoSaldo = await modificarCoinsVividos(
            message.author.id,
            gananciaTotal + bonoExtra
          );
        } else {
          if (teniaBooster) {
            const reintegroBooster = Math.min(Math.floor(monto * 0.5), 1000);
            if (reintegroBooster > 0) {
              nuevoSaldo = await modificarCoinsVividos(
                message.author.id,
                reintegroBooster
              );
              textoExtraItem = `\n🎯 **Booster Slots:** recuperaste el 50% (**+${reintegroBooster.toLocaleString("es-AR")} coins**).`;
            } else {
              nuevoSaldo = await obtenerSaldoVividos(message.author.id);
            }
          } else {
            const devuelto = await aplicarCashbackSiTiene(
              message.author.id,
              monto
            );
            if (devuelto > 0) {
              textoExtraItem = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
            }
            nuevoSaldo = await obtenerSaldoVividos(message.author.id);
          }
        }
      } catch (err) {
        console.error("Error actualizando saldo en .slots:", err);
        return message.reply(
          "❌ Hubo un error al actualizar tu saldo final en Supabase."
        );
      }

      const embedSlots = new EmbedBuilder()
        .setColor(gananciaTotal > 0 ? 0x2ecc71 : 0xe74c3c)
        .setTitle(tituloResultado)
        .setDescription(
          `👤 **Jugador:** <@${message.author.id}>\n` +
            `💵 **Apuesta:** **${monto.toLocaleString("es-AR")} coins**\n\n` +
            `╔═════════════╗\n` +
            `   ${r1}  |  ${r2}  |  ${r3}\n` +
            `╚═════════════╝\n\n` +
            `${lineaResultado}${textoExtraItem}\n` +
            `💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      return message.reply({
        embeds: [embedSlots],
      });
    }

    // --- .PPT @USUARIO <MONTO> ---
    if (comando === ".ppt") {
      const rivalId = extraerIdUsuario(rawArgs[1]);
      const monto = parseInt(rawArgs[2], 10);

      if (!rivalId || !monto || isNaN(monto) || monto < 10) {
        return message.reply(
          "⚠️ Uso correcto: `.ppt @usuario <monto>` (mínimo **10 coins**). Ejemplo: `.ppt @amigo 100`"
        );
      }

      if (rivalId === message.author.id) {
        return message.reply("❌ No podés jugar PPT contra vos mismo.");
      }

      const miembroRival = await message.guild.members
        .fetch(rivalId)
        .catch(() => null);
      if (!miembroRival || miembroRival.user.bot) {
        return message.reply(
          "❌ Tenés que mencionar a un usuario válido del servidor (que no sea un bot)."
        );
      }

      try {
        const saldoRetador = await obtenerSaldoVividos(message.author.id);
        if (saldoRetador < monto) {
          return message.reply(
            `❌ No tenés suficientes coins. Tu saldo actual es **${saldoRetador.toLocaleString("es-AR")} coins**.`
          );
        }

        const saldoRival = await obtenerSaldoVividos(rivalId);
        if (saldoRival < monto) {
          return message.reply(
            `❌ <@${rivalId}> no tiene suficientes coins para aceptar (**${saldoRival.toLocaleString("es-AR")} coins**).`
          );
        }
      } catch (err) {
        console.error("Error verificando saldos en .ppt:", err);
        return message.reply("❌ Error al consultar los saldos en Supabase.");
      }

      const embedPpt = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle("✂️ PIEDRA, PAPEL O TIJERA")
        .setDescription(
          `⚔️ <@${message.author.id}> desafió a <@${rivalId}>.\n\n` +
            `💰 **Apuesta:** **${monto.toLocaleString("es-AR")} coins** cada uno\n` +
            `🏦 **Pozo total:** **${(monto * 2).toLocaleString("es-AR")} coins**\n\n` +
            `👉 <@${rivalId}>, tenés **60 segundos** para aceptar el reto.`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      const rowPptReto = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ppt_aceptar")
          .setLabel("Aceptar reto")
          .setEmoji("✂️")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("ppt_rechazar")
          .setLabel("Rechazar")
          .setEmoji("❌")
          .setStyle(ButtonStyle.Danger)
      );

      const msgPpt = await message.reply({
        content: `<@${rivalId}>`,
        embeds: [embedPpt],
        components: [rowPptReto],
      });

      const timeoutId = setTimeout(async () => {
        try {
          const partida = pptActivos.get(msgPpt.id);
          if (!partida || partida.finalizada) return;
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          pptActivos.delete(msgPpt.id);

          const embedExpirado = EmbedBuilder.from(embedPpt)
            .setColor(0x95a5a6)
            .setDescription(
              `⌛ El desafío de PPT entre <@${message.author.id}> y <@${rivalId}> por **${monto.toLocaleString("es-AR")} coins** expiró.`
            );

          await msgPpt
            .edit({
              embeds: [embedExpirado],
              components: [],
            })
            .catch(() => {});
        } catch (err) {
          console.error("Error en timeout de .ppt:", err);
        }
      }, 60 * 1000);

      pptActivos.set(msgPpt.id, {
        jugadorA: message.author.id,
        jugadorB: rivalId,
        monto,
        aceptado: false,
        jugadaA: null,
        jugadaB: null,
        finalizada: false,
        timeoutId,
      });

      return;
    }

    // ===================== .MISION / .MISIONES (5 MISIONES DIARIAS • 1 CADA 2H • +150 COINS) =====================

    if (comando === ".mision" || comando === ".misiones") {
      const ahora = Date.now();
      const soloVer = message.channel.id === CANAL_EXTRA_PERFIL_ROBAR_ID;

      let estadoMisiones;
      try {
        estadoMisiones = await obtenerMisionesHoy(message.author.id);
      } catch (err) {
        console.error("Error en .mision:", err);
        return message.reply("❌ Error al cargar tus misiones diarias.");
      }

      const misiones = estadoMisiones.misiones;
      const cooldownRestante2h = obtenerCooldownMision2hRestante(
        estadoMisiones.ultimoCobroMs,
        ahora
      );

      let cobradaAhora = null;
      let nuevoSaldo = null;

      if (!soloVer && !cooldownRestante2h) {
        const idxLista = misiones.findIndex(
          (m) => !m.reclamada && m.progreso >= m.objetivo
        );

        if (idxLista !== -1) {
          const objetivoMision = misiones[idxLista];
          const misionesGuardadas = misiones.map((m, i) =>
            i === idxLista ? { ...m, reclamada: true } : m
          );

          try {
            nuevoSaldo = await modificarCoinsVividos(
              message.author.id,
              PREMIO_MISION_COINS
            );
            await actualizarEstadoUsuarioDB(message.author.id, {
              misiones_json: misionesGuardadas.map(
                ({ id, tipo, progreso, objetivo, reclamada }) => ({
                  id,
                  tipo,
                  progreso,
                  objetivo,
                  reclamada,
                })
              ),
              ultimo_cobro_mision_ms: ahora,
            });
            ultimoCobroMisionMs.set(message.author.id, ahora);
            misiones[idxLista].reclamada = true;
            cobradaAhora = objetivoMision;
          } catch (err) {
            console.error("Error cobrando misión en .mision:", err);
            return message.reply(
              "❌ Error al acreditar las coins de tu misión."
            );
          }
        }
      }

      const cooldownActualizado = obtenerCooldownMision2hRestante(
        cobradaAhora ? ahora : estadoMisiones.ultimoCobroMs,
        ahora
      );

      const totalReclamadas = misiones.filter((m) => m.reclamada).length;
      const lineasMisiones = misiones
        .map((m, idx) => {
          if (m.reclamada) {
            return `**${idx + 1}.** ~~${m.titulo}~~ — ✅ **Realizada**`;
          }
          if (m.progreso >= m.objetivo) {
            return `**${idx + 1}.** ${m.titulo} — **${m.progreso}/${m.objetivo}** 🎁 *Lista*`;
          }
          return `**${idx + 1}.** ${m.titulo} — **${m.progreso}/${m.objetivo}**`;
        })
        .join("\n");

      let bloqueCobro = "";
      if (cobradaAhora) {
        bloqueCobro =
          `\n🎉 **¡Misión completada!** Cobraste **${cobradaAhora.titulo}** por **+${PREMIO_MISION_COINS.toLocaleString("es-AR")} coins**` +
          (nuevoSaldo !== null
            ? `\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
            : "") +
          "\n";
      }

      const estadoEsperaTexto = cooldownActualizado
        ? `⏳ **Espera de 2h activa:** podés completar/cobrar la próxima misión en **${cooldownActualizado}**.`
        : `🟢 **Listo para avanzar:** podés completar tu próxima misión ahora mismo.`;

      const instruccionPie = soloVer
        ? `👀 *Modo solo consulta en este canal. Las recompensas se acreditan y notifican en <#${CANAL_MINIJUEGOS_ID}> o <#${CANAL_CASINO_VIVIDOS_ID}>.*`
        : `📌 *Máximo **1 misión** cada **2 horas** (hasta **${misiones.length}** por día, **+${PREMIO_MISION_COINS} coins** c/u).*`;

      const respuestaMision = await message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(totalReclamadas === misiones.length ? 0x2ecc71 : 0x9b59b6)
            .setTitle("📋 MISIONES DIARIAS DE VAGANCIA")
            .setDescription(
              `🎯 **Realizadas hoy:** **${totalReclamadas}/${misiones.length}** • **Premio:** **+${PREMIO_MISION_COINS} coins** c/u\n\n` +
                `${lineasMisiones}\n` +
                `${bloqueCobro}\n` +
                `${estadoEsperaTexto}\n` +
                `${instruccionPie}`
            )
            .setThumbnail(COINS_IMAGE_URL)
            .setFooter({
              text: "VAGANCIA • 5 Misiones Diarias (1 cada 2h)",
            }),
        ],
      });

      if (cobradaAhora) {
        await notificarRecompensaMision(
          message.channel,
          message.author.id,
          [cobradaAhora.titulo],
          PREMIO_MISION_COINS,
          nuevoSaldo
        );
      }

      return respuestaMision;
    }

    // ===================== .LABURO (60 BASE / 120 TAG VG / +50% BOOSTER) =====================

    if (comando === ".laburo") {
      const ahora = Date.now();

      let estadoItems;
      try {
        estadoItems = await obtenerEstadoItemsUsuario(message.author.id);
      } catch (err) {
        console.error("Error consultando estado en .laburo:", err);
        return message.reply("❌ Error al consultar tu estado en Supabase.");
      }

      const restanteMs = estadoItems.ultimoLaburoMs + COOLDOWN_LABURO_MS - ahora;

      if (restanteMs > 0) {
        return message
          .reply(
            `⏳ Ya hiciste tu laburo. Podés volver a ejecutar \`.laburo\` en **${formatearTiempoRestante(restanteMs)}**.`
          )
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 7000));
      }

      const usuarioActualizado = await client.users
        .fetch(message.author.id)
        .catch(() => message.author);

      const tieneTagVg = tieneEtiquetaServidor(
        usuarioActualizado,
        message.member,
        message.guild.id
      );
      const esBoosterUser = Boolean(message.member?.premiumSince);

      let recompensa = tieneTagVg ? 120 : 60;
      if (esBoosterUser) {
        recompensa = Math.round(recompensa * 1.5);
      }

      const frase =
        LABUROS_VAGANCIA[randomInt(0, LABUROS_VAGANCIA.length)];

      let nuevoSaldo = 0;
      try {
        nuevoSaldo = await modificarCoinsVividos(
          message.author.id,
          recompensa
        );
        await actualizarEstadoUsuarioDB(message.author.id, {
          ultimo_laburo_ms: ahora,
        });
      } catch (err) {
        console.error("Error acreditando coins en .laburo:", err);
        return message.reply(
          "❌ Error al acreditar tus coins de `.laburo` en Supabase."
        );
      }

      const embedLaburo = new EmbedBuilder()
        .setColor(tieneTagVg || esBoosterUser ? 0x2ecc71 : 0x9b59b6)
        .setTitle("💼 LABURO COMPLETADO")
        .setDescription(
          `🛠️ ${frase} **+${recompensa.toLocaleString("es-AR")} coins**, <@${message.author.id}>.\n\n` +
            `🏷️ **Etiqueta VG:** ${tieneTagVg ? "✅ Activa (x2)" : "❌ No detectada"}\n` +
            `💎 **Server Booster:** ${esBoosterUser ? "✅ Activo (+50%)" : "❌ No activo"}\n` +
            `💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**\n` +
            `⏳ **Próximo laburo:** en **6h**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Sistema de Vividos (cada 6h)" });

      return message.reply({
        embeds: [embedLaburo],
      });
    }

    // ===================== .DIARIO (30 BASE / 90 CON X3 7D / +50% BOOSTER) =====================

    if (comando === ".diario") {
      const usuarioActualizado = await client.users
        .fetch(message.author.id)
        .catch(() => message.author);

      if (
        !tieneEtiquetaServidor(
          usuarioActualizado,
          message.member,
          message.guild.id
        )
      ) {
        return message
          .reply(
            "❌ Para reclamar tus **coins diarios** tenés que tener puesta la **etiqueta del servidor (VG)** en tu perfil."
          )
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 7000));
      }

      let estadoItems;
      try {
        estadoItems = await obtenerEstadoItemsUsuario(message.author.id);
      } catch (err) {
        console.error("Error consultando diario_x3 en .diario:", err);
        return message.reply("❌ Error al consultar tu estado en Supabase.");
      }

      const ahora = Date.now();
      const tieneMultiX3 = estadoItems.diarioX3HastaMs > ahora;
      const esBoosterUser = Boolean(message.member?.premiumSince);

      let recompensaDiaria = tieneMultiX3 ? 90 : 30;
      if (esBoosterUser) {
        recompensaDiaria = Math.round(recompensaDiaria * 1.5);
      }

      const saldoAntes = await obtenerSaldoVividos(message.author.id).catch(
        () => 0
      );

      const { data, error } = await conReintentoSupabase(() =>
        supabase.rpc("vividos_reclamar_diario", {
          p_user_id: message.author.id,
          p_recompensa: recompensaDiaria,
        })
      );

      if (error) {
        console.error("Error en .diario:", error);
        return message.reply(
          "❌ Error al procesar tu recompensa diaria en Supabase."
        );
      }

      if (!data?.ok) {
        return message
          .reply(
            `⏳ Ya reclamaste tus coins diarios. Podés volver a reclamar **<t:${data.proxima_unix}:R>**.`
          )
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 7000));
      }

      let saldoFinal = Number(data.nuevo_saldo || 0);
      const acreditadoReal = saldoFinal - saldoAntes;
      if (acreditadoReal > 0 && acreditadoReal < recompensaDiaria) {
        const diferencia = recompensaDiaria - acreditadoReal;
        saldoFinal = await modificarCoinsVividos(message.author.id, diferencia);
      }

      const tiempoX3 = tieneMultiX3
        ? formatearTiempoRestante(estadoItems.diarioX3HastaMs - ahora)
        : null;

      const embedDiario = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle(
          tieneMultiX3
            ? "🎁 RECOMPENSA DIARIA x3 RECLAMADA"
            : "🎁 RECOMPENSA DIARIA RECLAMADA"
        )
        .setDescription(
          `¡Gracias por llevar la etiqueta del servidor, <@${message.author.id}>!\n\n` +
            `🪙 **Recibiste:** **+${recompensaDiaria} coins**\n` +
            `📈 **Multiplicador x3 (7d):** ${tieneMultiX3 ? `✅ Activo (quedan **${tiempoX3}**)` : "❌ Inactivo"}\n` +
            `💎 **Server Booster (+50%):** ${esBoosterUser ? "✅ Activo" : "❌ Inactivo"}\n` +
            `💰 **Saldo actual:** **${saldoFinal.toLocaleString("es-AR")} coins**\n` +
            `⏰ **Próximo reclamo:** <t:${data.proxima_unix}:R>`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Sistema de Vividos" });

      return message.reply({
        embeds: [embedDiario],
      });
    }

    // ===================== .TOPCOINS =====================

    if (comando === ".topcoins") {
      const { data: filas, error } = await conReintentoSupabase(() =>
        supabase
          .from("vividos_usuarios")
          .select("discord_id, coins, victorias, derrotas, winrate")
          .order("victorias", { ascending: false })
          .order("winrate", { ascending: false })
          .order("coins", { ascending: false })
      );

      if (error) {
        console.error("Error consultando .topcoins:", error);
        return message.reply("❌ Error al obtener el ranking de Vividos.");
      }

      const ranking = filas || [];
      const top10 = ranking.slice(0, 10);
      const medallas = ["🥇", "🥈", "🥉"];

      const descripcion =
        top10.length > 0
          ? top10
              .map((row, idx) => {
                const puesto = medallas[idx] || `**#${idx + 1}**`;
                const wins = Number(row.victorias || 0);
                const derrotas = Number(row.derrotas || 0);
                const totalPartidas = wins + derrotas;
                const winrate =
                  row.winrate !== null && row.winrate !== undefined
                    ? Number(row.winrate)
                    : totalPartidas > 0
                    ? Math.round((wins / totalPartidas) * 100)
                    : 0;
                const monedas = Number(row.coins || 0).toLocaleString("es-AR");

                return (
                  `${puesto} <@${row.discord_id}> — ` +
                  `🏆 **${wins}W** / 💀 **${derrotas}L** • ` +
                  `📊 **${winrate}%** WR • ` +
                  `🪙 **${monedas} coins**`
                );
              })
              .join("\n")
          : "*Todavía no hay jugadores registrados en este ranking.*";

      const indiceUsuario = ranking.findIndex(
        (row) => row.discord_id === message.author.id
      );

      const embedRanking = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle("🏆 TOP 10 WINS — VIVIDOS")
        .setDescription(descripcion)
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({
          text:
            indiceUsuario !== -1
              ? `Tu posición actual: #${indiceUsuario + 1} • VAGANCIA`
              : "Todavía no figurás en el ranking • VAGANCIA",
        });

      return message.reply({
        embeds: [embedRanking],
      });
    }

    // ===================== .APOSTAR <MONTO> EN SALA DE VIVIDO =====================

    if (comando === ".apostar") {
      if (!esCanalDeVivido) return;

      const combate = await obtenerCombateVivido(message.channel.id);
      if (!combate || !combate.esVivido) {
        return message.reply(
          "❌ No se encontraron datos activos de esta sala de vivido."
        );
      }

      const esDeEquipoA = combate.equipoA.includes(message.author.id);
      const esDeEquipoB = combate.equipoB.includes(message.author.id);

      if (!esDeEquipoA && !esDeEquipoB) {
        return message.reply(
          "❌ Solo los integrantes del **Equipo 1** o del **Equipo 2** pueden apostar en esta sala."
        );
      }

      if (combate.estadoVivido === "EN_CURSO") {
        return message.reply(
          "🔒 El pozo ya fue cerrado y el combate está en curso. No se pueden modificar las apuestas."
        );
      }

      const monto = parseInt(rawArgs[1], 10);

      if (!monto || isNaN(monto) || monto < 10 || monto > 10000000) {
        return message.reply(
          "⚠️ Uso correcto: `.apostar <monto>` (mínimo **10 coins**). Ejemplo: `.apostar 250`"
        );
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(message.author.id);
      } catch (err) {
        console.error("Error consultando saldo en .apostar:", err);
        return message.reply("❌ Error al verificar tu saldo en Supabase.");
      }

      if (saldoActual < monto) {
        return message.reply(
          `❌ No tenés suficientes coins para apostar **${monto.toLocaleString("es-AR")}**. Tu saldo actual es **${saldoActual.toLocaleString("es-AR")} coins**.`
        );
      }

      let nuevoSaldo = 0;
      try {
        nuevoSaldo = await modificarCoinsVividos(message.author.id, -monto);
      } catch (err) {
        console.error("Error descontando apuesta individual:", err);
        return message.reply("❌ Error al descontar tus coins en Supabase.");
      }

      if (!combate.aportes) combate.aportes = {};
      combate.aportes[message.author.id] =
        Number(combate.aportes[message.author.id] || 0) + monto;

      const habiaConfirmados = (combate.confirmados?.size || 0) > 0;
      limpiarConfirmacionesVivido(combate);

      const { pozo1, pozo2, pozoTotal } = calcularTotalesVivido(combate);
      combate.pozoTotal = pozoTotal;

      await guardarSalaVividoDB(message.channel.id, combate);
      await avanzarProgresoMision(
        message.author.id,
        "vivido_apostar",
        1,
        message.channel
      );

      const nombreEquipo = esDeEquipoA ? "🔴 Equipo 1" : "🔵 Equipo 2";

      await message.reply({
        content:
          `🪙 <@${message.author.id}> apostó **+${monto.toLocaleString("es-AR")} coins** en **${nombreEquipo}**.\n` +
          `• **Tu aporte total en esta sala:** **${combate.aportes[message.author.id].toLocaleString("es-AR")} coins**\n` +
          `• **Tu saldo restante:** **${nuevoSaldo.toLocaleString("es-AR")} coins**\n` +
          `• **Pozo Equipo 1:** **${pozo1.toLocaleString("es-AR")} coins** | **Pozo Equipo 2:** **${pozo2.toLocaleString("es-AR")} coins**` +
          (habiaConfirmados
            ? `\n🔄 *Se reiniciaron las confirmaciones porque cambió un monto. Vuelvan a apretar **✅ Confirmar Pozo**.*`
            : ""),
      });

      if (combate.mensajeCombateId) {
        const msgPrincipal = await message.channel.messages
          .fetch(combate.mensajeCombateId)
          .catch(() => null);
        if (msgPrincipal) {
          await msgPrincipal
            .edit({
              embeds: [crearEmbedCombateVivido(combate)],
              components: componentesVivido(combate),
            })
            .catch(() => {});
        }
      }

      return;
    }

    // ===================== .RETIRAR EN SALA DE VIVIDO =====================

    if (comando === ".retirar") {
      if (!esCanalDeVivido) return;

      const combate = await obtenerCombateVivido(message.channel.id);
      if (!combate || !combate.esVivido) return;

      if (combate.estadoVivido === "EN_CURSO") {
        return message.reply(
          "🔒 El pozo ya fue cerrado y el combate está en curso. No podés retirar tus coins."
        );
      }

      const aportado = Number(combate.aportes?.[message.author.id] || 0);
      if (aportado <= 0) {
        return message.reply("⚠️ No tenés coins apostadas en esta sala.");
      }

      let nuevoSaldo = 0;
      try {
        nuevoSaldo = await modificarCoinsVividos(message.author.id, aportado);
      } catch (err) {
        console.error("Error reembolsando en .retirar:", err);
        return message.reply("❌ Error al devolver tus coins en Supabase.");
      }

      delete combate.aportes[message.author.id];
      const habiaConfirmados = (combate.confirmados?.size || 0) > 0;
      limpiarConfirmacionesVivido(combate);

      const { pozoTotal } = calcularTotalesVivido(combate);
      combate.pozoTotal = pozoTotal;

      await guardarSalaVividoDB(message.channel.id, combate);

      await message.reply(
        `↩️ Se te devolvieron **+${aportado.toLocaleString("es-AR")} coins**. Tu saldo actual es **${nuevoSaldo.toLocaleString("es-AR")} coins**.` +
          (habiaConfirmados
            ? `\n🔄 *Se reiniciaron las confirmaciones porque se retiró un aporte.*`
            : "")
      );

      if (combate.mensajeCombateId) {
        const msgPrincipal = await message.channel.messages
          .fetch(combate.mensajeCombateId)
          .catch(() => null);
        if (msgPrincipal) {
          await msgPrincipal
            .edit({
              embeds: [crearEmbedCombateVivido(combate)],
              components: componentesVivido(combate),
            })
            .catch(() => {});
        }
      }

      return;
    }

    // ===================== CREAR FILA VIVIDOS (!vv2) =====================

    if (comando === PREFIX_VIVIDO) {
      if (!esCanalDeVivido) {
        await message.delete().catch(() => {});
        return message.channel
          .send(
            "❌ Este comando solo se puede usar dentro de la categoría de **Vividos**."
          )
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 4000));
      }

      const esAdmin = message.member.permissions.has(
        PermissionsBitField.Flags.Administrator
      );
      const tieneRol = message.member.roles.cache.has(CREAR_FILA_ROLE_ID);

      if (!esAdmin && !tieneRol) {
        await message.delete().catch(() => {});
        return;
      }

      await message.delete().catch(() => {});

      const msg = await message.channel.send({
        embeds: [crearEmbedFilaVividos({ f1: [], f2: [], f3: [] })],
        components: [botonesTripleFila()],
      });

      estadosFilas.set(msg.id, {
        f1: [],
        f2: [],
        f3: [],
        esVivido: true,
      });

      return;
    }

    // ===================== CERRAR SALA DE VIVIDO (!c) =====================

    if (esCanalDeVivido && comando === "!c") {
      const esAdmin = message.member.permissions.has(
        PermissionsBitField.Flags.Administrator
      );
      const esInterVivido = message.member.roles.cache.has(
        INTER_VIVIDOS_ROLE_ID
      );

      if (!esAdmin && !esInterVivido) {
        return message.reply(
          "❌ Solo los administradores e intermediarios de Vividos pueden cerrar esta sala."
        );
      }

      await message.channel.send("⏳ **Cerrando sala...**");

      setTimeout(() => {
        cerrarSalaVivido(message.channel, message.author).catch(() => {});
      }, 1500);
    }
  } catch (err) {
    console.error("❌ Error en messageCreate:", err);
  }
});

// ===================== INTERACCIONES =====================
const boosterEditCooldown = new Map();
client.on("interactionCreate", async (interaction) => {
  try {
    // ===================== INTERACCIONES BOOSTER ROLES =====================

    if (
      interaction.isChatInputCommand() &&
      interaction.commandName === "panelbooster"
    ) {
      if (
        !interaction.member.permissions.has(
          PermissionsBitField.Flags.Administrator
        ) &&
        interaction.user.id !== interaction.guild.ownerId
      ) {
        return interaction.reply({
          content: "⛔ Solo administradores pueden enviar el panel.",
          ephemeral: true,
        });
      }

      const canalPanel =
        (await interaction.guild.channels
          .fetch(PANEL_BOOSTER_CHANNEL_ID)
          .catch(() => null)) || interaction.channel;
      await canalPanel.send({
        embeds: [crearEmbedPanelBooster()],
        components: crearBotonesPanelBooster(),
      });
      return interaction.reply({
        content: `✅ Panel enviado en <#${canalPanel.id}>.`,
        ephemeral: true,
      });
    }

    const customIdStr = interaction.customId || "";
    if (customIdStr.startsWith("vg_booster_")) {
      if (!esBooster(interaction.member)) {
        return interaction.reply({
          content: `❌ Necesitás ser <@&${BOOSTER_ROLE_ID}> para usar este beneficio.`,
          ephemeral: true,
        });
      }

      // 1. Abrir Modal para crear / editar
      if (interaction.isButton() && customIdStr === "vg_booster_crear") {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );

        const modal = new ModalBuilder()
          .setCustomId("vg_booster_modal_save")
          .setTitle("Diseñar tu rol custom");

        const inputNombre = new TextInputBuilder()
          .setCustomId("nombre")
          .setLabel("Nombre del rol")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(50)
          .setRequired(true);
        if (actual?.role_name) inputNombre.setValue(actual.role_name);

        const inputColor1 = new TextInputBuilder()
          .setCustomId("color1")
          .setLabel("Color principal HEX (ej: #9b59b6)")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(7)
          .setRequired(true);
        if (actual?.color_primary) inputColor1.setValue(actual.color_primary);

        const inputColor2 = new TextInputBuilder()
          .setCustomId("color2")
          .setLabel("Segundo color HEX para degradado (opcional)")
          .setStyle(TextInputStyle.Short)
          .setMaxLength(7)
          .setRequired(false);
        if (actual?.color_secondary)
          inputColor2.setValue(actual.color_secondary);

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputNombre),
          new ActionRowBuilder().addComponents(inputColor1),
          new ActionRowBuilder().addComponents(inputColor2)
        );

        return interaction.showModal(modal);
      }

      // 2. Recibir Modal y mostrar Vista Previa
      if (
        interaction.isModalSubmit() &&
        customIdStr === "vg_booster_modal_save"
      ) {
        const nombre = interaction.fields.getTextInputValue("nombre").trim();
        const c1 = normalizarHexBooster(
          interaction.fields.getTextInputValue("color1")
        );
        const c2Raw = interaction.fields.getTextInputValue("color2").trim();
        const c2 = c2Raw ? normalizarHexBooster(c2Raw) : null;

        if (!c1) {
          return interaction.reply({
            content:
              "❌ El color principal no es un HEX válido (ej: `#9b59b6`).",
            ephemeral: true,
          });
        }
        if (c2Raw && !c2) {
          return interaction.reply({
            content: "❌ El segundo color no es un HEX válido (ej: `#ff4da6`).",
            ephemeral: true,
          });
        }

        borradoresBooster.set(interaction.user.id, { nombre, c1, c2 });

        const preview = new EmbedBuilder()
          .setColor(parseInt(c1.replace("#", ""), 16))
          .setTitle("👀 Vista previa de tu rol")
          .setDescription(
            `**Nombre:** \`${nombre}\`\n` +
              `**Color principal:** \`${c1}\`\n` +
              `**Segundo color (degradado):** ${c2 ? `\`${c2}\`` : "*Ninguno*"}\n\n` +
              `Si te gusta cómo quedó, apretá **Aplicar cambios**.`
          );

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("vg_booster_aplicar")
            .setLabel("Aplicar cambios")
            .setEmoji("✅")
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId("vg_booster_cancelar_prev")
            .setLabel("Cancelar")
            .setStyle(ButtonStyle.Secondary)
        );

        return interaction.reply({
          embeds: [preview],
          components: [row],
          ephemeral: true,
        });
      }

      if (
        interaction.isButton() &&
        customIdStr === "vg_booster_cancelar_prev"
      ) {
        borradoresBooster.delete(interaction.user.id);
        return interaction.update({
          content: "❌ Cambios cancelados.",
          embeds: [],
          components: [],
        });
      }

      // 3. Aplicar vista previa y crear/editar rol real
      if (interaction.isButton() && customIdStr === "vg_booster_aplicar") {
       const desc = interaction.message.embeds?.[0]?.description || "";
        const mNombre = desc.match(/\*\*Nombre:\*\*\s*`([^`]+)`/);
        const mC1 = desc.match(/\*\*Color principal:\*\*\s*`([^`]+)`/);
        const mC2 = desc.match(/\*\*Segundo color \(degradado\):\*\*\s*`([^`]+)`/);

        if (!mNombre || !mC1) {
          return interaction.update({
            content: "⚠️ La vista previa expiró, abrí **Diseñar rol** de nuevo.",
            embeds: [],
            components: [],
          });
        }

        await interaction.deferUpdate();
        borradoresBooster.delete(interaction.user.id);

        const nombre = mNombre[1].trim();
        const c1 = mC1[1].trim();
        const c2 = mC2 ? mC2[1].trim() : null;
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        let role = actual?.role_id
          ? await interaction.guild.roles.fetch(actual.role_id).catch(() => null)
          : null;

        const payloadColor = c2
          ? {
              colors: {
                primaryColor: parseInt(c1.replace("#", ""), 16),
                secondaryColor: parseInt(c2.replace("#", ""), 16),
              },
            }
          : { color: parseInt(c1.replace("#", ""), 16) };

        try {
          if (role) {
            await role.edit({ name: nombre, ...payloadColor });
          } else {
            role = await interaction.guild.roles.create({
              name: nombre,
              ...payloadColor,
              reason: `Rol custom booster de ${interaction.user.tag}`,
            });
            await interaction.member.roles.add(role).catch(() => {});
          }
        } catch (err) {
          if (c2) {
            if (role) {
              await role.edit({
                name: nombre,
                color: parseInt(c1.replace("#", ""), 16),
              });
            } else {
              role = await interaction.guild.roles.create({
                name: nombre,
                color: parseInt(c1.replace("#", ""), 16),
                reason: `Rol custom booster de ${interaction.user.tag}`,
              });
              await interaction.member.roles.add(role).catch(() => {});
            }
          } else {
            console.error("❌ Error creando/editando rol booster:", err);
            return interaction.editReply({
              content:
                "❌ No pude crear/editar el rol. Revisá que mi rol esté arriba y tenga permiso **Gestionar Roles**.",
              embeds: [],
              components: [],
            });
          }
        }
        // <-- la línea 4885 termina ahí, NO se borra

        const deudorRole = await interaction.guild.roles
          .fetch(DEUDOR_ROLE_ID)
          .catch(() => null);

        if (role && deudorRole) {
          const targetPos = Math.max(1, deudorRole.position - 1);
          await interaction.guild.roles
            .setPositions([{ role: role.id, position: targetPos }])
            .then(() =>
              console.log(
                `✅ Rol ${role.name} movido a posición ${targetPos} (debajo de no borrar)`
              )
            )
            .catch((e) =>
              console.error("❌ No pude mover el rol booster:", e)
            );
        }

        await guardarRolBoosterDB({
          user_id: String(interaction.user.id),
          role_id: String(role.id),
          role_name: nombre,
          color_primary: c1,
          color_secondary: c2,
        });

        return interaction.editReply({
          content: `✅ ¡Listo! Tu rol <@&${role.id}> ya quedó aplicado.`,
          embeds: [],
          components: [],
        });
      }

      // 4. Emoji / Ícono del rol
      // 4. Emoji / Ícono del rol (vía Modal, sin escribir en el canal)
        // 4. Emoji / Ícono del rol (por reacción, 1 minuto, se borra solo)
        if (interaction.isButton() && customIdStr === "vg_booster_emoji") {
          const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
            () => null
          );
          const role = actual?.role_id
            ? await interaction.guild.roles.fetch(actual.role_id).catch(() => null)
            : null;

          if (!role) {
            return interaction.reply({
              content: "⚠️ Primero creá tu rol con **Diseñar rol**.",
              ephemeral: true,
            });
          }
const ahora = Date.now();
          const expira = boosterEditCooldown.get(interaction.user.id) || 0;
          if (ahora < expira) {
            const faltanSeg = Math.ceil((expira - ahora) / 1000);
            return interaction.reply({
              content: `⏳ Esperá **${faltanSeg}s** antes de volver a editar tu rol.`,
              ephemeral: true,
            });
          }
          boosterEditCooldown.set(interaction.user.id, ahora + 180_000); // 3 minutos
          await interaction.deferUpdate();

          const msgReaccion = await interaction.channel.send({
            content: `😄 <@${interaction.user.id}>, reaccioná a este mensaje con el emoji que querés usar en <@&${role.id}> *(tenés **1 minuto**, este mensaje se borra solo)*`,
          });

          const collector = msgReaccion.createReactionCollector({
            filter: (_reaction, user) => user.id === interaction.user.id,
            max: 1,
            time: 60_000, // 1 minuto
          });

          collector.on("collect", async (reaction) => {
            try {
             const emoji = reaction.emoji;
              if (emoji.id) {
                const ext = emoji.animated ? "gif" : "png";
                const url = `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}`;
                await role.setUnicodeEmoji(null).catch(() => {});
                await role.setIcon(url);
              } else {
                await role.setIcon(null).catch(() => {});
                await role.setUnicodeEmoji(emoji.name);
              }

              await interaction.followUp({
                content: `✅ ¡Listo! Se actualizó el ícono de tu rol <@&${role.id}>.`,
                ephemeral: true,
              });
            } catch (err) {
              console.error("❌ Error cambiando ícono del rol booster:", err);
              await interaction.followUp({
                content:
                  "❌ No pude poner ese emoji. Revisá que el servidor tenga nivel de boost para íconos de rol.",
                ephemeral: true,
              });
            } finally {
              await msgReaccion.delete().catch(() => {});
            }
          });

          collector.on("end", async (collected, reason) => {
            if (reason === "time" && collected.size === 0) {
              await msgReaccion.delete().catch(() => {});
              await interaction
                .followUp({
                  content:
                    "⏰ Se acabó el **1 minuto** para elegir el emoji. Volvé a apretar **Ícono / Emoji** cuando quieras.",
                  ephemeral: true,
                })
                .catch(() => {});
            }
          });

          return;
        }

        if (
          interaction.isModalSubmit() &&
          customIdStr === "vg_booster_emoji_modal"
        ) {
          await interaction.deferReply({ ephemeral: true });

          const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
            () => null
          );
          const role = actual?.role_id
            ? await interaction.guild.roles.fetch(actual.role_id).catch(() => null)
            : null;

          if (!role) {
            return interaction.editReply(
              "⚠️ No encontré tu rol. Crealo primero con **Diseñar rol**."
            );
          }

          const raw = interaction.fields.getTextInputValue("emoji_input").trim();
          const matchCustom =
            raw.match(/<a?:[^:]+:(\d+)>/) || raw.match(/^(\d{17,20})$/);

          try {
            if (matchCustom) {
              const emojiId = matchCustom[1];
              const ext = raw.startsWith("<a:") ? "gif" : "png";
              const url = `https://cdn.discordapp.com/emojis/${emojiId}.${ext}`;
              await role.setIcon(url);
            } else {
              await role.setUnicodeEmoji(raw);
            }

            return interaction.editReply(
              `✅ ¡Listo! Se actualizó el ícono de tu rol <@&${role.id}>.`
            );
          } catch (err) {
            console.error("❌ Error cambiando ícono del rol booster:", err);
            return interaction.editReply(
              "❌ No pude poner ese emoji. Asegurate de que el servidor tenga nivel de boost para íconos de rol y de haber pegado un emoji o ID válido."
            );
          }
        }

      // 5. Ver miembros
      if (interaction.isButton() && customIdStr === "vg_booster_miembros") {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        const role = actual?.role_id
          ? await interaction.guild.roles.fetch(actual.role_id).catch(() => null)
          : null;

        if (!role) {
          return interaction.reply({
            content: "⚠️ Todavía no tenés un rol creado.",
            ephemeral: true,
          });
        }

        const miembros = role.members.map((m) => `<@${m.id}>`);
        const desc =
          miembros.length > 0
            ? miembros.slice(0, 50).join(", ") +
              (miembros.length > 50
                ? ` ... y **${miembros.length - 50}** más`
                : "")
            : "*Nadie tiene tu rol todavía.*";

        const embed = new EmbedBuilder()
          .setColor(role.color || 0x9b59b6)
          .setTitle(`👥 Miembros de ${role.name} (${miembros.length})`)
          .setDescription(desc);

        return interaction.reply({ embeds: [embed], ephemeral: true });
      }

      // 6. Dar rol (SIN LÍMITE)
      if (interaction.isButton() && customIdStr === "vg_booster_add") {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        if (!actual?.role_id) {
          return interaction.reply({
            content: "⚠️ Primero creá tu rol con **Diseñar rol**.",
            ephemeral: true,
          });
        }

        const row = new ActionRowBuilder().addComponents(
          new UserSelectMenuBuilder()
            .setCustomId("vg_booster_select_add")
            .setPlaceholder("Elegí a quién darle tu rol")
            .setMinValues(1)
            .setMaxValues(10)
        );

        return interaction.reply({
          content:
            "➕ Seleccioná a las personas que querés **sumar** a tu rol (sin límite):",
          components: [row],
          ephemeral: true,
        });
      }

      if (
        interaction.isUserSelectMenu() &&
        customIdStr === "vg_booster_select_add"
      ) {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        const role = actual?.role_id
          ? await interaction.guild.roles.fetch(actual.role_id).catch(() => null)
          : null;
        if (!role) {
          return interaction.update({
            content: "❌ No encontré tu rol.",
            components: [],
          });
        }

        const agregados = [];
        for (const uid of interaction.values) {
          const member = await interaction.guild.members
            .fetch(uid)
            .catch(() => null);
          if (member) {
            await member.roles.add(role).catch(() => {});
            agregados.push(`<@${uid}>`);
          }
        }

        return interaction.update({
          content: `✅ Se le dio <@&${role.id}> a: ${agregados.join(", ") || "nadie"}.`,
          components: [],
        });
      }

      // 7. Quitar rol (SIN LÍMITE)
      if (interaction.isButton() && customIdStr === "vg_booster_remove") {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        if (!actual?.role_id) {
          return interaction.reply({
            content: "⚠️ Primero creá tu rol con **Diseñar rol**.",
            ephemeral: true,
          });
        }

        const row = new ActionRowBuilder().addComponents(
          new UserSelectMenuBuilder()
            .setCustomId("vg_booster_select_remove")
            .setPlaceholder("Elegí a quién quitarle tu rol")
            .setMinValues(1)
            .setMaxValues(10)
        );

        return interaction.reply({
          content:
            "➖ Seleccioná a las personas que querés **sacar** de tu rol:",
          components: [row],
          ephemeral: true,
        });
      }

      if (
        interaction.isUserSelectMenu() &&
        customIdStr === "vg_booster_select_remove"
      ) {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        const role = actual?.role_id
          ? await interaction.guild.roles.fetch(actual.role_id).catch(() => null)
          : null;
        if (!role) {
          return interaction.update({
            content: "❌ No encontré tu rol.",
            components: [],
          });
        }

        const quitados = [];
        for (const uid of interaction.values) {
          const member = await interaction.guild.members
            .fetch(uid)
            .catch(() => null);
          if (member) {
            await member.roles.remove(role).catch(() => {});
            quitados.push(`<@${uid}>`);
          }
        }

        return interaction.update({
          content: `✅ Se le quitó <@&${role.id}> a: ${quitados.join(", ") || "nadie"}.`,
          components: [],
        });
      }

      // 8. Borrar mi rol
      if (interaction.isButton() && customIdStr === "vg_booster_delete") {
        const actual = await obtenerRolBoosterDB(interaction.user.id).catch(
          () => null
        );
        if (!actual?.role_id) {
          return interaction.reply({
            content: "⚠️ No tenés ningún rol custom para borrar.",
            ephemeral: true,
          });
        }

        const role = await interaction.guild.roles
          .fetch(actual.role_id)
          .catch(() => null);
        if (role) await role.delete("Eliminado por el booster").catch(() => {});
        await borrarRolBoosterDB(interaction.user.id);

        return interaction.reply({
          content: "🗑️ Tu rol custom fue eliminado correctamente.",
          ephemeral: true,
        });
      }

      return;
    }

    // ===================== COMANDOS SLASH =====================

    if (interaction.isChatInputCommand()) {
      // --- DAR COINS ---
      if (interaction.commandName === "darcoins") {
        if (!puedeGestionarCoinsAdmin(interaction)) {
          return interaction.reply({
            content:
              "⛔ Este comando solo puede usarlo el **dueño del servidor** (o un ID autorizado en `ADMIN_COIN_IDS`).",
            ephemeral: true,
          });
        }

        const targetUser = interaction.options.getUser("usuario", true);
        const cantidad = interaction.options.getInteger("cantidad", true);

        if (cantidad <= 0) {
          return interaction.reply({
            content:
              "⚠️ La cantidad debe ser mayor a 0. Para quitar coins usá `/quitarcoins`.",
            ephemeral: true,
          });
        }

        const nuevoSaldo = await modificarCoinsVividos(
          targetUser.id,
          cantidad
        );

        return interaction.reply({
          content: `🪙 Se agregaron **${cantidad.toLocaleString("es-AR")} coins** a <@${targetUser.id}>.\n💰 Saldo actual: **${nuevoSaldo.toLocaleString("es-AR")} coins**.`,
        });
      }

      // --- QUITAR COINS ---
      if (interaction.commandName === "quitarcoins") {
        if (!puedeGestionarCoinsAdmin(interaction)) {
          return interaction.reply({
            content:
              "⛔ Este comando solo puede usarlo el **dueño del servidor** (o un ID autorizado en `ADMIN_COIN_IDS`).",
            ephemeral: true,
          });
        }

        const targetUser = interaction.options.getUser("usuario", true);
        const cantidad = interaction.options.getInteger("cantidad", true);

        if (cantidad <= 0) {
          return interaction.reply({
            content:
              "⚠️ Ingresá una cantidad positiva mayor a 0 (ej: `500`).",
            ephemeral: true,
          });
        }

        const nuevoSaldo = await modificarCoinsVividos(
          targetUser.id,
          -Math.abs(cantidad)
        );

        return interaction.reply({
          content: `🪙 Se quitaron **${cantidad.toLocaleString("es-AR")} coins** a <@${targetUser.id}>.\n💰 Saldo actual: **${nuevoSaldo.toLocaleString("es-AR")} coins**.`,
        });
      }

      // --- RESETEAR TODAS LAS COINS ---
      if (interaction.commandName === "resetcoins") {
        if (!puedeGestionarCoinsAdmin(interaction)) {
          return interaction.reply({
            content:
              "⛔ Este comando solo puede usarlo el **dueño del servidor** (o un ID autorizado en `ADMIN_COIN_IDS`).",
            ephemeral: true,
          });
        }

        const embedConfirmar = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle("⚠️ CONFIRMAR RESETEO TOTAL DE COINS")
          .setDescription(
            "Estás por poner en **0 coins** tanto la billetera como las coins guardadas en tarritos de **todos los usuarios** registrados en `vividos_usuarios`.\n\n" +
              "Esta acción no se puede deshacer."
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Solo Dueño del Servidor" });

        const rowConfirmar = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("confirmar_reset_coins")
            .setLabel("Sí, resetear todas las coins")
            .setEmoji("🗑️")
            .setStyle(ButtonStyle.Danger),

          new ButtonBuilder()
            .setCustomId("cancelar_reset_coins")
            .setLabel("Cancelar")
            .setStyle(ButtonStyle.Secondary)
        );

        return interaction.reply({
          embeds: [embedConfirmar],
          components: [rowConfirmar],
          ephemeral: true,
        });
      }

      // --- SORTEO /REWARDS ---
      if (interaction.commandName === "rewards") {
        if (!puedeGestionarCoinsAdmin(interaction)) {
          return interaction.reply({
            content:
              "⛔ Este comando solo puede usarlo el **dueño del servidor** (o un ID autorizado en `ADMIN_COIN_IDS`).",
            ephemeral: true,
          });
        }

        const cantidadCoins = interaction.options.getInteger("coins", true);
        const tiempoValor = interaction.options.getInteger("tiempo", true);
        const unidad = interaction.options.getString("unidad") || "minutos";
        const cantidadGanadores =
          interaction.options.getInteger("ganadores") || 1;

        if (cantidadCoins <= 0 || tiempoValor <= 0 || cantidadGanadores < 1) {
          return interaction.reply({
            content:
              "⚠️ Las coins, el tiempo y la cantidad de ganadores deben ser mayores a 0.",
            ephemeral: true,
          });
        }

        const multiplicadorMs =
          unidad === "horas" ? 60 * 60 * 1000 : 60 * 1000;
        const duracionMs = tiempoValor * multiplicadorMs;
        const maxDuracionMs = 7 * 24 * 60 * 60 * 1000;

        if (duracionMs > maxDuracionMs) {
          return interaction.reply({
            content:
              "⚠️ La duración máxima permitida para un sorteo es de **7 días**.",
            ephemeral: true,
          });
        }

        const finTimestampMs = Date.now() + duracionMs;
        const finUnix = Math.floor(finTimestampMs / 1000);
        const etiquetaDuracion = `${tiempoValor} ${
          unidad === "horas"
            ? tiempoValor === 1
              ? "hora"
              : "horas"
            : tiempoValor === 1
            ? "minuto"
            : "minutos"
        }`;

        const embedReward = new EmbedBuilder()
          .setColor(0x9b59b6)
          .setTitle("🎁 SORTEO DE REWARDS ACTIVO")
          .setDescription(
            `🪙 **Premio:** **${cantidadCoins.toLocaleString("es-AR")} coins** c/u\n` +
              `🏆 **Ganadores:** **${cantidadGanadores}**\n` +
              `⏳ **Duración:** **${etiquetaDuracion}**\n` +
              `👥 **Participantes:** **0**\n` +
              `⏰ **Finaliza:** <t:${finUnix}:R> (<t:${finUnix}:t>)\n\n` +
              `Apretá el botón **Participar** para entrar al sorteo.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Sistema de Rewards" });

        const rowReward = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("rewards_participar")
            .setLabel("Participar")
            .setEmoji("🎟️")
            .setStyle(ButtonStyle.Success)
        );

        await interaction.reply({
          embeds: [embedReward],
          components: [rowReward],
        });

        const mensajeSorteo = await interaction.fetchReply();

        const datosSorteo = {
          mensajeId: mensajeSorteo.id,
          canalId: interaction.channel.id,
          premioCoins: cantidadCoins,
          cantidadGanadores,
          etiquetaDuracion,
          finUnix,
          participantes: new Set(),
          finalizado: false,
          timerId: null,
        };

        datosSorteo.timerId = setTimeout(async () => {
          try {
            const sorteoActual = sorteosRewards.get(mensajeSorteo.id);
            if (!sorteoActual || sorteoActual.finalizado) return;
            sorteoActual.finalizado = true;
            clearTimeout(sorteoActual.timerId);
            sorteosRewards.delete(mensajeSorteo.id);

            const canalSorteo = await interaction.guild.channels
              .fetch(sorteoActual.canalId)
              .catch(() => null);
            const msgOriginal = canalSorteo
              ? await canalSorteo.messages
                  .fetch(sorteoActual.mensajeId)
                  .catch(() => null)
              : null;

            const listaParticipantes = [...sorteoActual.participantes];

            const rowCerrado = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("rewards_participar")
                .setLabel("Sorteo finalizado")
                .setEmoji("🎟️")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true)
            );

            if (listaParticipantes.length === 0) {
              if (msgOriginal) {
                const embedSinGanador = new EmbedBuilder()
                  .setColor(0x95a5a6)
                  .setTitle("🎁 SORTEO DE REWARDS FINALIZADO")
                  .setDescription(
                    `🪙 **Premio:** **${sorteoActual.premioCoins.toLocaleString("es-AR")} coins** c/u\n` +
                      `🏆 **Ganadores configurados:** **${sorteoActual.cantidadGanadores}**\n` +
                      `⏳ **Duración:** **${sorteoActual.etiquetaDuracion}**\n` +
                      `👥 **Participantes:** **0**\n\n` +
                      `Nadie se anotó antes de que terminara el tiempo.`
                  )
                  .setThumbnail(COINS_IMAGE_URL)
                  .setFooter({ text: "VAGANCIA • Sistema de Rewards" });

                await msgOriginal
                  .edit({
                    embeds: [embedSinGanador],
                    components: [rowCerrado],
                  })
                  .catch(() => {});
              }
              return;
            }

            const pool = [...listaParticipantes];
            const totalAExtraer = Math.min(
              sorteoActual.cantidadGanadores,
              pool.length
            );
            const ganadoresIds = [];

            for (let i = 0; i < totalAExtraer; i++) {
              const idx = randomInt(0, pool.length);
              const [elegido] = pool.splice(idx, 1);
              ganadoresIds.push(elegido);
            }

            const resultadosAcreditacion = [];
            for (const ganadorId of ganadoresIds) {
              try {
                const nuevoSaldo = await modificarCoinsVividos(
                  ganadorId,
                  sorteoActual.premioCoins
                );
                resultadosAcreditacion.push({
                  id: ganadorId,
                  ok: true,
                  saldo: typeof nuevoSaldo === "number" ? nuevoSaldo : null,
                });
              } catch (error) {
                console.error(
                  `Error acreditando premio de /rewards a ${ganadorId}:`,
                  error
                );
                resultadosAcreditacion.push({
                  id: ganadorId,
                  ok: false,
                  saldo: null,
                });
              }
            }

            const listaGanadoresTexto = resultadosAcreditacion
              .map((res, i) => {
                if (!res.ok) {
                  return `**${i + 1}.** <@${res.id}> *(error al acreditar)*`;
                }
                const saldoStr =
                  res.saldo !== null
                    ? ` • Saldo: **${res.saldo.toLocaleString("es-AR")} coins**`
                    : "";
                return `**${i + 1}.** <@${res.id}> (+${sorteoActual.premioCoins.toLocaleString("es-AR")} coins)${saldoStr}`;
              })
              .join("\n");

            if (msgOriginal) {
              const embedCerrado = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(
                  ganadoresIds.length > 1
                    ? "🏆 GANADORES DEL SORTEO DE REWARDS"
                    : "🏆 GANADOR DEL SORTEO DE REWARDS"
                )
                .setDescription(
                  `${listaGanadoresTexto}\n\n` +
                    `⏳ **Duración:** **${sorteoActual.etiquetaDuracion}**\n` +
                    `👥 **Total de participantes:** **${listaParticipantes.length}**`
                )
                .setThumbnail(COINS_IMAGE_URL)
                .setFooter({ text: "VAGANCIA • Sistema de Rewards" });

              await msgOriginal
                .edit({
                  embeds: [embedCerrado],
                  components: [rowCerrado],
                })
                .catch(() => {});
            }

            if (canalSorteo) {
              const embedAnuncio = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🎉 ¡TENEMOS GANADORES EN REWARDS!")
                .setDescription(
                  `${ganadoresIds
                    .map((id) => `🏆 <@${id}>`)
                    .join("\n")}\n\n` +
                    `🪙 **Premio:** **+${sorteoActual.premioCoins.toLocaleString("es-AR")} coins** cada uno entre **${listaParticipantes.length}** participantes.`
                )
                .setThumbnail(COINS_IMAGE_URL)
                .setFooter({ text: "VAGANCIA • Sistema de Rewards" });

              await canalSorteo
                .send({
                  content: ganadoresIds.map((id) => `<@${id}>`).join(" "),
                  embeds: [embedAnuncio],
                })
                .catch(() => {});
            }
          } catch (err) {
            console.error("❌ Error resolviendo sorteo /rewards:", err);
          }
        }, duracionMs);

        sorteosRewards.set(mensajeSorteo.id, datosSorteo);
        return;
      }

      // --- SORTEO /SORTEOVG (CON COSTO EN COINS Y PREMIO PERSONALIZADO) ---
      if (interaction.commandName === "sorteovg") {
        if (!puedeGestionarCoinsAdmin(interaction)) {
          return interaction.reply({
            content:
              "⛔ Este comando solo puede usarlo el **dueño del servidor** (o un ID autorizado en `ADMIN_COIN_IDS`).",
            ephemeral: true,
          });
        }

        const premio = interaction.options.getString("premio", true).trim();
        const costoCoins = interaction.options.getInteger("costo", true);
        const tiempoValor = interaction.options.getInteger("tiempo", true);
        const unidad = interaction.options.getString("unidad") || "minutos";
        const cantidadGanadores =
          interaction.options.getInteger("ganadores") || 1;

        if (
          !premio ||
          costoCoins <= 0 ||
          tiempoValor <= 0 ||
          cantidadGanadores < 1 ||
          cantidadGanadores > 20
        ) {
          return interaction.reply({
            content:
              "⚠️ Revisá los datos: premio válido, costo y tiempo mayores a 0, y ganadores entre **1 y 20**.",
            ephemeral: true,
          });
        }

        const multiplicadorMs =
          unidad === "dias"
            ? 24 * 60 * 60 * 1000
            : unidad === "horas"
            ? 60 * 60 * 1000
            : 60 * 1000;
        const duracionMs = tiempoValor * multiplicadorMs;
        const maxDuracionMs = 30 * 24 * 60 * 60 * 1000;

        if (duracionMs > maxDuracionMs) {
          return interaction.reply({
            content:
              "⚠️ La duración máxima permitida para un sorteo es de **30 días**.",
            ephemeral: true,
          });
        }

        const finTimestampMs = Date.now() + duracionMs;
        const finUnix = Math.floor(finTimestampMs / 1000);
        const etiquetaDuracion = `${tiempoValor} ${
          unidad === "dias"
            ? tiempoValor === 1
              ? "día"
              : "días"
            : unidad === "horas"
            ? tiempoValor === 1
              ? "hora"
              : "horas"
            : tiempoValor === 1
            ? "minuto"
            : "minutos"
        }`;

        const embedSorteo = new EmbedBuilder()
          .setColor(0x9b59b6)
          .setTitle("🎉 SORTEO ESPECIAL — LA VAGANCIA")
          .setDescription(
            `🎁 **Premio:** **${premio}**\n` +
              `🪙 **Costo de entrada:** **${costoCoins.toLocaleString("es-AR")} coins**\n` +
              `🏆 **Ganadores:** **${cantidadGanadores}**\n` +
              `⏳ **Duración:** **${etiquetaDuracion}**\n` +
              `👥 **Participantes:** **0**\n` +
              `⏰ **Finaliza:** <t:${finUnix}:R> (<t:${finUnix}:f>)\n\n` +
              `Apretá el botón de abajo para pagar la entrada y participar.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Sorteo con Coins" });

        const rowSorteo = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("sorteo_coins_participar")
            .setLabel(`Participar (${costoCoins.toLocaleString("es-AR")} coins)`)
            .setEmoji("🎟️")
            .setStyle(ButtonStyle.Success)
        );

        await interaction.reply({
          embeds: [embedSorteo],
          components: [rowSorteo],
        });

        const mensajeSorteo = await interaction.fetchReply();

        const datosSorteo = {
          mensajeId: mensajeSorteo.id,
          canalId: interaction.channel.id,
          premio,
          costoCoins,
          cantidadGanadores,
          etiquetaDuracion,
          finUnix,
          participantes: new Set(),
          procesando: new Set(),
          finalizado: false,
          timerId: null,
        };

        datosSorteo.timerId = setTimeout(async () => {
          try {
            const sorteoActual = sorteosCoins.get(mensajeSorteo.id);
            if (!sorteoActual || sorteoActual.finalizado) return;
            sorteoActual.finalizado = true;
            clearTimeout(sorteoActual.timerId);
            sorteosCoins.delete(mensajeSorteo.id);

            const canalSorteo = await interaction.guild.channels
              .fetch(sorteoActual.canalId)
              .catch(() => null);
            const msgOriginal = canalSorteo
              ? await canalSorteo.messages
                  .fetch(sorteoActual.mensajeId)
                  .catch(() => null)
              : null;

            const listaParticipantes = [...sorteoActual.participantes];

            const rowCerrado = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("sorteo_coins_participar")
                .setLabel("Sorteo finalizado")
                .setEmoji("🔒")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true)
            );

            if (listaParticipantes.length === 0) {
              if (msgOriginal) {
                const embedVacio = new EmbedBuilder()
                  .setColor(0x95a5a6)
                  .setTitle("🎉 SORTEO FINALIZADO")
                  .setDescription(
                    `🎁 **Premio:** **${sorteoActual.premio}**\n` +
                      `🪙 **Entrada:** **${sorteoActual.costoCoins.toLocaleString("es-AR")} coins**\n` +
                      `🏆 **Ganadores configurados:** **${sorteoActual.cantidadGanadores}**\n` +
                      `👥 **Participantes:** **0**\n\n` +
                      `Nadie se anotó antes de que terminara el tiempo.`
                  )
                  .setThumbnail(COINS_IMAGE_URL)
                  .setFooter({ text: "VAGANCIA • Sorteo con Coins" });

                await msgOriginal
                  .edit({ embeds: [embedVacio], components: [rowCerrado] })
                  .catch(() => {});
              }
              return;
            }

            const pool = [...listaParticipantes];
            const totalAExtraer = Math.min(
              sorteoActual.cantidadGanadores,
              pool.length
            );
            const ganadoresIds = [];

            for (let i = 0; i < totalAExtraer; i++) {
              const idx = randomInt(0, pool.length);
              const [elegido] = pool.splice(idx, 1);
              ganadoresIds.push(elegido);
            }

            const listaGanadoresTexto = ganadoresIds
              .map((id, i) => `**${i + 1}.** <@${id}>`)
              .join("\n");

            if (msgOriginal) {
              const embedCerrado = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(
                  ganadoresIds.length > 1
                    ? "🏆 GANADORES DEL SORTEO"
                    : "🏆 GANADOR DEL SORTEO"
                )
                .setDescription(
                  `🎁 **Premio:** **${sorteoActual.premio}**\n\n` +
                    `${listaGanadoresTexto}\n\n` +
                    `🪙 **Entrada:** **${sorteoActual.costoCoins.toLocaleString("es-AR")} coins**\n` +
                    `👥 **Total de participantes:** **${listaParticipantes.length}**`
                )
                .setThumbnail(COINS_IMAGE_URL)
                .setFooter({ text: "VAGANCIA • Sorteo con Coins" });

              await msgOriginal
                .edit({ embeds: [embedCerrado], components: [rowCerrado] })
                .catch(() => {});
            }

            if (canalSorteo) {
              const embedAnuncio = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🎉 ¡TENEMOS GANADORES!")
                .setDescription(
                  `🎁 **Premio:** **${sorteoActual.premio}**\n\n` +
                    `${ganadoresIds.map((id) => `🏆 <@${id}>`).join("\n")}\n\n` +
                    `👥 Entre **${listaParticipantes.length}** participantes.`
                )
                .setThumbnail(COINS_IMAGE_URL)
                .setFooter({ text: "VAGANCIA • Sorteo con Coins" });

              await canalSorteo
                .send({
                  content: ganadoresIds.map((id) => `<@${id}>`).join(" "),
                  embeds: [embedAnuncio],
                })
                .catch(() => {});
            }
          } catch (err) {
            console.error("❌ Error resolviendo /sorteovg:", err);
          }
        }, duracionMs);

        sorteosCoins.set(mensajeSorteo.id, datosSorteo);
        return;
      }
    }

    // ===================== SELECCIONAR COMPAÑERO EN VIVIDO =====================

    if (
      interaction.isUserSelectMenu() &&
      interaction.customId === "seleccionar_companero"
    ) {
      const combate = await obtenerCombateVivido(interaction.channel.id);

      if (!combate || !combate.esVivido) {
        return interaction.reply({
          content: "❌ Esta sala de vivido ya no está disponible.",
          ephemeral: true,
        });
      }

      if (combate.estadoVivido === "EN_CURSO") {
        return interaction.reply({
          content:
            "🔒 El pozo ya fue cerrado y el combate está en curso. No se pueden agregar más compañeros.",
          ephemeral: true,
        });
      }

      const usuarioPrincipal = interaction.user.id;
      let equipo = null;

      if (combate.equipoA[0] === usuarioPrincipal) {
        equipo = combate.equipoA;
      } else if (combate.equipoB[0] === usuarioPrincipal) {
        equipo = combate.equipoB;
      } else {
        return interaction.reply({
          content:
            "❌ Solo los dos jugadores originales pueden agregar compañeros.",
          ephemeral: true,
        });
      }

      if (equipo.length >= 4) {
        return interaction.reply({
          content: "❌ Ya tienes el máximo de 3 compañeros.",
          ephemeral: true,
        });
      }

      const companeroId = interaction.values[0];

      if (companeroId === interaction.user.id) {
        return interaction.reply({
          content: "❌ No puedes agregarte a ti mismo.",
          ephemeral: true,
        });
      }

      const todosLosJugadores = [...combate.equipoA, ...combate.equipoB];

      if (todosLosJugadores.includes(companeroId)) {
        return interaction.reply({
          content: "❌ Ese usuario ya forma parte de este combate.",
          ephemeral: true,
        });
      }

      const miembro = await interaction.guild.members
        .fetch(companeroId)
        .catch(() => null);

      if (!miembro) {
        return interaction.reply({
          content: "❌ No se pudo encontrar a ese usuario.",
          ephemeral: true,
        });
      }

      equipo.push(companeroId);
      limpiarConfirmacionesVivido(combate);
      await guardarSalaVividoDB(interaction.channel.id, combate);

      await interaction.channel.permissionOverwrites.edit(companeroId, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });

      if (combate.mensajeCombateId) {
        const mensaje = await interaction.channel.messages
          .fetch(combate.mensajeCombateId)
          .catch(() => null);

        if (mensaje) {
          await mensaje
            .edit({
              embeds: [crearEmbedCombateVivido(combate)],
              components: componentesVivido(combate),
            })
            .catch(() => {});
        }
      }

      await interaction.reply({
        content:
          `✅ <@${companeroId}> fue agregado a tu equipo correctamente.\n\n` +
          `👥 Tu equipo ahora tiene **${equipo.length - 1}/3 compañeros**.\n` +
          `🪙 Ya puede escribir **\`.apostar <monto>\`** para sumar sus coins al equipo.`,
        ephemeral: true,
      });

      await interaction.channel.send({
        content: `👥 <@${companeroId}> se incorporó al equipo de <@${usuarioPrincipal}>. *(Escribí **\`.apostar <monto>\`** para aportar tus coins)*`,
      });

      return;
    }

    if (!interaction.isButton()) return;

    // ===================== BOTONES RASCA Y GANA (.rasca) =====================

    if (interaction.customId.startsWith("rasca_casilla_")) {
      const partida = rascasActivas.get(interaction.message.id);
      if (!partida || partida.finalizada) {
        return interaction.reply({
          content: "❌ Este cartón de Rasca y Gana ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.user.id !== partida.userId) {
        return interaction.reply({
          content: `❌ Solo <@${partida.userId}> puede raspar este cartón.`,
          ephemeral: true,
        });
      }

      if (partida.bloqueadaAccion) {
        return interaction.deferUpdate().catch(() => {});
      }
      partida.bloqueadaAccion = true;

      try {
        const casillaIdx = parseInt(
          interaction.customId.replace("rasca_casilla_", ""),
          10
        );
        if (
          isNaN(casillaIdx) ||
          casillaIdx < 0 ||
          casillaIdx >= 9 ||
          partida.descubiertas.includes(casillaIdx)
        ) {
          partida.bloqueadaAccion = false;
          return interaction.reply({
            content: "⚠️ Esa casilla ya fue raspada.",
            ephemeral: true,
          });
        }

        partida.descubiertas.push(casillaIdx);
        const simboloSalido = partida.tablero[casillaIdx];
        const cantidadIgual = partida.descubiertas.filter(
          (i) => partida.tablero[i] === simboloSalido
        ).length;

        if (cantidadIgual >= 3) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          rascasActivas.delete(interaction.message.id);

          if (simboloSalido === "💀") {
            let saldoFinal = 0;
            let textoCashback = "";
            try {
              const devuelto = await aplicarCashbackSiTiene(
                partida.userId,
                partida.monto
              );
              if (devuelto > 0) {
                textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
              }
              saldoFinal = await obtenerSaldoVividos(partida.userId);
              await registrarResultadoVividos(partida.userId, false);
            } catch (err) {
              console.error("Error consultando saldo al perder .rasca:", err);
            }

            return interaction.update({
              embeds: [
                crearEmbedRasca(
                  partida,
                  "PERDIO",
                  `💀 Juntaste **3x 💀** y perdiste **${partida.monto.toLocaleString("es-AR")} coins**.${textoCashback}\n💰 **Saldo actual:** **${saldoFinal.toLocaleString("es-AR")} coins**`
                ),
              ],
              components: componentesRasca(partida, true),
            });
          }

          const infoSimbolo = SIMBOLOS_RASCA.find(
            (s) => s.emoji === simboloSalido
          );
          const mult = infoSimbolo?.mult || 2;
          const premio = Math.max(1, Math.round(partida.monto * mult));

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(partida.userId, premio);
            await registrarResultadoVividos(partida.userId, true);
          } catch (err) {
            console.error("Error acreditando premio en .rasca:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedRasca(
                partida,
                "GANO",
                `🎉 **¡Juntaste 3x ${simboloSalido}!** Ganaste **+${premio.toLocaleString("es-AR")} coins** (x${mult}).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesRasca(partida, true),
          });
        }

        return interaction.update({
          embeds: [
            crearEmbedRasca(
              partida,
              "ACTIVA",
              `🎫 Raspaste la casilla **${casillaIdx + 1}** y salió **${simboloSalido}** (**${cantidadIgual}/3**).`
            ),
          ],
          components: componentesRasca(partida, false),
        });
      } finally {
        if (!partida.finalizada) {
          partida.bloqueadaAccion = false;
        }
      }
    }

    // ===================== BOTONES MERCADITO (.mercadito) =====================

    if (interaction.customId.startsWith("mercado_item_")) {
      const itemId = parseInt(
        interaction.customId.replace("mercado_item_", ""),
        10
      );
      const item = ITEMS_MERCADO.find((i) => i.id === itemId);

      if (!item) {
        return interaction.reply({
          content: "❌ Ese ítem ya no está disponible.",
          ephemeral: true,
        });
      }

      const ahora = Date.now();
      const userId = interaction.user.id;

      let estadoItems;
      try {
        estadoItems = await obtenerEstadoItemsUsuario(userId);
      } catch (err) {
        console.error("Error consultando estado en mercadito:", err);
        return interaction.reply({
          content: "❌ Error al consultar tu estado en Supabase.",
          ephemeral: true,
        });
      }

      if (item.id === 1 && estadoItems.escudoRoboHastaMs > ahora) {
        return interaction.reply({
          content: "🛡️ Ya tenés un **Escudo Anti-Robo** activo.",
          ephemeral: true,
        });
      }
      if (item.id === 2 && estadoItems.diarioX3HastaMs > ahora) {
        return interaction.reply({
          content: "📈 Ya tenés activo el **Multiplicador x3 en .diario**.",
          ephemeral: true,
        });
      }
      if (item.id === 3 && estadoItems.boosterSlots) {
        return interaction.reply({
          content: "🎯 Ya tenés un **Booster de Slots / Dados** activo.",
          ephemeral: true,
        });
      }
      if (item.id === 5 && estadoItems.cashback50) {
        return interaction.reply({
          content: "🎟️ Ya tenés un **Seguro Cashback 50%** activo.",
          ephemeral: true,
        });
      }
      if (item.id === 6 && estadoItems.ultimoRoboMs <= 0) {
        return interaction.reply({
          content: "🧹 No tenés cooldown activo en `.robar` ahora mismo.",
          ephemeral: true,
        });
      }

      let saldoActual = 0;
      try {
        saldoActual = await obtenerSaldoVividos(userId);
      } catch (err) {
        console.error("Error consultando saldo en mercadito:", err);
        return interaction.reply({
          content: "❌ Error al consultar tu saldo en Supabase.",
          ephemeral: true,
        });
      }

      if (saldoActual < item.precio) {
        return interaction.reply({
          content: `❌ Necesitás **${item.precio.toLocaleString("es-AR")} coins** para canjear **${item.nombre}** y tenés **${saldoActual.toLocaleString("es-AR")} coins**.`,
          ephemeral: true,
        });
      }

      let nuevoSaldo = 0;
      try {
        nuevoSaldo = await modificarCoinsVividos(userId, -item.precio);
      } catch (err) {
        console.error("Error descontando coins en mercadito:", err);
        return interaction.reply({
          content: "❌ Error al descontar las coins en Supabase.",
          ephemeral: true,
        });
      }

      let detalleActivacion = "";

      if (item.id === 4) {
        try {
          const datosTarrito = await obtenerDatosTarritoVividos(userId);
          const nuevaExtra = datosTarrito.capacidadExtra + 500;
          await actualizarEstadoUsuarioDB(userId, {
            capacidad_extra_tarrito: nuevaExtra,
          });

          const nuevaCapTotal =
            datosTarrito.tarritos * CAPACIDAD_POR_TARRITO + nuevaExtra;
          detalleActivacion = `🫙 Se sumaron **+500 coins** a tu capacidad protegida. Nueva capacidad total: **${nuevaCapTotal.toLocaleString("es-AR")} coins**.`;
        } catch (err) {
          console.error("Error actualizando capacidad_extra_tarrito:", err);
          await modificarCoinsVividos(userId, item.precio).catch(() => {});
          return interaction.reply({
            content:
              "❌ Error al guardar el Tarrito XL en Supabase. Se te devolvieron las coins.",
            ephemeral: true,
          });
        }
      } else {
        try {
          switch (item.id) {
            case 1:
              await actualizarEstadoUsuarioDB(userId, {
                escudo_robo_hasta_ms: ahora + 24 * 60 * 60 * 1000,
              });
              detalleActivacion =
                "🛡️ Tu escudo bloquea cualquier `.robar` durante las próximas **24 horas**.";
              break;
            case 2:
              await conReintentoSupabase(() =>
                supabase.from("vividos_usuarios").upsert({
                  discord_id: String(userId),
                  diario_x3_hasta_ms: ahora + 7 * 24 * 60 * 60 * 1000,
                })
              );
              detalleActivacion =
                "📈 Durante los próximos **7 días**, cada `.diario` te dará **90 coins** (x3).";
              break;
            case 3:
              await actualizarEstadoUsuarioDB(userId, {
                booster_slots: true,
              });
              detalleActivacion =
                "🎯 Activo para tu próxima tirada en `.slots`.";
              break;
            case 5:
              await actualizarEstadoUsuarioDB(userId, {
                cashback_50: true,
              });
              detalleActivacion =
                "🎟️ Si perdés tu próxima apuesta, recuperás el **50%** al instante *(tope 1.500 coins)*.";
              break;
            case 6:
              await actualizarEstadoUsuarioDB(userId, {
                ultimo_robo_ms: 0,
              });
              detalleActivacion =
                "🧹 Tu cooldown de `.robar` fue eliminado. ¡Ya podés volver a robar!";
              break;
          }
        } catch (err) {
          console.error("Error activando ítem en Supabase:", err);
          await modificarCoinsVividos(userId, item.precio).catch(() => {});
          return interaction.reply({
            content:
              "❌ Hubo un error al activar el ítem en Supabase. Se te devolvieron las coins.",
            ephemeral: true,
          });
        }
      }

      return interaction.reply({
        content:
          `✅ <@${userId}> canjeó **${item.nombre}** por **-${item.precio.toLocaleString("es-AR")} coins**.\n` +
          `${detalleActivacion}\n` +
          `💰 **Saldo restante:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`,
        ephemeral: true,
      });
    }

    // ===================== BOTONES LA PALOMA (.paloma) =====================

    if (
      interaction.customId === "paloma_avanzar" ||
      interaction.customId === "paloma_retirar"
    ) {
      const partida = palomasActivas.get(interaction.message.id);
      if (!partida || partida.finalizada) {
        return interaction.reply({
          content: "❌ Esta partida de La Paloma ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.user.id !== partida.userId) {
        return interaction.reply({
          content: `❌ Solo <@${partida.userId}> puede jugar esta partida de La Paloma.`,
          ephemeral: true,
        });
      }

      if (partida.bloqueadaAccion) {
        return interaction.deferUpdate().catch(() => {});
      }
      partida.bloqueadaAccion = true;

      try {
        if (interaction.customId === "paloma_retirar") {
          if (partida.tramoActual <= 0) {
            partida.bloqueadaAccion = false;
            return interaction.reply({
              content: "⚠️ Avanzá al menos 1 tramo para poder retirar.",
              ephemeral: true,
            });
          }

          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          palomasActivas.delete(interaction.message.id);

          const premioCobro = calcularCobroPaloma(
            partida.monto,
            partida.tramoActual
          );

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              premioCobro
            );
            await registrarResultadoVividos(partida.userId, true);
            await avanzarProgresoMision(
              partida.userId,
              "paloma_win",
              1,
              interaction.channel
            );
          } catch (err) {
            console.error("Error acreditando retiro en .paloma:", err);
            return interaction.reply({
              content: "❌ Hubo un error al acreditar tu retiro en Supabase.",
              ephemeral: true,
            });
          }

          return interaction.update({
            embeds: [
              crearEmbedPaloma(
                partida,
                "COBRADO",
                `💰 <@${partida.userId}> retiró **+${premioCobro.toLocaleString("es-AR")}** 🪙.`,
                nuevoSaldo
              ),
            ],
            components: componentesPaloma(partida, true),
          });
        }

        const probChoque = Math.min(52, 22 + partida.tramoActual * 3);
        const choco = randomInt(0, 100) < probChoque;
        const siguienteTramo = partida.tramoActual + 1;

        if (choco) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          palomasActivas.delete(interaction.message.id);

          let saldoFinal = 0;
          let textoCashback = "";
          try {
            const devuelto = await aplicarCashbackSiTiene(
              partida.userId,
              partida.monto
            );
            if (devuelto > 0) {
              textoCashback = `\n🎟️ Seguro Cashback 50%: **+${devuelto.toLocaleString("es-AR")}** 🪙.`;
            }
            saldoFinal = await obtenerSaldoVividos(partida.userId);
            await registrarResultadoVividos(partida.userId, false);
          } catch (err) {
            console.error("Error consultando saldo al perder en .paloma:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedPaloma(
                partida,
                "PERDIO",
                `💥 Te chocaste / espantaste en el tramo **${siguienteTramo}**.${textoCashback}`,
                saldoFinal
              ),
            ],
            components: componentesPaloma(partida, true),
          });
        }

        partida.tramoActual = siguienteTramo;

        if (partida.tramoActual >= TOTAL_TRAMOS_PALOMA) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          palomasActivas.delete(interaction.message.id);

          const premioMax = calcularCobroPaloma(
            partida.monto,
            TOTAL_TRAMOS_PALOMA
          );

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              premioMax
            );
            await registrarResultadoVividos(partida.userId, true);
            await avanzarProgresoMision(
              partida.userId,
              "paloma_win",
              1,
              interaction.channel
            );
          } catch (err) {
            console.error("Error pagando final en .paloma:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedPaloma(
                partida,
                "COBRADO",
                `🏆 Completaste los **${TOTAL_TRAMOS_PALOMA}** tramos y cobraste **+${premioMax.toLocaleString("es-AR")}** 🪙.`,
                nuevoSaldo
              ),
            ],
            components: componentesPaloma(partida, true),
          });
        }

        return interaction.update({
          embeds: [
            crearEmbedPaloma(
              partida,
              "ACTIVA",
              `🕊️ Avanzaste al tramo **${partida.tramoActual}/${TOTAL_TRAMOS_PALOMA}**.`
            ),
          ],
          components: componentesPaloma(partida, false),
        });
      } finally {
        if (!partida.finalizada) {
          partida.bloqueadaAccion = false;
        }
      }
    }

    // ===================== BOTONES ESCALERAS (.escaleras) =====================

    if (
      interaction.customId.startsWith("escalera_puerta_") ||
      interaction.customId === "escalera_cobrar" ||
      interaction.customId === "escalera_rendirse"
    ) {
      const partida = escalerasActivas.get(interaction.message.id);
      if (!partida || partida.finalizada) {
        return interaction.reply({
          content: "❌ Esta partida de Escaleras ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.user.id !== partida.userId) {
        return interaction.reply({
          content: `❌ Solo <@${partida.userId}> puede jugar esta partida de Escaleras.`,
          ephemeral: true,
        });
      }

      if (partida.bloqueadaAccion) {
        return interaction.deferUpdate().catch(() => {});
      }
      partida.bloqueadaAccion = true;

      try {
        if (interaction.customId === "escalera_rendirse") {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          escalerasActivas.delete(interaction.message.id);

          const devolucion =
            partida.pisoActual > 0
              ? Math.max(
                  1,
                  Math.round(
                    partida.monto *
                      MULTIPLICADORES_ESCALERA[partida.pisoActual]
                  )
                )
              : partida.monto;

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              devolucion
            );
          } catch (err) {
            console.error(
              "Error devolviendo coins al rendirse en .escaleras:",
              err
            );
          }

          return interaction.update({
            embeds: [
              crearEmbedEscaleras(
                partida,
                "COBRADO",
                `🏳️ Retiraste **+${devolucion.toLocaleString("es-AR")} coins**.\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesEscaleras(partida, true),
          });
        }

        if (interaction.customId === "escalera_cobrar") {
          if (partida.pisoActual === 0) {
            partida.bloqueadaAccion = false;
            return interaction.reply({
              content: "⚠️ Tenés que subir al menos 1 piso para poder cobrar.",
              ephemeral: true,
            });
          }

          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          escalerasActivas.delete(interaction.message.id);

          const multCobro = MULTIPLICADORES_ESCALERA[partida.pisoActual];
          const premioCobro = Math.max(
            1,
            Math.round(partida.monto * multCobro)
          );

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              premioCobro
            );
            await registrarResultadoVividos(partida.userId, true);
            await avanzarProgresoMision(
              partida.userId,
              "escaleras_win",
              1,
              interaction.channel
            );
          } catch (err) {
            console.error("Error acreditando cobro en .escaleras:", err);
            return interaction.reply({
              content: "❌ Hubo un error al acreditar tu premio en Supabase.",
              ephemeral: true,
            });
          }

          return interaction.update({
            embeds: [
              crearEmbedEscaleras(
                partida,
                "COBRADO",
                `💰 Cobraste **+${premioCobro.toLocaleString("es-AR")} coins** (x${multCobro}).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesEscaleras(partida, true),
          });
        }

        const puertaIdx = parseInt(
          interaction.customId.replace("escalera_puerta_", ""),
          10
        );
        if (
          isNaN(puertaIdx) ||
          puertaIdx < 0 ||
          puertaIdx >= PUERTAS_POR_PISO
        ) {
          partida.bloqueadaAccion = false;
          return interaction.reply({
            content: "⚠️ Puerta inválida.",
            ephemeral: true,
          });
        }

        const trampaIdx = randomInt(0, PUERTAS_POR_PISO);
        const cayo = puertaIdx === trampaIdx;

        if (cayo) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          escalerasActivas.delete(interaction.message.id);

          let saldoFinal = 0;
          let textoCashback = "";
          try {
            const devuelto = await aplicarCashbackSiTiene(
              partida.userId,
              partida.monto
            );
            if (devuelto > 0) {
              textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
            }
            saldoFinal = await obtenerSaldoVividos(partida.userId);
            await registrarResultadoVividos(partida.userId, false);
          } catch (err) {
            console.error(
              "Error consultando saldo al caer en .escaleras:",
              err
            );
          }

          return interaction.update({
            embeds: [
              crearEmbedEscaleras(
                partida,
                "CAYO",
                `💀 La **Puerta ${puertaIdx + 1}** era trampa y perdiste **${partida.monto.toLocaleString("es-AR")} coins** en el piso **${partida.pisoActual + 1}**.${textoCashback}\n💰 **Saldo actual:** **${saldoFinal.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesEscaleras(partida, true),
          });
        }

        partida.pisoActual += 1;

        if (partida.pisoActual >= TOTAL_PISOS_ESCALERA) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          escalerasActivas.delete(interaction.message.id);

          const multMax = MULTIPLICADORES_ESCALERA[TOTAL_PISOS_ESCALERA];
          const premioMax = Math.max(1, Math.round(partida.monto * multMax));

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              premioMax
            );
            await registrarResultadoVividos(partida.userId, true);
            await avanzarProgresoMision(
              partida.userId,
              "escaleras_win",
              1,
              interaction.channel
            );
          } catch (err) {
            console.error("Error pagando cima en .escaleras:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedEscaleras(
                partida,
                "COBRADO",
                `🏆 **¡LLEGASTE A LA CIMA DEL PISO ${TOTAL_PISOS_ESCALERA}!** Cobro automático de **+${premioMax.toLocaleString("es-AR")} coins** (x${multMax}).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesEscaleras(partida, true),
          });
        }

        const multActual = MULTIPLICADORES_ESCALERA[partida.pisoActual];
        const cobroActual = Math.max(
          1,
          Math.round(partida.monto * multActual)
        );

        return interaction.update({
          embeds: [
            crearEmbedEscaleras(
              partida,
              "ACTIVA",
              `✅ **Puerta ${puertaIdx + 1}** segura. Ya podés cobrar **${cobroActual.toLocaleString("es-AR")} coins** o subir al **Piso ${partida.pisoActual + 1}**.`
            ),
          ],
          components: componentesEscaleras(partida, false),
        });
      } finally {
        if (!partida.finalizada) {
          partida.bloqueadaAccion = false;
        }
      }
    }

    // ===================== BOTONES RULETA RUSA (.ruletarusa) =====================

    if (
      interaction.customId === "rr_unirse" ||
      interaction.customId === "rr_iniciar" ||
      interaction.customId === "rr_cancelar" ||
      interaction.customId === "rr_disparar"
    ) {
      const partida = ruletasRusasActivas.get(interaction.message.id);
      if (!partida || partida.fase === "FINALIZADA") {
        return interaction.reply({
          content: "❌ Esta partida de Ruleta Rusa ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.customId === "rr_cancelar") {
        if (partida.fase !== "LOBBY") {
          return interaction.reply({
            content: "❌ La partida ya arrancó y no se puede cancelar.",
            ephemeral: true,
          });
        }

        const esDueno = puedeGestionarCoinsAdmin(interaction);
        if (interaction.user.id !== partida.creadorId && !esDueno) {
          return interaction.reply({
            content:
              "❌ Solo el creador de la mesa o el dueño del servidor pueden cancelar el lobby.",
            ephemeral: true,
          });
        }

        partida.fase = "FINALIZADA";
        clearTimeout(partida.timeoutId);
        ruletasRusasActivas.delete(interaction.message.id);

        await reembolsarRuletaRusa(partida);

        return interaction.update({
          embeds: [
            crearEmbedRuletaRusa(
              partida,
              "CANCELADA",
              `❌ Lobby cancelado por <@${interaction.user.id}>. Se reembolsaron **${partida.monto.toLocaleString("es-AR")} coins** a cada anotado.`
            ),
          ],
          components: [],
        });
      }

      if (interaction.customId === "rr_unirse") {
        if (partida.fase !== "LOBBY") {
          return interaction.reply({
            content: "❌ El lobby ya cerró.",
            ephemeral: true,
          });
        }

        if (partida.jugadores.includes(interaction.user.id)) {
          return interaction.reply({
            content: "⚠️ Ya estás anotado en esta partida.",
            ephemeral: true,
          });
        }

        if (partida.jugadores.length >= MAX_JUGADORES_RULETA_RUSA) {
          return interaction.reply({
            content: `❌ La mesa ya está llena (**${MAX_JUGADORES_RULETA_RUSA}/${MAX_JUGADORES_RULETA_RUSA}**).`,
            ephemeral: true,
          });
        }

        const cooldownRestante = obtenerCooldownMinijuegoRestante(
          interaction.user.id
        );
        if (cooldownRestante) {
          return interaction.reply({
            content: `⏳ Tenés que esperar **${cooldownRestante}** entre minijuegos para entrar.`,
            ephemeral: true,
          });
        }

        let saldoActual = 0;
        try {
          saldoActual = await obtenerSaldoVividos(interaction.user.id);
        } catch (err) {
          console.error("Error consultando saldo al unirse a .ruletarusa:", err);
          return interaction.reply({
            content: "❌ Error al consultar tu saldo en Supabase.",
            ephemeral: true,
          });
        }

        if (saldoActual < partida.monto) {
          return interaction.reply({
            content: `❌ Necesitás **${partida.monto.toLocaleString("es-AR")} coins** para entrar y tenés **${saldoActual.toLocaleString("es-AR")} coins**.`,
            ephemeral: true,
          });
        }

        try {
          await modificarCoinsVividos(interaction.user.id, -partida.monto);
        } catch (err) {
          console.error("Error descontando entrada en .ruletarusa:", err);
          return interaction.reply({
            content: "❌ Error al descontar tu entrada en Supabase.",
            ephemeral: true,
          });
        }

        registrarCooldownMinijuego(interaction.user.id);
        partida.jugadores.push(interaction.user.id);

        return interaction.update({
          embeds: [
            crearEmbedRuletaRusa(
              partida,
              "LOBBY",
              `✅ <@${interaction.user.id}> entró a la mesa (**${partida.jugadores.length}/${MAX_JUGADORES_RULETA_RUSA}**).`
            ),
          ],
          components: componentesRuletaRusa(partida, "LOBBY"),
        });
      }

      if (interaction.customId === "rr_iniciar") {
        if (partida.fase !== "LOBBY") {
          return interaction.reply({
            content: "❌ La partida ya está en curso.",
            ephemeral: true,
          });
        }

        if (interaction.user.id !== partida.creadorId) {
          return interaction.reply({
            content: `❌ Solo <@${partida.creadorId}> puede iniciar la partida antes de tiempo.`,
            ephemeral: true,
          });
        }

        if (partida.jugadores.length < MIN_JUGADORES_RULETA_RUSA) {
          return interaction.reply({
            content: `⚠️ Se necesitan al menos **${MIN_JUGADORES_RULETA_RUSA} jugadores** para empezar.`,
            ephemeral: true,
          });
        }

        clearTimeout(partida.timeoutId);
        partida.fase = "EN_CURSO";
        partida.vivos = [...partida.jugadores];
        partida.turnoIdx = 0;
        partida.balaEnCamara = randomInt(0, 6);
        partida.camaraActual = 0;

        return interaction.update({
          content: partida.vivos.map((id) => `<@${id}>`).join(" "),
          embeds: [
            crearEmbedRuletaRusa(
              partida,
              "EN_CURSO",
              `🔫 ¡Arrancó la partida! Turno de <@${partida.vivos[partida.turnoIdx]}> para apretar el gatillo.`
            ),
          ],
          components: componentesRuletaRusa(partida, "EN_CURSO"),
        });
      }

      if (interaction.customId === "rr_disparar") {
        if (partida.fase !== "EN_CURSO") {
          return interaction.reply({
            content: "❌ La partida no está en curso.",
            ephemeral: true,
          });
        }

        const jugadorTurnoId = partida.vivos[partida.turnoIdx];
        if (interaction.user.id !== jugadorTurnoId) {
          return interaction.reply({
            content: `⏳ Es el turno de <@${jugadorTurnoId}>.`,
            ephemeral: true,
          });
        }

        const disparoBala = partida.camaraActual === partida.balaEnCamara;
        partida.camaraActual = (partida.camaraActual + 1) % 6;

        if (!disparoBala) {
          partida.turnoIdx = (partida.turnoIdx + 1) % partida.vivos.length;
          const siguienteId = partida.vivos[partida.turnoIdx];

          return interaction.update({
            content: `<@${siguienteId}>`,
            embeds: [
              crearEmbedRuletaRusa(
                partida,
                "EN_CURSO",
                `😮‍💨 *¡Click!* <@${jugadorTurnoId}> se salvó.\n👉 Turno de <@${siguienteId}>.`
              ),
            ],
            components: componentesRuletaRusa(partida, "EN_CURSO"),
          });
        }

        partida.vivos.splice(partida.turnoIdx, 1);
        partida.balaEnCamara = randomInt(0, 6);
        partida.camaraActual = 0;

        let textoCashbackEliminado = "";
        try {
          const devuelto = await aplicarCashbackSiTiene(
            jugadorTurnoId,
            partida.monto
          );
          if (devuelto > 0) {
            textoCashbackEliminado = `\n🎟️ **Seguro Cashback 50%:** <@${jugadorTurnoId}> recuperó **+${devuelto.toLocaleString("es-AR")} coins**.`;
          }
        } catch (err) {
          console.error(
            `Error aplicando cashback a eliminado ${jugadorTurnoId}:`,
            err
          );
        }

        if (partida.vivos.length <= 1) {
          partida.fase = "FINALIZADA";
          clearTimeout(partida.timeoutId);
          ruletasRusasActivas.delete(interaction.message.id);

          const ganadorId = partida.vivos[0] || partida.creadorId;
          const pozoTotal = partida.monto * partida.jugadores.length;

          let nuevoSaldoGanador = 0;
          try {
            nuevoSaldoGanador = await modificarCoinsVividos(
              ganadorId,
              pozoTotal
            );
            await registrarResultadoVividos(ganadorId, true);
            await registrarResultadoVividos(jugadorTurnoId, false);
          } catch (err) {
            console.error(
              "Error acreditando premio final en .ruletarusa:",
              err
            );
          }

          return interaction.update({
            content: `<@${ganadorId}>`,
            embeds: [
              crearEmbedRuletaRusa(
                partida,
                "FINALIZADA",
                `💥 **¡BANG!** <@${jugadorTurnoId}> quedó eliminado.${textoCashbackEliminado}\n\n` +
                  `🏆 **Último en pie:** <@${ganadorId}>\n` +
                  `💰 **Pozo ganado:** **+${pozoTotal.toLocaleString("es-AR")} coins**\n` +
                  `💳 **Saldo actual de <@${ganadorId}>:** **${nuevoSaldoGanador.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: [],
          });
        }

        if (partida.turnoIdx >= partida.vivos.length) {
          partida.turnoIdx = 0;
        }
        const siguienteId = partida.vivos[partida.turnoIdx];

        return interaction.update({
          content: `<@${siguienteId}>`,
          embeds: [
            crearEmbedRuletaRusa(
              partida,
              "EN_CURSO",
              `💥 **¡BANG!** <@${jugadorTurnoId}> quedó eliminado.${textoCashbackEliminado}\n👉 Sigue la partida: turno de <@${siguienteId}>.`
            ),
          ],
          components: componentesRuletaRusa(partida, "EN_CURSO"),
        });
      }
    }

    // ===================== BOTONES MINAS (.minas) =====================

    if (
      interaction.customId.startsWith("minas_casilla_") ||
      interaction.customId === "minas_cobrar" ||
      interaction.customId === "minas_rendirse"
    ) {
      const partida = minasActivas.get(interaction.message.id);
      if (!partida || partida.finalizada) {
        return interaction.reply({
          content: "❌ Esta partida de Minas ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.user.id !== partida.userId) {
        return interaction.reply({
          content: `❌ Solo <@${partida.userId}> puede jugar esta partida de Minas.`,
          ephemeral: true,
        });
      }

      if (partida.bloqueadaAccion) {
        return interaction.deferUpdate().catch(() => {});
      }
      partida.bloqueadaAccion = true;

      try {
        if (interaction.customId === "minas_rendirse") {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          minasActivas.delete(interaction.message.id);

          const devolucion =
            partida.descubiertas.length > 0
              ? Math.max(
                  1,
                  Math.round(
                    partida.monto *
                      calcularMultiplicadorMinas(
                        partida.cantidadMinas,
                        partida.descubiertas.length
                      )
                  )
                )
              : partida.monto;

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              devolucion
            );
          } catch (err) {
            console.error("Error reembolsando en minas_rendirse:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedMinas(
                partida,
                "COBRADO",
                `🏳️ Te retiraste de la partida y recuperaste **+${devolucion.toLocaleString("es-AR")} coins**.\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesMinas(partida, true),
          });
        }

        if (interaction.customId === "minas_cobrar") {
          if (partida.descubiertas.length === 0) {
            partida.bloqueadaAccion = false;
            return interaction.reply({
              content: "⚠️ Abrí al menos 1 casilla segura para poder cobrar.",
              ephemeral: true,
            });
          }

          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          minasActivas.delete(interaction.message.id);

          const multFinal = calcularMultiplicadorMinas(
            partida.cantidadMinas,
            partida.descubiertas.length
          );
          const premioCobro = Math.max(1, Math.round(partida.monto * multFinal));

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              premioCobro
            );
            await registrarResultadoVividos(partida.userId, true);
            await avanzarProgresoMision(
              partida.userId,
              "minas_win",
              1,
              interaction.channel
            );
          } catch (err) {
            console.error("Error acreditando cobro en .minas:", err);
            return interaction.reply({
              content: "❌ Hubo un error al acreditar tu premio en Supabase.",
              ephemeral: true,
            });
          }

          return interaction.update({
            embeds: [
              crearEmbedMinas(
                partida,
                "COBRADO",
                `💰 Retiraste **+${premioCobro.toLocaleString("es-AR")} coins** (x${multFinal}).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesMinas(partida, true),
          });
        }

        const casillaIdx = parseInt(
          interaction.customId.replace("minas_casilla_", ""),
          10
        );
        if (
          isNaN(casillaIdx) ||
          casillaIdx < 0 ||
          casillaIdx >= TOTAL_CASILLAS_MINAS ||
          partida.descubiertas.includes(casillaIdx)
        ) {
          partida.bloqueadaAccion = false;
          return interaction.reply({
            content: "⚠️ Esa casilla ya fue abierta.",
            ephemeral: true,
          });
        }

        if (partida.minas.includes(casillaIdx)) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          minasActivas.delete(interaction.message.id);

          let saldoFinal = 0;
          let textoCashback = "";
          try {
            const devuelto = await aplicarCashbackSiTiene(
              partida.userId,
              partida.monto
            );
            if (devuelto > 0) {
              textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
            }
            saldoFinal = await obtenerSaldoVividos(partida.userId);
            await registrarResultadoVividos(partida.userId, false);
          } catch (err) {
            console.error("Error consultando saldo al explotar .minas:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedMinas(
                partida,
                "EXPLOTO",
                `💥 Pisaste una mina en la casilla **${casillaIdx + 1}** y perdiste **${partida.monto.toLocaleString("es-AR")} coins**.${textoCashback}\n💰 **Saldo actual:** **${saldoFinal.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesMinas(partida, true),
          });
        }

        partida.descubiertas.push(casillaIdx);

        const totalSeguras = TOTAL_CASILLAS_MINAS - partida.cantidadMinas;
        if (partida.descubiertas.length >= totalSeguras) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          minasActivas.delete(interaction.message.id);

          const multMax = calcularMultiplicadorMinas(
            partida.cantidadMinas,
            partida.descubiertas.length
          );
          const premioMax = Math.max(1, Math.round(partida.monto * multMax));

          let nuevoSaldo = 0;
          try {
            nuevoSaldo = await modificarCoinsVividos(
              partida.userId,
              premioMax
            );
            await registrarResultadoVividos(partida.userId, true);
            await avanzarProgresoMision(
              partida.userId,
              "minas_win",
              1,
              interaction.channel
            );
          } catch (err) {
            console.error("Error acreditando premio total .minas:", err);
          }

          return interaction.update({
            embeds: [
              crearEmbedMinas(
                partida,
                "COBRADO",
                `🎉 **¡DESPEJASTE TODO EL TABLERO!** Cobro automático de **+${premioMax.toLocaleString("es-AR")} coins** (x${multMax}).\n💰 **Saldo actual:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: componentesMinas(partida, true),
          });
        }

        return interaction.update({
          embeds: [
            crearEmbedMinas(
              partida,
              "ACTIVA",
              `💎 ¡Casilla **${casillaIdx + 1}** segura! Podés seguir abriendo o cobrar ahora.`
            ),
          ],
          components: componentesMinas(partida, false),
        });
      } finally {
        if (!partida.finalizada) {
          partida.bloqueadaAccion = false;
        }
      }
    }

    // ===================== BOTONES BLACKJACK (.blackjack) =====================

    if (
      interaction.customId === "bj_pedir" ||
      interaction.customId === "bj_plantarse"
    ) {
      const partida = blackjackActivos.get(interaction.message.id);
      if (!partida || partida.finalizada) {
        return interaction.reply({
          content: "❌ Esta partida de Blackjack ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.user.id !== partida.userId) {
        return interaction.reply({
          content: `❌ Solo <@${partida.userId}> puede jugar esta mano de Blackjack.`,
          ephemeral: true,
        });
      }

      if (partida.bloqueadaAccion) {
        return interaction.deferUpdate().catch(() => {});
      }
      partida.bloqueadaAccion = true;

      try {
        if (interaction.customId === "bj_plantarse") {
          return await resolverTurnoBancaBlackjack(interaction, partida);
        }

        partida.manoJugador.push(robarCartaBlackjack());
        const ptsJugador = calcularPuntajeBlackjack(partida.manoJugador);

        if (ptsJugador > 21) {
          cerrarPartidaBlackjack(interaction.message.id, partida);

          let saldoActual = 0;
          let textoCashback = "";
          try {
            const devuelto = await aplicarCashbackSiTiene(
              partida.userId,
              partida.monto
            );
            if (devuelto > 0) {
              textoCashback = `\n🎟️ **Seguro Cashback 50%:** recuperaste **+${devuelto.toLocaleString("es-AR")} coins**.`;
            }
            saldoActual = await obtenerSaldoVividos(partida.userId);
            await registrarResultadoVividos(partida.userId, false);
          } catch (err) {
            console.error(
              "Error consultando saldo al pasarse en blackjack:",
              err
            );
          }

          return interaction.update({
            embeds: [
              crearEmbedBlackjack(
                partida,
                false,
                "PERDIO",
                `💥 Te pasaste de 21 (**${ptsJugador} pts**). Perdiste **${partida.monto.toLocaleString("es-AR")} coins**.${textoCashback}\n💰 **Saldo actual:** **${saldoActual.toLocaleString("es-AR")} coins**`
              ),
            ],
            components: [botonesBlackjack(true)],
          });
        }

        if (ptsJugador === 21) {
          return await resolverTurnoBancaBlackjack(interaction, partida);
        }

        programarTimeoutBlackjack(
          interaction.message.id,
          partida,
          interaction.message
        );

        return interaction.update({
          embeds: [
            crearEmbedBlackjack(
              partida,
              true,
              "JUGANDO",
              `🃏 Pediste carta y ahora tenés **${ptsJugador} pts**. ¿Otra carta o te plantás?`
            ),
          ],
          components: [botonesBlackjack(false)],
        });
      } finally {
        if (!partida.finalizada) {
          partida.bloqueadaAccion = false;
        }
      }
    }

    // ===================== BOTONES PPT (.ppt) =====================

    if (
      interaction.customId === "ppt_aceptar" ||
      interaction.customId === "ppt_rechazar" ||
      interaction.customId === "ppt_piedra" ||
      interaction.customId === "ppt_papel" ||
      interaction.customId === "ppt_tijera"
    ) {
      const partida = pptActivos.get(interaction.message.id);
      if (!partida || partida.finalizada) {
        return interaction.reply({
          content: "❌ Esta partida de PPT ya finalizó o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.customId === "ppt_rechazar") {
        if (
          interaction.user.id !== partida.jugadorB &&
          interaction.user.id !== partida.jugadorA
        ) {
          return interaction.reply({
            content: "❌ Solo los jugadores desafiados pueden rechazar este reto.",
            ephemeral: true,
          });
        }

        partida.finalizada = true;
        clearTimeout(partida.timeoutId);
        pptActivos.delete(interaction.message.id);

        const embedRechazado = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle("✂️ DESAFÍO DE PPT CANCELADO")
          .setDescription(
            `<@${interaction.user.id}> canceló la partida de Piedra, Papel o Tijera.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

        return interaction.update({
          embeds: [embedRechazado],
          components: [],
        });
      }

      if (interaction.customId === "ppt_aceptar") {
        if (interaction.user.id !== partida.jugadorB) {
          return interaction.reply({
            content: `❌ Solo <@${partida.jugadorB}> puede aceptar este desafío.`,
            ephemeral: true,
          });
        }

        const cooldownA = obtenerCooldownMinijuegoRestante(partida.jugadorA);
        if (cooldownA) {
          return interaction.reply({
            content: `⏳ <@${partida.jugadorA}> debe esperar **${cooldownA}** antes de iniciar otro minijuego.`,
            ephemeral: true,
          });
        }

        const cooldownB = obtenerCooldownMinijuegoRestante(partida.jugadorB);
        if (cooldownB) {
          return interaction.reply({
            content: `⏳ Tenés que esperar **${cooldownB}** entre minijuegos para aceptar.`,
            ephemeral: true,
          });
        }

        const saldoA = await obtenerSaldoVividos(partida.jugadorA).catch(
          () => 0
        );
        const saldoB = await obtenerSaldoVividos(partida.jugadorB).catch(
          () => 0
        );

        if (saldoA < partida.monto || saldoB < partida.monto) {
          partida.finalizada = true;
          clearTimeout(partida.timeoutId);
          pptActivos.delete(interaction.message.id);

          return interaction.update({
            embeds: [
              new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle("✂️ PPT CANCELADO")
                .setDescription(
                  `Uno de los jugadores ya no tiene **${partida.monto.toLocaleString("es-AR")} coins** disponibles.`
                )
                .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" }),
            ],
            components: [],
          });
        }

        try {
          await modificarCoinsVividos(partida.jugadorA, -partida.monto);
        } catch (err) {
          console.error("Error descontando saldo A en .ppt:", err);
          return interaction.reply({
            content:
              "❌ Error al descontar la apuesta del retador en Supabase.",
            ephemeral: true,
          });
        }

        try {
          await modificarCoinsVividos(partida.jugadorB, -partida.monto);
        } catch (err) {
          console.error("Error descontando saldo B en .ppt:", err);
          await modificarCoinsVividos(partida.jugadorA, partida.monto).catch(
            () => {}
          );
          return interaction.reply({
            content:
              "❌ Error al descontar tu apuesta en Supabase. Se reembolsó al retador.",
            ephemeral: true,
          });
        }

        registrarCooldownMinijuego(partida.jugadorA);
        registrarCooldownMinijuego(partida.jugadorB);
        await avanzarProgresoMision(
          partida.jugadorA,
          "ppt_play",
          1,
          interaction.channel
        );
        await avanzarProgresoMision(
          partida.jugadorB,
          "ppt_play",
          1,
          interaction.channel
        );

        partida.aceptado = true;
        clearTimeout(partida.timeoutId);

        partida.timeoutId = setTimeout(async () => {
          try {
            const actual = pptActivos.get(interaction.message.id);
            if (!actual || actual.finalizada) return;
            actual.finalizada = true;
            clearTimeout(actual.timeoutId);
            pptActivos.delete(interaction.message.id);

            await modificarCoinsVividos(actual.jugadorA, actual.monto).catch(
              () => {}
            );
            await modificarCoinsVividos(actual.jugadorB, actual.monto).catch(
              () => {}
            );

            await interaction.message
              .edit({
                embeds: [
                  new EmbedBuilder()
                    .setColor(0x95a5a6)
                    .setTitle("✂️ PPT EXPIRADO — REEMBOLSADO")
                    .setDescription(
                      `No eligieron jugada a tiempo. Se devolvieron **${actual.monto.toLocaleString("es-AR")} coins** a ambos.`
                    )
                    .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" }),
                ],
                components: [],
              })
              .catch(() => {});
          } catch (err) {
            console.error("Error en timeout de jugadas PPT:", err);
          }
        }, 60 * 1000);

        const embedEleccion = new EmbedBuilder()
          .setColor(0x9b59b6)
          .setTitle("✂️ ¡ELEGÍ TU JUGADA EN SECRETO!")
          .setDescription(
            `🏦 **Pozo retenido:** **${(partida.monto * 2).toLocaleString("es-AR")} coins**\n\n` +
              `👤 <@${partida.jugadorA}>: ⏳ Esperando...\n` +
              `👤 <@${partida.jugadorB}>: ⏳ Esperando...\n\n` +
              `Ambos toquen un botón (tienen **60 segundos**).`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

        const rowOpciones = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("ppt_piedra")
            .setLabel("Piedra")
            .setEmoji("🪨")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("ppt_papel")
            .setLabel("Papel")
            .setEmoji("📄")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("ppt_tijera")
            .setLabel("Tijera")
            .setEmoji("✂️")
            .setStyle(ButtonStyle.Secondary)
        );

        return interaction.update({
          content: `<@${partida.jugadorA}> <@${partida.jugadorB}>`,
          embeds: [embedEleccion],
          components: [rowOpciones],
        });
      }

      if (!partida.aceptado) return;

      const jugada = interaction.customId.replace("ppt_", "");
      const userId = interaction.user.id;

      if (userId !== partida.jugadorA && userId !== partida.jugadorB) {
        return interaction.reply({
          content: "❌ No sos parte de esta partida.",
          ephemeral: true,
        });
      }

      if (userId === partida.jugadorA) {
        if (partida.jugadaA) {
          return interaction.reply({
            content: "⚠️ Ya elegiste tu jugada.",
            ephemeral: true,
          });
        }
        partida.jugadaA = jugada;
      } else {
        if (partida.jugadaB) {
          return interaction.reply({
            content: "⚠️ Ya elegiste tu jugada.",
            ephemeral: true,
          });
        }
        partida.jugadaB = jugada;
      }

      if (!partida.jugadaA || !partida.jugadaB) {
        const embedProgreso = new EmbedBuilder()
          .setColor(0x9b59b6)
          .setTitle("✂️ ¡ELEGÍ TU JUGADA EN SECRETO!")
          .setDescription(
            `🏦 **Pozo retenido:** **${(partida.monto * 2).toLocaleString("es-AR")} coins**\n\n` +
              `👤 <@${partida.jugadorA}>: ${
                partida.jugadaA ? "✅ Listo" : "⏳ Esperando..."
              }\n` +
              `👤 <@${partida.jugadorB}>: ${
                partida.jugadaB ? "✅ Listo" : "⏳ Esperando..."
              }`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

        return interaction.update({
          embeds: [embedProgreso],
        });
      }

      partida.finalizada = true;
      clearTimeout(partida.timeoutId);
      pptActivos.delete(interaction.message.id);

      const resultado = resolverGanadorPpt(partida.jugadaA, partida.jugadaB);
      const pozoTotal = partida.monto * 2;

      if (resultado === "empate") {
        await modificarCoinsVividos(partida.jugadorA, partida.monto).catch(
          () => {}
        );
        await modificarCoinsVividos(partida.jugadorB, partida.monto).catch(
          () => {}
        );

        const embedEmpate = new EmbedBuilder()
          .setColor(0xf1c40f)
          .setTitle("🤝 EMPATE EN PPT")
          .setDescription(
            `<@${partida.jugadorA}> eligió **${etiquetaPpt(partida.jugadaA)}**\n` +
              `<@${partida.jugadorB}> eligió **${etiquetaPpt(partida.jugadaB)}**\n\n` +
              `Se devolvieron **${partida.monto.toLocaleString("es-AR")} coins** a cada jugador.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

        return interaction.update({
          embeds: [embedEmpate],
          components: [],
        });
      }

      const ganadorId =
        resultado === "A" ? partida.jugadorA : partida.jugadorB;
      const perdedorId =
        resultado === "A" ? partida.jugadorB : partida.jugadorA;

      let saldoGanador = 0;
      let textoCashbackPerdedor = "";
      try {
        saldoGanador = await modificarCoinsVividos(ganadorId, pozoTotal);
        await registrarResultadoVividos(ganadorId, true);
        const devuelto = await aplicarCashbackSiTiene(
          perdedorId,
          partida.monto
        );
        if (devuelto > 0) {
          textoCashbackPerdedor = `\n🎟️ **Seguro Cashback 50%:** <@${perdedorId}> recuperó **+${devuelto.toLocaleString("es-AR")} coins**.`;
        }
        await registrarResultadoVividos(perdedorId, false);
      } catch (err) {
        console.error("Error resolviendo premio de .ppt:", err);
      }

      const embedResultadoPpt = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle("✂️ RESULTADO — PIEDRA, PAPEL O TIJERA")
        .setDescription(
          `<@${partida.jugadorA}> eligió **${etiquetaPpt(partida.jugadaA)}**\n` +
            `<@${partida.jugadorB}> eligió **${etiquetaPpt(partida.jugadaB)}**\n\n` +
            `🏆 **Ganador:** <@${ganadorId}> (**+${pozoTotal.toLocaleString("es-AR")} coins**)${textoCashbackPerdedor}\n` +
            `💰 **Nuevo saldo de <@${ganadorId}>:** **${saldoGanador.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      return interaction.update({
        embeds: [embedResultadoPpt],
        components: [],
      });
    }

    // ===================== BOTONES DUELO (.duelo) =====================

    if (
      interaction.customId === "duelo_aceptar" ||
      interaction.customId === "duelo_rechazar"
    ) {
      const duelo = duelosActivos.get(interaction.message.id);
      if (!duelo || duelo.resuelto) {
        return interaction.reply({
          content: "❌ Este duelo ya fue resuelto o expiró.",
          ephemeral: true,
        });
      }

      if (interaction.customId === "duelo_rechazar") {
        if (
          interaction.user.id !== duelo.rivalId &&
          interaction.user.id !== duelo.retadorId
        ) {
          return interaction.reply({
            content:
              "❌ Solo los jugadores involucrados pueden rechazar este duelo.",
            ephemeral: true,
          });
        }

        duelo.resuelto = true;
        clearTimeout(duelo.timeoutId);
        duelosActivos.delete(interaction.message.id);

        const embedCancelado = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle("🪙 DUELO CANCELADO")
          .setDescription(
            `<@${interaction.user.id}> canceló el duelo por **${duelo.monto.toLocaleString("es-AR")} coins**.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

        return interaction.update({
          embeds: [embedCancelado],
          components: [],
        });
      }

      if (interaction.user.id !== duelo.rivalId) {
        return interaction.reply({
          content: `❌ Solo <@${duelo.rivalId}> puede aceptar este duelo.`,
          ephemeral: true,
        });
      }

      const cooldownRetador = obtenerCooldownMinijuegoRestante(duelo.retadorId);
      if (cooldownRetador) {
        return interaction.reply({
          content: `⏳ <@${duelo.retadorId}> debe esperar **${cooldownRetador}** antes de jugar otro minijuego.`,
          ephemeral: true,
        });
      }

      const cooldownRival = obtenerCooldownMinijuegoRestante(duelo.rivalId);
      if (cooldownRival) {
        return interaction.reply({
          content: `⏳ Tenés que esperar **${cooldownRival}** entre minijuegos para aceptar.`,
          ephemeral: true,
        });
      }

      duelo.resuelto = true;
      clearTimeout(duelo.timeoutId);
      duelosActivos.delete(interaction.message.id);

      const saldoRetador = await obtenerSaldoVividos(duelo.retadorId).catch(
        () => 0
      );
      const saldoRival = await obtenerSaldoVividos(duelo.rivalId).catch(
        () => 0
      );

      if (saldoRetador < duelo.monto || saldoRival < duelo.monto) {
        const embedSinSaldo = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle("🪙 DUELO CANCELADO")
          .setDescription(
            `Uno de los jugadores ya no tiene **${duelo.monto.toLocaleString("es-AR")} coins** suficientes.`
          )
          .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

        return interaction.update({
          embeds: [embedSinSaldo],
          components: [],
        });
      }

      try {
        await modificarCoinsVividos(duelo.retadorId, -duelo.monto);
      } catch (err) {
        console.error("Error descontando saldo retador en .duelo:", err);
        return interaction.reply({
          content: "❌ Error al descontar la apuesta del retador en Supabase.",
          ephemeral: true,
        });
      }

      try {
        await modificarCoinsVividos(duelo.rivalId, -duelo.monto);
      } catch (err) {
        console.error("Error descontando saldo rival en .duelo:", err);
        await modificarCoinsVividos(duelo.retadorId, duelo.monto).catch(
          () => {}
        );
        return interaction.reply({
          content:
            "❌ Error al descontar tu apuesta en Supabase. Se reembolsó al retador.",
          ephemeral: true,
        });
      }

      registrarCooldownMinijuego(duelo.retadorId);
      registrarCooldownMinijuego(duelo.rivalId);
      await avanzarProgresoMision(
        duelo.retadorId,
        "duelo_play",
        1,
        interaction.channel
      );
      await avanzarProgresoMision(
        duelo.rivalId,
        "duelo_play",
        1,
        interaction.channel
      );

      const ganoRetador = randomInt(0, 2) === 0;
      const ladoMoneda = ganoRetador ? "CARA" : "CRUZ";
      const ganadorId = ganoRetador ? duelo.retadorId : duelo.rivalId;
      const perdedorId = ganoRetador ? duelo.rivalId : duelo.retadorId;
      const pozoTotal = duelo.monto * 2;

      let saldoGanador = 0;
      let textoCashbackPerdedor = "";
      try {
        saldoGanador = await modificarCoinsVividos(ganadorId, pozoTotal);
        await registrarResultadoVividos(ganadorId, true);
        const devuelto = await aplicarCashbackSiTiene(perdedorId, duelo.monto);
        if (devuelto > 0) {
          textoCashbackPerdedor = `\n🎟️ **Seguro Cashback 50%:** <@${perdedorId}> recuperó **+${devuelto.toLocaleString("es-AR")} coins**.`;
        }
        await registrarResultadoVividos(perdedorId, false);
      } catch (err) {
        console.error("Error resolviendo duelo:", err);
      }

      const embedResultado = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle("🪙 RESULTADO — DUELO CARA O CRUZ")
        .setDescription(
          `🎲 La moneda cayó en **${ladoMoneda}**.\n\n` +
            `🏆 **Ganador:** <@${ganadorId}> (**+${pozoTotal.toLocaleString("es-AR")} coins**)\n` +
            `💀 **Perdedor:** <@${perdedorId}> (-${duelo.monto.toLocaleString("es-AR")} coins)${textoCashbackPerdedor}\n\n` +
            `💰 **Nuevo saldo de <@${ganadorId}>:** **${saldoGanador.toLocaleString("es-AR")} coins**`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Minijuegos de Vividos" });

      return interaction.update({
        embeds: [embedResultado],
        components: [],
      });
    }

    // ===================== CONFIRMACIÓN RESET DE COINS =====================

    if (interaction.customId === "cancelar_reset_coins") {
      if (!puedeGestionarCoinsAdmin(interaction)) {
        return interaction.reply({
          content: "⛔ No tenés permisos para cancelar esta acción.",
          ephemeral: true,
        });
      }

      return interaction.update({
        content: "✅ Reseteo cancelado. Todas las coins siguen intactas.",
        embeds: [],
        components: [],
      });
    }

    if (interaction.customId === "confirmar_reset_coins") {
      if (!puedeGestionarCoinsAdmin(interaction)) {
        return interaction.reply({
          content:
            "⛔ Este comando solo puede ejecutarlo el **dueño del servidor** (o un ID autorizado en `ADMIN_COIN_IDS`).",
          ephemeral: true,
        });
      }

      await interaction.deferUpdate();

      const { error } = await conReintentoSupabase(() =>
        supabase
          .from("vividos_usuarios")
          .update({ coins: 0, coins_tarrito: 0 })
          .or("coins.gt.0,coins_tarrito.gt.0")
      );

      if (error) {
        console.error("Error en /resetcoins:", error);
        return interaction.editReply({
          content:
            "❌ Ocurrió un error al intentar resetear las coins en Supabase.",
          embeds: [],
          components: [],
        });
      }

      return interaction.editReply({
        content:
          "🗑️ **Reseteo completado:** todas las billeteras y tarritos en `vividos_usuarios` fueron puestos en **0 coins**.",
        embeds: [],
        components: [],
      });
    }

    // ===================== BOTÓN PARTICIPAR EN /REWARDS =====================

    if (interaction.customId === "rewards_participar") {
      const sorteo = sorteosRewards.get(interaction.message.id);
      if (!sorteo || sorteo.finalizado) {
        return interaction.reply({
          content: "❌ Este sorteo de rewards ya finalizó.",
          ephemeral: true,
        });
      }

      if (sorteo.participantes.has(interaction.user.id)) {
        return interaction.reply({
          content: "⚠️ Ya estás participando en este sorteo.",
          ephemeral: true,
        });
      }

      sorteo.participantes.add(interaction.user.id);

      const embedActualizado = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle("🎁 SORTEO DE REWARDS ACTIVO")
        .setDescription(
          `🪙 **Premio:** **${sorteo.premioCoins.toLocaleString("es-AR")} coins** c/u\n` +
            `🏆 **Ganadores:** **${sorteo.cantidadGanadores}**\n` +
            `⏳ **Duración:** **${sorteo.etiquetaDuracion}**\n` +
            `👥 **Participantes:** **${sorteo.participantes.size}**\n` +
            `⏰ **Finaliza:** <t:${sorteo.finUnix}:R> (<t:${sorteo.finUnix}:t>)\n\n` +
            `Apretá el botón **Participar** para entrar al sorteo.`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Sistema de Rewards" });

      await interaction.message
        .edit({ embeds: [embedActualizado] })
        .catch(() => {});

      return interaction.reply({
        content: `✅ ¡Ya estás participando por **${sorteo.premioCoins.toLocaleString("es-AR")} coins**!`,
        ephemeral: true,
      });
    }

    // ===================== BOTÓN PARTICIPAR EN /SORTEOVG (CON COSTO EN COINS) =====================

    if (interaction.customId === "sorteo_coins_participar") {
      const sorteo = sorteosCoins.get(interaction.message.id);
      if (!sorteo || sorteo.finalizado) {
        return interaction.reply({
          content: "❌ Este sorteo ya finalizó.",
          ephemeral: true,
        });
      }

      const userId = interaction.user.id;

      if (sorteo.participantes.has(userId)) {
        return interaction.reply({
          content: "⚠️ Ya compraste tu entrada y estás participando en este sorteo.",
          ephemeral: true,
        });
      }

      if (sorteo.procesando.has(userId)) {
        return interaction.reply({
          content: "⏳ Estamos procesando tu entrada, esperá un segundo.",
          ephemeral: true,
        });
      }

      sorteo.procesando.add(userId);
      try {
        const saldoActual = await obtenerSaldoVividos(userId);
        if (saldoActual < sorteo.costoCoins) {
          return interaction.reply({
            content: `❌ No tenés suficientes coins para entrar. La entrada cuesta **${sorteo.costoCoins.toLocaleString("es-AR")} coins** y tenés **${saldoActual.toLocaleString("es-AR")} coins**.`,
            ephemeral: true,
          });
        }

        const nuevoSaldo = await modificarCoinsVividos(
          userId,
          -sorteo.costoCoins
        );
        sorteo.participantes.add(userId);

        const embedActualizado = new EmbedBuilder()
          .setColor(0x9b59b6)
          .setTitle("🎉 SORTEO ESPECIAL — LA VAGANCIA")
          .setDescription(
            `🎁 **Premio:** **${sorteo.premio}**\n` +
              `🪙 **Costo de entrada:** **${sorteo.costoCoins.toLocaleString("es-AR")} coins**\n` +
              `🏆 **Ganadores:** **${sorteo.cantidadGanadores}**\n` +
              `⏳ **Duración:** **${sorteo.etiquetaDuracion}**\n` +
              `👥 **Participantes:** **${sorteo.participantes.size}**\n` +
              `⏰ **Finaliza:** <t:${sorteo.finUnix}:R> (<t:${sorteo.finUnix}:f>)\n\n` +
              `Apretá el botón de abajo para pagar la entrada y participar.`
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Sorteo con Coins" });

        await interaction.message
          .edit({ embeds: [embedActualizado] })
          .catch(() => {});

        return interaction.reply({
          content:
            `✅ ¡Entrada pagada! Se descontaron **-${sorteo.costoCoins.toLocaleString("es-AR")} coins** y ya estás participando por **${sorteo.premio}**.\n` +
            `💰 **Tu nuevo saldo:** **${nuevoSaldo.toLocaleString("es-AR")} coins**`,
          ephemeral: true,
        });
      } catch (err) {
        console.error("Error procesando entrada de /sorteovg:", err);
        return interaction.reply({
          content: "❌ Hubo un error al descontar tus coins. Intentá de nuevo.",
          ephemeral: true,
        });
      } finally {
        sorteo.procesando.delete(userId);
      }
    }

    // ===================== AGREGAR COMPAÑERO =====================

    if (interaction.customId === "agregar_companero") {
      const combate = await obtenerCombateVivido(interaction.channel.id);

      if (!combate || !combate.esVivido) {
        return interaction.reply({
          content: "❌ Esta sala de vivido ya no está disponible.",
          ephemeral: true,
        });
      }

      if (combate.estadoVivido === "EN_CURSO") {
        return interaction.reply({
          content:
            "🔒 El pozo ya fue cerrado y el combate está en curso. No se pueden agregar más compañeros.",
          ephemeral: true,
        });
      }

      const usuario = interaction.user.id;
      let equipo = null;

      if (combate.equipoA[0] === usuario) {
        equipo = combate.equipoA;
      } else if (combate.equipoB[0] === usuario) {
        equipo = combate.equipoB;
      } else {
        return interaction.reply({
          content:
            "❌ Solo los dos jugadores que iniciaron el combate pueden agregar compañeros.",
          ephemeral: true,
        });
      }

      if (equipo.length >= 4) {
        return interaction.reply({
          content: "❌ Ya tienes el máximo de 3 compañeros.",
          ephemeral: true,
        });
      }

      return interaction.reply({
        content: `👥 Selecciona el compañero que quieres agregar (${equipo.length - 1}/3):`,
        components: [selectorCompanero()],
        ephemeral: true,
      });
    }

    // ===================== CONFIRMAR POZO ENTRE JUGADORES =====================

    if (interaction.customId === "vivido_confirmar_pozo") {
      const combate = await obtenerCombateVivido(interaction.channel.id);

      if (!combate || !combate.esVivido) {
        return interaction.reply({
          content: "❌ No se encontraron datos activos de esta sala de vivido.",
          ephemeral: true,
        });
      }

      if (combate.estadoVivido === "EN_CURSO") {
        return interaction.reply({
          content: "🔒 El pozo ya está cerrado y la partida está en curso.",
          ephemeral: true,
        });
      }

      const esJugador =
        combate.equipoA.includes(interaction.user.id) ||
        combate.equipoB.includes(interaction.user.id);

      if (!esJugador) {
        return interaction.reply({
          content:
            "❌ Solo los jugadores de esta sala pueden confirmar el pozo.",
          ephemeral: true,
        });
      }

      const aporteUsuario = Number(combate.aportes?.[interaction.user.id] || 0);
      if (aporteUsuario <= 0) {
        return interaction.reply({
          content:
            "⚠️ Tenés que aportar coins primero usando **`.apostar <monto>`** antes de confirmar.",
          ephemeral: true,
        });
      }

      const { pozo1, pozo2 } = calcularTotalesVivido(combate);
      if (pozo1 <= 0 || pozo2 <= 0) {
        return interaction.reply({
          content:
            "⚠️ Ambos equipos deben tener al menos **1 jugador con apuesta** antes de confirmar el pozo.",
          ephemeral: true,
        });
      }

      if (!combate.confirmados) combate.confirmados = new Set();

      if (combate.confirmados.has(interaction.user.id)) {
        return interaction.reply({
          content: "✅ Ya confirmaste el pozo. Esperando a los demás jugadores.",
          ephemeral: true,
        });
      }

      combate.confirmados.add(interaction.user.id);

      const requeridos = obtenerRequeridosConfirmarVivido(combate);
      const todosConfirmaron =
        requeridos.length >= 2 &&
        requeridos.every((id) => combate.confirmados.has(id));

      if (todosConfirmaron) {
        combate.estadoVivido = "EN_CURSO";
      }

      await guardarSalaVividoDB(interaction.channel.id, combate);

      await interaction.update({
        embeds: [crearEmbedCombateVivido(combate)],
        components: componentesVivido(combate),
      });

      if (todosConfirmaron) {
        await interaction.channel.send(
          `✅ **¡Todos los jugadores confirmaron!** El pozo quedó cerrado en **${(pozo1 + pozo2).toLocaleString("es-AR")} coins** (Eq.1: **${pozo1.toLocaleString("es-AR")}** | Eq.2: **${pozo2.toLocaleString("es-AR")}**). ¡A jugar!`
        );
      } else {
        const faltan = requeridos.filter((id) => !combate.confirmados.has(id));
        await interaction.channel.send(
          `✅ <@${interaction.user.id}> confirmó el pozo. Faltan confirmar: ${faltan.map((id) => `<@${id}>`).join(", ")}.`
        );
      }

      return;
    }

    // ===================== BOTONES DE RESOLUCIÓN DE SALA DE VIVIDO =====================

    if (
      interaction.customId === "vivido_gana_1" ||
      interaction.customId === "vivido_gana_2" ||
      interaction.customId === "vivido_cancelar"
    ) {
      const esAdmin = interaction.member.permissions.has(
        PermissionsBitField.Flags.Administrator
      );
      const esInterVivido = interaction.member.roles.cache.has(
        INTER_VIVIDOS_ROLE_ID
      );

      if (!esAdmin && !esInterVivido) {
        return interaction.reply({
          content:
            "❌ Solo los **administradores** o el rol **Intermediario de Vividos** pueden usar estos botones.",
          ephemeral: true,
        });
      }

      const combate = await obtenerCombateVivido(interaction.channel.id);

      if (!combate || !combate.esVivido) {
        return interaction.reply({
          content: "❌ No se encontraron datos activos de esta sala de vivido.",
          ephemeral: true,
        });
      }

      if (combate.estadoVivido === "FINALIZADA") {
        return interaction.reply({
          content: "⚠️ Esta sala de vivido ya fue finalizada o reembolsada.",
          ephemeral: true,
        });
      }

      const aportes = combate.aportes || {};
      const { pozo1, pozo2, pozoTotal } = calcularTotalesVivido(combate);

      // --- CANCELAR / REEMBOLSAR ---
      if (interaction.customId === "vivido_cancelar") {
        combate.estadoVivido = "FINALIZADA";

        const lineasReembolso = [];
        for (const [userId, monto] of Object.entries(aportes)) {
          const cant = Number(monto || 0);
          if (cant <= 0) continue;
          try {
            await modificarCoinsVividos(userId, cant);
            lineasReembolso.push(
              `↩️ <@${userId}>: **+${cant.toLocaleString("es-AR")} coins**`
            );
          } catch (e) {
            console.error(`Error reembolsando a ${userId}:`, e);
          }
        }

        const embedCancelado = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle("❌ COMBATE DE VIVIDO CANCELADO")
          .setDescription(
            `El intermediario <@${interaction.user.id}> canceló el vivido.\n\n` +
              (lineasReembolso.length > 0
                ? `**Reembolsos aplicados:**\n${lineasReembolso.join("\n")}`
                : "*No había coins retenidas en esta sala.*")
          )
          .setThumbnail(COINS_IMAGE_URL)
          .setFooter({ text: "VAGANCIA • Sistema de Vividos" });

        await borrarSalaVividoDB(interaction.channel.id);

        return interaction.update({
          embeds: [embedCancelado],
          components: [],
        });
      }

      // --- GANÓ EQUIPO 1 o 2 ---
      const ganoEquipo1 = interaction.customId === "vivido_gana_1";
      const ganadores = ganoEquipo1 ? combate.equipoA : combate.equipoB;
      const perdedores = ganoEquipo1 ? combate.equipoB : combate.equipoA;
      const pozoGanadores = ganoEquipo1 ? pozo1 : pozo2;
      const pozoPerdedores = ganoEquipo1 ? pozo2 : pozo1;

      if (pozoTotal <= 0) {
        return interaction.reply({
          content:
            "⚠️ Todavía no hay coins apostadas en esta sala. Si querés cerrarla, usá **Cancelar**.",
          ephemeral: true,
        });
      }

      combate.estadoVivido = "FINALIZADA";

      const aportesGanadores = ganadores
        .map((id) => ({ id, monto: Number(aportes[id] || 0) }))
        .filter((x) => x.monto > 0);

      const detallePagos = [];

      if (aportesGanadores.length > 0 && pozoGanadores > 0) {
        let repartido = 0;

        for (let i = 0; i < aportesGanadores.length; i++) {
          const item = aportesGanadores[i];
          const esUltimo = i === aportesGanadores.length - 1;
          const gananciaExtra = esUltimo
            ? pozoPerdedores - repartido
            : Math.floor((pozoPerdedores * item.monto) / pozoGanadores);
          repartido += gananciaExtra;

          const totalACobrar = item.monto + gananciaExtra;
          try {
            await modificarCoinsVividos(item.id, totalACobrar);
            detallePagos.push(
              `🏆 <@${item.id}> — aportó **${item.monto.toLocaleString("es-AR")}** → recibió **${totalACobrar.toLocaleString("es-AR")} coins**`
            );
          } catch (e) {
            console.error(`Error pagando a ganador ${item.id}:`, e);
          }
        }
      } else {
        const pagoIgual = Math.floor(pozoTotal / ganadores.length);
        let resto = pozoTotal - pagoIgual * ganadores.length;
        for (let i = 0; i < ganadores.length; i++) {
          const id = ganadores[i];
          const total = pagoIgual + (i === 0 ? resto : 0);
          try {
            await modificarCoinsVividos(id, total);
            detallePagos.push(
              `🏆 <@${id}> → recibió **${total.toLocaleString("es-AR")} coins**`
            );
          } catch (e) {
            console.error(`Error pagando a ganador ${id}:`, e);
          }
        }
      }

      for (const id of ganadores) {
        await registrarResultadoVividos(id, true).catch(() => {});
      }
      for (const id of perdedores) {
        await registrarResultadoVividos(id, false).catch(() => {});
      }

      const embedFinal = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(
          `🏆 VIVIDO FINALIZADO — ${ganoEquipo1 ? "GANÓ EQUIPO 1" : "GANÓ EQUIPO 2"}`
        )
        .setDescription(
          `✅ **Resuelto por:** <@${interaction.user.id}>\n` +
            `🏦 **Pozo Total Repartido:** **${pozoTotal.toLocaleString("es-AR")} coins**\n\n` +
            `**Pagos a ganadores:**\n${detallePagos.join("\n")}\n\n` +
            `*(Los perdedores sumaron 1 derrota a su perfil de vivido).*`
        )
        .setThumbnail(COINS_IMAGE_URL)
        .setFooter({ text: "VAGANCIA • Sistema de Vividos" });

      await borrarSalaVividoDB(interaction.channel.id);

      return interaction.update({
        embeds: [embedFinal],
        components: [],
      });
    }

    // ===================== SISTEMA DE FILAS VIVIDOS =====================

    const filaMsgId = interaction.message.id;
    let estadoFila = estadosFilas.get(filaMsgId);

    if (
      !estadoFila &&
      (interaction.customId === "btn_f1" ||
        interaction.customId === "btn_f2" ||
        interaction.customId === "btn_f3" ||
        interaction.customId === "salir_fila")
    ) {
      estadoFila = {
        f1: [],
        f2: [],
        f3: [],
        esVivido: true,
      };
      estadosFilas.set(filaMsgId, estadoFila);
    }

    if (!estadoFila) return;

    const { customId, user, guild } = interaction;

    if (customId === "salir_fila") {
      let estaba = false;

      if (estadoFila.f1.includes(user.id)) {
        estadoFila.f1 = estadoFila.f1.filter((id) => id !== user.id);
        estaba = true;
      }
      if (estadoFila.f2.includes(user.id)) {
        estadoFila.f2 = estadoFila.f2.filter((id) => id !== user.id);
        estaba = true;
      }
      if (estadoFila.f3.includes(user.id)) {
        estadoFila.f3 = estadoFila.f3.filter((id) => id !== user.id);
        estaba = true;
      }

      if (!estaba) {
        return interaction.reply({
          content: "⚠️ No estás anotado en ninguna fila.",
          ephemeral: true,
        });
      }

      await interaction.update({
        embeds: [crearEmbedFilaVividos(estadoFila)],
        components: [botonesTripleFila()],
      });

      return;
    }

    let clave = null;
    if (customId === "btn_f1") clave = "f1";
    else if (customId === "btn_f2") clave = "f2";
    else if (customId === "btn_f3") clave = "f3";

    if (!clave) return;

    if (estaEnAlgunaFila(user.id)) {
      return interaction.reply({
        content:
          "⚠️ Ya te encuentras anotado en una fila. Sal primero para unirte a otra.",
        ephemeral: true,
      });
    }

    estadoFila[clave].push(user.id);

    if (estadoFila[clave].length === 1) {
      await interaction.update({
        embeds: [crearEmbedFilaVividos(estadoFila)],
        components: [botonesTripleFila()],
      });
      return;
    }

    if (estadoFila[clave].length === 2) {
      const [jugadorA, jugadorB] = estadoFila[clave];
      estadoFila[clave] = [];

      await interaction.update({
        embeds: [crearEmbedFilaVividos(estadoFila)],
        components: [botonesTripleFila()],
      });

      const permisos = [
        {
          id: guild.id,
          type: OverwriteType.Role,
          deny: [PermissionsBitField.Flags.ViewChannel],
        },
        {
          id: client.user.id,
          type: OverwriteType.Member,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: jugadorA,
          type: OverwriteType.Member,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: jugadorB,
          type: OverwriteType.Member,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: STAFF_GLOBAL_FILAS_ROLE_ID,
          type: OverwriteType.Role,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: NUEVO_STAFF_GLOBAL_ROLE_ID,
          type: OverwriteType.Role,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: INTER_VIVIDOS_ROLE_ID,
          type: OverwriteType.Role,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
      ];

      const numSala = randomInt(100, 1000);
      const canal = await guild.channels.create({
        name: `vivido-${numSala}`,
        type: ChannelType.GuildText,
        parent: CATEGORIA_VIVIDOS_ID,
        permissionOverwrites: permisos,
      });

      const datosCombate = {
        equipoA: [jugadorA],
        equipoB: [jugadorB],
        jugadorA,
        jugadorB,
        creadoEn: Date.now(),
        mensajeCombateId: null,
        esVivido: true,
        estadoVivido: "APORTES",
        aportes: {},
        confirmados: new Set(),
        pozoTotal: 0,
      };

      const msgCombate = await canal.send({
        content: `<@${jugadorA}> vs <@${jugadorB}> | <@&${INTER_VIVIDOS_ROLE_ID}>`,
        embeds: [crearEmbedCombateVivido(datosCombate)],
        components: componentesVivido(datosCombate),
      });

      datosCombate.mensajeCombateId = msgCombate.id;
      combatesActivos.set(canal.id, datosCombate);
      await guardarSalaVividoDB(canal.id, datosCombate);
    }
  } catch (err) {
    if (!esErrorDiscordIgnorable(err)) {
      console.error("❌ Error en interactionCreate:", err);
    }
  }
});

// ===================== REGISTRO DE COMANDOS SLASH =====================

async function registrarComandosSlash() {
  const comandos = [
    new SlashCommandBuilder()
      .setName("darcoins")
      .setDescription("Agrega coins de vivido a un usuario (solo dueño).")
      .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
      .addUserOption((opt) =>
        opt
          .setName("usuario")
          .setDescription("Usuario que recibirá las coins")
          .setRequired(true)
      )
      .addIntegerOption((opt) =>
        opt
          .setName("cantidad")
          .setDescription("Cantidad de coins a agregar")
          .setRequired(true)
          .setMinValue(1)
      ),

    new SlashCommandBuilder()
      .setName("quitarcoins")
      .setDescription("Quita coins de vivido a un usuario (solo dueño).")
      .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
      .addUserOption((opt) =>
        opt
          .setName("usuario")
          .setDescription("Usuario al que se le quitarán coins")
          .setRequired(true)
      )
      .addIntegerOption((opt) =>
        opt
          .setName("cantidad")
          .setDescription("Cantidad de coins a quitar")
          .setRequired(true)
          .setMinValue(1)
      ),

    new SlashCommandBuilder()
      .setName("resetcoins")
      .setDescription(
        "Resetea a 0 las billeteras y tarritos de todos los usuarios (solo dueño)."
      )
      .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator),

    new SlashCommandBuilder()
      .setName("rewards")
      .setDescription("Inicia un sorteo de coins con botón (solo dueño).")
      .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
      .addIntegerOption((opt) =>
        opt
          .setName("coins")
          .setDescription("Cantidad de coins para cada ganador")
          .setRequired(true)
          .setMinValue(1)
      )
      .addIntegerOption((opt) =>
        opt
          .setName("tiempo")
          .setDescription("Duración del sorteo")
          .setRequired(true)
          .setMinValue(1)
      )
      .addStringOption((opt) =>
        opt
          .setName("unidad")
          .setDescription("Unidad de tiempo (minutos u horas)")
          .setRequired(false)
          .addChoices(
            { name: "Minutos", value: "minutos" },
            { name: "Horas", value: "horas" }
          )
      )
      .addIntegerOption((opt) =>
        opt
          .setName("ganadores")
          .setDescription("Cantidad de ganadores (por defecto 1)")
          .setRequired(false)
          .setMinValue(1)
          .setMaxValue(20)
      ),

    new SlashCommandBuilder()
      .setName("sorteovg")
      .setDescription(
        "Crea un sorteo pagando entrada con coins y premio personalizado (solo dueño)."
      )
      .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator)
      .addStringOption((opt) =>
        opt
          .setName("premio")
          .setDescription("Qué se sortea (ej: 1000 Robux, Nitro, etc.)")
          .setRequired(true)
      )
      .addIntegerOption((opt) =>
        opt
          .setName("costo")
          .setDescription("Cuántas coins sale participar")
          .setRequired(true)
          .setMinValue(1)
      )
      .addIntegerOption((opt) =>
        opt
          .setName("tiempo")
          .setDescription("Duración del sorteo")
          .setRequired(true)
          .setMinValue(1)
      )
      .addStringOption((opt) =>
        opt
          .setName("unidad")
          .setDescription("Unidad de tiempo")
          .setRequired(false)
          .addChoices(
            { name: "Minutos", value: "minutos" },
            { name: "Horas", value: "horas" },
            { name: "Días", value: "dias" }
          )
      )
      .addIntegerOption((opt) =>
        opt
          .setName("ganadores")
          .setDescription("Cantidad de ganadores (por defecto 1)")
          .setRequired(false)
          .setMinValue(1)
          .setMaxValue(20)
      ),

    new SlashCommandBuilder()
      .setName("panelbooster")
      .setDescription("Envía el panel de roles custom para boosters.")
      .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator),
  ].map((c) => c.toJSON());

  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

  await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), {
    body: comandos,
  });

  console.log(
    "✅ Comandos slash registrados (/darcoins, /quitarcoins, /resetcoins, /rewards, /sorteovg, /panelbooster)."
  );
}

// ===================== CONEXIÓN =====================

client.once("clientReady", async () => {
  console.log(
    `✅ Bot de Vividos y Coins conectado correctamente como ${client.user.tag}`
  );
  try {
    await registrarComandosSlash();
  } catch (err) {
    console.error("❌ Error registrando comandos slash:", err);
  }

  const guild = client.guilds.cache.get(GUILD_ID);
  if (guild) {
    verificarYLimpiarBoostersSinBoost(guild);
    setInterval(
      () => verificarYLimpiarBoostersSinBoost(guild),
      6 * 60 * 60 * 1000
    );
  }
});

client.login(process.env.DISCORD_TOKEN);