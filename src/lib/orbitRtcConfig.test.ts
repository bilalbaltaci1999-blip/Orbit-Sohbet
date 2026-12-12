import { describe, expect, it } from 'vitest';
import {
  buildOrbitIceServersFromEnv,
  DEFAULT_ORBIT_STUN_SERVERS,
  parseIceUrlList,
} from './orbitRtcConfig';
import {
  createCallId,
  createVoiceSessionId,
  isPolitePeer,
  translateMediaPermissionError,
  validateIceCandidatePayload,
  validateSdpPayload,
} from './orbitRtcSignaling';
import { extractInviteCodeFromInput } from './orbitValidation';

describe('orbitRtcConfig', () => {
  it('returns default STUN servers when no TURN env is set', () => {
    const config = buildOrbitIceServersFromEnv({});
    expect(config.hasTurn).toBe(false);
    expect(config.iceServers).toEqual(DEFAULT_ORBIT_STUN_SERVERS);
  });

  it('parses single and comma-separated TURN/STUN URLs and omits unsafe protocols', () => {
    expect(
      parseIceUrlList(
        'turn:turn.orbitsohbet.com:3478?transport=udp, turns:turn.orbitsohbet.com:5349?transport=tcp, javascript:alert(1)'
      )
    ).toEqual([
      'turn:turn.orbitsohbet.com:3478?transport=udp',
      'turns:turn.orbitsohbet.com:5349?transport=tcp',
    ]);
  });

  it('adds TURN entry with credentials when TURN_URLS is configured', () => {
    const config = buildOrbitIceServersFromEnv({
      TURN_URLS: 'turn:relay.orbitsohbet.com:3478?transport=udp,turns:relay.orbitsohbet.com:5349',
      TURN_USERNAME: 'orbit-rtc',
      TURN_CREDENTIAL: 'ephemeral-token',
    });
    expect(config.hasTurn).toBe(true);
    const turnEntry = config.iceServers.find(
      (entry) => Array.isArray(entry.urls) && entry.urls.some((u) => u.startsWith('turn'))
    );
    expect(turnEntry).toEqual({
      urls: [
        'turn:relay.orbitsohbet.com:3478?transport=udp',
        'turns:relay.orbitsohbet.com:5349',
      ],
      username: 'orbit-rtc',
      credential: 'ephemeral-token',
    });
  });

  it('marks hasTurn false when only STUN URLs are configured', () => {
    const config = buildOrbitIceServersFromEnv({
      TURN_URLS: 'stun:stun.example.org:3478',
    });
    expect(config.hasTurn).toBe(false);
    expect(config.iceServers[0]).toEqual({ urls: ['stun:stun.example.org:3478'] });
  });
});

describe('orbitRtcSignaling helpers', () => {
  it('deterministically assigns polite peer by UID ordering', () => {
    expect(isPolitePeer('alice', 'bob')).toBe(true);
    expect(isPolitePeer('bob', 'alice')).toBe(false);
    expect(isPolitePeer('alice', 'alice')).toBe(false);
  });

  it('creates bounded, URL-safe call and voice session identifiers', () => {
    const callId = createCallId('uid one/1', 'uid two/2');
    expect(callId.startsWith('call-')).toBe(true);
    expect(callId.length).toBeLessThanOrEqual(120);
    expect(callId).not.toMatch(/[/?#\s]/);

    const sessionId = createVoiceSessionId();
    expect(sessionId.startsWith('vs-')).toBe(true);
  });

  it('validates SDP offer/answer payloads and rejects malformed inputs', () => {
    expect(validateSdpPayload(JSON.stringify({ type: 'offer', sdp: 'v=0\r\n' }))).toEqual({
      type: 'offer',
      sdp: 'v=0\r\n',
    });
    expect(validateSdpPayload(JSON.stringify({ type: 'answer', sdp: 'v=0\r\n' }))).toEqual({
      type: 'answer',
      sdp: 'v=0\r\n',
    });
    expect(validateSdpPayload(JSON.stringify({ type: 'pranswer', sdp: 'v=0' }))).toBeNull();
    expect(validateSdpPayload(JSON.stringify({ type: 'offer', sdp: '' }))).toBeNull();
    expect(validateSdpPayload('not-json')).toBeNull();
  });

  it('validates ICE candidate payloads safely', () => {
    expect(
      validateIceCandidatePayload(
        JSON.stringify({
          candidate: 'candidate:1 1 UDP 2122252543 192.0.2.1 54321 typ host',
          sdpMid: '0',
          sdpMLineIndex: 0,
        })
      )
    ).toEqual({
      candidate: 'candidate:1 1 UDP 2122252543 192.0.2.1 54321 typ host',
      sdpMid: '0',
      sdpMLineIndex: 0,
    });
    expect(validateIceCandidatePayload(JSON.stringify({ sdpMid: '0' }))).toBeNull();
    expect(validateIceCandidatePayload('invalid')).toBeNull();
  });

  it('translates browser media permission errors into clear Turkish guidance', () => {
    expect(translateMediaPermissionError({ name: 'NotAllowedError' }, true)).toContain(
      'Kamera veya mikrofon izni reddedildi'
    );
    expect(translateMediaPermissionError({ name: 'NotFoundError' }, false)).toContain(
      'mikrofon bulunamadı'
    );
    expect(translateMediaPermissionError({ name: 'NotReadableError' }, false)).toContain(
      'başka bir uygulama tarafından kullanılıyor'
    );
  });
});

describe('invite URL normalization across canonical and legacy domains', () => {
  it('extracts invite codes from both orbitsohbet.com and legacy orbit.chat URLs', () => {
    expect(extractInviteCodeFromInput('https://orbitsohbet.com/davet/ORBIT2026')).toBe(
      'ORBIT2026'
    );
    expect(extractInviteCodeFromInput('https://orbit.chat/davet/TESTSQUAD')).toBe('TESTSQUAD');
    expect(extractInviteCodeFromInput('davet/AKSAM99')).toBe('AKSAM99');
  });
});
