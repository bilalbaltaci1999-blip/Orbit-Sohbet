import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildServerTagFromName,
  convertEmoticons,
  evaluateBetaInviteCode,
  extractCaretTriggerToken,
  extractInviteCodeFromInput,
  formatOrbsBalance,
  formatVoiceElapsedDuration,
  insertTextAtSelection,
  normalizeChannelNameInput,
  normalizeServerTagInput,
  normalizeUsernameInput,
  sanitizeDisplayNameStyle,
  toggleMessageReaction,
  validateBirthDate,
  validateChannelName,
  validateReminderNote,
  validateSafetyReport,
  validateServerName,
  validateServerTag,
  validateUsername,
} from './orbitValidation';
import {
  canManageTargetRole,
  getHighestMemberRole,
  resolveMemberChannelPermissions,
  resolveMemberServerPermissions,
} from './orbitPermissions';
import {
  extractMentions,
  extractUrlsFromText,
  parseOrbitMarkdown,
  shouldGroupMessages,
} from './orbitMarkdown';
import {
  createDefaultOrbitSettings,
  getServerTemplatePreset,
  ORBIT_DISPLAY_NAME_STYLES,
  type OrbitServer,
  type OrbitServerTemplateId,
  type ServerChannelItem,
  type ServerMemberItem,
  type ServerRoleItem,
} from './orbitTypes';

test('Invite link extraction handles full URLs and raw codes', () => {
  assert.equal(extractInviteCodeFromInput('https://orbitsohbet.com/davet/TESTSQUAD'), 'TESTSQUAD');
  assert.equal(extractInviteCodeFromInput('https://orbit.chat/davet/TESTSQUAD'), 'TESTSQUAD');
  assert.equal(extractInviteCodeFromInput('https://orbit-app.run.app/davet/ORBITRESMI'), 'ORBITRESMI');
  assert.equal(extractInviteCodeFromInput('http://localhost:3000/davet/TAKIM99'), 'TAKIM99');
  assert.equal(extractInviteCodeFromInput('https://orbitchat.ai.studio/ORBITRESMI'), 'ORBITRESMI');
  assert.equal(extractInviteCodeFromInput('https://discord.gg/hTKzmak'), 'hTKzmak');
  assert.equal(extractInviteCodeFromInput('  TESTSQUAD  '), 'TESTSQUAD');
});

test('Beta invite codes map recognized codes to founding_beta', () => {
  const founding = evaluateBetaInviteCode('orbit2026');
  assert.equal(founding.cohort, 'founding_beta');
  assert.equal(founding.isRecognized, true);
  assert.equal(founding.error, null);

  const open = evaluateBetaInviteCode('');
  assert.equal(open.cohort, 'open_beta');
  assert.equal(open.error, null);
});

test('Username & channel normalization enforce clean identifiers', () => {
  assert.equal(normalizeUsernameInput('Solo Storex!'), 'solo_storex');
  assert.equal(validateUsername('ab'), 'Kullanıcı adı en az 3 karakter olmalıdır.');
  assert.equal(validateUsername('orbit_user_1'), null);
  assert.equal(normalizeChannelNameInput('Genel Sohbet!!'), 'genel-sohbet');
  assert.equal(validateChannelName(''), 'Kanal adı boş bırakılamaz.');
  assert.equal(validateServerName('O'), 'Sunucu adı en az 2 karakter olmalıdır.');
});

test('Emoticon conversion respects toggle', () => {
  assert.equal(convertEmoticons('Selam :) <3 :D', true), 'Selam 🙂 ❤️ 😄');
  assert.equal(convertEmoticons('Selam :)', false), 'Selam :)');
});

test('Reaction toggle deduplicates per user and removes zeroed emojis', () => {
  const step1 = toggleMessageReaction({}, {}, '🪐', 'uid_a');
  assert.equal(step1.added, true);
  assert.equal(step1.reactions['🪐'], 1);
  assert.deepEqual(step1.reactionUsers['🪐'], ['uid_a']);

  const step2 = toggleMessageReaction(step1.reactions, step1.reactionUsers, '🪐', 'uid_b');
  assert.equal(step2.added, true);
  assert.equal(step2.reactions['🪐'], 2);

  const step3 = toggleMessageReaction(step2.reactions, step2.reactionUsers, '🪐', 'uid_a');
  assert.equal(step3.added, false);
  assert.equal(step3.reactions['🪐'], 1);
  assert.deepEqual(step3.reactionUsers['🪐'], ['uid_b']);

  const step4 = toggleMessageReaction(step3.reactions, step3.reactionUsers, '🪐', 'uid_b');
  assert.equal(step4.added, false);
  assert.equal(step4.reactions['🪐'], undefined);
  assert.equal(step4.reactionUsers['🪐'], undefined);
});

