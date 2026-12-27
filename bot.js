const {
  Client, GatewayIntentBits, Events, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
} = require('discord.js');

// التوكن ينقرأ من متغير VLX بموقع الاستضافة
const TOKEN = process.env.VLX;

// الأشخاص المسموح لهم يستخدمون الأمر
const ALLOWED_USERS = ['1032299920947941497', '1107355943408259112'];

// الوقت بين كل رسالة والثانية (بالملي ثانية) حتى ما ينحظر البوت
const DELAY_MS = 3000;

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let isSending = false;

// الأمر: /فحص نشاط فالتريكس
const command = {
  name: 'فحص',
  description: 'أوامر الفحص',
  options: [{
    type: 2, // مجموعة
    name: 'نشاط',
    description: 'فحص النشاط',
    options: [{
      type: 1, // أمر فرعي
      name: 'فالتريكس',
      description: 'إرسال رسالة خاصة لكل الأعضاء',
    }],
  }],
};

client.once(Events.ClientReady, async () => {
  for (const guild of client.guilds.cache.values()) {
    await guild.commands.set([command]);
  }
  console.log(`البوت شغال: ${client.user.tag}`);
});

async function handleInteraction(interaction) {
  const isCommand = interaction.isChatInputCommand() && interaction.commandName === 'فحص';
  const isModal = interaction.isModalSubmit() && interaction.customId === 'activity_modal';
  if (!isCommand && !isModal) return;

  const deny = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

  if (!ALLOWED_USERS.includes(interaction.user.id)) return deny('❌ ما عندك صلاحية.');
  if (!interaction.inGuild()) return deny('❌ استخدم الأمر داخل السيرفر.');
  if (isSending) return deny('⏳ أكو إرسال شغال هسه، انتظر يخلص.');

  // 1) فتح نافذة كتابة الرسالة
  if (isCommand) {
    const input = new TextInputBuilder()
      .setCustomId('message')
      .setLabel('اكتب الرسالة')
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(1900)
      .setRequired(true);

    const modal = new ModalBuilder()
      .setCustomId('activity_modal')
      .setTitle('فحص نشاط فالتريكس')
      .addComponents(new ActionRowBuilder().addComponents(input));

    return interaction.showModal(modal);
  }

  // 2) إرسال الرسالة للأعضاء
  const text = interaction.fields.getTextInputValue('message');
  isSending = true;
  let sent = 0;
  let failed = 0;
  let stopped = false;

  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const members = (await interaction.guild.members.fetch()).filter((m) => !m.user.bot);
    await interaction.editReply(`📨 بدأ الإرسال إلى ${members.size} عضو...`);

    for (const member of members.values()) {
      try {
        await member.send({
          content: `${member}\n${text}`,
          allowedMentions: { users: [member.id] },
        });
        sent++;
      } catch (error) {
        failed++;
        // ديسكورد وقف البوت بسبب كثرة الرسائل: نوقف فوراً
        if (error.code === 20026 || error.code === 40003) {
          stopped = true;
          break;
        }
      }
      await sleep(DELAY_MS);
    }

    const report = [
      stopped ? '⚠️ توقف الإرسال لأن ديسكورد قيّد البوت.' : '✅ خلص الإرسال.',
      `وصلت: ${sent}`,
      `ما وصلت (خاص مقفل أو خطأ): ${failed}`,
    ].join('\n');

    // التقرير بالخاص لأن رد الأمر ينتهي بعد 15 دقيقة
    await interaction.user.send(report).catch(() => console.log(report));
  } finally {
    isSending = false;
  }
}

client.on(Events.InteractionCreate, (interaction) => {
  handleInteraction(interaction).catch(console.error);
});

client.login(TOKEN);
