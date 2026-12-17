// booster.js — Círculo Booster (discord.js v14 + Supabase)
// Uso en el index:
//   const { crearBooster } = require("./booster");
//   const booster = crearBooster(supabase);
//   booster.message(message)  /  booster.interaction(interaction)
//
// Tablas: booster_roles (ya la tenés) + booster_miembros (SQL aparte).
// No necesita el intent GuildMembers: el círculo se guarda en la base.

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserSelectMenuBuilder,
  AttachmentBuilder,
  PermissionFlagsBits,
} = require("discord.js");

const COLOR = 0xb5179e; // magenta booster
const LOGO = "boostvg.png"; // dejalo en la misma carpeta que este archivo
const CUPO_DEFECTO = 15;

function crearBooster(supabase) {
  const logo = () => new AttachmentBuilder(`${__dirname}/${LOGO}`, { name: LOGO });

  const barra = (n, max) => {
    const llenos = Math.min(10, Math.round((n / max) * 10));
    return "▰".repeat(llenos) + "▱".repeat(10 - llenos);
  };

  const baseEmbed = () =>
    new EmbedBuilder().setColor(COLOR).setThumbnail(`attachment://${LOGO}`);

  // ───────── base de datos ─────────

  async function getRegistro(guildId, ownerId) {
    const { data } = await supabase
      .from("booster_roles")
      .select("*")
      .eq("guild_id", String(guildId))
      .eq("owner_id", String(ownerId))
      .limit(1)
      .maybeSingle();
    return data;
  }

  // Devuelve los IDs que siguen en el servidor y borra de la base a los que se fueron.
  async function miembrosVigentes(guild, roleId) {
    const { data } = await supabase
      .from("booster_miembros")
      .select("user_id")
      .eq("role_id", String(roleId));

    const ids = (data || []).map((r) => r.user_id);
    const vivos = [];
    const idos = [];

    await Promise.all(
      ids.map(async (id) => {
        const m = await guild.members.fetch(id).catch(() => null);
        if (m) vivos.push(id);
        else idos.push(id);
      })
    );

    if (idos.length) {
      await supabase
        .from("booster_miembros")
        .delete()
        .eq("role_id", String(roleId))
        .in("user_id", idos);
    }
    return vivos;
  }

  // ───────── panel ─────────

  function panelPayload() {
    const embed = baseEmbed()
      .setTitle("✦ CÍRCULO BOOSTER ✦")
      .setDescription(
        "Gracias por impulsar el servidor 💜\n" +
          `Tu rol es tuyo: armá **tu propio círculo** de hasta **${CUPO_DEFECTO} personas**.\n\n` +
          "```\n" +
          "» INVITAR    → sumás a alguien a tu rol\n" +
          "» EXPULSAR   → lo sacás cuando quieras\n" +
          "» MI CÍRCULO → ves quién está y tu cupo\n" +
          "```" +
          "\n🔒 Solo funciona si un admin te registró como dueño de un rol."
      )
      .setFooter({ text: "Booster Lounge" });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("bst_add").setLabel("Invitar").setEmoji("✨").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("bst_rem").setLabel("Expulsar").setEmoji("🚪").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("bst_list").setLabel("Mi círculo").setEmoji("💠").setStyle(ButtonStyle.Secondary)
    );

    return { embeds: [embed], components: [row], files: [logo()] };
  }

  // ───────── comandos por prefijo (solo admins) ─────────
  // !boosterpanel            → manda el panel al canal
  // !boosterset @user @rol   → registra al dueño del rol (cupo 15)
  // !boosterdel @user        → quita el registro (no le saca el rol a nadie)

  async function boosterMessage(message) {
    if (message.author.bot || !message.guild) return;
    const cmd = message.content.trim().split(/\s+/)[0].toLowerCase();
    if (!["!boosterpanel", "!boosterset", "!boosterdel"].includes(cmd)) return;
    if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) return;

    if (cmd === "!boosterpanel") {
      await message.channel.send(panelPayload());
      return message.delete().catch(() => {});
    }

    const user = message.mentions.users.first();
    if (!user) return message.reply("Mencioná a la persona.");

    if (cmd === "!boosterset") {
      const role = message.mentions.roles.first();
      if (!role) return message.reply("Uso: `!boosterset @usuario @rol`");

      const previo = await getRegistro(message.guild.id, user.id);
      if (previo && previo.role_id !== role.id) {
        return message.reply(
          `⚠️ ${user} ya es dueño de <@&${previo.role_id}>. Usá \`!boosterdel @usuario\` primero.`
        );
      }

      const { error } = await supabase.from("booster_roles").upsert(
        {
          guild_id: String(message.guild.id),
          owner_id: String(user.id),
          role_id: String(role.id),
          max_members: CUPO_DEFECTO,
        },
        { onConflict: "role_id" }
      );
      if (error) {
        console.error("❌ booster set:", error);
        return message.reply("❌ Error guardando en Supabase.");
      }

      const dueno = await message.guild.members.fetch(user.id).catch(() => null);
      if (dueno && !dueno.roles.cache.has(role.id)) {
        await dueno.roles.add(role).catch(() => {});
      }
      return message.reply(`✅ ${user} ahora es dueño de ${role} (cupo: ${CUPO_DEFECTO}).`);
    }

    if (cmd === "!boosterdel") {
      await supabase
        .from("booster_roles")
        .delete()
        .eq("guild_id", String(message.guild.id))
        .eq("owner_id", String(user.id));
      return message.reply(`🗑️ Registro de ${user} eliminado.`);
    }
  }

  // ───────── interacciones ─────────
  // Devuelve true si la interacción era del sistema booster (ya respondida).

  async function boosterInteraction(i) {
    if (!i.guild || !i.customId?.startsWith("bst_")) return false;

    const reg = await getRegistro(i.guildId, i.user.id);
    if (!reg) {
      await i.reply({
        ephemeral: true,
        content: "❌ No estás registrado como dueño de un rol booster. Pedile a un admin que te registre.",
      });
      return true;
    }

    const role = i.guild.roles.cache.get(reg.role_id);
    if (!role) {
      await i.reply({ ephemeral: true, content: "❌ Tu rol ya no existe en el servidor. Avisale a un admin." });
      return true;
    }
    const max = reg.max_members ?? CUPO_DEFECTO;

    // — botones —
    if (i.isButton()) {
      if (i.customId === "bst_add" || i.customId === "bst_rem") {
        const adding = i.customId === "bst_add";
        const menu = new UserSelectMenuBuilder()
          .setCustomId(adding ? "bst_addsel" : "bst_remsel")
          .setPlaceholder(adding ? "Elegí a quién invitar…" : "Elegí a quién sacar…")
          .setMinValues(1)
          .setMaxValues(adding ? 10 : 15);
        await i.reply({
          ephemeral: true,
          content: adding ? `✨ Invitá gente a **${role.name}**` : `🚪 Sacá gente de **${role.name}**`,
          components: [new ActionRowBuilder().addComponents(menu)],
        });
        return true;
      }

      if (i.customId === "bst_list") {
        await i.deferReply({ ephemeral: true });
        const vivos = await miembrosVigentes(i.guild, role.id);
        const embed = baseEmbed()
          .setTitle(`💠 Círculo de ${i.member?.displayName || i.user.username}`)
          .setDescription(
            `Rol: ${role}\n` +
              `Cupo: \`${barra(vivos.length, max)}\` **${vivos.length}/${max}**\n\n` +
              (vivos.length ? vivos.map((id) => `› <@${id}>`).join("\n") : "*Todavía no invitaste a nadie.*")
          );
        await i.editReply({ embeds: [embed], files: [logo()] });
        return true;
      }
    }

    // — selectores de usuario —
    if (i.isUserSelectMenu()) {
      await i.deferUpdate();
      const vivos = await miembrosVigentes(i.guild, role.id);
      const out = [];

      if (i.customId === "bst_addsel") {
        let libres = max - vivos.length;

        for (const u of i.users.values()) {
          if (u.bot || u.id === i.user.id) { out.push(`⚠️ ${u} no se puede agregar.`); continue; }
          if (vivos.includes(u.id)) { out.push(`➖ ${u} ya estaba en tu círculo.`); continue; }
          if (libres <= 0) { out.push(`⛔ ${u}: cupo lleno (${max}/${max}).`); continue; }

          const m = await i.guild.members.fetch(u.id).catch(() => null);
          if (!m) { out.push(`⚠️ ${u} no está en el servidor.`); continue; }

          try {
            await m.roles.add(role);
            const { error } = await supabase
              .from("booster_miembros")
              .insert({ role_id: String(role.id), user_id: String(u.id) });
            if (error) {
              await m.roles.remove(role).catch(() => {});
              throw error;
            }
            vivos.push(u.id);
            libres--;
            out.push(`✅ ${u} entró a tu círculo.`);
          } catch (e) {
            console.error("❌ booster add:", e);
            out.push(`❌ ${u}: no pude darle el rol (revisá que el rol del bot esté por encima y tenga Gestionar roles).`);
          }
        }
      }

      if (i.customId === "bst_remsel") {
        for (const u of i.users.values()) {
          if (u.id === i.user.id) { out.push("⚠️ No podés sacarte a vos mismo."); continue; }
          if (!vivos.includes(u.id)) { out.push(`➖ ${u} no estaba en tu círculo.`); continue; }

          try {
            const m = await i.guild.members.fetch(u.id).catch(() => null);
            if (m) await m.roles.remove(role);
            await supabase
              .from("booster_miembros")
              .delete()
              .eq("role_id", String(role.id))
              .eq("user_id", String(u.id));
            out.push(`🚪 ${u} salió de tu círculo.`);
          } catch (e) {
            console.error("❌ booster rem:", e);
            out.push(`❌ ${u}: no pude sacarle el rol.`);
          }
        }
      }

      await i.editReply({ content: out.join("\n") || "Sin cambios.", components: [] });
      return true;
    }

    return false;
  }

  return { message: boosterMessage, interaction: boosterInteraction };
}

module.exports = { crearBooster };