test('Orbs balance formats numbers cleanly in Turkish locale', () => {
  assert.equal(formatOrbsBalance(150515), '150.515');
  assert.equal(formatOrbsBalance(-20), '0');
});

test('Birth date validation enforces 13+ age gate and calendar validity', () => {
  assert.notEqual(validateBirthDate('2020', '02', '30'), null);
  assert.notEqual(validateBirthDate('2022', '05', '10'), null);
  assert.equal(validateBirthDate('2000', '05', '15'), null);
});

test('Default Orbit settings provide complete schema structure', () => {
  const settings = createDefaultOrbitSettings('uid_test_123');
  assert.equal(settings.uid, 'uid_test_123');
  assert.equal(settings.appearance.theme, 'dark');
  assert.equal(settings.voice.noiseSuppression, 'krisp');
  assert.equal(settings.typing.emojis.length, 3);
  assert.equal(settings.chat.spoilerMode, 'click');
});

test('RBAC engine resolves server permissions, channel overrides, and role hierarchy', () => {
  const server: OrbitServer = {
    id: 'srv-1',
    name: 'Test Sunucu',
    initials: 'TS',
    iconColor: 'from-indigo-600 to-violet-700',
    template: 'community',
    ownerUid: 'uid-owner',
    isDiscoverable: false,
    isVerified: false,
    boostLevel: 0,
    memberCount: 3,
    onlineCount: 2,
    description: '',
    inviteCode: 'TEST123',
  };

  const roles: ServerRoleItem[] = [
    {
      id: 'role-everyone',
      serverId: 'srv-1',
      name: '@herkes',
      color: '#99AAB5',
      position: 0,
      permissions: ['viewChannel', 'sendMessages'],
      mentionable: false,
      hoist: false,
      isDefault: true,
    },
    {
      id: 'role-mod',
      serverId: 'srv-1',
      name: 'Moderatör',
      color: '#23A55A',
      position: 5,
      permissions: ['manageMessages', 'connectVoice'],
      mentionable: true,
      hoist: true,
      isDefault: false,
    },
    {
      id: 'role-admin',
      serverId: 'srv-1',
      name: 'Yönetici',
      color: '#F59E0B',
      position: 10,
      permissions: ['administrator'],
      mentionable: true,
      hoist: true,
      isDefault: false,
    },
  ];

  const ownerMember: ServerMemberItem = {
    uid: 'uid-owner',
    serverId: 'srv-1',
    username: 'kurucu',
    displayName: 'Kurucu',
    avatarId: 'eclipse',
    status: 'online',
    role: 'owner',
  };

  const modMember: ServerMemberItem = {
    uid: 'uid-mod',
    serverId: 'srv-1',
    username: 'mod_user',
    displayName: 'Mod User',
    avatarId: 'horizon',
    status: 'online',
    role: 'member',
    roleIds: ['role-mod'],
  };

  const regularMember: ServerMemberItem = {
    uid: 'uid-reg',
    serverId: 'srv-1',
    username: 'uye_1',
    displayName: 'Üye 1',
    avatarId: 'acoustics',
    status: 'online',
    role: 'member',
    roleIds: [],
  };

  const ownerPerms = resolveMemberServerPermissions(server, ownerMember, roles);
  assert.equal(ownerPerms.has('administrator'), true);
  assert.equal(ownerPerms.has('manageRoles'), true);

  const modPerms = resolveMemberServerPermissions(server, modMember, roles);
  assert.equal(modPerms.has('manageMessages'), true);
  assert.equal(modPerms.has('manageRoles'), false);

  const privateChannel: ServerChannelItem = {
    id: 'ch-priv',
    serverId: 'srv-1',
    categoryId: 'cat-1',
    name: 'mod-odasi',
    topic: '',
    type: 'text',
    position: 0,
    isPrivate: true,
    permissionOverrides: {
      'role-everyone': { allow: [], deny: ['sendMessages'] },
      'role-mod': { allow: ['viewChannel', 'sendMessages'], deny: [] },
    },
    createdBy: 'uid-owner',
  };

  const regChanPerms = resolveMemberChannelPermissions(server, regularMember, roles, privateChannel);
  assert.equal(regChanPerms.has('viewChannel'), false);
  assert.equal(regChanPerms.has('sendMessages'), false);

  const modChanPerms = resolveMemberChannelPermissions(server, modMember, roles, privateChannel);
  assert.equal(modChanPerms.has('viewChannel'), true);
  assert.equal(modChanPerms.has('sendMessages'), true);

  assert.equal(getHighestMemberRole(modMember, roles)?.id, 'role-mod');
  assert.equal(canManageTargetRole(false, 5, roles[2]), false);
  assert.equal(canManageTargetRole(false, 10, roles[1]), true);
  assert.equal(canManageTargetRole(false, 10, roles[0]), false);
  assert.equal(canManageTargetRole(true, 0, roles[2]), true);
});

