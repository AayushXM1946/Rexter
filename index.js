require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, REST, Routes, PermissionsBitField } = require('discord.js');
const config = require('./config.json');

const token = process.env.DISCORD_BOT_TOKEN;
const appId = process.env.DISCORD_APPLICATION_ID;

if (!token) {
  console.error('Missing DISCORD_BOT_TOKEN in .env file.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions
  ]
});

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag} (${client.guilds.cache.size} servers)`);
  client.user.setPresence({
    status: config.presenceStatus || 'online',
    activities: [{ name: config.activityText || 'Discord Bot Studio', type: config.activityType || 0 }]
  });
  if (appId) {
    const rest = new REST({ version: '10' }).setToken(token);
    const slashDefs = config.commands
      .filter((c) => c.triggerType === 'SLASH' || c.triggerType === 'BOTH')
      .map((c) => ({ name: c.name, description: c.description.slice(0, 100) }));
    await rest.put(Routes.applicationCommands(appId), { body: slashDefs });
    console.log(`Synced ${slashDefs.length} global slash commands.`);
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const cmd = config.commands.find((c) => c.name === interaction.commandName);
  if (!cmd) return;
  if (cmd.name === 'ping') {
    return interaction.reply({ content: `Pong! WebSocket ping: ${client.ws.ping}ms` });
  }
  if (cmd.responseType === 'EMBED') {
    const embed = new EmbedBuilder()
      .setTitle(cmd.embedTitle || `/${cmd.name}`)
      .setDescription(cmd.responseBody || cmd.description)
      .setColor(cmd.embedColorHex || '#5865F2');
    return interaction.reply({ embeds: [embed] });
  }
  return interaction.reply({ content: cmd.responseBody || 'Executed.' });
});

client.on('guildMemberAdd', async (member) => {
  if (!config.welcome?.enabled) return;
  if (config.welcome.autoRoleId) {
    await member.roles.add(config.welcome.autoRoleId).catch(() => {});
  }
  if (config.welcome.channelId) {
    const ch = await member.guild.channels.fetch(config.welcome.channelId).catch(() => null);
    if (ch?.isTextBased()) {
      const text = (config.welcome.messageTemplate || 'Welcome {user}!')
        .replace('{user}', `<@${member.id}>`)
        .replace('{server}', member.guild.name);
      await ch.send({ content: text });
    }
  }
});

client.login(token);