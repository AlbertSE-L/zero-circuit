import { describe, expect, it } from 'vitest';
import { createGame, finishRound, playerView, applyMove } from '../index';

function finalRound() {
  const s = createGame(['甲','乙','丙','丁','戊'], {
    seed: 21, roles: { 0:'whiteRose', 1:'bishop', 2:'believer', 3:'doubleBlade', 4:'darkBlade' },
  });
  s.crystalsPlaced = 5;
  return s;
}

describe('本地日文基础规则校正', () => {
  it('白方出完花苞且未达提前胜利门槛，终局仍胜；血方剩信者不影响', () => {
    const s = finalRound();
    for (const p of s.players) if (p.faction === 'whiteRose') p.hand = p.hand.filter(c => c.kind === 'ghost');
    expect(s.players[3]!.hand.some(c => c.kind === 'believer')).toBe(true);
    finishRound(s);
    expect(s.winner).toBe('whiteRose');
  });
  it('白方仍有信者或白蔷薇时终局输', () => {
    const s = finalRound();
    finishRound(s);
    expect(s.winner).toBe('bloodBlade');
  });
  it('备用幽魂不通过公开玩家视图泄漏归属', () => {
    const s = finalRound();
    expect(s.knowledgeReserveGhostId).toBeDefined();
    expect(JSON.stringify(playerView(s,'p0'))).not.toContain('knowledgeReserveGhostId');
  });
  it('1、5、11、12号不能指定自己，6号可保持先手', () => {
    for (const crystal of [1,5,11,12]) {
      let s = createGame(['甲','乙','丙','丁','戊'],{seed:21,coinSeat:0,crystals:{0:crystal}});
      s = applyMove(s,{type:'passCoin',playerId:'p0',to:'p0'});
      expect(s.pendingMagic).not.toBeNull();
      expect(playerView(s,'p0').pendingMagic?.pool).not.toContain('p0');
    }
    let s = createGame(['甲','乙','丙','丁','戊'],{seed:21,coinSeat:0,crystals:{0:6}});
    s=applyMove(s,{type:'passCoin',playerId:'p0',to:'p0'});
    s=applyMove(s,{type:'passTurn',playerId:'p0'});
    expect(s.passed.p0).toBe(true);
    expect(s.modifiers.goLastUsed).toBe(false);
  });
});