test('Markdown parser handles code blocks, blockquotes, inline tokens, mentions, and URLs', () => {
  const sample = [
    '> Önemli not **dikkat** *vurgu* `kod()`',
    'Merhaba @kurucu, incele: https://orbit.chat/beta',
    '```ts',
    'const x = 42;',
    '```',
  ].join('\n');

  const blocks = parseOrbitMarkdown(sample);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'blockquote');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'codeblock');
  if (blocks[2].type === 'codeblock') {
    assert.equal(blocks[2].language, 'ts');
    assert.equal(blocks[2].code, 'const x = 42;');
  }

  assert.deepEqual(extractMentions(sample), ['kurucu']);
  assert.deepEqual(extractUrlsFromText(sample), ['https://orbit.chat/beta']);
});

test('Consecutive message grouping groups same-author messages within 5 minutes', () => {
  const t0 = { toMillis: () => 1_000_000 };
  const t2min = { toMillis: () => 1_120_000 };
  const t6min = { toMillis: () => 1_400_000 };

  assert.equal(
    shouldGroupMessages({ authorUid: 'u1', createdAt: t0 }, { authorUid: 'u1', createdAt: t2min }),
    true
  );
  assert.equal(
    shouldGroupMessages(
      { authorUid: 'u1', createdAt: t0 },
      { authorUid: 'u1', replyPreview: 'yanıt', createdAt: t2min }
    ),
    false
  );
  assert.equal(
    shouldGroupMessages({ authorUid: 'u1', createdAt: t0 }, { authorUid: 'u1', createdAt: t6min }),
    false
  );
  assert.equal(
    shouldGroupMessages({ authorUid: 'u1', createdAt: t0 }, { authorUid: 'u2', createdAt: t2min }),
    false
  );
});

test('Safety report validation enforces valid category and detail length', () => {
  assert.notEqual(validateSafetyReport('spam', 'kısa'), null);
  assert.notEqual(validateSafetyReport('invalid' as never, 'Yeterli uzunlukta bir açıklama metni.'), null);
  assert.equal(validateSafetyReport('harassment', 'Kullanıcı kanal içinde sürekli hakaret ediyor.'), null);
});

import {
  formatAudioDuration,
  getContributorTier,
  maskBirthDate,
  maskEmail,
  validateAttachmentPayload,
} from './orbitValidation';

test('Attachment payload validation verifies image, gif, and voice payloads', () => {
  assert.equal(
    validateAttachmentPayload({ type: 'gif', url: 'gif://orbit-party', name: 'Kutlama' }),
    null
  );
  assert.equal(
    validateAttachmentPayload({ type: 'gif', url: 'https://media.example.com/demo.gif' }),
    null
  );
  assert.notEqual(
    validateAttachmentPayload({ type: 'gif', url: 'http://insecure.example.com/demo.gif' }),
    null
  );
  assert.equal(
    validateAttachmentPayload({ type: 'image', url: 'data:image/webp;base64,AAAA' }),
    null
  );
  assert.notEqual(
    validateAttachmentPayload({ type: 'voice', url: 'https://example.com/a.mp3', durationSec: 12 }),
    null
  );
  assert.equal(
    validateAttachmentPayload({ type: 'voice', url: 'data:audio/webm;base64,AAAA', durationSec: 25 }),
    null
  );
});

