import { describe, expect, it } from 'vitest';
import {
  buildOfficialThanksEntries,
  ORBIT_BADGE_DEFINITIONS,
  ORBIT_BADGE_ORDER,
  resolveUserOrbitBadges,
} from './orbitBadges';
import { ORBIT_BOT_UID, ORBIT_BOT_USERNAME } from './orbitBot';
import { createDefaultOrbitSettings } from './orbitTypes';

describe('orbitBadges & official credits registry', () => {
  it('defines all 9 Orbit-exclusive badges including the 7 advanced badges', () => {
    expect(ORBIT_BADGE_ORDER).toEqual([
      'founding_beta',
      'open_beta',
      'orbit_nova',
      'bug_hunter_gold',
      'bug_hunter_silver',
      'orbit_booster',
      'orbit_moderator',
      'quest_completed',
      'verified_bot_dev',
    ]);
    for (const id of ORBIT_BADGE_ORDER) {
      const def = ORBIT_BADGE_DEFINITIONS[id];
      expect(def.title.length).toBeGreaterThan(3);
      expect(def.howToEarn.length).toBeGreaterThan(5);
    }
  });

  it('unlocks Silver Bug Hunter at 1 report and Gold Bug Hunter at 5+ reports or shipped fix', () => {
    const baseProfile = {
      uid: 'u1',
      username: 'kaancan',
      betaCohort: 'founding_beta' as const,
      isNova: false,
      connections: [],
      activityTags: [],
    };
    const settings = createDefaultOrbitSettings('u1');

    const silver = resolveUserOrbitBadges({
      profile: baseProfile,
      settings,
      contributor: { reportCount: 1 },
      localProgress: {
        completedQuests: [],
        boostedServerIds: [],
        boostedCount: 0,
        verifiedBotDev: false,
      },
    });
    expect(silver).toContain('founding_beta');
    expect(silver).toContain('bug_hunter_silver');
    expect(silver).not.toContain('bug_hunter_gold');

    const gold = resolveUserOrbitBadges({
      profile: baseProfile,
      settings,
      contributor: { reportCount: 5 },
      localProgress: {
        completedQuests: [],
        boostedServerIds: [],
        boostedCount: 0,
        verifiedBotDev: false,
      },
    });
    expect(gold).toContain('bug_hunter_gold');
    expect(gold).toContain('bug_hunter_silver');

    const shippedGold = resolveUserOrbitBadges({
      profile: baseProfile,
      settings,
      hasShippedContribution: true,
      localProgress: {
        completedQuests: [],
        boostedServerIds: [],
        boostedCount: 0,
        verifiedBotDev: false,
      },
    });
    expect(shippedGold).toContain('bug_hunter_gold');
  });

  it('unlocks Orbit Nova, Booster, Moderator, Quest Completed, and Verified Bot Dev badges accurately', () => {
    const settings = createDefaultOrbitSettings('u2');
    settings.advanced.completedQuests = ['q-beta'];
    settings.advanced.boostedServerIds = ['srv-1'];
    settings.advanced.boostedCount = 1;
    settings.advanced.verifiedBotDev = true;

    const badges = resolveUserOrbitBadges({
      profile: {
        uid: 'u2',
        username: 'gelistirici',
        betaCohort: 'open_beta',
        isNova: true,
        connections: [],
        activityTags: [],
      },
      settings,
      joinedServers: [{ role: 'admin' }],
      localProgress: {
        completedQuests: ['q-beta'],
        boostedServerIds: ['srv-1'],
        boostedCount: 1,
        verifiedBotDev: true,
      },
    });

    expect(badges).toEqual(
      expect.arrayContaining([
        'open_beta',
        'orbit_nova',
        'orbit_booster',
        'orbit_moderator',
        'quest_completed',
        'verified_bot_dev',
      ])
    );

    const roleOnlyMod = resolveUserOrbitBadges({
      profile: {
        uid: 'u2b',
        username: 'mod_uye',
        betaCohort: 'open_beta',
        isNova: false,
        connections: [],
        activityTags: [],
      },
      memberRoles: [{ permissions: ['kickMembers'] }],
      localProgress: {
        completedQuests: [],
        boostedServerIds: [],
        boostedCount: 0,
        verifiedBotDev: false,
      },
    });
    expect(roleOnlyMod).toContain('orbit_moderator');
  });

  it('automatically awards Verified Bot Dev badge to the official Orbit Bot profile', () => {
    const badges = resolveUserOrbitBadges({
      profile: {
        uid: ORBIT_BOT_UID,
        username: ORBIT_BOT_USERNAME,
        betaCohort: 'founding_beta',
        isNova: true,
        connections: [],
        activityTags: [],
      },
      localProgress: {
        completedQuests: [],
        boostedServerIds: [],
        boostedCount: 0,
        verifiedBotDev: false,
      },
    });
    expect(badges).toContain('verified_bot_dev');
    expect(badges).toContain('orbit_nova');
  });

  it('promotes reviewed betaFeedback records into official Orbit-e-Eklendi entries', () => {
    const entries = buildOfficialThanksEntries({
      liveFeedback: [
        {
          id: 'fb-1',
          uid: 'u3',
          username: 'deniz',
          category: 'bug',
          title: 'Bildirim sekmesi açılmıyor',
          details: 'DM yanındaki bildirim sekmesine dokununca çekmece açılmıyordu.',
          status: 'reviewed',
          createdAt: null,
        },
        {
          id: 'fb-2',
          uid: 'u3',
          username: 'deniz',
          category: 'feature',
          title: 'Henüz inceleniyor',
          details: 'Beklemedeki kayıt sicile çıkmamalı.',
          status: 'submitted',
          createdAt: null,
        },
      ],
      includeCoreReleases: true,
    });

    const liveShipped = entries.find((e) => e.id === 'live-fb-1');
    expect(liveShipped).toBeDefined();
    expect(liveShipped?.statusLabel).toBe("Orbit'e Eklendi");
    expect(liveShipped?.username).toBe('deniz');
    expect(liveShipped?.reportedSummary).toContain('Bildirim sekmesi');
    expect(entries.some((e) => e.id === 'live-fb-2')).toBe(false);
  });
});