test('Audio duration formatter and bug contributor tiers work cleanly', () => {
  assert.equal(formatAudioDuration(0), '0:00');
  assert.equal(formatAudioDuration(65), '1:05');
  assert.equal(getContributorTier(1).label, 'Hata Avcısı');
  assert.equal(getContributorTier(3).label, 'Altın Avcı');
  assert.equal(getContributorTier(5).label, 'Kozmik Avcı');
});

test('Account masking helpers and default privacy settings behave consistently', () => {
  assert.equal(maskEmail('orbitdestek@gmail.com'), 'or•••••••••@gmail.com');
  assert.equal(maskEmail('a@orbit.chat'), 'a•••@orbit.chat');
  assert.equal(maskBirthDate('1999-05-14'), '1999-••-••');
  assert.equal(maskBirthDate('invalid'), '••••-••-••');

  const defaults = createDefaultOrbitSettings('uid-1');
  assert.equal(defaults.privacy.dmPrivacy, 'friends_and_servers');
  assert.equal(defaults.privacy.explicitMediaFilter, 'blur');
  assert.equal(defaults.privacy.discoverableByUsername, true);
});

import { cleanFirebaseEnvValue, resolveFirebaseClientConfig } from './firebaseConfig';
import { translateFirebaseAuthError } from './orbitValidation';
import {
  buildServerInviteEmailContent,
  buildWelcomeEmailContent,
  escapeHtml,
  parseSmtpConfigFromEnv,
  validateInviteCodeForEmail,
  validateSmtpRecipientEmail,
} from './orbitSmtpTemplates';

test('Firebase env resolver switches to (default) DB and project authDomain when custom projectId is set', () => {
  const defaults = {
    projectId: 'ai-studio-proj',
    appId: '1:123:web:abc',
    apiKey: 'AIzaDefault',
    authDomain: 'ai-studio-proj.firebaseapp.com',
    firestoreDatabaseId: 'ai-studio-db-id',
    storageBucket: 'ai-studio-proj.firebasestorage.app',
    messagingSenderId: '123',
  };

  const base = resolveFirebaseClientConfig({}, defaults);
  assert.equal(base.firebaseOptions.projectId, 'ai-studio-proj');
  assert.equal(base.databaseId, 'ai-studio-db-id');

  const custom = resolveFirebaseClientConfig(
    {
      VITE_FIREBASE_PROJECT_ID: '"my-orbit-prod"',
      VITE_FIREBASE_API_KEY: "'AIzaCustom'",
    },
    defaults
  );
  assert.equal(cleanFirebaseEnvValue('"my-orbit-prod"'), 'my-orbit-prod');
  assert.equal(custom.firebaseOptions.projectId, 'my-orbit-prod');
  assert.equal(custom.firebaseOptions.apiKey, 'AIzaCustom');
  assert.equal(custom.firebaseOptions.authDomain, 'my-orbit-prod.firebaseapp.com');
  assert.equal(custom.databaseId, '(default)');
});

test('Google OAuth error translator provides redirect fallback and hostname diagnostics', () => {
  const blocked = translateFirebaseAuthError({ code: 'auth/popup-blocked' });
  assert.equal(blocked.canUseRedirectFallback, true);

  const domainErr = translateFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'orbit.example.com'
  );
  assert.equal(domainErr.needsEmailProviderSetup, true);
  assert.match(domainErr.message, /orbit\.example\.com/);

  const cancelled = translateFirebaseAuthError({ code: 'auth/cancelled-popup-request' });
  assert.match(cancelled.message, /yeni bir pencereyle değiştirildi/i);

  const googleDisabled = translateFirebaseAuthError(
    { code: 'auth/operation-not-allowed' },
    undefined,
    'google'
  );
  assert.equal(googleDisabled.needsEmailProviderSetup, true);
  assert.match(googleDisabled.message, /Google ile giriş sağlayıcısı/i);

  const envUnsupported = translateFirebaseAuthError({
    code: 'auth/operation-not-supported-in-this-environment',
  });
  assert.equal(envUnsupported.canOpenInNewTab, true);

  const unknownWithCode = translateFirebaseAuthError({ code: 'auth/custom-oauth-failure' });
  assert.match(unknownWithCode.message, /auth\/custom-oauth-failure/);
});

test('SMTP config parser, header injection guards, and HTML escaping behave securely', () => {
  const unconfigured = parseSmtpConfigFromEnv({});
  assert.equal(unconfigured.status.configured, false);
  assert.deepEqual(unconfigured.status.missingKeys, ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']);

  const configured = parseSmtpConfigFromEnv({
    SMTP_HOST: '"smtp.gmail.com"',
    SMTP_PORT: '465',
    SMTP_USER: 'orbitdestek@gmail.com',
    SMTP_PASS: 'app-secret-pass',
    SMTP_FROM_NAME: 'Orbit Ekibi',
  });
  assert.equal(configured.status.configured, true);
  assert.equal(configured.status.secure, true);
  assert.equal(configured.status.port, 465);
  assert.equal(configured.snapshot.fromEmail, 'orbitdestek@gmail.com');

  assert.notEqual(validateSmtpRecipientEmail('user@test.com\r\nBcc: evil@test.com'), null);
  assert.notEqual(validateSmtpRecipientEmail('a@test.com, b@test.com'), null);
  assert.equal(validateSmtpRecipientEmail('member@example.com'), null);
  assert.notEqual(validateInviteCodeForEmail('BAD CODE!!'), null);
  assert.equal(validateInviteCodeForEmail('ORBIT2026'), null);

  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

  const invite = buildServerInviteEmailContent({
    serverName: '<img src=x onerror=alert(1)>',
    inviteCode: 'ORBIT2026',
    inviterName: 'Solo\r\nStorex',
  });
  assert.doesNotMatch(invite.html, /<img/);
  assert.match(invite.html, /&lt;img src=x onerror=alert\(1\)&gt;/);

  const welcome = buildWelcomeEmailContent({
    displayName: '<b>Deniz</b>',
    username: 'deniz_1',
  });
  assert.doesNotMatch(welcome.html, /<b>Deniz<\/b>/);
  assert.match(welcome.html, /&lt;b&gt;Deniz&lt;\/b&gt;/);
});

test('Email/password Firebase auth error translator handles disabled provider and login errors', () => {
  const disabled = translateFirebaseAuthError(new Error('PASSWORD_LOGIN_DISABLED'));
  assert.equal(disabled.needsEmailProviderSetup, true);
  assert.match(disabled.message, /Sign-in method/i);

  const exists = translateFirebaseAuthError(new Error('EMAIL_EXISTS'));
  assert.match(exists.message, /zaten kayıtlı/i);

  const invalidLogin = translateFirebaseAuthError(new Error('INVALID_LOGIN_CREDENTIALS'));
  assert.match(invalidLogin.message, /hatalı/i);

  const missingPwd = translateFirebaseAuthError({ code: 'auth/missing-password' });
  assert.match(missingPwd.message, /şifrenizi girin/i);

  const expired = translateFirebaseAuthError({ code: 'auth/user-token-expired' });
  assert.match(expired.message, /tekrar giriş yapın/i);
});

import {
  getRemainingSlowmodeSeconds,
  isInviteUsable,
  isWithinQuietHours,
  normalizeEmojiNameInput,
  validateCustomEmojiImage,
  validateEmojiName,
  validateNickname,
} from './orbitValidation';
import type { ServerCategoryItem } from './orbitTypes';

test('Category permission overrides cascade cleanly to child channels', () => {
  const server: OrbitServer = {
    id: 'srv-cat',
    name: 'Cat Server',
    initials: 'CS',
    iconColor: 'from-indigo-600 to-violet-700',
    template: 'community',
    ownerUid: 'uid-owner',
    isDiscoverable: false,
    isVerified: false,
    boostLevel: 0,
    memberCount: 2,
    onlineCount: 1,
    description: '',
    inviteCode: 'CAT1',
  };

  const roles: ServerRoleItem[] = [
    {
      id: 'role-everyone',
      serverId: 'srv-cat',
      name: '@herkes',
      color: '#99AAB5',
      position: 0,
      permissions: ['viewChannel', 'sendMessages', 'attachFiles', 'addReactions'],
      mentionable: false,
      hoist: false,
      isDefault: true,
    },
    {
      id: 'role-vip',
      serverId: 'srv-cat',
      name: 'VIP',
      color: '#A855F7',
      position: 5,
      permissions: [],
      mentionable: true,
      hoist: true,
      isDefault: false,
    },
  ];

  const member: ServerMemberItem = {
    uid: 'uid-1',
    serverId: 'srv-cat',
    username: 'uye',
    displayName: 'Üye',
    avatarId: 'eclipse',
    status: 'online',
    role: 'member',
    roleIds: [],
  };

  const vipMember: ServerMemberItem = {
    ...member,
    uid: 'uid-vip',
    roleIds: ['role-vip'],
  };

  const category: ServerCategoryItem = {
    id: 'cat-readonly',
    serverId: 'srv-cat',
    name: 'Duyurular',
    position: 0,
    permissionOverrides: {
      'role-everyone': { allow: [], deny: ['sendMessages', 'attachFiles'] },
      'role-vip': { allow: ['sendMessages'], deny: [] },
    },
  };

  const childChannel: ServerChannelItem = {
    id: 'ch-child',
    serverId: 'srv-cat',
    categoryId: 'cat-readonly',
    name: 'kurallar',
    topic: '',
    type: 'text',
    position: 0,
    isPrivate: false,
    permissionOverrides: {
      'role-everyone': { allow: ['addReactions'], deny: [] },
    },
    createdBy: 'uid-owner',
  };

  const regularPerms = resolveMemberChannelPermissions(server, member, roles, childChannel, category);
  assert.equal(regularPerms.has('viewChannel'), true);
  assert.equal(regularPerms.has('sendMessages'), false);
  assert.equal(regularPerms.has('attachFiles'), false);
  assert.equal(regularPerms.has('addReactions'), true);

  const vipPerms = resolveMemberChannelPermissions(server, vipMember, roles, childChannel, category);
  assert.equal(vipPerms.has('sendMessages'), true);
});

test('Slowmode cooldown helper calculates remaining seconds and respects moderator bypass', () => {
  const now = Date.now();
  assert.equal(getRemainingSlowmodeSeconds(now - 3000, 10, false) >= 6, true);
  assert.equal(getRemainingSlowmodeSeconds(now - 12000, 10, false), 0);
  assert.equal(getRemainingSlowmodeSeconds(now - 1000, 30, true), 0);
  assert.equal(getRemainingSlowmodeSeconds(null, 30, false), 0);
});

test('Invite usability validates expiration timestamps and usage limits', () => {
  const now = 1_700_000_000_000;
  assert.equal(isInviteUsable({ expiresAtMs: 0, maxUses: 0, usesCount: 5 }, now).usable, true);
  assert.equal(isInviteUsable({ expiresAtMs: now - 1000, maxUses: 10, usesCount: 0 }, now).usable, false);
  assert.equal(isInviteUsable({ expiresAtMs: now + 60000, maxUses: 5, usesCount: 5 }, now).usable, false);
  assert.equal(isInviteUsable({ expiresAtMs: now + 60000, maxUses: 5, usesCount: 4 }, now).usable, true);
});

test('Quiet hours detector handles overnight wrap-around and daytime ranges', () => {
  const lateNight = new Date(2026, 5, 1, 23, 30);
  const earlyMorning = new Date(2026, 5, 2, 7, 15);
  const noon = new Date(2026, 5, 2, 12, 0);

  assert.equal(
    isWithinQuietHours({ quietHoursEnabled: false, quietHoursStart: '23:00', quietHoursEnd: '08:00' }, lateNight),
    false
  );
  assert.equal(
    isWithinQuietHours({ quietHoursEnabled: true, quietHoursStart: '23:00', quietHoursEnd: '08:00' }, lateNight),
    true
  );
  assert.equal(
    isWithinQuietHours({ quietHoursEnabled: true, quietHoursStart: '23:00', quietHoursEnd: '08:00' }, earlyMorning),
    true
  );
  assert.equal(
    isWithinQuietHours({ quietHoursEnabled: true, quietHoursStart: '23:00', quietHoursEnd: '08:00' }, noon),
    false
  );
  assert.equal(
    isWithinQuietHours({ quietHoursEnabled: true, quietHoursStart: '09:00', quietHoursEnd: '17:00' }, noon),
    true
  );
});

test('Custom emoji & server nickname validators enforce safe formatting', () => {
  assert.equal(normalizeEmojiNameInput('Orbit Rocket!!'), 'orbit_rocket');
  assert.equal(validateEmojiName('a'), 'Emoji adı en az 2 karakter olmalıdır (a-z, 0-9, _).');
  assert.equal(validateEmojiName('orbit_roket'), null);
  assert.equal(validateCustomEmojiImage('data:image/webp;base64,AAAA'), null);
  assert.notEqual(validateCustomEmojiImage('http://insecure.example.com/e.png'), null);
  assert.equal(validateNickname('Kaptan'), null);
  assert.notEqual(validateNickname('x'.repeat(33)), null);
});

import { resolveActiveCustomStatus } from './orbitValidation';

test('resolveActiveCustomStatus handles permanent, active, expired, and blank statuses', () => {
  const now = 1_750_000_000_000;

  assert.equal(resolveActiveCustomStatus({ customStatus: '   ' }, now), null);
  assert.equal(resolveActiveCustomStatus(null, now), null);

  assert.deepEqual(
    resolveActiveCustomStatus(
      { customStatus: ' Kod yazıyor ', customStatusEmoji: '🛠️', customStatusExpiresAtMs: 0 },
      now
    ),
    { text: 'Kod yazıyor', emoji: '🛠️' }
  );

  assert.deepEqual(
    resolveActiveCustomStatus(
      { customStatus: 'Mola', customStatusEmoji: '☕', customStatusExpiresAtMs: now + 60_000 },
      now
    ),
    { text: 'Mola', emoji: '☕' }
  );

  assert.equal(
    resolveActiveCustomStatus(
      { customStatus: 'Eski durum', customStatusEmoji: '⌛', customStatusExpiresAtMs: now - 1 },
      now
    ),
    null
  );
});

test('Default Orbit settings initialize empty authorizedApps and heart doubleTapEmoji', () => {
  const defaults = createDefaultOrbitSettings('uid_clean');
  assert.deepEqual(defaults.authorizedApps, []);
  assert.equal(defaults.chat.doubleTapEmoji, '❤️');
});

test('All 7 server template presets define distinct non-empty categories and channels', () => {
  const templateIds: OrbitServerTemplateId[] = [
    'custom',
    'gaming',
    'school',
    'study',
    'friends',
    'creators',
    'community',
  ];
  const presets = templateIds.map((id) => ({ id, preset: getServerTemplatePreset(id) }));
  for (const { id, preset } of presets) {
    assert.ok(preset.color.length > 0, `${id} should define gradient color`);
    assert.ok(preset.categories.length >= 1, `${id} should define at least 1 category`);
    assert.ok(preset.channels.length >= 3, `${id} should define at least 3 channels`);
    assert.ok(
      preset.channels.every((c) => c.catIdx >= 0 && c.catIdx < preset.categories.length),
      `${id} channels should reference valid category indices`
    );
    assert.ok(
      preset.channels.some((c) => c.type !== 'voice'),
      `${id} should include at least one text/announcement channel`
    );
  }
  assert.ok(getServerTemplatePreset('community').channels.some((c) => c.type === 'forum'));
  assert.ok(getServerTemplatePreset('friends').channels.some((c) => c.type === 'media'));
  const uniqueFirstChannels = new Set(presets.map((p) => p.preset.channels[0].name));
  assert.ok(uniqueFirstChannels.size >= 4);
});

test('sanitizeDisplayNameStyle and validateReminderNote enforce safe bounds', () => {
  for (const style of ORBIT_DISPLAY_NAME_STYLES) {
    assert.equal(sanitizeDisplayNameStyle(style.id), style.id);
  }
  assert.equal(sanitizeDisplayNameStyle('unknown_style'), 'default');
  assert.equal(sanitizeDisplayNameStyle(undefined), 'default');

  assert.equal(validateReminderNote('Yarın tekrar bak'), null);
  assert.equal(validateReminderNote(''), null);
  assert.notEqual(validateReminderNote('x'.repeat(161)), null);
});

test('Server tag helpers enforce max 5 alphanumeric characters and build 5-char defaults', () => {
  assert.equal(normalizeServerTagInput('orb-26!abc'), 'ORB26');
  assert.equal(normalizeServerTagInput('dev2026'), 'DEV20');
  assert.equal(buildServerTagFromName('Orbit Resmi Topluluğu', 'OR'), 'ORBIT');
  assert.equal(buildServerTagFromName('Test Squadron', 'TS'), 'TESTS');
  assert.equal(validateServerTag('DEV26'), null);
  assert.equal(validateServerTag('ORBIT'), null);
  assert.equal(validateServerTag(''), null);
  assert.notEqual(validateServerTag('A'), null);
});

test('formatVoiceElapsedDuration formats elapsed voice room time as MM:SS and HH:MM:SS', () => {
  assert.equal(formatVoiceElapsedDuration(-5000), '00:00');
  assert.equal(formatVoiceElapsedDuration(0), '00:00');
  assert.equal(formatVoiceElapsedDuration(65_000), '01:05');
  assert.equal(formatVoiceElapsedDuration(3_661_000), '01:01:01');
});

test('validateServerName accepts clamped 48-char names and rejects >48 chars', () => {
  const exactMax = 'Orbit Topluluk Alanı Test İsim Uzunluğu Sınırı48'.slice(0, 48);
  assert.equal(validateServerName(exactMax), null);
  assert.notEqual(validateServerName('a'.repeat(49)), null);
});

test('insertTextAtSelection inserts at start (index 0), mid-caret, or replaces selection accurately', () => {
  assert.deepEqual(insertTextAtSelection('merhaba', '🔥 ', 0, 0), {
    nextText: '🔥 merhaba',
    nextCaret: 3,
  });
  assert.deepEqual(insertTextAtSelection('selam dünya', '🚀 ', null, null), {
    nextText: '🚀 selam dünya',
    nextCaret: 3,
  });
  assert.deepEqual(insertTextAtSelection('Orbit sohbet', ' :orbit:', 5, 5), {
    nextText: 'Orbit :orbit: sohbet',
    nextCaret: 13,
  });
  assert.deepEqual(insertTextAtSelection('eski metin', 'yeni', 0, 4), {
    nextText: 'yeni metin',
    nextCaret: 4,
  });
});

test('extractCaretTriggerToken detects @ and : queries strictly up to the caret', () => {
  assert.deepEqual(extractCaretTriggerToken('@orb', 4, '@'), {
    query: 'orb',
    replaceStart: 0,
    replaceEnd: 4,
  });
  assert.deepEqual(extractCaretTriggerToken('Selam :roket sonrası', 12, ':'), {
    query: 'roket',
    replaceStart: 6,
    replaceEnd: 12,
  });
  assert.equal(extractCaretTriggerToken('mail@example.com', 16, '@'), null);
  assert.equal(extractCaretTriggerToken('https://orbit.chat', 18, ':'), null);
});

test('Default Orbit settings include screenShare quality & audio preferences', () => {
  const defaults = createDefaultOrbitSettings('uid_screen_test');
  assert.equal(defaults.voice.screenShareResolution, '1080p');
  assert.equal(defaults.voice.screenShareFps, 30);
  assert.equal(defaults.voice.screenShareAudio, true);
});

test('shareScreen permission respects role defaults and category/channel overrides', () => {
  const server: OrbitServer = {
    id: 'srv-screen',
    name: 'Ekran Test Sunucusu',
    initials: 'ET',
    iconColor: 'from-indigo-500 to-cyan-500',
    template: 'community',
    ownerUid: 'owner-1',
    isDiscoverable: false,
    isVerified: false,
    boostLevel: 0,
    memberCount: 2,
    onlineCount: 1,
    description: '',
    inviteCode: 'SCREEN',
  };
  const everyoneRole: ServerRoleItem = {
    id: 'role-everyone',
    serverId: server.id,
    name: '@everyone',
    color: '#94A3B8',
    position: 0,
    hoist: false,
    mentionable: false,
    isDefault: true,
    permissions: ['viewChannel', 'connectVoice', 'shareScreen'],
  };
  const member: ServerMemberItem = {
    uid: 'user-2',
    serverId: server.id,
    username: 'uye',
    displayName: 'Üye',
    avatarId: 'eclipse',
    role: 'member',
    roleIds: ['role-everyone'],
    status: 'online',
  };
  const voiceChannel: ServerChannelItem = {
    id: 'ch-voice-locked',
    serverId: server.id,
    name: 'Ses Sahnesi',
    topic: '',
    type: 'voice',
    categoryId: 'cat-1',
    position: 0,
    isPrivate: false,
    createdBy: 'owner-1',
    permissionOverrides: {
      'role-everyone': { allow: [], deny: ['shareScreen'] },
    },
  };
  const openChannel: ServerChannelItem = {
    id: 'ch-voice-open',
    serverId: server.id,
    name: 'Genel Ses',
    topic: '',
    type: 'voice',
    categoryId: 'cat-1',
    position: 1,
    isPrivate: false,
    createdBy: 'owner-1',
  };

  assert.equal(
    resolveMemberChannelPermissions(server, member, [everyoneRole], openChannel, null).has('shareScreen'),
    true
  );
  assert.equal(
    resolveMemberChannelPermissions(server, member, [everyoneRole], voiceChannel, null).has('shareScreen'),
    false
  );
});


